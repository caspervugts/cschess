// Tweakbare spelparameters. Later aan te passen via het debug-panel.

export const defaultConfig = {
  unitsPerTeam: 3,
  // Max tegels per unit per ronde. Ronde 1 = eerste waarde, ronde 2 = tweede, ...;
  // de laatste waarde geldt voor alle volgende rondes. (beslissing #14)
  stepsPerRound: [8, 6, 4],
  range: 6,         // zicht-/schietbereik in tegels
  holdBonus: 0.15,  // winkans-bonus voor stilstaan in een duel
  roundLimit: 15,  // met bom: niet geplant na deze ronde → CT wint; zonder bom: gelijkspel
  bomb: true,       // bom planten/defusen aan (beslissing #17)
  bombRounds: 3,    // bom ontploft aan het eind van de N-de ronde na het planten
  fog: true,
  seed: null,      // null = elke partij een willekeurige seed; vul een getal in om een partij te herhalen
};

/** Max aantal stappen in een bepaalde ronde. */
export function maxStepsFor(config, round) {
  const list = config.stepsPerRound;
  return list[Math.min(round, list.length) - 1];
}
