// Map parsen en tegel-helpers. Puur: geen DOM/canvas.

const LEGEND = {
  "#": { wall: true,  zone: null },
  ".": { wall: false, zone: null },
  "T": { wall: false, zone: "spawn_T" },
  "C": { wall: false, zone: "spawn_CT" },
  "a": { wall: false, zone: "site_A" },
  "b": { wall: false, zone: "site_B" },
};

/**
 * Zet een map-definitie (string-rijen) om naar een grid.
 * @returns {{ name, width, height, tiles: {wall:boolean, zone:string|null}[][], spawns: {T:{x,y}[], CT:{x,y}[]} }}
 */
export function parseMap(def) {
  const height = def.rows.length;
  const width = def.rows[0].length;
  const tiles = [];
  const spawns = { T: [], CT: [] };

  def.rows.forEach((row, y) => {
    if (row.length !== width) {
      throw new Error(`Map "${def.name}": rij ${y} heeft lengte ${row.length}, verwacht ${width}`);
    }
    tiles.push([...row].map((ch, x) => {
      const t = LEGEND[ch];
      if (!t) throw new Error(`Map "${def.name}": onbekend teken '${ch}' op (${x},${y})`);
      if (t.zone === "spawn_T") spawns.T.push({ x, y });
      if (t.zone === "spawn_CT") spawns.CT.push({ x, y });
      return { ...t };
    }));
  });

  const unitSpawns = def.unitSpawns ?? { T: [], CT: [] };
  for (const team of ["T", "CT"]) {
    for (const p of unitSpawns[team]) {
      const zone = tiles[p.y]?.[p.x]?.zone;
      if (zone !== `spawn_${team}`) {
        throw new Error(`Map "${def.name}": unit-spawn ${team} (${p.x},${p.y}) ligt niet in spawn_${team}`);
      }
    }
  }

  return { name: def.name, theme: def.theme, width, height, tiles, spawns, unitSpawns };
}

export function inBounds(map, x, y) {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

export function isWall(map, x, y) {
  return !inBounds(map, x, y) || map.tiles[y][x].wall;
}

export function isWalkable(map, x, y) {
  return !isWall(map, x, y);
}
