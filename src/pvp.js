import { aliveUnits } from "./state.js";
import { moveBudget, sprintLimit } from "./config.js";
import { isWalkable } from "./map.js";
import { canThrow } from "./field.js";
import { canPlant, canDefuse } from "./rules.js";

export function planFor(state, team) {
  return aliveUnits(state, team).map(({id, path, aim, action, smokeTarget, sprint}) =>
    ({id, path, aim, action, smokeTarget, sprint:!!sprint && path.length > 0}));
}

function check(ok) {
  if (!ok) throw new Error("Ongeldig plan");
}

// Alleen bevelen voor levende eigen stukken accepteren. Pas niets toe tot
// het volledige plan gecontroleerd is.
export function applyPlan(state, map, team, plan) {
  const units = aliveUnits(state, team);
  check(Array.isArray(plan) && plan.length === units.length);
  let smoke = state.grenades[team], plants = 0;
  const point = p => Number.isInteger(p.x) && Number.isInteger(p.y) &&
    p.x >= 0 && p.y >= 0 && p.x < map.width && p.y < map.height;
  const orders = units.map((unit, i) => {
    const {id, path, aim, action, smokeTarget, sprint} = plan[i];
    check(id === unit.id && [null,"N","E","S","W"].includes(aim));
    check(action === null || (action === "plant" && ++plants === 1 && canPlant(map,state,unit))
      || (action === "defuse" && canDefuse(state,unit)));
    check(typeof sprint === "boolean");
    let budget = sprint ? sprintLimit(state,unit) : moveBudget(state);
    if (sprint) check(budget > 0 && path.length > 0);
    check(Array.isArray(path) && path.length <= budget && (!path.length || (!action && !smokeTarget)));
    if (smokeTarget !== null) {
      check(!action && --smoke >= 0 && point(smokeTarget) && canThrow(map,unit,smokeTarget));
    }
    let prev = unit;
    const steps = path.map(p => {
      check(point(p) && isWalkable(map,p.x,p.y) && Math.abs(prev.x-p.x)+Math.abs(prev.y-p.y) === 1);
      check(!sprint || !p.quiet);
      budget -= p.quiet ? 2 : 1;
      check(budget >= 0);
      prev = p;
      return p.quiet ? {x:p.x,y:p.y,quiet:true} : {x:p.x,y:p.y};
    });
    return {path:steps, sprint, aim, action, smokeTarget:smokeTarget && {x:smokeTarget.x,y:smokeTarget.y}};
  });
  units.forEach((unit,i) => Object.assign(unit,orders[i]));
}
