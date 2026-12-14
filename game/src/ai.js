// Ember Banner Tactics — enemy decision making: pick a tile, a target, an ability.
import { CLASSES, terrainAt } from "./data.js";
import { reachableTiles, canHit, combatForecast, living, dist } from "./engine.js";

// Score every reachable tile: prefer tiles that can attack, deal expected
// damage, threaten a kill, and sit on defensive terrain; avoid standing
// where several allies can gang up next round.
export function planEnemyTurn(state, unit) {
  const foes = living(state, "ally");
  if (!foes.length) return { type: "wait" };
  const reach = reachableTiles(state, unit);
  let best = null;

  for (const tile of reach.tiles.values()) {
    const terr = terrainAt(state.map, tile.x, tile.y);
    const ghost = { ...unit, x: tile.x, y: tile.y };
    let tileScore = terr.defence * 1.6 + terr.dodge * 0.05 + (terr.heal ? 2 : 0);
    // closing distance matters when nobody is in range yet
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - tile.x) + Math.abs(f.y - tile.y)));
    tileScore -= nearest * 0.55;
    // exposure: allies who could reach this tile next round
    let exposure = 0;
    for (const foe of foes) {
      const d = Math.abs(foe.x - tile.x) + Math.abs(foe.y - tile.y);
      if (d <= foe.mov + CLASSES[foe.cls].range[1]) exposure += 1;
    }
    tileScore -= Math.max(0, exposure - 1) * 1.1;

    let bestTarget = null;
    for (const foe of foes) {
      if (!canHit(state, ghost, foe, tile.x, tile.y)) continue;
      const f = combatForecast(state, ghost, foe);
      let s = (f.damage * f.hit) / 100;
      if (f.damage >= foe.hp) s += 14; // secure the kill
      s += (1 - foe.hp / foe.maxHp) * 4; // focus the wounded
      if (foe.cls === "cleric" || foe.cls === "mage") s += 1.6; // hunt soft targets
      if (f.counter) s -= (f.counter.damage * f.counter.hit) / 160;
      if (!bestTarget || s > bestTarget.score) bestTarget = { foe, score: s, forecast: f };
    }
    const total = tileScore + (bestTarget ? 10 + bestTarget.score : 0);
    if (!best || total > best.total) best = { tile, target: bestTarget, total };
  }

  const abilityReady = unit.cooldown <= 0;
  const plan = { type: "move", to: best.tile, reach };
  if (best.target) {
    plan.type = "attack";
    plan.target = best.target.foe;
    if (abilityReady && wantsAbility(state, unit, best)) {
      plan.type = "ability";
      plan.abilityTarget = abilityAim(state, unit, best);
    }
  } else if (abilityReady && unit.cls === "hexer") {
    // wither the strongest foe in range even without a normal attack line
    const inRange = foes.filter((f) => canHit(state, { ...unit, x: best.tile.x, y: best.tile.y }, f, best.tile.x, best.tile.y));
    if (inRange.length) {
      plan.type = "ability";
      plan.target = inRange.sort((a, b) => b.atk - a.atk)[0];
      plan.abilityTarget = { x: plan.target.x, y: plan.target.y };
    }
  }
  return plan;
}

function wantsAbility(state, unit, best) {
  const foes = living(state, "ally");
  const from = best.tile;
  switch (unit.cls) {
    case "brute":
    case "warden": {
      const adjacent = foes.filter((f) => Math.abs(f.x - from.x) + Math.abs(f.y - from.y) === 1);
      return unit.cls === "warden" ? adjacent.length >= 2 : best.target.foe.def >= 4;
    }
    case "stinger":
      return best.target.foe.poison <= 0 && best.target.foe.hp > 10;
    case "hexer":
      return best.target.foe.withered <= 0 && best.target.foe.atk >= 10;
    case "slinger": {
      const terr = terrainAt(state.map, best.target.foe.x, best.target.foe.y);
      return terr.dodge >= 15; // lob over forest cover
    }
    default:
      return false;
  }
}

function abilityAim(state, unit, best) {
  if (unit.cls === "warden" || unit.cls === "brute") return { x: best.tile.x, y: best.tile.y };
  return { x: best.target.foe.x, y: best.target.foe.y };
}

// Friendly hint used by the preview: which ally the active enemy threatens most.
export function mostThreatenedAlly(state, enemy) {
  let best = null;
  for (const foe of living(state, "ally")) {
    const d = dist(enemy, foe);
    if (!best || d < best.d) best = { foe, d };
  }
  return best ? best.foe : null;
}
