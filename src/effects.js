import { smokeTiles, canThrow } from "./field.js";

export function drawSmoke(ctx, map, clouds, size, phase = 0, preview = false) {
  if (!clouds.length) return;
  ctx.save();
  for (const key of smokeTiles(map, clouds)) {
    const [x,y] = key.split(",").map(Number);
    ctx.save();
    ctx.translate((x+.5)*size,(y+.5)*size);
    ctx.fillStyle = preview ? "#e8dfff75" : "#596176b0";
    ctx.fillRect(-size/2,-size/2,size,size);
    for (let i=0;i<6;i++) {
      const a = i * 2.4 + x + y + phase;
      const r = i ? size * .29 : 0;
      ctx.fillStyle = ["#7d859aab","#b8bfd5bc","#e1e6f4bd"][i%3];
      ctx.beginPath();
      ctx.arc(Math.cos(a)*r,Math.sin(a)*r,size*(.3+.06*Math.sin(i+phase)),0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawTargets(ctx,map,unit,size) {
  ctx.save();
  ctx.strokeStyle = "#49347f";
  ctx.lineWidth = 2;
  for(let y=0;y<map.height;y++) for(let x=0;x<map.width;x++) {
    if(!canThrow(map,unit,{x,y})) continue;
    ctx.fillStyle = "#e0d1ff80";
    ctx.fillRect(x*size,y*size,size,size);
    ctx.strokeRect(x*size+4,y*size+4,size-8,size-8);
  }
  ctx.restore();
}

export function drawNoise(ctx,zone,size,t) {
  ctx.save();
  ctx.translate((zone.x+.5)*size,(zone.y+.5)*size);
  ctx.globalAlpha = .9 - t*.45;
  for (let i=0;i<3;i++) {
    ctx.beginPath();
    ctx.arc(0,0,size*(.5+i*.48+t*.6),0,Math.PI*2);
    ctx.strokeStyle="#34253f";
    ctx.lineWidth=5;
    ctx.stroke();
    ctx.strokeStyle="#ffcf51";
    ctx.lineWidth=2.5;
    ctx.stroke();
  }
  ctx.restore();
}
