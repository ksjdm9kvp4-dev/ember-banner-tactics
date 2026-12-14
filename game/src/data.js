// Ember Banner Tactics — terrain, unit classes and the two campaign maps.
export const COLS = 12;
export const ROWS = 9;
export const TILE = 72;

export const TERRAIN = {
  ".": { name: "Embergrass", moveCost: 1, defence: 0, dodge: 0, blurb: "Open ground. No cover, no mercy." },
  R: { name: "Old road", moveCost: 1, defence: 0, dodge: 0, blurb: "Packed earth. Easy marching, nowhere to hide." },
  F: { name: "Ashwood", moveCost: 2, defence: 2, dodge: 18, blurb: "+2 defence, attackers lose 18% hit. Costs 2 move." },
  H: { name: "Cinder hill", moveCost: 2, defence: 1, dodge: 8, blurb: "+1 defence. Archers and mages gain +1 attack and +1 range." },
  T: { name: "Banner fort", moveCost: 1, defence: 2, dodge: 10, heal: 5, blurb: "+2 defence and heals 5 HP at the start of the unit's turn." },
  B: { name: "Stone bridge", moveCost: 1, defence: 0, dodge: 0, blurb: "The only dry way across. Hold it or lose the ford." },
  W: { name: "Ash river", moveCost: 99, defence: 0, dodge: 0, blocked: true, blurb: "Grey, fast and full of cinders. Nobody crosses here." },
  M: { name: "Basalt crag", moveCost: 99, defence: 0, dodge: 0, blocked: true, blurb: "Sheer black rock. Impassable." },
};

// cls: hp, atk, def, mov, range [min,max], spd (turn order), glyph, colours, ability
export const CLASSES = {
  knight: {
    label: "Knight", glyph: "K", hp: 34, atk: 11, def: 5, mov: 4, range: [1, 1], spd: 5,
    cloth: "#2f6fb4", trim: "#cfe6ff", weapon: "oathblade",
    ability: { name: "Cleave", cooldown: 3, text: "Strike every adjacent enemy for 70% damage." },
  },
  archer: {
    label: "Archer", glyph: "A", hp: 24, atk: 10, def: 2, mov: 5, range: [2, 3], spd: 8,
    cloth: "#3f8f4f", trim: "#ffe9a8", weapon: "yew longbow",
    ability: { name: "Volley", cooldown: 3, text: "Rain arrows on a tile in range 2-3 and its neighbours." },
  },
  mage: {
    label: "Ember Mage", glyph: "M", hp: 22, atk: 13, def: 1, mov: 4, range: [1, 2], spd: 6,
    cloth: "#7a3fa0", trim: "#ffb35c", weapon: "cinder staff",
    ability: { name: "Ember Nova", cooldown: 4, text: "Blast a tile in range 1-2 and its neighbours; ignores defence." },
  },
  cleric: {
    label: "Cleric", glyph: "C", hp: 26, atk: 7, def: 3, mov: 4, range: [1, 2], spd: 7,
    cloth: "#e8e2d0", trim: "#c9a227", weapon: "sun mace",
    ability: { name: "Mend", cooldown: 2, text: "Heal an ally in range 1-2 for 14 HP." },
  },
  scout: {
    label: "Scout", glyph: "S", hp: 26, atk: 9, def: 3, mov: 6, range: [1, 1], spd: 10,
    cloth: "#8a5a2b", trim: "#ffd9a8", weapon: "twin daggers",
    ability: { name: "Shadowstep", cooldown: 3, text: "Slip up to 3 extra tiles, then strike with +30% crit." },
  },
  brute: {
    label: "Ash Brute", glyph: "B", hp: 36, atk: 12, def: 4, mov: 4, range: [1, 1], spd: 4,
    cloth: "#8c2f22", trim: "#ffb0a4", weapon: "slag maul",
    ability: { name: "Sunder", cooldown: 3, text: "A crushing blow that ignores half the target's defence." },
  },
  stinger: {
    label: "Stinger", glyph: "T", hp: 24, atk: 10, def: 2, mov: 6, range: [1, 1], spd: 9,
    cloth: "#6e2430", trim: "#ffd9a8", weapon: "barbed knives",
    ability: { name: "Venom", cooldown: 3, text: "Poison a foe: 4 damage at the start of its next 2 turns." },
  },
  hexer: {
    label: "Hexer", glyph: "H", hp: 23, atk: 12, def: 1, mov: 4, range: [1, 2], spd: 6,
    cloth: "#3d2b5c", trim: "#c9a8ff", weapon: "hex brand",
    ability: { name: "Wither", cooldown: 3, text: "Curse a foe in range: -3 attack for 2 rounds." },
  },
  slinger: {
    label: "Slinger", glyph: "G", hp: 24, atk: 9, def: 2, mov: 5, range: [2, 3], spd: 7,
    cloth: "#7a4a1e", trim: "#ffe9a8", weapon: "stone sling",
    ability: { name: "Lob", cooldown: 3, text: "Arc a stone over cover: always hits, ignores dodge." },
  },
  warden: {
    label: "Ash Warden", glyph: "W", hp: 52, atk: 14, def: 6, mov: 4, range: [1, 2], spd: 5,
    cloth: "#4a0f0f", trim: "#ff8a3d", weapon: "gatekeeper's glaive",
    ability: { name: "Gatefall", cooldown: 4, text: "Slam the ground: every adjacent foe takes heavy damage." },
  },
};

export const MAPS = [
  {
    id: "ford",
    name: "1 · Ember Ford",
    objective: "Rout the ash raiders",
    intro: "Raiders hold the far bank. Cross the bridge, use the ashwood, and rout them all.",
    winTitle: "The ford is ours",
    winText: "The banner flies over the bridge again. Beyond the river, the Ash Warden waits at his gate.",
    grid: [
      "..F...W..F..",
      ".F....W...F.",
      "....H.W.H...",
      ".R....B....R",
      "..R.T.B.T.R.",
      ".R....B....R",
      "....H.W.H...",
      ".F....W...F.",
      "..F...W..F..",
    ],
    allies: [
      { cls: "knight", name: "Bram", x: 1, y: 4 },
      { cls: "archer", name: "Wren", x: 0, y: 2 },
      { cls: "mage", name: "Sola", x: 0, y: 6 },
      { cls: "cleric", name: "Mira", x: 1, y: 5 },
      { cls: "scout", name: "Fenn", x: 2, y: 3 },
    ],
    enemies: [
      { cls: "brute", name: "Ghor", x: 8, y: 4 },
      { cls: "stinger", name: "Vex", x: 9, y: 2 },
      { cls: "hexer", name: "Morra", x: 10, y: 6 },
      { cls: "slinger", name: "Pell", x: 9, y: 6 },
      { cls: "brute", name: "Dun", x: 10, y: 3 },
      { cls: "stinger", name: "Sable", x: 8, y: 6 },
    ],
  },
  {
    id: "gate",
    name: "2 · Warden's Gate",
    objective: "Defeat the Ash Warden",
    intro: "The Warden holds the gatehouse. Break his guard and bring the gate down.",
    winTitle: "The gate has fallen",
    winText: "Ash settles over a quiet road. The Ember Banner marches home under its own colours.",
    grid: [
      "M..F....F..M",
      ".F...HH...F.",
      "...F....F...",
      ".R..MTT M..R".replace(" ", "."),
      ".RR...T...RR",
      ".R..M..M..R.",
      "...F....F...",
      ".F...HH...F.",
      "M..F....F..M",
    ],
    allies: [
      { cls: "knight", name: "Bram", x: 1, y: 4 },
      { cls: "archer", name: "Wren", x: 0, y: 2 },
      { cls: "mage", name: "Sola", x: 0, y: 6 },
      { cls: "cleric", name: "Mira", x: 1, y: 5 },
      { cls: "scout", name: "Fenn", x: 2, y: 3 },
    ],
    enemies: [
      { cls: "warden", name: "Ash Warden", x: 9, y: 4, boss: true },
      { cls: "brute", name: "Karg", x: 8, y: 3 },
      { cls: "brute", name: "Holl", x: 8, y: 5 },
      { cls: "hexer", name: "Morra", x: 10, y: 2 },
      { cls: "slinger", name: "Pell", x: 10, y: 6 },
      { cls: "stinger", name: "Vex", x: 7, y: 4 },
      { cls: "stinger", name: "Sable", x: 9, y: 1 },
    ],
  },
];

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return TERRAIN.M;
  return TERRAIN[map.grid[y][x]] || TERRAIN["."];
}
export function tileChar(map, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "M";
  return map.grid[y][x];
}
