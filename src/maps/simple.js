// Eigen demo-map in CS-stijl (24×24).
// Legenda:
//   '#' muur
//   '.' vloer
//   'T' T-spawn (vloer)
//   'C' CT-spawn (vloer)
//   'a' bombsite A (vloer)
//   'b' bombsite B (vloer)
//
// Layout: CT-spawn boven tussen de sites, T-spawn onder.
// Routes: lange B (links), lange A (rechts), mid (midden),
// met connectors mid→B (rij 9) en mid→A (rij 12).

export const simpleMap = {
  name: "Simple",
  // Vaste startposities van de units (moeten op de eigen spawnzone liggen).
  unitSpawns: {
    T:  [{ x: 9, y: 19 }, { x: 11, y: 19 }, { x: 14, y: 19 }],
    CT: [{ x: 10, y: 2 }, { x: 12, y: 2 }, { x: 13, y: 2 }],
  },
  rows: [
    "########################",
    "#bbbbbb##CCCCCC##aaaaaa#",
    "#bbbbbb..CCCCCC..aaaaaa#",
    "#bb#bbb##CCCCCC##aaa#aa#",
    "#bbbbbb####..####aaaaaa#",
    "#bbbbbb####..####aaaaaa#",
    "##..#######..#######..##",
    "##..########.#######..##",
    "##..#######..#######..##",
    "##...........#######..##",
    "##..#######..#######..##",
    "##..#######..#######..##",
    "##..#######...........##",
    "##..#######..#######..##",
    "##..#######..#######..##",
    "##..#######..#######..##",
    "##.........#..........##",
    "##....................##",
    "###########..###########",
    "########TTTTTTTT########",
    "########TTTTTTTT########",
    "########TTTTTTTT########",
    "########TTTTTTTT########",
    "########################",
  ],
};
