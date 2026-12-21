// Kleine, lokaal gesynthetiseerde geluiden. Audio wordt pas na een gebruikersactie gestart.
let audio, master, noise;
let enabled = true;

export function enableSound(value) {
  enabled = value;
  if (!window.AudioContext) return;
  if (!audio && enabled) {
    try {
      audio = new AudioContext();
    } catch {
      return; // Een geblokkeerde audio-uitgang mag het starten van de partij niet verhinderen.
    }
    master = audio.createGain();
    master.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (!audio) return;
  master.gain.value = value ? .38 : 0;
  if (value) audio.resume().catch(() => {});
}

function note(type, hz, end, duration, level, delay = 0) {
  const start = audio.currentTime + delay;
  const gain = audio.createGain();
  const hiss = type === "noise";
  const source = hiss ? audio.createBufferSource() : audio.createOscillator();
  const filter = hiss ? audio.createBiquadFilter() : source;
  if (hiss) {
    source.buffer = noise;
    source.connect(filter);
    filter.type = "lowpass";
  } else source.type = type;
  filter.frequency.setValueAtTime(hz,start);
  filter.frequency.exponentialRampToValueAtTime(end,start + duration);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.linearRampToValueAtTime(level,start + .005);
  gain.gain.exponentialRampToValueAtTime(.0001,start + duration);
  filter.connect(gain);
  gain.connect(master);
  source.start(start);
  source.stop(start + duration);
}

export function sound(kind) {
  if (!enabled || !audio || audio.state !== "running") return;
  switch (kind) {
    case "Rifle": case "SMG": case "Sniper": {
      const length = {Rifle:.29, SMG:.14, Sniper:.55}[kind];
      note("noise",7000,160,length,.74);
      note("triangle",180,38,length,.52);
      note("sine",2800,1600,.053,.055,.11);
      break;
    }
    case "step": case "near":
      note("noise",kind === "near" ? 640 : 1450,110,.14,.45);
      note("sine",116,42,.11,.21);
      break;
    case "smoke": note("noise",3600,390,.92,.32); break;
    case "impact": note("noise",2400,90,.32,.5); note("sine",134,34,.24,.47); break;
    case "bomb": note("sine",990,990,.12,.19); break;
    case "plant": case "defuse":
      [550,810,1080].forEach((hz,i) => note("sine",hz,hz,.17,.19,(kind === "plant" ? 2-i : i)*.11));
      break;
    case "explode": note("noise",4500,45,.98,1); note("sine",110,27,1.3,.8); break;
  }
}
