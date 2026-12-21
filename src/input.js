// Muis/toetsenbord → acties. Weet niets van tekenen; roept callbacks aan.

/**
 * @param {HTMLCanvasElement} canvas
 * @param {number} tileSize
 * @param {{ onTileClick(x,y), onHover(x,y|null), onUndo(), onClear(), onConfirm(), onDeselect() }} handlers
 */
export function setupInput(canvas, tileSize, handlers) {
  const toTile = (ev) => {
    // canvas kan via CSS geschaald zijn
    const rect = canvas.getBoundingClientRect();
    const px = (ev.clientX - rect.left) * (canvas.width / rect.width);
    const py = (ev.clientY - rect.top) * (canvas.height / rect.height);
    return { x: Math.floor(px / tileSize), y: Math.floor(py / tileSize) };
  };

  canvas.addEventListener("click", (ev) => {
    const { x, y } = toTile(ev);
    handlers.onTileClick(x, y);
  });

  canvas.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    handlers.onUndo();
  });

  canvas.addEventListener("mousemove", (ev) => {
    const { x, y } = toTile(ev);
    handlers.onHover(x, y);
  });

  canvas.addEventListener("mouseleave", () => handlers.onHover(null, null));

  window.addEventListener("keydown", (ev) => {
    if (ev.target.closest?.("input, select, textarea, button")) return; // typen in velden / knop met focus doet zelf al iets
    if (ev.key === "Backspace" || ev.key === "z") { ev.preventDefault(); handlers.onUndo(); }
    else if (ev.key === "Escape") handlers.onDeselect();
    else if (ev.key === "Enter") handlers.onConfirm();
    else if (ev.key === "Delete" || ev.key === "c") handlers.onClear();
    else if (ev.key === "p") handlers.onAction?.();
  });

  document.getElementById("btn-undo").addEventListener("click", handlers.onUndo);
  document.getElementById("btn-clear").addEventListener("click", handlers.onClear);
  document.getElementById("btn-confirm").addEventListener("click", handlers.onConfirm);
}
