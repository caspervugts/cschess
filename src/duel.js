// Alle afstanden in tegels. De regie leest uitsluitend het vastgelegde duel.
import { drawUnit, drawCorpse } from "./render.js";

const clamp = (x, max = 1) => Math.min(max, Math.max(0, x));
function ease(t) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

export function duelScene(duels, progress, positions, width, height, reduced) {
  const index = Math.min(duels.length - 1, Math.floor(progress));
  const clock = clamp(progress - index);
  // Rek het beslissende schot uit en haal de tijd terug tijdens het uitzoomen.
  const t = reduced ? clock : clock < .45 ? clock
    : clock < .69 ? .45 + (clock - .45) * .625
    : .6 + (clock - .69) * .4 / .31;
  const event = duels[index];
  const a = positions[event.a], b = positions[event.b];
  const focus = reduced ? 0 : ease(t / .23) * ease((1 - t) / .16);
  const zoom = Math.min(3.6, width / (Math.abs(b.x - a.x) + 4), height / (Math.abs(b.y - a.y) + 5));
  const scale = 1 + (Math.max(1, zoom) - 1) * focus;
  const offset = (center, size) => focus * clamp(center * Math.max(1, zoom) - size / 2, size * (Math.max(1, zoom) - 1));
  const x = offset((a.x + b.x + 1) / 2, width);
  const y = offset((a.y + b.y + 1) / 2, height);

  // Houd stukken op dezelfde of aangrenzende tegels uit elkaar tijdens het schot.
  const gap = Math.hypot(b.x - a.x, b.y - a.y);
  const spread = Math.max(0, 2.1 - gap) / 2 * (reduced ? 1 : focus);
  const dx = gap ? (b.x - a.x) / gap : 1, dy = gap ? (b.y - a.y) / gap : 0;
  const actors = [
    { id: event.a, x: a.x - spread * dx, y: a.y - spread * dy, angle: Math.atan2(dy, dx) },
    { id: event.b, x: b.x + spread * dx, y: b.y + spread * dy, angle: Math.atan2(-dy, -dx) },
  ];
  // Verschuif het paar als geheel zodat aan de rand geen hoofd wordt afgesneden.
  for (const [axis, limit] of [["x", width], ["y", height]]) {
    const low = Math.min(actors[0][axis], actors[1][axis]);
    const high = Math.max(actors[0][axis], actors[1][axis]);
    const shift = Math.max(0, .25 - low) - Math.max(0, high - (limit - 1.25));
    for (const actor of actors) actor[axis] += shift;
  }
  const fallen = new Set(duels.slice(0, index).map(d => d.loser));
  return { event, index, count: duels.length, t, reduced, focus, scale, x, y, actors, fallen };
}

export function beginCloseup(ctx, scene, size) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 24 * size, 24 * size);
  ctx.clip();
  ctx.translate(-scene.x * size, -scene.y * size);
  ctx.scale(scene.scale, scene.scale);
}

// Terugslag en hulzen delen hetzelfde schotmoment, ook in een herhaling.
export function fireTimes(unit, winner) {
  if (unit.weapon === "Sniper") return winner ? [.49] : [.32];
  const start = winner ? .39 : .27;
  return unit.weapon === "SMG" ? [start, start + .05, start + .1] : [start, start + .1];
}

function burst(ctx, radius) {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    const r = i % 2 ? radius * .32 : radius;
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  ctx.closePath();
  ctx.fillStyle = "#fff9c6";
  ctx.strokeStyle = "#ff9426";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fill();
}

function actor(ctx, unit, pos, scene, size) {
  const { t, event, reduced, focus } = scene;
  const wins = event.winner === unit.id;
  const fall = wins ? 0 : reduced ? Number(t > .58) : ease((t - .56) / .21);
  if (fall === 1) {
    drawCorpse(ctx, unit, pos.x, pos.y, size);
    return;
  }
  const times = fireTimes(unit, wins);
  const recoil = reduced ? 0 : Math.max(...times.map(start => {
    const dt = clamp((t - start) / .1);
    return Math.sin(Math.PI * dt) * (unit.weapon === "Sniper" ? 5 : 3);
  }));
  const side = Math.cos(pos.angle) < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(-Math.cos(pos.angle) * recoil, -Math.sin(pos.angle) * recoil);
  ctx.globalAlpha = 1 - fall * fall;
  drawUnit(ctx, unit, pos.x, pos.y, size, 0, -side * recoil * .045, -side * fall, focus * Math.cos(pos.angle));
  ctx.restore();
  if (reduced || fall > 0) return;

  ctx.save();
  ctx.translate((pos.x + .5) * size, (pos.y + .5) * size);
  ctx.rotate(pos.angle + side * ((1 - focus) * .85 - recoil * .04));
  ctx.globalAlpha = focus;
  ctx.translate(-recoil, 0);
  const barrel = unit.weapon === "Sniper" ? 25 : unit.weapon === "SMG" ? 16 : 20;
  ctx.fillStyle = "#101c2c";
  ctx.fillRect(6, -2, barrel - 5, 4);
  ctx.fillRect(6, -3, 10, 7);
  ctx.fillRect(10, 3 * side, 4, 5 * side);
  if (unit.weapon === "Sniper") ctx.fillRect(6, -6 * side, 9, 3 * side);
  ctx.fillStyle = "#738594";
  ctx.fillRect(7, -2, 8, 1.5);
  for (const start of times) {
    const dt = t - start;
    if (dt < 0 || dt > .26) continue;
    ctx.save();
    if (dt < .065) {
      ctx.translate(barrel, 0);
      burst(ctx, 10 * Math.sin(Math.PI * dt / .065));
    }
    ctx.restore();
    // Ballistische boog in schermrichting.
    const u = dt / .26;
    ctx.save();
    ctx.translate(9, 0);
    ctx.rotate(-pos.angle);
    ctx.translate(-side * 22 * u, -54 * u + 70 * u * u);
    ctx.rotate(12 * u);
    ctx.globalAlpha = 1 - u;
    ctx.fillStyle = "#83431c";
    ctx.fillRect(-3,-1.5,6,3);
    ctx.fillStyle = "#ffdc65";
    ctx.fillRect(-2,-1,4,2);
    ctx.restore();
  }
  ctx.restore();
}

export function finishCloseup(ctx, scene, units, size) {
  const { event, t, focus, actors, reduced } = scene;
  const width = size * 24, height = width;
  const [a, b] = actors;
  const winner = a.id === event.winner ? a : b;
  const loser = winner === a ? b : a;
  ctx.fillStyle = `rgba(8,19,36,${focus * .43})`;
  ctx.fillRect(0, 0, width, height);

  if (!reduced) {
    for (const pos of actors) {
      const other = pos === a ? b : a;
      const unit = units.find(u => u.id === pos.id);
      for (const start of fireTimes(unit, pos === winner)) {
        const u = (t - start) / .07;
        if (u < 0 || u > 1) continue;
        ctx.save();
        ctx.translate((pos.x + .5) * size, (pos.y + .5) * size);
        ctx.rotate(pos.angle);
        const length = Math.hypot(other.x - pos.x, other.y - pos.y) * size - 28;
        ctx.fillStyle = "#ff9d30";
        const tail = Math.max(0, u - .45);
        ctx.fillRect(17 + length * tail, -2, length * (u - tail), 4);
        ctx.fillStyle = "#fff9ce";
        ctx.fillRect(17 + length * tail, -1, length * (u - tail), 2);
        ctx.restore();
      }
    }
  }
  for (const pos of actors) actor(ctx, units.find(u => u.id === pos.id), pos, scene, size);
  if (!reduced && t > .56 && t < .82) {
    const u = (t - .56) / .26;
    ctx.save();
    ctx.translate((loser.x + .5) * size, (loser.y + .5) * size);
    if (u < .35) burst(ctx, 19 * Math.sin(u * Math.PI / .35));
    ctx.globalAlpha = 1 - u;
    for (let i = 0; i < 12; i++) {
      const angle = i * 2.4;
      ctx.save();
      ctx.translate(Math.cos(angle) * u * 35, Math.sin(angle) * u * 30 + 18 * u * u);
      ctx.rotate(angle + 8 * u);
      ctx.fillStyle = i % 2 ? "#fff3c9" : "#ffa644";
      ctx.fillRect(-3, -1, 6, 3);
      ctx.restore();
    }
    ctx.restore();
  }
  if (t > .59) {
    ctx.strokeStyle = "#ffec73";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc((winner.x + .5) * size, (winner.y + .5) * size, 19, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.restore(); // camera terug naar schermcoördinaten

  // Plaats de kanskaart aan de vrije kant van het beeld.
  ctx.save();
  const projection = ctx.getTransform();
  ctx.resetTransform();
  const points = actors.map(p => projection.transformPoint({
    x: ((p.x + .5) * scene.scale - scene.x) * size,
    y: ((p.y + .5) * scene.scale - scene.y) * size,
  }));
  const free = y => Math.min(...points.map(p => Math.abs(p.y - y)));
  const y = free(49) > free(ctx.canvas.height - 49) ? 49 : ctx.canvas.height - 49;
  ctx.translate(ctx.canvas.width / 2, y);
  ctx.globalAlpha = reduced ? 1 : ease(t / .14) * ease((1 - t) / .1);
  ctx.fillStyle = "#101d30";
  ctx.beginPath();
  ctx.roundRect(-184, -35, 368, 70, 12);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.font = "900 23px system-ui";
  const chance = Math.round(event.chanceA * 100);
  ctx.fillStyle = "#ffa153";
  ctx.fillText(`${a.id}   ${chance}%`, -100, 19);
  ctx.fillStyle = "#93dcff";
  ctx.fillText(`${100 - chance}%   ${b.id}`, 100, 19);
  ctx.fillStyle = "#fff4d5";
  ctx.fillText("VS", 0, 19);
  ctx.font = "900 16px system-ui";
  const counter = scene.count > 1 ? `  ${scene.index + 1}/${scene.count}` : "";
  ctx.fillText(t > .59 ? `${event.winner} WINT` : `DUEL${counter}`, 0, -10);
  ctx.restore();
}
