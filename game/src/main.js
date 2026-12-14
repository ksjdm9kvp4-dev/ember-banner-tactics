// Ember Banner Tactics — game flow, input, combat resolution and HUD.
import { COLS, ROWS, TILE, CLASSES, TERRAIN, tileChar, terrainAt } from "./data.js";
import {
  newBattle, buildQueue, activeUnit, reachableTiles, pathTo, attackTiles,
  canHit, combatForecast, applyDamage, checkBattleEnd, startOfTurnEffects,
  unitAt, living, key, roll, weaponRange,
} from "./engine.js";
import { planEnemyTurn } from "./ai.js";
import { drawBoard, spawnBurst } from "./render.js";
import { sfx, setSoundEnabled, soundEnabled } from "./audio.js";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);

let state = null;
let mode = "move"; // move | act | ability | busy | over
let view = { moveTiles: null, rangeTiles: null, abilityTiles: null, aoeTiles: null, path: null, cursor: null, active: null };
let reach = null;
let preMove = null; // {x,y} for undo
let hover = null;
let bannerTimer = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(text, cls = "") {
  state.log.push({ text, cls });
  const el = $("battle-log");
  const div = document.createElement("div");
  if (cls) div.className = "log-" + cls;
  div.textContent = text;
  el.appendChild(div);
  while (el.children.length > 60) el.removeChild(el.firstChild);
  el.scrollTop = el.scrollHeight;
}

function startBattle(mapIndex) {
  state = newBattle(mapIndex);
  $("battle-log").innerHTML = "";
  $("end-overlay").classList.add("hidden");
  buildQueue(state);
  log(state.map.intro, "sys");
  log(`Round 1 — fastest unit acts first. ${activeUnit(state).name} leads off.`, "sys");
  showBanner(mapIndex === 0 ? "EMBER FORD" : "WARDEN'S GATE", 1300);
  beginTurn();
  refreshHud();
}

function showBanner(text, ms = 1100) {
  $("big-banner-text").textContent = text;
  $("big-banner").classList.remove("hidden");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => $("big-banner").classList.add("hidden"), ms);
}

function clearView() {
  view.moveTiles = null; view.rangeTiles = null;
  view.abilityTiles = null; view.aoeTiles = null; view.path = null;
}

function beginTurn() {
  clearView();
  preMove = null;
  const unit = activeUnit(state);
  view.active = unit;
  if (!unit || state.over) return;
  startOfTurnEffects(state, unit, log);
  if (checkBattleEnd(state)) return endBattle();
  if (!unit.alive) return advanceTurn();
  unit.facing = unit.side === "ally" ? 1 : -1;
  if (unit.side === "ally") {
    mode = "move";
    reach = reachableTiles(state, unit);
    view.moveTiles = reach.tiles;
    view.cursor = { x: unit.x, y: unit.y };
    setHint(`${unit.name} the ${CLASSES[unit.cls].label} acts. Blue tiles: move up to ${unit.mov}. Click ${unit.name} to stay and fight.`);
    sfx.turn();
  } else {
    mode = "busy";
    setHint(`${unit.name} the ${CLASSES[unit.cls].label} is moving…`);
    sfx.enemyTurn();
    setTimeout(() => runEnemyTurn(unit), 480);
  }
  refreshHud();
}

function advanceTurn() {
  const unit = activeUnit(state);
  if (unit) { unit.acted = true; unit.critBoost = 0; }
  if (checkBattleEnd(state)) return endBattle();
  state.turnIndex += 1;
  while (state.turnIndex < state.queue.length && !state.queue[state.turnIndex].alive) {
    state.queue[state.turnIndex].acted = true;
    state.turnIndex += 1;
  }
  if (state.turnIndex >= state.queue.length) {
    state.round += 1;
    state.stats.rounds = state.round;
    buildQueue(state);
    log(`— Round ${state.round} —`, "sys");
    showBanner("ROUND " + state.round, 900);
  }
  beginTurn();
}

function setHint(text) { $("hint-text").textContent = text; }

// ---------- ally actions ----------
async function moveActiveTo(x, y) {
  const unit = activeUnit(state);
  const path = pathTo(reach, unit, x, y);
  mode = "busy";
  clearView();
  preMove = { x: unit.x, y: unit.y };
  if (path.length) sfx.move();
  for (const step of path) {
    unit.facing = Math.sign(step.x - unit.x) || unit.facing;
    await tweenUnit(unit, step.x, step.y, 130);
    unit.x = step.x; unit.y = step.y;
  }
  enterActMode();
}

function enterActMode() {
  const unit = activeUnit(state);
  mode = "act";
  clearView();
  view.rangeTiles = attackTiles(state, unit);
  const targets = living(state, "enemy").filter((e) => canHit(state, unit, e));
  setHint(targets.length
    ? `${unit.name} can strike ${targets.map((t) => t.name).join(", ")}. Hover for the forecast, click to attack — or use an ability / Wait.`
    : `No enemy in ${unit.name}'s weapon range. Use an ability or Wait.`);
  refreshHud();
}

function undoMove() {
  const unit = activeUnit(state);
  if (!preMove || mode !== "act") return;
  unit.x = preMove.x; unit.y = preMove.y;
  unit.drawX = unit.x; unit.drawY = unit.y;
  preMove = null;
  mode = "move";
  reach = reachableTiles(state, unit);
  clearView();
  view.moveTiles = reach.tiles;
  setHint(`Move undone. Where should ${unit.name} go?`);
  sfx.select();
  refreshHud();
}

async function tweenUnit(unit, tx, ty, ms) {
  const sx = unit.drawX, sy = unit.drawY;
  const t0 = performance.now();
  return new Promise((resolve) => {
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      unit.drawX = sx + (tx - sx) * t;
      unit.drawY = sy + (ty - sy) * t;
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

async function lunge(unit, target) {
  unit.lungeDx = Math.sign(target.x - unit.x);
  unit.lungeDy = Math.sign(target.y - unit.y) * 0.6;
  unit.facing = Math.sign(target.x - unit.x) || unit.facing;
  const t0 = performance.now();
  return new Promise((resolve) => {
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 300);
      unit.lunge = Math.sin(t * Math.PI);
      if (t < 1) requestAnimationFrame(step);
      else { unit.lunge = 0; resolve(); }
    };
    requestAnimationFrame(step);
  });
}

// One strike, with hit/crit rolls, floaters, particles and log.
async function strike(attacker, defender, opts = {}) {
  const f = combatForecast(state, attacker, defender, opts);
  const ranged = CLASSES[attacker.cls].range[1] >= 2 && Math.abs(attacker.x - defender.x) + Math.abs(attacker.y - defender.y) > 1;
  if (ranged && attacker.cls === "archer") sfx.bow();
  else if (attacker.cls === "mage" || attacker.cls === "hexer") sfx.magic();
  else sfx.swing();
  await lunge(attacker, defender);
  const hitRoll = roll() * 100;
  if (hitRoll > f.hit) {
    sfx.miss();
    state.floaters.push({ x: defender.x, y: defender.y, text: "MISS", color: "#cfd8e3", t: 0, big: true });
    log(`${attacker.name} attacks ${defender.name} — missed! (${f.terrainName} cover, ${f.hit}% to hit)`,
      attacker.side === "ally" ? "ally" : "enemy");
    await sleep(420);
    return { hit: false, died: false, forecast: f };
  }
  const crit = roll() * 100 < f.crit;
  const damage = crit ? Math.round(f.damage * 1.6) : f.damage;
  const died = applyDamage(state, defender, damage, attacker);
  state.shake = crit ? 2.4 : 1.2;
  if (crit) sfx.crit(); else sfx.hit();
  spawnBurst(state, defender.x, defender.y, crit ? "#ffd23d" : "#ff8a5c", crit ? 26 : 15, crit);
  state.floaters.push({
    x: defender.x, y: defender.y,
    text: (crit ? "CRIT " : "") + "-" + damage,
    color: crit ? "#ffd23d" : defender.side === "ally" ? "#ff9a8a" : "#ffe9a8",
    t: 0, big: crit,
  });
  log(`${attacker.name} ${opts.verb || "hits"} ${defender.name} for ${damage}${crit ? " — critical!" : ""}` +
      `${f.flank ? " (flanking +25%)" : ""}${died ? ` ${defender.name} falls!` : ` (${defender.hp} HP left)`}`,
    attacker.side === "ally" ? "ally" : "enemy");
  if (died) { sfx.death(); spawnBurst(state, defender.x, defender.y, "#e8e2d0", 30, true); }
  refreshHud();
  await sleep(480);
  return { hit: true, died, forecast: f, damage };
}

async function resolveAttack(attacker, defender, opts = {}) {
  mode = "busy";
  clearView();
  const result = await strike(attacker, defender, opts);
  if (!state.over && defender.alive && !opts.noCounter && canHit(state, defender, attacker)) {
    await sleep(180);
    log(`${defender.name} counterattacks!`, defender.side === "ally" ? "ally" : "enemy");
    await strike(defender, attacker, { scale: 0.8, verb: "counters", noCounter: true });
  }
  if (checkBattleEnd(state)) return endBattle();
  advanceTurn();
}

// ---------- abilities ----------
function abilityTargets(unit) {
  switch (unit.cls) {
    case "archer": return attackTiles(state, unit); // range 2-3 (+hill)
    case "mage": return attackTiles(state, unit); // range 1-2
    case "cleric":
      return living(state, "ally")
        .filter((a) => Math.abs(a.x - unit.x) + Math.abs(a.y - unit.y) <= 2)
        .map((a) => ({ x: a.x, y: a.y }));
    case "scout": return [...reachableTiles(state, unit, 3).tiles.values()];
    default: return [];
  }
}

function startAbility() {
  const unit = activeUnit(state);
  if (!unit || unit.side !== "ally" || unit.cooldown > 0) return;
  if (mode === "move") { // ability from starting tile: skip movement
    preMove = null;
    enterActMode();
  }
  if (mode !== "act") return;
  const ability = CLASSES[unit.cls].ability;
  if (unit.cls === "knight") return resolveCleave(unit);
  mode = "ability";
  clearView();
  view.abilityTiles = abilityTargets(unit);
  setHint(`${ability.name}: ${ability.text} Click a gold tile (Esc to cancel).`);
  sfx.select();
  refreshHud();
}

async function resolveCleave(unit) {
  mode = "busy"; clearView();
  unit.cooldown = CLASSES.knight.ability.cooldown;
  const foes = living(state, "enemy").filter((e) => Math.abs(e.x - unit.x) + Math.abs(e.y - unit.y) === 1);
  log(`${unit.name} unleashes Cleave!`, "ally");
  sfx.swing();
  spawnBurst(state, unit.x, unit.y, "#9fd7ff", 22, true);
  for (const foe of foes) await strike(unit, foe, { scale: 0.7, verb: "cleaves", noCounter: true });
  if (!foes.length) log("…but no enemy stands adjacent.", "sys");
  if (checkBattleEnd(state)) return endBattle();
  advanceTurn();
}

async function resolveAbilityAt(unit, x, y) {
  const ability = CLASSES[unit.cls].ability;
  if (unit.cls === "scout") {
    // Shadowstep: extra move, then act with crit boost
    const reach3 = reachableTiles(state, unit, 3);
    const path = pathTo(reach3, unit, x, y);
    mode = "busy"; clearView();
    unit.cooldown = ability.cooldown;
    unit.critBoost = 30;
    log(`${unit.name} shadowsteps through the ash! (+30% crit)`, "ally");
    spawnBurst(state, unit.x, unit.y, "#b48cff", 18);
    sfx.magic();
    for (const step of path) {
      unit.facing = Math.sign(step.x - unit.x) || unit.facing;
      await tweenUnit(unit, step.x, step.y, 110);
      unit.x = step.x; unit.y = step.y;
    }
    spawnBurst(state, unit.x, unit.y, "#b48cff", 18);
    enterActMode();
    return;
  }
  mode = "busy"; clearView();
  unit.cooldown = ability.cooldown;
  if (unit.cls === "cleric") {
    const ally = unitAt(state, x, y);
    const healed = Math.min(14, ally.maxHp - ally.hp);
    ally.hp += healed;
    sfx.heal();
    spawnBurst(state, ally.x, ally.y, "#7de08a", 20);
    state.floaters.push({ x: ally.x, y: ally.y, text: "+" + healed, color: "#7de08a", t: 0, big: true });
    log(`${unit.name} mends ${ally.name} for ${healed} HP.`, "ally");
    refreshHud();
    await sleep(520);
  } else {
    // Archer Volley / Mage Ember Nova: cross-shaped area
    const tiles = [{ x, y }, { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];
    const isNova = unit.cls === "mage";
    log(`${unit.name} calls down ${ability.name}!`, "ally");
    if (isNova) sfx.blast(); else { sfx.bow(); setTimeout(() => sfx.blast(), 220); }
    state.shake = 2;
    for (const t of tiles) spawnBurst(state, t.x, t.y, isNova ? "#ff8a3d" : "#ffe9a8", 14, isNova);
    await sleep(300);
    const victims = living(state, "enemy").filter((e) => tiles.some((t) => t.x === e.x && t.y === e.y));
    for (const foe of victims) {
      await strike(unit, foe, {
        scale: isNova ? 0.95 : 0.75,
        ignoreDefence: isNova,
        verb: isNova ? "scorches" : "rains arrows on",
        noCounter: true,
      });
    }
    if (!victims.length) log("The blast finds only empty ground.", "sys");
  }
  if (checkBattleEnd(state)) return endBattle();
  advanceTurn();
}

// ---------- enemy turn ----------
async function runEnemyTurn(unit) {
  if (state.over) return;
  const plan = planEnemyTurn(state, unit);
  if (plan.to && (plan.to.x !== unit.x || plan.to.y !== unit.y)) {
    const path = pathTo(plan.reach, unit, plan.to.x, plan.to.y);
    for (const step of path) {
      unit.facing = Math.sign(step.x - unit.x) || unit.facing;
      await tweenUnit(unit, step.x, step.y, 135);
      unit.x = step.x; unit.y = step.y;
    }
    await sleep(160);
  }
  if (checkBattleEnd(state)) return endBattle();
  if (plan.type === "attack" && plan.target.alive) {
    await resolveAttack(unit, plan.target);
  } else if (plan.type === "ability") {
    await resolveEnemyAbility(unit, plan);
  } else {
    log(`${unit.name} advances, watching for an opening.`, "enemy");
    await sleep(300);
    advanceTurn();
  }
}

async function resolveEnemyAbility(unit, plan) {
  mode = "busy"; clearView();
  unit.cooldown = CLASSES[unit.cls].ability.cooldown;
  const target = plan.target;
  switch (unit.cls) {
    case "brute":
      log(`${unit.name} winds up Sunder!`, "enemy");
      await resolveAttack(unit, target, { halveDefence: true, verb: "sunders" });
      return;
    case "stinger": {
      const r = await strike(unit, target, { verb: "stings" });
      if (r.hit && target.alive) {
        target.poison = 2;
        log(`${target.name} is poisoned!`, "enemy");
        state.floaters.push({ x: target.x, y: target.y, text: "POISONED", color: "#b6e36b", t: 0 });
      }
      if (target.alive && canHit(state, target, unit)) await strike(target, unit, { scale: 0.8, verb: "counters", noCounter: true });
      break;
    }
    case "hexer":
      sfx.magic();
      spawnBurst(state, target.x, target.y, "#b48cff", 20);
      target.withered = 2;
      state.floaters.push({ x: target.x, y: target.y, text: "WITHERED -3 ATK", color: "#c9a8ff", t: 0, big: true });
      log(`${unit.name} withers ${target.name}: -3 attack for 2 rounds.`, "enemy");
      await sleep(560);
      break;
    case "slinger":
      log(`${unit.name} lobs a stone over the cover!`, "enemy");
      await resolveAttack(unit, target, { alwaysHit: true, verb: "lobs a stone at" });
      return;
    case "warden": {
      log(`The Ash Warden slams the gate — Gatefall!`, "enemy");
      sfx.blast();
      state.shake = 3;
      spawnBurst(state, unit.x, unit.y, "#ff8a3d", 34, true);
      const foes = living(state, "ally").filter((a) => Math.abs(a.x - unit.x) + Math.abs(a.y - unit.y) === 1);
      for (const foe of foes) await strike(unit, foe, { scale: 1.05, verb: "crushes", noCounter: true });
      break;
    }
    default:
      break;
  }
  if (checkBattleEnd(state)) return endBattle();
  advanceTurn();
}

// ---------- battle end ----------
function endBattle() {
  mode = "over";
  clearView();
  view.active = null;
  const won = state.won;
  if (won) sfx.victory(); else sfx.defeat();
  log(won ? "Victory! The banner stands." : "The banner has fallen…", "sys");
  $("end-kicker").textContent = won ? "BATTLE WON" : "BATTLE LOST";
  $("end-title").textContent = won ? state.map.winTitle : "The ford is lost";
  $("end-text").textContent = won
    ? state.map.winText
    : "Ash raiders hold the crossing tonight. Regroup, use the high ground and the ashwood, and try again.";
  const survivors = living(state, "ally").length;
  $("end-stats").innerHTML = [
    ["ROUNDS", state.round],
    ["ENEMIES FELLED", state.stats.kills],
    ["DAMAGE DEALT", state.stats.dealt],
    ["BANNER STANDING", survivors + " / 5"],
  ].map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`).join("");
  const isLast = state.mapIndex >= 1;
  $("end-btn").textContent = !won ? "TRY AGAIN" : isLast ? "PLAY AGAIN" : "MARCH TO THE GATE →";
  setTimeout(() => $("end-overlay").classList.remove("hidden"), 650);
  refreshHud();
}

// ---------- HUD ----------
function refreshHud() {
  if (!state) return;
  $("map-name").textContent = state.map.name;
  $("round-num").textContent = state.round;
  $("objective").textContent = state.map.objective;
  $("enemies-left").textContent = living(state, "enemy").length;
  const unit = activeUnit(state);
  view.active = state.over ? null : unit;
  renderTurnOrder(unit);
  renderActivePanel(unit);
  updateButtons(unit);
}

function renderTurnOrder(active) {
  const bar = $("turn-order");
  bar.innerHTML = "";
  state.queue.forEach((u, i) => {
    if (!u.alive) return;
    const chip = document.createElement("div");
    chip.className = "turn-chip " + u.side + (u === active && !state.over ? " active" : "") + (i < state.turnIndex ? " done" : "");
    chip.innerHTML = `<span class="dot">${CLASSES[u.cls].glyph}</span>${u.boss ? "Warden" : u.name}`;
    chip.title = `${u.name} the ${CLASSES[u.cls].label} — speed ${u.spd}, HP ${u.hp}/${u.maxHp}`;
    bar.appendChild(chip);
  });
  const banner = $("phase-banner");
  if (state.over) { banner.textContent = state.won ? "VICTORY" : "DEFEAT"; banner.className = state.won ? "" : "enemy"; }
  else if (active && active.side === "ally") { banner.textContent = "YOUR MOVE"; banner.className = ""; }
  else { banner.textContent = "ENEMY TURN"; banner.className = "enemy"; }
  banner.id = "phase-banner";
}

function unitPanelHtml(u) {
  const c = CLASSES[u.cls];
  const frac = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
  const terr = terrainAt(state.map, u.x, u.y);
  const [rMin, rMax] = weaponRange(state, u);
  return `
    <div class="unit-head">
      <span class="u-name">${u.name}</span>
      <span class="u-class">${c.label} · ${c.weapon}</span>
      <span class="u-side ${u.side}">${u.side === "ally" ? "EMBER BANNER" : "ASH RAIDERS"}</span>
    </div>
    <div class="hp-track"><div class="hp-fill ${frac <= 30 ? "low" : ""}" style="width:${frac}%"></div></div>
    <div class="hp-text">HP ${u.hp} / ${u.maxHp} · standing on ${terr.name}${u.poison ? " · POISONED" : ""}${u.withered ? " · WITHERED" : ""}</div>
    <div class="stat-grid">
      <div class="stat-cell"><span>ATTACK</span><strong>${u.atk - (u.withered ? 3 : 0)}</strong></div>
      <div class="stat-cell"><span>DEFENCE</span><strong>${u.def + terr.defence}</strong></div>
      <div class="stat-cell"><span>MOVE</span><strong>${u.mov}</strong></div>
      <div class="stat-cell"><span>RANGE</span><strong>${rMin}-${rMax}</strong></div>
      <div class="stat-cell"><span>SPEED</span><strong>${u.spd}</strong></div>
    </div>
    <p class="ability-line"><b>${c.ability.name}</b> — ${c.ability.text}
      ${u.cooldown > 0 ? `<span style="color:#ff9a8a">(ready in ${u.cooldown} turn${u.cooldown > 1 ? "s" : ""})</span>` : `<span style="color:#7de08a">(ready)</span>`}</p>`;
}

function renderActivePanel(unit) {
  $("active-title").textContent = state.over ? "BATTLE OVER" : unit && unit.side === "ally" ? "ACTIVE UNIT — YOURS" : "ACTIVE UNIT — ENEMY";
  $("active-body").innerHTML = unit ? unitPanelHtml(unit) : `<p class="muted">The field is quiet.</p>`;
}

function updateButtons(unit) {
  const mine = unit && unit.side === "ally" && !state.over;
  const ability = $("ability-btn");
  if (mine) {
    const a = CLASSES[unit.cls].ability;
    ability.textContent = unit.cooldown > 0 ? `${a.name.toUpperCase()} (${unit.cooldown})` : `★ ${a.name.toUpperCase()}`;
  } else ability.textContent = "ABILITY";
  ability.disabled = !(mine && unit.cooldown <= 0 && (mode === "move" || mode === "act"));
  $("wait-btn").disabled = !(mine && (mode === "move" || mode === "act"));
  $("undo-btn").disabled = !(mine && mode === "act" && preMove);
}

function renderPreview(attacker, defender) {
  const f = combatForecast(state, attacker, defender);
  const kill = f.damage >= defender.hp;
  $("preview-body").innerHTML = `
    <div class="preview-duel"><span style="color:#9fd7ff">${attacker.name}</span><span class="vs">strikes</span><span style="color:#ffb0a4">${defender.name}</span></div>
    <div class="preview-rows">
      <div class="row"><span>Damage${f.flank ? " (flanking +25%)" : ""}</span><b>${f.damage}${kill ? " — LETHAL" : ""}</b></div>
      <div class="row"><span>Hit chance (${f.terrainName} cover)</span><b>${f.hit}%</b></div>
      <div class="row"><span>Critical chance (×1.6)</span><b>${f.crit}%</b></div>
      ${f.counter
        ? `<div class="row bad"><span>Counterattack</span><b>${f.counter.damage} dmg · ${f.counter.hit}%</b></div>`
        : `<div class="row"><span>Counterattack</span><b>none — out of range</b></div>`}
    </div>
    <p class="preview-note">${kill ? "This blow finishes " + defender.name + "." :
      f.counter && f.counter.damage >= attacker.hp ? "Warning: the counter could fell " + attacker.name + "!" :
      defender.hp - f.damage <= 6 ? defender.name + " would be left on " + (defender.hp - f.damage) + " HP." :
      "Click " + defender.name + " to commit to the attack."}</p>`;
}

function renderTerrainPanel(x, y) {
  const ch = tileChar(state.map, x, y);
  const terr = TERRAIN[ch];
  const occ = unitAt(state, x, y);
  $("terrain-body").innerHTML = `<b>${terr.name}</b>${occ ? ` — ${occ.name} the ${CLASSES[occ.cls].label} stands here` : ""}<br>${terr.blurb}`;
  $("cursor-info").textContent = `Tile ${String.fromCharCode(65 + x)}${y + 1} · ${terr.name}`;
}

// ---------- input ----------
function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((ev.clientX - rect.left) / rect.width) * COLS);
  const y = Math.floor(((ev.clientY - rect.top) / rect.height) * ROWS);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function onHover(tile) {
  hover = tile;
  if (!tile || !state) return;
  view.cursor = tile;
  renderTerrainPanel(tile.x, tile.y);
  const unit = activeUnit(state);
  view.path = null;
  view.aoeTiles = null;
  if (!unit || unit.side !== "ally") return;
  if (mode === "move" && reach && view.moveTiles && view.moveTiles.has(key(tile.x, tile.y))) {
    view.path = pathTo(reach, unit, tile.x, tile.y);
  }
  if (mode === "act") {
    const foe = unitAt(state, tile.x, tile.y);
    if (foe && foe.side === "enemy" && canHit(state, unit, foe)) renderPreview(unit, foe);
  }
  if (mode === "ability" && (unit.cls === "archer" || unit.cls === "mage")) {
    const ok = view.abilityTiles && view.abilityTiles.some((t) => t.x === tile.x && t.y === tile.y);
    if (ok) view.aoeTiles = [{ x: tile.x, y: tile.y }, { x: tile.x + 1, y: tile.y }, { x: tile.x - 1, y: tile.y }, { x: tile.x, y: tile.y + 1 }, { x: tile.x, y: tile.y - 1 }]
      .filter((t) => t.x >= 0 && t.y >= 0 && t.x < COLS && t.y < ROWS);
  }
}

async function onClick(tile) {
  if (!tile || !state || state.over) return;
  const unit = activeUnit(state);
  if (!unit || unit.side !== "ally") return;
  view.cursor = tile;
  if (mode === "move") {
    if (tile.x === unit.x && tile.y === unit.y) { preMove = null; enterActMode(); return; }
    if (view.moveTiles && view.moveTiles.has(key(tile.x, tile.y))) await moveActiveTo(tile.x, tile.y);
    return;
  }
  if (mode === "act") {
    const foe = unitAt(state, tile.x, tile.y);
    if (foe && foe.side === "enemy" && canHit(state, unit, foe)) {
      renderPreview(unit, foe);
      await resolveAttack(unit, foe);
    }
    return;
  }
  if (mode === "ability") {
    const ok = view.abilityTiles && view.abilityTiles.some((t) => t.x === tile.x && t.y === tile.y);
    if (ok) await resolveAbilityAt(unit, tile.x, tile.y);
  }
}

canvas.addEventListener("mousemove", (ev) => onHover(tileFromEvent(ev)));
canvas.addEventListener("click", (ev) => { onClick(tileFromEvent(ev)); });

document.addEventListener("keydown", (ev) => {
  if (!state) return;
  const unit = activeUnit(state);
  const cursor = view.cursor || (unit ? { x: unit.x, y: unit.y } : { x: 0, y: 0 });
  const k = ev.key.toLowerCase();
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    ev.preventDefault();
    const nx = Math.max(0, Math.min(COLS - 1, cursor.x + moves[k][0]));
    const ny = Math.max(0, Math.min(ROWS - 1, cursor.y + moves[k][1]));
    onHover({ x: nx, y: ny });
  } else if (k === "enter") { ev.preventDefault(); onClick(view.cursor); }
  else if (k === "escape") {
    if (mode === "ability") enterActMode();
    else undoMove();
  } else if (k === " " || k === "e") { ev.preventDefault(); waitTurn(); }
  else if (k === "q") startAbility();
});

function waitTurn() {
  const unit = activeUnit(state);
  if (!unit || unit.side !== "ally" || (mode !== "move" && mode !== "act")) return;
  log(`${unit.name} holds position and waits.`, "ally");
  mode = "busy";
  clearView();
  setTimeout(advanceTurn, 220);
}

$("ability-btn").addEventListener("click", startAbility);
$("wait-btn").addEventListener("click", waitTurn);
$("undo-btn").addEventListener("click", undoMove);
$("restart-btn").addEventListener("click", () => startBattle(state.mapIndex));
$("help-btn").addEventListener("click", () => $("help-overlay").classList.remove("hidden"));
$("help-close").addEventListener("click", () => $("help-overlay").classList.add("hidden"));
$("sound-btn").addEventListener("click", () => {
  setSoundEnabled(!soundEnabled());
  $("sound-btn").textContent = soundEnabled() ? "SOUND ON" : "SOUND OFF";
});
$("end-btn").addEventListener("click", () => {
  if (!state.won) startBattle(state.mapIndex);
  else if (state.mapIndex === 0) startBattle(1);
  else startBattle(0);
});

// ---------- render loop ----------
function frame(now) {
  if (state) {
    for (const u of state.units) {
      if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.045);
    }
    state.shake = Math.max(0, state.shake - 0.09);
    for (const f of state.floaters) f.t += 0.011;
    state.floaters = state.floaters.filter((f) => f.t < 1.15);
    for (const p of state.particles) p.t += 0.02;
    state.particles = state.particles.filter((p) => p.t < 1);
    drawBoard(ctx, state, view, now);
  }
  requestAnimationFrame(frame);
}

// ---------- screenshot staging (real game states, arranged for the camera) ----------
function place(name, x, y, hp) {
  const u = state.units.find((u) => u.name === name);
  u.x = x; u.y = y; u.drawX = x; u.drawY = y;
  if (hp) u.hp = hp;
  return u;
}
function setActive(name) {
  buildQueue(state);
  const idx = state.queue.findIndex((u) => u.name === name);
  state.queue.forEach((u, i) => { u.acted = i < idx; });
  state.turnIndex = idx;
  view.active = state.queue[idx];
  return state.queue[idx];
}
function stageLog(lines) {
  $("battle-log").innerHTML = "";
  state.log = [];
  for (const [text, cls] of lines) log(text, cls);
}

function stageShot(n) {
  $("big-banner").classList.add("hidden");
  if (n === 1) {
    // Mid-battle: archer on a hill, weapon range + forecast vs the slinger.
    state.round = 3; state.stats.rounds = 3;
    place("Bram", 6, 4, 27); place("Wren", 4, 2, 24); place("Sola", 4, 6, 19);
    place("Mira", 5, 5, 26); place("Fenn", 6, 3, 21);
    place("Ghor", 7, 4, 29); place("Vex", 7, 3, 17); place("Morra", 9, 6, 23);
    place("Pell", 8, 2, 18); place("Dun", 9, 3, 36); place("Sable", 8, 5, 24);
    const wren = setActive("Wren");
    mode = "act";
    clearView();
    view.rangeTiles = attackTiles(state, wren);
    view.cursor = { x: 8, y: 2 };
    renderPreview(wren, state.units.find((u) => u.name === "Pell"));
    renderTerrainPanel(8, 2);
    setHint("Wren holds the cinder hill: +1 range. Hover Pell for the forecast, click to loose.");
    stageLog([
      ["Fenn shadowsteps through the ash! (+30% crit)", "ally"],
      ["Fenn hits Vex for 7 (17 HP left)", "ally"],
      ["Vex stings Fenn for 5 (21 HP left)", "enemy"],
      ["Bram hits Ghor for 6 (29 HP left)", "ally"],
      ["Ghor hits Bram for 7 (27 HP left)", "enemy"],
      ["Sola scorches Sable for 9 — critical!", "ally"],
    ]);
  } else if (n === 2) {
    // Mage ability targeting: Ember Nova area over three clustered raiders.
    state.round = 4; state.stats.rounds = 4;
    place("Bram", 6, 4, 22); place("Wren", 4, 2, 24); place("Sola", 5, 4, 19);
    place("Mira", 5, 6, 26); place("Fenn", 4, 5, 21);
    place("Ghor", 7, 4, 24); place("Vex", 7, 3, 17); place("Morra", 10, 6, 23);
    place("Pell", 8, 4, 14); place("Dun", 9, 4, 30); place("Sable", 7, 5, 15);
    const sola = setActive("Sola");
    mode = "ability";
    clearView();
    view.abilityTiles = abilityTargets(sola);
    view.aoeTiles = [{ x: 7, y: 4 }, { x: 8, y: 4 }, { x: 6, y: 4 }, { x: 7, y: 3 }, { x: 7, y: 5 }];
    view.cursor = { x: 7, y: 4 };
    $("preview-body").innerHTML = `
      <div class="preview-duel"><span style="color:#9fd7ff">Sola</span><span class="vs">casts</span><span style="color:#ffb35c">Ember Nova</span></div>
      <div class="preview-rows">
        <div class="row"><span>Area</span><b>cross of 5 tiles</b></div>
        <div class="row"><span>Damage (ignores defence)</span><b>12 per raider</b></div>
        <div class="row"><span>Raiders caught</span><b>Ghor · Vex · Pell · Sable</b></div>
        <div class="row bad"><span>Friendly fire</span><b>Bram is in the blast!</b></div>
      </div>
      <p class="preview-note">Abilities hit everyone in the area. Move Bram clear, or accept the burn to finish Pell and Sable.</p>`;
    renderTerrainPanel(7, 4);
    setHint("Ember Nova: gold tiles are in range, the orange cross is the blast. Click to cast, Esc to cancel.");
    stageLog([
      ["Wren hits Pell for 8 (14 HP left)", "ally"],
      ["Pell lobs a stone at Wren for 6 (18 HP left)", "enemy"],
      ["Mira mends Bram for 9 HP.", "ally"],
      ["Dun advances, watching for an opening.", "enemy"],
      ["Sola raises her cinder staff…", "ally"],
    ]);
  } else if (n === 3) {
    // Enemy turn resolving: brute strikes the knight on the bridge.
    state.round = 3; state.stats.rounds = 3;
    place("Bram", 6, 4, 18); place("Wren", 4, 2, 24); place("Sola", 4, 6, 19);
    place("Mira", 5, 5, 26); place("Fenn", 6, 3, 16);
    place("Ghor", 7, 4, 24); place("Vex", 7, 3, 17); place("Morra", 9, 6, 23);
    place("Pell", 8, 2, 18); place("Dun", 9, 3, 36); place("Sable", 8, 5, 15);
    const ghor = setActive("Ghor");
    mode = "busy";
    clearView();
    view.cursor = { x: 6, y: 4 };
    ghor.lunge = 0.85; ghor.lungeDx = -1; ghor.lungeDy = 0;
    const bram = state.units.find((u) => u.name === "Bram");
    bram.flash = 0.55;
    state.floaters.push({ x: 6, y: 4, text: "-9", color: "#ff9a8a", t: 0.22, big: true });
    state.floaters.push({ x: 7, y: 3, text: "POISONED", color: "#b6e36b", t: 0.4 });
    spawnBurst(state, 6, 4, "#ff8a5c", 18, true);
    for (const p of state.particles) p.t = 0.3;
    showBanner("ENEMY TURN", 60000);
    renderPreview(bram, ghor);
    $("preview-body").querySelector(".preview-duel").innerHTML =
      `<span style="color:#ffb0a4">Ghor</span><span class="vs">sunders</span><span style="color:#9fd7ff">Bram</span>`;
    $("preview-body").querySelector(".preview-note").textContent =
      "Sunder ignores half of Bram's defence. The bridge holds — barely.";
    renderTerrainPanel(6, 4);
    setHint("Ghor the Ash Brute is acting. Bram holds the bridge so the banner can cross.");
    stageLog([
      ["Fenn hits Vex for 7 (17 HP left)", "ally"],
      ["Vex stings Fenn for 5 — Fenn is poisoned!", "enemy"],
      ["Wren hits Pell for 6 (18 HP left)", "ally"],
      ["Ghor winds up Sunder!", "enemy"],
      ["Ghor sunders Bram for 9 (18 HP left)", "enemy"],
    ]);
  } else if (n === 4) {
    // Victory on the second map, Warden defeated.
    startBattleSilent(1);
    state.round = 7; state.stats = { dealt: 148, taken: 61, kills: 7, rounds: 7 };
    place("Bram", 8, 4, 19); place("Wren", 6, 2, 17); place("Sola", 6, 6, 12);
    place("Mira", 7, 5, 21); place("Fenn", 9, 3, 14);
    for (const e of living(state, "enemy")) { e.alive = false; e.hp = 0; }
    state.over = true; state.won = true;
    mode = "over";
    clearView();
    view.cursor = { x: 9, y: 4 };
    $("end-kicker").textContent = "BATTLE WON";
    $("end-title").textContent = state.map.winTitle;
    $("end-text").textContent = state.map.winText;
    $("end-stats").innerHTML = [
      ["ROUNDS", 7], ["ENEMIES FELLED", 7], ["DAMAGE DEALT", 148], ["BANNER STANDING", "5 / 5"],
    ].map(([k, v]) => `<div class="stat-cell"><span>${k}</span><strong>${v}</strong></div>`).join("");
    $("end-btn").textContent = "PLAY AGAIN";
    $("end-overlay").classList.remove("hidden");
    setHint("The Warden has fallen. The Ember Banner holds the gate.");
    stageLog([
      ["— Round 7 —", "sys"],
      ["Sola scorches the Ash Warden for 12 — critical!", "ally"],
      ["Fenn hits the Ash Warden for 8 (6 HP left)", "ally"],
      ["Bram hits the Ash Warden for 7. Ash Warden falls!", "ally"],
      ["Victory! The banner stands.", "sys"],
    ]);
  }
  refreshHud();
}

function startBattleSilent(mapIndex) {
  state = newBattle(mapIndex);
  $("battle-log").innerHTML = "";
  buildQueue(state);
}

// ---------- boot ----------
startBattle(0);
requestAnimationFrame(frame);
const shotParam = new URLSearchParams(location.search).get("shot");
if (shotParam) {
  setSoundEnabled(false);
  setTimeout(() => stageShot(Number(shotParam)), 60);
}
window.__emberBanner = { get state() { return state; }, startBattle, stageShot };
