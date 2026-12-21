// Van schermcoördinaten naar het vaste bovenaanzicht.
export function boardPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * canvas.width / rect.width,
    y: (clientY - rect.top) * canvas.height / rect.height,
  };
}

export function clearBoard(ctx) {
  ctx.save();
  ctx.resetTransform();
  ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
  ctx.restore();
}
