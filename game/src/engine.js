// Ember Banner Tactics — battle state, movement, ranges and combat maths.
import { COLS, ROWS, CLASSES, MAPS, terrainAt } from "./data.js";

let nextId = 1;
export function makeUnit(spec, side) {
  const c = CLASSES[spec.cls];
  // The banner is outnumbered on both maps; its heroes are veterans.
  const veteran = side === "ally" ? { hp: 4, atk: 1 } : { hp: 0, atk: 0 };
  return {
    id: nextId++, cls: spec.cls, name: spec.name, side,
    x: spec.x, y: spec.y, hp: c.hp + veteran.hp, maxHp: c.hp + veteran.hp,
    atk: c.atk + veteran.atk, def: c.def, mov: c.mov, spd: c.spd,
    facing: side === "ally" ? 1 : -1,
    cooldown: 0, poison: 0, withered: 0, critBoost: 0,
    boss: !!spec.boss, acted: false, alive: true,
    drawX: spec.x, drawY: spec.y, flash: 0, lunge: 0, lungeDx: 0, lungeDy: 0,
  };
}

export function newBattle(mapIndex) {
  const map = MAPS[mapIndex];
  const units = [
    ...map.allies.map((s) => makeUnit(s, "ally")),
    ...map.enemies.map((s) => makeUnit(s, "enemy")),
  ];
  return {
    mapIndex, map, units, round: 1, queue: [], turnIndex: 0,
    phase: "ally", over: false, won: false,
    stats: { dealt: 0, taken: 0, kills: 0, rounds: 1 },
    log: [], floaters: [], particles: [], shake: 0,
  };
}

export const key = (x, y) => x + "," + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}
export function living(state, side) {
  return state.units.filter((u) => u.alive && u.side === side);
}

// Turn order: fastest first, allies win ties. Rebuilt each round.
export function buildQueue(state) {
  state.queue = state.units
    .filter((u) => u.alive)
    .slice()
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === "ally" ? -1 : 1));
  state.turnIndex = 0;
  for (const u of state.units) u.acted = false;
}
export function activeUnit(state) {
  return state.queue[state.turnIndex] || null;
}

// Dijkstra over terrain costs; enemy-occupied tiles block, ally tiles pass through.
export function reachableTiles(state, unit, budget = unit.mov) {
  const start = key(unit.x, unit.y);
  const cost = new Map([[start, 0]]);
  const prev = new Map();
  const frontier = [{ x: unit.x, y: unit.y, c: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.c - b.c);
    const cur = frontier.shift();
    if (cur.c > cost.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const terr = terrainAt(state.map, nx, ny);
      if (terr.blocked) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const nc = cur.c + terr.moveCost;
      if (nc > budget) continue;
      const k = key(nx, ny);
      if (cost.has(k) && cost.get(k) <= nc) continue;
      cost.set(k, nc);
      prev.set(k, key(cur.x, cur.y));
      frontier.push({ x: nx, y: ny, c: nc });
    }
  }
  const tiles = new Map();
  for (const [k, c] of cost) {
    const [x, y] = k.split(",").map(Number);
    const occ = unitAt(state, x, y);
    if (occ && occ !== unit) continue; // cannot stop on another unit
    tiles.set(k, { x, y, cost: c });
  }
  return { tiles, prev };
}

export function pathTo(reach, unit, x, y) {
  const path = [];
  let k = key(x, y);
  const start = key(unit.x, unit.y);
  while (k && k !== start) {
    const [px, py] = k.split(",").map(Number);
    path.unshift({ x: px, y: py });
    k = reach.prev.get(k);
  }
  return path;
}

// Weapon range from a tile, hill bonus for ranged classes included.
export function weaponRange(state, unit, x = unit.x, y = unit.y) {
  const c = CLASSES[unit.cls];
  let [min, max] = c.range;
  const onHill = state.map.grid[y][x] === "H";
  if (onHill && max >= 2) max += 1;
  return [min, max];
}
export function attackTiles(state, unit, x = unit.x, y = unit.y) {
  const [min, max] = weaponRange(state, unit, x, y);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++)
    for (let tx = 0; tx < COLS; tx++) {
      const d = Math.abs(tx - x) + Math.abs(ty - y);
      if (d >= min && d <= max) tiles.push({ x: tx, y: ty });
    }
  return tiles;
}
export function canHit(state, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const [min, max] = weaponRange(state, attacker, fromX, fromY);
  const d = Math.abs(defender.x - fromX) + Math.abs(defender.y - fromY);
  return d >= min && d <= max;
}

// Flanking: striking from behind the defender's facing deals +25%.
export function flankBonus(attacker, defender) {
  const dx = Math.sign(attacker.x - defender.x);
  if (dx !== 0 && dx === -defender.facing) return 1.25;
  return 1;
}

export function combatForecast(state, attacker, defender, opts = {}) {
  const terr = terrainAt(state.map, defender.x, defender.y);
  const atkTerr = terrainAt(state.map, attacker.x, attacker.y);
  const hillBonus = state.map.grid[attacker.y][attacker.x] === "H" && CLASSES[attacker.cls].range[1] >= 2 ? 1 : 0;
  const wither = attacker.withered > 0 ? 3 : 0;
  const rawAtk = Math.max(1, attacker.atk - wither + hillBonus);
  const defUsed = opts.ignoreDefence ? 0 : Math.max(0, defender.def + terr.defence - (opts.halveDefence ? Math.ceil((defender.def + terr.defence) / 2) : 0));
  const flank = flankBonus(attacker, defender);
  const scale = opts.scale || 1;
  const damage = Math.max(1, Math.round((rawAtk - defUsed) * flank * scale));
  const hit = opts.alwaysHit ? 100 : Math.max(35, Math.min(100, 92 - terr.dodge - (defender.spd - attacker.spd) * 2));
  const crit = Math.min(60, 8 + Math.max(0, attacker.spd - defender.spd) * 3 + (attacker.critBoost || 0));
  let counter = null;
  if (!opts.noCounter && defender.alive && canHit(state, defender, attacker)) {
    const cTerr = atkTerr;
    const cRaw = Math.max(1, defender.atk - (defender.withered > 0 ? 3 : 0));
    counter = {
      damage: Math.max(1, Math.round((cRaw - Math.max(0, attacker.def + cTerr.defence)) * 0.8)),
      hit: Math.max(35, Math.min(100, 90 - cTerr.dodge)),
    };
  }
  return { damage, hit, crit, flank: flank > 1, counter, terrainName: terr.name };
}

// Deterministic-ish rng hook so screenshots and tests can seed outcomes.
export const rng = { fn: Math.random };
export function roll() { return rng.fn(); }

export function applyDamage(state, target, amount, source) {
  target.hp = Math.max(0, target.hp - amount);
  target.flash = 1;
  if (source && source.side === "ally") state.stats.dealt += amount;
  if (target.side === "ally") state.stats.taken += amount;
  if (target.hp <= 0 && target.alive) {
    target.alive = false;
    if (target.side === "enemy") state.stats.kills += 1;
    return true;
  }
  return false;
}

export function checkBattleEnd(state) {
  const allies = living(state, "ally").length;
  const enemies = living(state, "enemy").length;
  const boss = state.units.find((u) => u.boss);
  if (enemies === 0 || (boss && !boss.alive)) { state.over = true; state.won = true; }
  else if (allies === 0) { state.over = true; state.won = false; }
  return state.over;
}

export function startOfTurnEffects(state, unit, log) {
  const terr = terrainAt(state.map, unit.x, unit.y);
  if (terr.heal && unit.hp < unit.maxHp) {
    const healed = Math.min(terr.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    log(`${unit.name} rests on the fort and recovers ${healed} HP.`, "sys");
    state.floaters.push({ x: unit.x, y: unit.y, text: "+" + healed, color: "#7de08a", t: 0 });
  }
  if (unit.poison > 0) {
    unit.poison -= 1;
    const died = applyDamage(state, unit, 4, null);
    log(`${unit.name} suffers 4 poison damage${died ? " and falls!" : "."}`, unit.side === "ally" ? "enemy" : "ally");
    state.floaters.push({ x: unit.x, y: unit.y, text: "-4 poison", color: "#b6e36b", t: 0 });
  }
  if (unit.cooldown > 0) unit.cooldown -= 1;
  if (unit.withered > 0) unit.withered -= 1;
}
