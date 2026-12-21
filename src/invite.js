// De link bevat alleen de willekeurige naam van een tijdelijke WebRTC-host.
export const isInvite = token => /^[0-9a-f]{32}$/.test(token);

export function inviteUrl(page, token) {
  const url = new URL(page);
  url.search = "";
  url.hash = "play=" + token;
  return url.href;
}

export function inviteSession({hosting, token, ready, connected, message, fail}) {
  let peer, connection, closed = false, joined = false;
  const name = "cschess14-" + token;
  const unavailable = "Geen verbinding. Houd beide schermen open en probeer een nieuwe link of gebruik de codes.";
  let timeout = setTimeout(() => fail(unavailable), 30000);

  function attach(dc) {
    if (!dc || closed || connection || dc.label !== "cschess14") {
      dc?.close();
      return;
    }
    connection = dc;
    dc.on("error", () => { if (!closed) fail(unavailable); });
    dc.on("close", () => {
      if (!closed) fail(joined ? "Verbinding verbroken. Maak een nieuwe uitnodiging." : unavailable);
    });
    dc.on("open", () => {
      if (closed) return;
      joined = true;
      clearTimeout(timeout);
      // Sluit de aanmelding zodra beide spelers een datakanaal hebben.
      peer.disconnect();
      connected(dc);
    });
    dc.on("data", data => { if (!closed && joined) message({data}); });
  }

  async function connect() {
    await import("./vendor/peerjs-1.5.5.min.js");
    if (closed) return;
    peer = new window.Peer(hosting ? name : undefined, {
      secure:true, config:{iceServers:[{urls:"stun:stun.l.google.com:19302"}]},
    });
    peer.on("error", err => {
      if (closed || joined) return;
      fail(err.type === "peer-unavailable" ?
        "De uitnodiging is verlopen of al gebruikt. Vraag de host om een nieuwe link." : unavailable);
    });
    peer.on("disconnected", () => {
      if (!closed && !joined) fail("De uitnodigingsdienst is niet bereikbaar. Maak een nieuwe link of gebruik de codes.");
    });
    peer.on("connection", dc => {
      if (hosting && !connection) {
        clearTimeout(timeout);
        timeout = setTimeout(() => fail(unavailable), 30000);
        attach(dc);
      } else dc.close();
    });
    peer.on("open", () => {
      if (closed) return;
      if (hosting) {
        clearTimeout(timeout);
        ready();
      } else attach(peer.connect(name, {label:"cschess14",serialization:"raw",reliable:true}));
    });
  }
  connect().catch(() => { if (!closed) fail(unavailable); });
  return () => {
    closed = true;
    clearTimeout(timeout);
    peer?.destroy();
  };
}
