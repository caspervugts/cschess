// Debug-panel: spelparameters tweaken, weergave-opties, seed en herhaling.
// Weet niets van tekenen of spelregels; leest/schrijft een settings-object en roept callbacks aan.

const $ = (id) => document.getElementById(id);

/**
 * @param {object} settings  gewenste spelregels (worden vanaf de volgende ronde toegepast)
 * @param {object} view      { speed, fog, reveal, showVision } — direct actief
 * @param {{ onChange(), onNewGame(seed:number|null), onReplay() }} handlers
 */
export function setupDebug(settings, view, handlers) {
  const range = $("dbg-range"), steps = $("dbg-steps"), hold = $("dbg-hold"), limit = $("dbg-limit");
  const speed = $("dbg-speed"), fog = $("dbg-fog"), reveal = $("dbg-reveal"), vision = $("dbg-vision");

  range.value = settings.range;
  steps.value = settings.stepsPerRound.join(",");
  hold.value = Math.round(settings.holdBonus * 100);
  limit.value = settings.roundLimit;
  $("dbg-bomb").checked = settings.bomb;
  $("dbg-bomb-rounds").value = settings.bombRounds;
  speed.value = String(view.speed);
  fog.checked = view.fog;
  reveal.checked = view.reveal;
  vision.checked = view.showVision;

  const intInput = (input, min, max, apply) => input.addEventListener("input", () => {
    const v = Number(input.value);
    const ok = input.value !== "" && Number.isInteger(v) && v >= min && v <= max;
    input.classList.toggle("invalid", !ok);
    if (ok) { apply(v); handlers.onChange(); }
  });

  intInput(range, 1, 20, (v) => { settings.range = v; });
  intInput(hold, 0, 40, (v) => { settings.holdBonus = v / 100; });
  intInput(limit, 1, 99, (v) => { settings.roundLimit = v; });
  intInput($("dbg-bomb-rounds"), 1, 10, (v) => { settings.bombRounds = v; });
  $("dbg-bomb").addEventListener("change", (ev) => { settings.bomb = ev.target.checked; handlers.onChange(); });

  steps.addEventListener("input", () => {
    const list = steps.value.split(/[,\s]+/).filter(Boolean).map(Number);
    const ok = list.length > 0 && list.every((n) => Number.isInteger(n) && n >= 1 && n <= 20);
    steps.classList.toggle("invalid", !ok);
    if (ok) { settings.stepsPerRound = list; handlers.onChange(); }
  });

  speed.addEventListener("change", () => { view.speed = Number(speed.value); handlers.onChange(); });
  fog.addEventListener("change", () => { view.fog = fog.checked; handlers.onChange(); });
  reveal.addEventListener("change", () => { view.reveal = reveal.checked; handlers.onChange(); });
  vision.addEventListener("change", () => { view.showVision = vision.checked; handlers.onChange(); });

  $("dbg-new-game").addEventListener("click", () => {
    const raw = $("dbg-seed-input").value.trim();
    handlers.onNewGame(raw === "" ? null : Math.abs(Math.floor(Number(raw))) || 0);
  });
  $("dbg-replay").addEventListener("click", handlers.onReplay);
}

/**
 * @param {{ seed:number, pending:boolean, nextRound:number, canReplay:boolean }} info
 */
export function renderDebug(info) {
  $("dbg-seed").textContent = info.seed;
  $("dbg-pending").textContent = info.pending ? `· geldt vanaf ronde ${info.nextRound}` : "";
  $("dbg-replay").disabled = !info.canReplay;
}
