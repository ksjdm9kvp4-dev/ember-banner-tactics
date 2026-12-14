// Ember Banner Tactics — canvas rendering: terrain, units, overlays, effects.
import { COLS, ROWS, TILE, CLASSES, tileChar } from "./data.js";
import { key } from "./engine.js";

const TILE_COLORS = {
  ".": ["#7d9b4e", "#74924a"],
  R: ["#b59a68", "#ab905e"],
  F: ["#4d7038", "#456636"],
  H: ["#9a8a5c", "#908052"],
  T: ["#8d8578", "#837b6e"],
  B: ["#9b8d77", "#91836c"],
  W: ["#3d6e8f", "#376684"],
  M: ["#5a5348", "#524c42"],
};

function seeded(x, y, salt) {
  let n = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  n = (n ^ (n >> 13)) * 1274126177 >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export function drawBoard(ctx, state, view, time) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, time);
  drawOverlays(ctx, state, view, time);
  drawPathPreview(ctx, view);
  const sorted = state.units.filter((u) => u.alive).slice().sort((a, b) => a.drawY - b.drawY);
  for (const u of sorted) drawUnit(ctx, state, u, view, time);
  drawCursor(ctx, view, time);
  drawParticles(ctx, state);
  drawFloaters(ctx, state);
  if (state.shake > 0.2) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.16, state.shake * 0.05);
    ctx.fillStyle = "#ff5a2a";
    ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
    ctx.restore();
  }
  const grad = ctx.createRadialGradient(432, 324, 330, 432, 324, 640);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(10,5,2,0.34)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
}

function drawTile(ctx, state, x, y, time) {
  const ch = tileChar(state.map, x, y);
  const px = x * TILE, py = y * TILE;
  const [a, b] = TILE_COLORS[ch] || TILE_COLORS["."];
  ctx.fillStyle = (x + y) % 2 ? a : b;
  ctx.fillRect(px, py, TILE, TILE);
  // speckles for texture
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + seeded(x, y, i) * (TILE - 12);
    const sy = py + 6 + seeded(y, x, i + 9) * (TILE - 12);
    ctx.fillStyle = ch === "W" ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.10)";
    ctx.fillRect(sx, sy, 3, 2);
  }
  if (ch === ".") drawGrass(ctx, px, py, x, y);
  if (ch === "R") drawRoad(ctx, px, py, x, y);
  if (ch === "F") drawForest(ctx, px, py, x, y);
  if (ch === "H") drawHill(ctx, px, py, x, y);
  if (ch === "W") drawWater(ctx, px, py, x, y, time);
  if (ch === "B") drawBridge(ctx, px, py);
  if (ch === "T") drawFort(ctx, px, py);
  if (ch === "M") drawCrag(ctx, px, py, x, y);
  ctx.strokeStyle = "rgba(30,20,10,0.30)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawGrass(ctx, px, py, x, y) {
  ctx.strokeStyle = "rgba(46,74,26,0.75)";
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const gx = px + 10 + seeded(x, y, i + 20) * 50;
    const gy = py + 14 + seeded(y, x, i + 30) * 46;
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
    ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4, gy - 7);
    ctx.stroke();
  }
  if (seeded(x, y, 77) > 0.72) {
    ctx.fillStyle = "#ffd9e8";
    ctx.beginPath(); ctx.arc(px + 18 + seeded(x, y, 78) * 36, py + 16 + seeded(x, y, 79) * 38, 2.4, 0, 7); ctx.fill();
  }
}

function drawRoad(ctx, px, py, x, y) {
  ctx.fillStyle = "rgba(90,70,40,0.35)";
  for (let i = 0; i < 3; i++)
    ctx.beginPath(), ctx.ellipse(px + 14 + seeded(x, y, i + 40) * 44, py + 14 + seeded(y, x, i + 50) * 44, 7, 4, 0.4, 0, 7), ctx.fill();
  ctx.strokeStyle = "rgba(80,60,32,0.5)";
  ctx.setLineDash([7, 7]);
  ctx.beginPath(); ctx.moveTo(px, py + TILE / 2); ctx.lineTo(px + TILE, py + TILE / 2); ctx.stroke();
  ctx.setLineDash([]);
}

function pine(ctx, cx, cy, s, dark) {
  ctx.fillStyle = "#5a3d20";
  ctx.fillRect(cx - 2.2 * s, cy + 8 * s, 4.4 * s, 8 * s);
  for (let i = 0; i < 3; i++) {
    const w = (17 - i * 4) * s, top = cy - (20 - i * 9) * s, bot = cy + (10 - i * 9) * s;
    ctx.fillStyle = dark ? ["#274d2a", "#2f5c31", "#38703b"][i] : ["#2f5c31", "#38703b", "#42824a"][i];
    ctx.beginPath();
    ctx.moveTo(cx, top); ctx.lineTo(cx + w, bot); ctx.lineTo(cx - w, bot);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = "rgba(255,170,90,0.5)";
  ctx.beginPath(); ctx.arc(cx, cy - 20 * s, 2 * s, 0, 7); ctx.fill();
}

function drawForest(ctx, px, py, x, y) {
  pine(ctx, px + 20, py + 34, 0.92, true);
  pine(ctx, px + 50, py + 28, 0.78, false);
  pine(ctx, px + 36, py + 52, 1.0, false);
  pine(ctx, px + 58, py + 54, 0.66, true);
}

function drawHill(ctx, px, py, x, y) {
  ctx.fillStyle = "rgba(120,100,58,0.85)";
  ctx.beginPath(); ctx.ellipse(px + 36, py + 46, 30, 17, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = "rgba(150,128,76,0.9)";
  ctx.beginPath(); ctx.ellipse(px + 36, py + 42, 21, 12, 0, Math.PI, 0); ctx.fill();
  ctx.strokeStyle = "rgba(84,66,34,0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + 22, py + 34); ctx.lineTo(px + 32, py + 26); ctx.lineTo(px + 40, py + 32); ctx.stroke();
  ctx.fillStyle = "#6e6250";
  ctx.beginPath(); ctx.arc(px + 16 + seeded(x, y, 5) * 8, py + 54, 4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 52, py + 56, 3, 0, 7); ctx.fill();
}

function drawWater(ctx, px, py, x, y, time) {
  const off = Math.sin(time / 700 + x * 1.3 + y) * 3;
  ctx.strokeStyle = "rgba(190,225,245,0.55)";
  ctx.lineWidth = 2;
  for (let r = 0; r < 3; r++) {
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const wx = px + 6 + i * 15 + off, wy = py + 16 + r * 20 + Math.sin(i * 1.7 + time / 500) * 2;
      i === 0 ? ctx.moveTo(wx, wy) : ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,150,70,0.20)";
  ctx.beginPath(); ctx.ellipse(px + 36, py + 36, 20, 6, 0, 0, 7); ctx.fill();
}

function drawBridge(ctx, px, py) {
  ctx.fillStyle = "#7d6a4f";
  ctx.fillRect(px, py + 8, TILE, TILE - 16);
  ctx.fillStyle = "#8f7c5c";
  for (let i = 0; i < 5; i++) ctx.fillRect(px + 3 + i * 14, py + 11, 11, TILE - 22);
  ctx.strokeStyle = "#5d4c34"; ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 9, TILE - 2, TILE - 18);
  ctx.fillStyle = "#5d4c34";
  ctx.fillRect(px, py + 5, TILE, 5); ctx.fillRect(px, py + TILE - 10, TILE, 5);
}

function drawFort(ctx, px, py) {
  ctx.fillStyle = "#7c7466";
  ctx.fillRect(px + 7, py + 12, TILE - 14, TILE - 20);
  ctx.fillStyle = "#948b7a";
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 15, py + 6, 10, 10);
  ctx.strokeStyle = "#57503f"; ctx.lineWidth = 2;
  ctx.strokeRect(px + 7, py + 12, TILE - 14, TILE - 20);
  ctx.beginPath(); ctx.moveTo(px + 7, py + 34); ctx.lineTo(px + TILE - 7, py + 34); ctx.stroke();
  // banner pole
  ctx.strokeStyle = "#4a3820"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(px + 36, py + 52); ctx.lineTo(px + 36, py + 14); ctx.stroke();
  ctx.fillStyle = "#c33d1e";
  ctx.beginPath();
  ctx.moveTo(px + 36, py + 14); ctx.lineTo(px + 56, py + 19); ctx.lineTo(px + 36, py + 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffc857";
  ctx.save(); ctx.translate(px + 43, py + 19.5); ctx.rotate(Math.PI / 4); ctx.fillRect(-2.6, -2.6, 5.2, 5.2); ctx.restore();
}

function drawCrag(ctx, px, py, x, y) {
  const peaks = [[36, 8, 30], [18, 22, 22], [54, 24, 20]];
  for (const [cx, top, w] of peaks) {
    ctx.fillStyle = "#6b6357";
    ctx.beginPath();
    ctx.moveTo(px + cx, py + top); ctx.lineTo(px + cx + w / 2, py + 64); ctx.lineTo(px + cx - w / 2, py + 64);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#7e7668";
    ctx.beginPath();
    ctx.moveTo(px + cx, py + top); ctx.lineTo(px + cx + w / 2, py + 64); ctx.lineTo(px + cx, py + 64);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,240,220,0.85)";
    ctx.beginPath();
    ctx.moveTo(px + cx, py + top); ctx.lineTo(px + cx + 6, py + top + 12); ctx.lineTo(px + cx - 6, py + top + 12);
    ctx.closePath(); ctx.fill();
  }
}

function drawOverlays(ctx, state, view, time) {
  const pulse = 0.5 + Math.sin(time / 260) * 0.14;
  if (view.moveTiles) {
    for (const t of view.moveTiles.values()) {
      ctx.fillStyle = `rgba(64,150,255,${pulse * 0.55})`;
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "rgba(150,210,255,0.9)";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(t.x * TILE + 2.5, t.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (view.rangeTiles) {
    for (const t of view.rangeTiles) {
      const hasEnemy = state.units.some((u) => u.alive && u.side === "enemy" && u.x === t.x && u.y === t.y);
      ctx.fillStyle = hasEnemy ? `rgba(255,70,50,${pulse * 0.72})` : "rgba(255,80,60,0.34)";
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "rgba(255,110,90,0.55)";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(t.x * TILE + 2.5, t.y * TILE + 2.5, TILE - 5, TILE - 5);
      if (hasEnemy) {
        ctx.strokeStyle = "#ff6a55"; ctx.lineWidth = 2.4;
        ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
      }
    }
  }
  if (view.abilityTiles) {
    for (const t of view.abilityTiles) {
      ctx.fillStyle = `rgba(255,200,87,${pulse * 0.5})`;
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "#ffc857"; ctx.lineWidth = 2;
      ctx.strokeRect(t.x * TILE + 2.5, t.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }
  if (view.aoeTiles) {
    for (const t of view.aoeTiles) {
      ctx.fillStyle = "rgba(255,140,40,0.55)";
      ctx.fillRect(t.x * TILE + 1, t.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = "#ffd9a8"; ctx.lineWidth = 2.6;
      ctx.strokeRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
}

function drawPathPreview(ctx, view) {
  if (!view.path || !view.path.length || !view.active) return;
  const pts = [{ x: view.active.x, y: view.active.y }, ...view.path];
  ctx.strokeStyle = "rgba(255,240,190,0.95)";
  ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.setLineDash([1, 10]);
  ctx.beginPath();
  pts.forEach((p, i) => {
    const cx = p.x * TILE + TILE / 2, cy = p.y * TILE + TILE / 2;
    i === 0 ? ctx.moveTo(cx, cy) : ctx.lineTo(cx, cy);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  const end = pts[pts.length - 1];
  ctx.fillStyle = "#fff3cf";
  ctx.beginPath(); ctx.arc(end.x * TILE + 36, end.y * TILE + 36, 6, 0, 7); ctx.fill();
}

function drawCursor(ctx, view, time) {
  if (!view.cursor) return;
  const { x, y } = view.cursor;
  const px = x * TILE, py = y * TILE;
  const s = 15 + Math.sin(time / 200) * 1.5;
  ctx.strokeStyle = "#ffe9a8";
  ctx.lineWidth = 3.4; ctx.lineCap = "round";
  const corner = (cx, cy, dx, dy) => {
    ctx.beginPath();
    ctx.moveTo(cx + dx * s, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * s);
    ctx.stroke();
  };
  corner(px + 3, py + 3, 1, 1);
  corner(px + TILE - 3, py + 3, -1, 1);
  corner(px + 3, py + TILE - 3, 1, -1);
  corner(px + TILE - 3, py + TILE - 3, -1, -1);
}

// ---- units: distinct silhouettes per class, drawn with shapes ----
export function drawUnit(ctx, state, u, view, time) {
  const c = CLASSES[u.cls];
  const bob = view.active === u ? Math.sin(time / 240) * 2.2 : Math.sin(time / 600 + u.id) * 0.8;
  const cx = u.drawX * TILE + TILE / 2 + u.lungeDx * u.lunge * 20;
  const cy = u.drawY * TILE + TILE / 2 + 8 + bob + u.lungeDy * u.lunge * 20;
  const scale = u.boss ? 1.34 : 1;
  const dimmed = u.acted && view.active !== u && !state.over;

  // team ring + shadow
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 24 * scale, 21 * scale, 7 * scale, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === "ally" ? "#57b7ff" : "#ff5a4e";
  ctx.lineWidth = view.active === u ? 4 : 2.6;
  ctx.beginPath(); ctx.ellipse(cx, cy + 24 * scale, 22 * scale, 8 * scale, 0, 0, 7); ctx.stroke();
  if (view.active === u) {
    ctx.strokeStyle = `rgba(255,200,87,${0.65 + Math.sin(time / 180) * 0.3})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 24 * scale, 27 * scale, 10.5 * scale, 0, 0, 7); ctx.stroke();
    // bouncing arrow over active unit
    const ay = cy - 52 * scale + Math.sin(time / 190) * 3.5;
    ctx.fillStyle = "#ffc857";
    ctx.beginPath();
    ctx.moveTo(cx - 9, ay); ctx.lineTo(cx + 9, ay); ctx.lineTo(cx, ay + 12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#7a4d08"; ctx.lineWidth = 1.6; ctx.stroke();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(u.facing * scale, scale);
  if (dimmed) ctx.globalAlpha = 0.55;
  drawBody(ctx, u, c);
  if (u.flash > 0.05) {
    ctx.globalAlpha = Math.min(0.75, u.flash);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.ellipse(0, -4, 19, 27, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  drawHealthBar(ctx, u, cx, cy, scale);
  // name tag
  ctx.font = "bold 11px Verdana, sans-serif";
  ctx.textAlign = "center";
  const label = u.boss ? "ASH WARDEN" : u.name;
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = u.side === "ally" ? "rgba(10,42,66,0.88)" : "rgba(66,16,10,0.88)";
  roundRect(ctx, cx - w / 2, cy + 31 * scale, w, 15, 7);
  ctx.fill();
  ctx.fillStyle = "#fff6e0";
  ctx.fillText(label, cx, cy + 31 * scale + 11.5);
  if (u.poison > 0) badge(ctx, cx + 24, cy - 30, "#8fce4a", "☠");
  if (u.withered > 0) badge(ctx, cx - 24, cy - 30, "#b48cff", "▼");
}

function badge(ctx, x, y, color, glyph) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
  ctx.fillStyle = "#14100a";
  ctx.font = "bold 10px Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(glyph, x, y + 3.5);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawHealthBar(ctx, u, cx, cy, scale) {
  const w = 46 * scale, x = cx - w / 2, y = cy - 44 * scale;
  ctx.fillStyle = "rgba(10,8,5,0.85)";
  roundRect(ctx, x - 1.5, y - 1.5, w + 3, 10, 5); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? "#58c96b" : frac > 0.25 ? "#ffb03d" : "#ff5a4e";
  if (frac > 0) { roundRect(ctx, x, y, Math.max(5, w * frac), 7, 3.5); ctx.fill(); }
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 9.5px Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`${u.hp}/${u.maxHp}`, cx, y + 6.2);
}

function drawBody(ctx, u, c) {
  const skin = u.side === "enemy" ? "#c98a6b" : "#e8b98d";
  // legs / robe base
  ctx.fillStyle = shade(c.cloth, -34);
  ctx.beginPath();
  ctx.moveTo(-13, 24); ctx.lineTo(-9, 2); ctx.lineTo(9, 2); ctx.lineTo(13, 24);
  ctx.closePath(); ctx.fill();
  // torso
  ctx.fillStyle = c.cloth;
  roundRect(ctx, -12, -16, 24, 22, 7); ctx.fill();
  ctx.fillStyle = c.trim;
  ctx.fillRect(-12, -3, 24, 3.4); // belt / sash
  ctx.beginPath(); ctx.arc(0, -10, 4.2, 0, 7); ctx.fill(); // emblem
  // head
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, -25, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = "#241a12";
  ctx.beginPath(); ctx.arc(3.4, -25.5, 1.5, 0, 7); ctx.fill(); // eye
  drawClassGear(ctx, u, c, skin);
}

function drawClassGear(ctx, u, c, skin) {
  ctx.lineCap = "round";
  switch (u.cls) {
    case "knight": {
      // plumed helm
      ctx.fillStyle = "#b9c6d4";
      ctx.beginPath(); ctx.arc(0, -27, 10.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-10.5, -28, 21, 4);
      ctx.fillStyle = "#c33d1e";
      ctx.beginPath(); ctx.ellipse(-3, -40, 10, 4.4, -0.35, 0, 7); ctx.fill();
      // shield
      ctx.fillStyle = "#2f6fb4";
      ctx.beginPath();
      ctx.moveTo(-21, -14); ctx.lineTo(-9, -14); ctx.lineTo(-9, 4); ctx.lineTo(-15, 13); ctx.lineTo(-21, 4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#ffc857"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#ffc857";
      ctx.save(); ctx.translate(-15, -3); ctx.rotate(Math.PI / 4); ctx.fillRect(-3.4, -3.4, 6.8, 6.8); ctx.restore();
      // sword
      ctx.strokeStyle = "#e8eef4"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(13, -4); ctx.lineTo(27, -22); ctx.stroke();
      ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(10, -1); ctx.lineTo(15, -7); ctx.stroke();
      break;
    }
    case "archer": {
      ctx.fillStyle = "#2e6b3a"; // hood
      ctx.beginPath(); ctx.arc(-1, -27, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(8, -18); ctx.lineTo(-10, -18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#8a5a2b"; // quiver
      ctx.save(); ctx.translate(-13, -8); ctx.rotate(0.4); ctx.fillRect(-3.4, -12, 6.8, 20); ctx.restore();
      ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-18, -22); ctx.lineTo(-15, -14); ctx.moveTo(-14, -23); ctx.lineTo(-12, -15); ctx.stroke();
      // bow
      ctx.strokeStyle = "#6e4520"; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.arc(16, -8, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 1.4;
      const bx = 16 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -8 - by); ctx.lineTo(13, -8); ctx.lineTo(bx, -8 + by); ctx.stroke();
      ctx.strokeStyle = "#d9c9a8"; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(13, -8); ctx.lineTo(34, -8); ctx.stroke();
      break;
    }
    case "mage": {
      ctx.fillStyle = "#5c2d80"; // pointed hat
      ctx.beginPath();
      ctx.moveTo(-13, -30); ctx.lineTo(13, -30); ctx.lineTo(4, -56); ctx.lineTo(-3, -44);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#ffb35c";
      ctx.beginPath(); ctx.arc(4, -56, 3.4, 0, 7); ctx.fill();
      ctx.fillRect(-13, -33, 26, 4.4);
      // staff with ember orb
      ctx.strokeStyle = "#5a3d20"; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(19, -30); ctx.stroke();
      const glow = ctx.createRadialGradient(19, -36, 1, 19, -36, 13);
      glow.addColorStop(0, "rgba(255,220,150,1)");
      glow.addColorStop(0.45, "rgba(255,140,50,0.9)");
      glow.addColorStop(1, "rgba(255,90,30,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(19, -36, 13, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff0c0";
      ctx.beginPath(); ctx.arc(19, -36, 4.6, 0, 7); ctx.fill();
      break;
    }
    case "cleric": {
      ctx.fillStyle = "#f4ecd8"; // circlet + veil
      ctx.beginPath(); ctx.arc(0, -28, 10.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-11, -28, 4.6, 17); ctx.fillRect(6.4, -28, 4.6, 17);
      ctx.strokeStyle = "#c9a227"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -29, 10.5, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      // sun mace
      ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(13, 6); ctx.lineTo(21, -16); ctx.stroke();
      ctx.fillStyle = "#ffc857";
      ctx.beginPath(); ctx.arc(22, -21, 7.5, 0, 7); ctx.fill();
      ctx.strokeStyle = "#c98a1d"; ctx.lineWidth = 2.4;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(22 + Math.cos(a) * 8, -21 + Math.sin(a) * 8);
        ctx.lineTo(22 + Math.cos(a) * 12, -21 + Math.sin(a) * 12);
        ctx.stroke();
      }
      // holy symbol on chest
      ctx.strokeStyle = "#c9a227"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(0, -5); ctx.moveTo(-4, -11.5); ctx.lineTo(4, -11.5); ctx.stroke();
      break;
    }
    case "scout": {
      ctx.fillStyle = "#5f3d1c"; // hood + mask
      ctx.beginPath(); ctx.arc(-1, -27, 11, Math.PI * 0.9, Math.PI * 2.1); ctx.lineTo(9, -16); ctx.lineTo(-11, -16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#3d2812";
      ctx.fillRect(-6, -22, 14, 6);
      ctx.fillStyle = "#ffd9a8";
      ctx.beginPath(); ctx.arc(3.4, -25.5, 1.6, 0, 7); ctx.fill();
      // twin daggers
      ctx.strokeStyle = "#e8eef4"; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(12, -2); ctx.lineTo(25, -13); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-23, -9); ctx.stroke();
      ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(9, 1); ctx.lineTo(13, -3); ctx.moveTo(-9, 3); ctx.lineTo(-13, -1); ctx.stroke();
      break;
    }
    case "brute": {
      ctx.fillStyle = "#3a3a3a"; // horned helm
      ctx.beginPath(); ctx.arc(0, -27, 11, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = "#d9c9a8"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-10, -32); ctx.quadraticCurveTo(-20, -38, -19, -46); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, -32); ctx.quadraticCurveTo(20, -38, 19, -46); ctx.stroke();
      ctx.fillStyle = "#5c4632"; // fur mantle
      ctx.beginPath(); ctx.ellipse(0, -15, 16, 7, 0, 0, 7); ctx.fill();
      // slag maul
      ctx.strokeStyle = "#5a3d20"; ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.moveTo(13, 8); ctx.lineTo(24, -18); ctx.stroke();
      ctx.fillStyle = "#4a4a52";
      ctx.save(); ctx.translate(26, -24); ctx.rotate(0.5); ctx.fillRect(-8, -9, 16, 18); ctx.restore();
      ctx.fillStyle = "#ff8a3d";
      ctx.beginPath(); ctx.arc(26, -24, 3.4, 0, 7); ctx.fill();
      break;
    }
    case "stinger": {
      ctx.fillStyle = "#47161f"; // spiked hood
      ctx.beginPath();
      ctx.moveTo(-11, -18); ctx.lineTo(-9, -36); ctx.lineTo(-3, -29); ctx.lineTo(1, -40);
      ctx.lineTo(5, -29); ctx.lineTo(11, -34); ctx.lineTo(10, -18);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#d9e6ee"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(12, -4); ctx.lineTo(26, -16); ctx.stroke(); // barbed knife
      ctx.beginPath(); ctx.moveTo(20, -11); ctx.lineTo(23, -6); ctx.stroke();
      ctx.fillStyle = "#8fce4a";
      ctx.beginPath(); ctx.arc(26, -16, 2.6, 0, 7); ctx.fill(); // venom drop
      break;
    }
    case "hexer": {
      ctx.fillStyle = "#2c1e47"; // tall crooked hat
      ctx.beginPath();
      ctx.moveTo(-12, -30); ctx.lineTo(12, -30); ctx.lineTo(6, -52); ctx.lineTo(14, -58); ctx.lineTo(2, -44); ctx.lineTo(-4, -44);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#4a3570"; ctx.lineWidth = 3.6; // hex brand staff
      ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(18, -28); ctx.stroke();
      ctx.strokeStyle = "#c9a8ff"; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(18, -35, 7, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(18, -35, 3, 0, 7); ctx.stroke();
      break;
    }
    case "slinger": {
      ctx.fillStyle = "#6e4520"; // cap
      ctx.beginPath(); ctx.arc(0, -28, 10.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(2, -30, 13, 3.6);
      ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 2.4; // sling whirl
      ctx.beginPath(); ctx.arc(20, -26, 10, -0.6, 2.4); ctx.stroke();
      ctx.fillStyle = "#9b8d77";
      ctx.beginPath(); ctx.arc(29, -19, 4.4, 0, 7); ctx.fill();
      ctx.fillStyle = "#5f3d1c"; // stone pouch
      ctx.beginPath(); ctx.ellipse(-13, 2, 6, 8, 0.3, 0, 7); ctx.fill();
      break;
    }
    case "warden": {
      ctx.fillStyle = "#2b2b31"; // great horned helm
      ctx.beginPath(); ctx.arc(0, -27, 11.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(-11.5, -28, 23, 7);
      ctx.strokeStyle = "#ff8a3d"; ctx.lineWidth = 2.2; // glowing visor slit
      ctx.beginPath(); ctx.moveTo(-7, -24.5); ctx.lineTo(8, -24.5); ctx.stroke();
      ctx.strokeStyle = "#d9c9a8"; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-11, -33); ctx.quadraticCurveTo(-23, -40, -21, -52); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(11, -33); ctx.quadraticCurveTo(23, -40, 21, -52); ctx.stroke();
      ctx.fillStyle = "#3d3d46"; // pauldrons
      ctx.beginPath(); ctx.arc(-14, -14, 8, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(14, -14, 8, 0, 7); ctx.fill();
      ctx.fillStyle = "#ff8a3d";
      ctx.beginPath(); ctx.arc(-14, -16, 2.6, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(14, -16, 2.6, 0, 7); ctx.fill();
      // glaive
      ctx.strokeStyle = "#4a3820"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(17, 24); ctx.lineTo(23, -34); ctx.stroke();
      ctx.fillStyle = "#d9e6ee";
      ctx.beginPath();
      ctx.moveTo(23, -34); ctx.quadraticCurveTo(34, -44, 31, -58); ctx.quadraticCurveTo(24, -48, 21, -38);
      ctx.closePath(); ctx.fill();
      break;
    }
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * TILE + 36 + p.vx * p.t * 46, p.y * TILE + 36 + p.vy * p.t * 46 - p.t * 26, p.r * (1 - p.t * 0.5), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.textAlign = "center";
  for (const f of state.floaters) {
    const alpha = Math.max(0, 1 - f.t * f.t);
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${f.big ? 30 : 21}px Georgia, serif`;
    const x = f.x * TILE + 36, y = f.y * TILE + 8 - f.t * 44;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = "rgba(20,10,4,0.9)";
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
}

export function spawnBurst(state, x, y, color, count = 16, big = false) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const sp = 0.5 + Math.random() * (big ? 1.5 : 1);
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7,
      r: 2.5 + Math.random() * (big ? 5 : 3.4), color, t: 0,
    });
  }
}
