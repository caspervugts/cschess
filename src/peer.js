import { inviteSession, inviteUrl, isInvite } from "./invite.js";
const $ = id => document.getElementById(id);
const prefix = "CS14-";
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  n => n.toString(16).padStart(2,"0")).join("");
const encode = (description, room, answer) =>
  prefix + btoa(JSON.stringify({...description.toJSON(),room,answer}));
function decode(input, type) {
  const code = input.trim().split("#join=").pop().replace(/\s/g,"");
  if (!code.startsWith(prefix) || code.length > 50000) throw Error();
  const data = JSON.parse(atob(code.slice(prefix.length)));
  if (data.type !== type || typeof data.sdp !== "string") throw Error();
  if (!/^[a-f0-9]{32}$/.test(data.room)) throw Error();
  if (type === "answer" && !/^[a-f0-9]{32}$/.test(data.answer)) throw Error();
  return {type,sdp:data.sdp,room:data.room,answer:data.answer};
}

export function setupPeer({start, receive, lost}) {
  const dialog = $("pvp"), status = $("peer-info"), input = $("peer-in"), output = $("peer-out");
  let stopInvite;
  let pc, channel, host, timer, room, local, started = false;

  function stopLocal() {
    if (!local) return;
    if (channel === local) local.postMessage("leave");
    local.close();
    local = null;
  }

  window.addEventListener("pagehide", stopLocal);

  function close() {
    clearTimeout(timer);
    stopInvite?.();
    stopInvite = null;
    stopLocal();
    const old = pc;
    pc = channel = null;
    started = false;
    old?.close();
    input.value = output.value = "";
  }

  function resetForm(message) {
    status.textContent = message;
    $("peer-create").disabled = $("peer-accept").disabled = false;
    $("peer-accept").textContent = "Meedoen · CT";
    $("peer-output").hidden = true;
    $("peer-input").hidden = $("peer-create").hidden = true;
    $("link-share").hidden = true;
    $("link-create").hidden = $("link-manual").hidden = false;
  }

  function fail(message) {
    const playing = started;
    close();
    if (playing) return lost(message);
    resetForm(message);
  }

  function opened() {
    clearTimeout(timer);
    dialog.close();
    input.value = output.value = "";
    started = true;
    if (host) {
      const game = {arena:Number($("arena").value), seed:Math.floor(Math.random()*2**31)};
      if (send({type:"start",...game})) start("T",game);
    }
  }

  function incoming(event) {
    try {
      if (typeof event.data !== "string" || event.data.length > 8192) throw Error();
      const msg = JSON.parse(event.data);
      if (!host && !started) {
        if (msg.type !== "start") throw Error();
        opened();
        start("CT",msg);
      } else receive(msg);
    } catch {
      fail("Spelgegevens komen niet overeen. Open allebei dezelfde versie en start opnieuw.");
    }
  }

  function disconnected() {
    fail("Verbinding verbroken. Maak een nieuwe uitnodiging om opnieuw te spelen.");
  }

  // Twee tabbladen in hetzelfde browserprofiel kunnen elkaar rechtstreeks
  // bereiken, ook als het netwerk geen verbinding met de eigen computer toestaat.
  function useLocal(conn) {
    pc = null;
    conn.close();
    channel = local;
    local.onmessage = event => event.data === "leave" ? disconnected() : incoming(event);
  }

  function listenLocal(conn, answer) {
    if (!window.BroadcastChannel) return;
    local = new BroadcastChannel("cschess-" + answer);
    local.onmessage = event => {
      if (pc !== conn || started) return;
      if (event.data === "probe") local.postMessage("here");
      if (event.data === "connect") useLocal(conn);
    };
  }

  async function tryLocal(conn, answer) {
    if (!window.BroadcastChannel) return false;
    local = new BroadcastChannel("cschess-" + answer);
    const found = await new Promise(resolve => {
      local.onmessage = e => { if (e.data === "here") resolve(true); };
      local.postMessage("probe");
      setTimeout(() => resolve(false), 350);
    });
    if (pc !== conn) return true;
    if (!found) { stopLocal(); return false; }
    local.postMessage("connect");
    useLocal(conn);
    opened();
    return true;
  }

  function connect(isHost) {
    host = isHost;
    const conn = pc = new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"}]});
    const ended = () => { if (pc === conn) disconnected(); };
    conn.onconnectionstatechange = () => {
      if (["failed","closed"].includes(conn.connectionState)) ended();
    };
    function attach(dc) {
      if (pc !== conn || channel || dc.label !== "cschess-14") return dc.close();
      channel = dc;
      dc.onclose = dc.onerror = ended;
      dc.onopen = () => {
        if (pc !== conn) return;
        stopLocal();
        if (host) opened();
      };
      dc.onmessage = event => { if (pc === conn) incoming(event); };
    }
    if (host) attach(conn.createDataChannel("cschess-14"));
    else conn.ondatachannel = e => attach(e.channel);
    return conn;
  }

  async function share(conn) {
    await conn.setLocalDescription();
    // Verzamel ook de publieke adressen voor we de eenmalige code tonen.
    if (conn.iceGatheringState !== "complete") await new Promise(resolve => {
      const timeout = setTimeout(resolve, 6000);
      conn.onicegatheringstatechange = () => {
        if (conn.iceGatheringState === "complete") { clearTimeout(timeout); resolve(); }
      };
    });
    if (pc !== conn || started) return;
    const answer = host ? null : newId();
    if (!host) listenLocal(conn,answer);
    const code = encode(conn.localDescription,room,answer);
    output.value = host && location.protocol === "https:" ?
      location.href.split("#")[0] + "#join=" + code : code;
    $("peer-output").hidden = false;
    $("peer-input").hidden = !host;
    $("peer-accept").disabled = false;
    $("peer-accept").textContent = "Verbinden";
    input.value = "";
    status.textContent = host ? "Deel je uitnodiging. Plak daarna de antwoordcode hieronder." :
      "Stuur je antwoordcode terug. Laat dit scherm open tot de ander verbinding maakt.";
  }

  async function run(create) {
    let conn = pc;
    const answering = !!pc;
    try {
      const remote = create ? null : decode(input.value, answering ? "answer" : "offer");
      $("peer-create").disabled = $("peer-accept").disabled = true;
      status.textContent = "Verbinding voorbereiden…";
      if (!conn) conn = connect(create);
      if (answering && remote.room !== room) throw Error();
      if (create) room = newId();
      else room = remote.room;
      if (answering && await tryLocal(conn, remote.answer)) return;
      if (remote) await conn.setRemoteDescription(remote);
      if (pc !== conn || started) return;
      if (!answering) return await share(conn);
      status.textContent = "Verbinden…";
      timer = setTimeout(() => fail("Geen verbinding. Probeer hetzelfde wifi-netwerk of een ander netwerk."), 30000);
    } catch {
      if (pc !== conn) return;
      if (answering) {
        $("peer-accept").disabled = false;
        status.textContent = "Controleer of je de volledige antwoordcode hebt geplakt.";
      } else fail(create ? "WebRTC is niet beschikbaar in deze browser." : "Ongeldige uitnodiging. Plak de volledige code of link.");
    }
  }

  function open() {
    resetForm("Deel een link om samen op de gekozen kaart te spelen. Je tegenstander doet meteen mee als CT.");
    if (!dialog.open) dialog.showModal();
  }

  function manual() {
    $("link-create").hidden = $("link-manual").hidden = true;
    $("peer-input").hidden = $("peer-create").hidden = false;
    status.textContent = "Maak een partij of plak een uitnodigingscode om mee te doen.";
  }

  function viaLink(token, hosting) {
    host = hosting;
    $("link-create").hidden = $("link-manual").hidden = true;
    status.textContent = hosting ? "Link maken…" : "Je doet mee als CT. Verbinden…";
    stopInvite = inviteSession({
      hosting, token, message:incoming, fail,
      ready() {
        output.value = inviteUrl(location.href,token);
        $("peer-output").hidden = false;
        $("link-share").hidden = !navigator.share;
        status.textContent = "Deel de link met één speler. Laat dit scherm open en kom na het delen terug naar de game.";
      },
      connected(dc) {
        channel = dc;
        if (host) opened();
        else timer = setTimeout(() => fail("Geen reactie van de host."), 15000);
      },
    });
  }

  $("online").onclick = open;
  $("link-create").onclick = () => viaLink(newId(),true);
  $("link-manual").onclick = manual;
  $("link-share").onclick = async () => {
    try {
      await navigator.share({title:"CS Chess",url:output.value});
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = "Delen lukt niet. Kopieer de link en stuur hem zelf.";
    }
  };
  $("peer-create").onclick = () => run(true);
  $("peer-accept").onclick = () => run(false);
  $("peer-cancel").onclick = () => { close(); dialog.close(); };
  dialog.oncancel = close;
  $("peer-copy").onclick = async () => {
    output.select();
    try {
      await navigator.clipboard.writeText(output.value);
      $("peer-copy").textContent = "Gekopieerd";
      setTimeout(() => $("peer-copy").textContent = "Kopiëren", 1700);
    } catch { status.textContent = "Kopieer de geselecteerde tekst handmatig."; }
  };
  function followLink() {
    const match = location.hash.match(/^#(play|join)=(.*)$/);
    if (!match || started) return;
    history.replaceState(null,"",location.pathname + location.search);
    close();
    open();
    const [,kind,token] = match;
    if (kind === "join") {
      manual();
      input.value = token;
    } else if (isInvite(token)) viaLink(token,false);
    else status.textContent = "Onvolledige uitnodiging. Vraag om de hele link.";
  }
  window.addEventListener("hashchange", followLink);
  followLink();
  function send(msg) {
    try {
      const text = JSON.stringify(msg);
      if (local && channel === local) local.postMessage(text);
      else channel.send(text);
      return true;
    } catch {
      disconnected();
      return false;
    }
  }
  return {close, send};
}
