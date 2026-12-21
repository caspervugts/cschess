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
  bombRounds: 5,    // bom ontploft aan het eind van de N-de ronde na het planten
  fog: true,
  seed: null,      // null = elke partij een willekeurige seed; vul een getal in om een partij te herhalen
};

/** Max aantal stappen in een bepaalde ronde. */
export function maxStepsFor(config, round) {
  const list = config.stepsPerRound;
  return list[Math.min(round, list.length) - 1];
}

// Na de plant geldt het normale eindbudget voor beide teams. Alleen CT
// kan voor een hele route extra bereik kiezen in de eerste drie rondes.
const retakeSteps = [10, 8, 6];
export const SPRINT_PENALTY = 15;

export function moveBudget(state, unit) {
  const { config, round, bomb } = state;
  if (!bomb) return maxStepsFor(config, round);
  const normal = config.stepsPerRound.at(-1);
  if (!unit?.sprint || unit.team !== "CT" || bomb.defused || bomb.exploded) return normal;
  return Math.max(normal, retakeSteps[round - bomb.plantedRound - 1] ?? normal);
}

export function sprintLimit(state, unit) {
  const limit = moveBudget(state, {team:unit.team, sprint:true});
  return limit > moveBudget(state) ? limit : 0;
}
