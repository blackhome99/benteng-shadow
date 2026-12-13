// Benteng Shadow — canvas art: sunset terrain, class-distinct unit figures,
// portraits, highlights and battle effects. Everything is drawn in code.

import { BOARD_W, BOARD_H, CLASSES, glyphAt } from './data.js';

export const TILE = 68;
export const ORIGIN_X = 34;
export const ORIGIN_Y = 42;

export const tileCenter = (x, y) => ({
  px: ORIGIN_X + x * TILE + TILE / 2,
  py: ORIGIN_Y + y * TILE + TILE / 2,
});

export function pixelToTile(px, py) {
  const x = Math.floor((px - ORIGIN_X) / TILE);
  const y = Math.floor((py - ORIGIN_Y) / TILE);
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return { x, y };
}

// Stable per-tile variation so the meadow never looks stamped out.
function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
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

function drawSky(ctx, w, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, ORIGIN_Y + 30);
  sky.addColorStop(0, '#5e3a6e');
  sky.addColorStop(0.55, '#c65d4e');
  sky.addColorStop(1, '#ffb347');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, ORIGIN_Y + 26);
  // Low sun with a warm halo, sinking behind the western ridge.
  const sunX = w - 150, sunY = 40;
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 74);
  halo.addColorStop(0, 'rgba(255,240,190,0.95)');
  halo.addColorStop(0.35, 'rgba(255,190,90,0.55)');
  halo.addColorStop(1, 'rgba(255,160,80,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 80, sunY - 80, 160, 160);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, 19, 0, Math.PI * 2); ctx.fill();
  // Drifting dusk clouds.
  ctx.fillStyle = 'rgba(255,205,170,0.75)';
  for (let i = 0; i < 5; i++) {
    const cx = ((hash(i, 7) * w + time * (4 + i)) % (w + 160)) - 80;
    const cy = 12 + hash(i, 11) * 26;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 26, cy + 3, 30, 6.5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 28, cy + 4, 26, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mountain silhouettes along the horizon.
  ctx.fillStyle = '#4a2c50';
  ctx.beginPath();
  ctx.moveTo(0, ORIGIN_Y + 8);
  const peaks = [26, 8, 30, 14, 36, 10, 28, 16, 34, 12, 30, 18];
  peaks.forEach((p, i) => ctx.lineTo((w / peaks.length) * (i + 0.5), ORIGIN_Y + 8 - p));
  ctx.lineTo(w, ORIGIN_Y + 8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,190,130,0.5)';
  ctx.fillRect(0, ORIGIN_Y + 6, w, 2);
  // Birds heading home.
  ctx.strokeStyle = 'rgba(43,24,54,0.85)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 4; i++) {
    const bx = 90 + i * 46 + Math.sin(time * 0.7 + i) * 6;
    const by = 16 + (i % 2) * 9 + Math.cos(time * 2 + i * 1.7) * 2;
    const flap = Math.sin(time * 7 + i * 2) * 3;
    ctx.beginPath();
    ctx.moveTo(bx - 7, by + flap); ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 3, bx + 7, by + flap);
    ctx.stroke();
  }
}

function drawGrassTile(ctx, px, py, x, y) {
  // Deep olive-gold meadow under a low sun: each tile grades from warm light
  // in the north-east corner down to violet shade in the south-west, so the
  // whole board sits in one sunset instead of a flat checkerboard.
  const even = (x + y) % 2 === 0;
  const drift = hash(x, y, 3) * 16 - 8;
  const grad = ctx.createLinearGradient(px + TILE, py, px, py + TILE);
  if (even) {
    grad.addColorStop(0, `rgb(${122 + drift},${136 + drift},${62})`);
    grad.addColorStop(0.55, `rgb(${98 + drift},${120 + drift},${56})`);
    grad.addColorStop(1, `rgb(${68 + drift},${94 + drift},${58})`);
  } else {
    grad.addColorStop(0, `rgb(${110 + drift},${128 + drift},${58})`);
    grad.addColorStop(0.55, `rgb(${88 + drift},${112 + drift},${54})`);
    grad.addColorStop(1, `rgb(${60 + drift},${86 + drift},${56})`);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  // Worn earth patches and dry-gold drifts break up the surface.
  for (let i = 0; i < 3; i++) {
    const ex = px + 10 + hash(x, y, 90 + i) * (TILE - 20);
    const ey = py + 10 + hash(x, y, 93 + i) * (TILE - 20);
    ctx.fillStyle = i === 0 ? 'rgba(146,110,62,0.34)' : 'rgba(196,164,84,0.26)';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 9 + hash(x, y, 96 + i) * 13, 4.5 + hash(x, y, 99 + i) * 5,
      hash(x, y, 102 + i) * 0.9 - 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  // Pebbles and soil speckle.
  for (let i = 0; i < 7; i++) {
    const sx = px + 5 + hash(x, y, 105 + i) * (TILE - 10);
    const sy = py + 6 + hash(x, y, 112 + i) * (TILE - 12);
    ctx.fillStyle = hash(x, y, 119 + i) > 0.5 ? 'rgba(60,52,58,0.35)' : 'rgba(230,204,150,0.4)';
    ctx.beginPath(); ctx.arc(sx, sy, 1.1 + hash(x, y, 126 + i) * 1.3, 0, Math.PI * 2); ctx.fill();
  }
  // Raking light: bright north-east lip, violet shade pooling south-west.
  ctx.fillStyle = 'rgba(255,214,140,0.28)';
  ctx.fillRect(px, py, TILE, 3);
  ctx.fillRect(px + TILE - 3, py, 3, TILE);
  ctx.fillStyle = 'rgba(52,36,66,0.34)';
  ctx.fillRect(px, py + TILE - 6, TILE, 6);
  ctx.fillRect(px, py, 3, TILE);
  // Grass tufts: dark blades with sun-caught tips.
  for (let i = 0; i < 6; i++) {
    const gx = px + 7 + hash(x, y, 10 + i) * (TILE - 14);
    const gy = py + 13 + hash(x, y, 20 + i) * (TILE - 21);
    ctx.strokeStyle = 'rgba(44,66,40,0.9)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 7);
    ctx.moveTo(gx + 3.4, gy); ctx.lineTo(gx + 5.4, gy - 8);
    ctx.moveTo(gx + 1.6, gy); ctx.lineTo(gx + 1.2, gy - 9);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232,196,110,0.75)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(gx + 4.4, gy - 5.6); ctx.lineTo(gx + 5.4, gy - 8);
    ctx.stroke();
  }
  if (hash(x, y, 31) > 0.7) {
    ctx.fillStyle = hash(x, y, 32) > 0.5 ? '#ffb7d5' : '#ffe9a3';
    for (let i = 0; i < 3; i++) {
      const fx = px + 10 + hash(x, y, 33 + i) * (TILE - 20);
      const fy = py + 14 + hash(x, y, 36 + i) * (TILE - 26);
      ctx.beginPath(); ctx.arc(fx, fy, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(fx - 0.7, fy - 0.7, 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hash(x, y, 32) > 0.5 ? '#ffb7d5' : '#ffe9a3';
    }
  }
}

function drawWater(ctx, px, py, x, y, time) {
  // Deep indigo-teal river carrying a molten sunset reflection down its
  // eastern side, so it reads as dusk water rather than a blue stripe.
  const grad = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
  grad.addColorStop(0, '#1d4e6e');
  grad.addColorStop(0.5, '#1a5f7a');
  grad.addColorStop(1, '#123a5c');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, TILE, TILE);
  const sheen = ctx.createLinearGradient(px + TILE * 0.35, py, px + TILE, py);
  sheen.addColorStop(0, 'rgba(255,170,80,0)');
  sheen.addColorStop(1, 'rgba(255,170,80,0.34)');
  ctx.fillStyle = sheen;
  ctx.fillRect(px, py, TILE, TILE);
  // Dark current lanes.
  ctx.fillStyle = 'rgba(10,32,54,0.4)';
  for (let i = 0; i < 2; i++) {
    const lx = px + 12 + hash(x, y, 44 + i) * (TILE - 28);
    ctx.beginPath();
    ctx.ellipse(lx, py + TILE / 2, 5.5, TILE / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(190,230,240,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const wy = py + 14 + i * 20 + Math.sin(time * 2 + x + i * 2) * 2;
    const wx = px + 8 + ((hash(x, y, 40 + i) * 22 + time * 9) % 30);
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 8, wy - 4, wx + 16, wy);
    ctx.quadraticCurveTo(wx + 24, wy + 4, wx + 32, wy);
    ctx.stroke();
  }
  // Golden glints where the low sun strikes the current.
  for (let i = 0; i < 5; i++) {
    const sx = px + TILE * 0.4 + hash(x, y, 50 + i) * (TILE * 0.52);
    const sy = py + 7 + hash(x, y, 53 + i) * (TILE - 14);
    if (Math.sin(time * 3 + i * 2.4 + x + y) > 0.1) {
      ctx.fillStyle = 'rgba(255,205,110,0.9)';
      ctx.fillRect(sx, sy, 6 + hash(x, y, 56 + i) * 6, 2);
    }
  }
  // Muddy banks with foam flecks.
  ctx.fillStyle = 'rgba(122,92,58,0.95)';
  ctx.fillRect(px, py, 4, TILE);
  ctx.fillRect(px + TILE - 4, py, 4, TILE);
  ctx.fillStyle = 'rgba(240,230,200,0.75)';
  for (let i = 0; i < 4; i++) {
    const fy = py + 8 + hash(x, y, 58 + i) * (TILE - 16);
    ctx.fillRect(px + 4, fy, 3, 1.8);
    ctx.fillRect(px + TILE - 7, fy + 5, 3, 1.8);
  }
}

function drawTree(ctx, cx, cy, s, tone) {
  // Long violet shadow raking away from the low eastern sun.
  ctx.fillStyle = 'rgba(46,34,62,0.42)';
  ctx.beginPath();
  ctx.ellipse(cx - 13 * s, cy + 6 * s, 24 * s, 6.5 * s, -0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5e3f28';
  ctx.beginPath();
  ctx.moveTo(cx - 3 * s, cy + 5 * s);
  ctx.lineTo(cx - 1.6 * s, cy - 12 * s);
  ctx.lineTo(cx + 2.2 * s, cy - 12 * s);
  ctx.lineTo(cx + 3.4 * s, cy + 5 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#4e3420';
  ctx.lineWidth = 2.2 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy - 8 * s); ctx.lineTo(cx - 8 * s, cy - 17 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 1 * s, cy - 10 * s); ctx.lineTo(cx + 9 * s, cy - 19 * s); ctx.stroke();
  // Canopy blobs vary per tree (tone seeds the jitter) and grade from a
  // sunlit amber-green rim to deep violet-green shade.
  const jitter = (n) => (hash(Math.round(cx), Math.round(cy), tone * 17 + n) - 0.5) * 7;
  const layers = [
    [jitter(1), -32 + jitter(2), 17], [-12 + jitter(3), -20 + jitter(4), 13],
    [12 + jitter(5), -20 + jitter(6), 13.5], [jitter(7), -16 + jitter(8), 15],
    [-6 + jitter(9), -27 + jitter(10), 11],
  ];
  for (const [ox, oy, r] of layers) {
    const g = ctx.createRadialGradient(
      cx + (ox + 6) * s, cy + (oy - 7) * s, 2, cx + ox * s, cy + oy * s, r * s);
    g.addColorStop(0, tone === 0 ? '#c2a95e' : '#b5b45e');
    g.addColorStop(0.35, tone === 0 ? '#6d8a4a' : '#7d9450');
    g.addColorStop(0.75, '#3d6440');
    g.addColorStop(1, '#274434');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2); ctx.fill();
  }
  // Amber rim light on the sun side and a few lit leaf flecks.
  ctx.strokeStyle = 'rgba(255,186,96,0.85)';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath(); ctx.arc(cx + 2 * s, cy - 29 * s, 16 * s, -1.15, 0.35); ctx.stroke();
  ctx.fillStyle = 'rgba(255,214,140,0.8)';
  for (let i = 0; i < 4; i++) {
    const lx = cx + (4 + hash(Math.round(cx), i, tone + 30) * 13) * s;
    const ly = cy + (-36 + hash(Math.round(cy), i, tone + 40) * 15) * s;
    ctx.beginPath(); ctx.arc(lx, ly, 1.7 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHouse(ctx, cx, cy, s, roof) {
  ctx.fillStyle = 'rgba(46,34,62,0.45)';
  ctx.beginPath(); ctx.ellipse(cx - 12 * s, cy + 17 * s, 30 * s, 7 * s, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8d3ac';
  ctx.fillRect(cx - 18 * s, cy - 8 * s, 36 * s, 24 * s);
  ctx.fillStyle = '#d9c49a';
  ctx.fillRect(cx - 18 * s, cy + 10 * s, 36 * s, 6 * s);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(cx - 23 * s, cy - 7 * s);
  ctx.lineTo(cx, cy - 27 * s);
  ctx.lineTo(cx + 23 * s, cy - 7 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,220,170,0.5)';
  ctx.beginPath();
  ctx.moveTo(cx - 23 * s, cy - 7 * s); ctx.lineTo(cx, cy - 27 * s); ctx.lineTo(cx, cy - 7 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a4a2b';
  ctx.fillRect(cx - 5 * s, cy + 1 * s, 10 * s, 15 * s);
  ctx.fillStyle = '#ffd97a';
  ctx.fillRect(cx - 14 * s, cy - 2 * s, 7 * s, 8 * s);
  ctx.fillRect(cx + 8 * s, cy - 2 * s, 7 * s, 8 * s);
  ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 1.4 * s;
  ctx.strokeRect(cx - 14 * s, cy - 2 * s, 7 * s, 8 * s);
  ctx.strokeRect(cx + 8 * s, cy - 2 * s, 7 * s, 8 * s);
}

function drawFortTile(ctx, px, py, x, y, time) {
  const stone = ctx.createLinearGradient(px + TILE, py, px, py + TILE);
  stone.addColorStop(0, '#c8ab7c');
  stone.addColorStop(1, '#96754f');
  ctx.fillStyle = stone;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = 'rgba(80,58,44,0.55)';
  for (let i = 0; i < 4; i++) ctx.fillRect(px, py + 12 + i * 16, TILE, 2);
  for (let i = 0; i < 3; i++) ctx.fillRect(px + 14 + i * 22, py, 2, TILE);
  ctx.fillStyle = 'rgba(255,240,200,0.35)';
  ctx.fillRect(px, py, TILE, 4);
  // Crenellated wall chunk along the north edge of every fort tile.
  ctx.fillStyle = '#e8d8b0';
  ctx.fillRect(px + 2, py + 2, TILE - 4, 12);
  ctx.fillStyle = '#c9b489';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 17, py + 2, 8, 6);
  ctx.fillStyle = '#a68d5f';
  ctx.fillRect(px + 2, py + 13, TILE - 4, 3);
  if (hash(x, y, 61) > 0.45) {
    // Banner pole with a waving dusk pennant.
    const fx = px + TILE - 13, fy = py + 16;
    ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(fx, fy + 26); ctx.lineTo(fx, fy - 14); ctx.stroke();
    const wave = Math.sin(time * 5 + x) * 2.5;
    ctx.fillStyle = '#e2603f';
    ctx.beginPath();
    ctx.moveTo(fx, fy - 14);
    ctx.quadraticCurveTo(fx - 11, fy - 12 + wave, fx - 19, fy - 8 + wave);
    ctx.quadraticCurveTo(fx - 10, fy - 5 + wave, fx, fy - 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(fx - 6, fy - 8.5 + wave * 0.6, 2.4, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTerrain(ctx, map, time) {
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      const px = ORIGIN_X + x * TILE, py = ORIGIN_Y + y * TILE;
      const glyph = glyphAt(map, x, y);
      if (glyph === '~') { drawWater(ctx, px, py, x, y, time); continue; }
      if (glyph === 'B') { drawFortTile(ctx, px, py, x, y, time); continue; }
      drawGrassTile(ctx, px, py, x, y);
      if (glyph === 'R') {
        // Dusty stone road: warm packed earth, wheel ruts, setts catching
        // the last light, grass creeping in at the verges.
        const road = ctx.createLinearGradient(px, py + 13, px, py + TILE - 13);
        road.addColorStop(0, '#c39a63');
        road.addColorStop(0.5, '#b08654');
        road.addColorStop(1, '#8a6844');
        ctx.fillStyle = road;
        ctx.fillRect(px, py + 13, TILE, TILE - 26);
        ctx.fillStyle = 'rgba(90,64,40,0.55)';
        ctx.fillRect(px, py + 24, TILE, 4);
        ctx.fillRect(px, py + TILE - 28, TILE, 4);
        for (let i = 0; i < 8; i++) {
          const sx = px + 5 + hash(x, y, 70 + i) * (TILE - 12);
          const sy = py + 18 + hash(x, y, 78 + i) * (TILE - 36);
          ctx.fillStyle = hash(x, y, 86 + i) > 0.45 ? '#cdb088' : '#9a7a52';
          ctx.beginPath();
          ctx.ellipse(sx, sy, 4.5 + hash(x, y, 94 + i) * 3.5, 3 + hash(x, y, 102 + i) * 2,
            hash(x, y, 110 + i) * 0.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,226,170,0.5)';
          ctx.beginPath(); ctx.ellipse(sx - 1, sy - 1.4, 2.6, 1.2, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,235,190,0.55)';
        ctx.fillRect(px, py + 13, TILE, 2.5);
        ctx.fillStyle = 'rgba(52,36,66,0.4)';
        ctx.fillRect(px, py + TILE - 15.5, TILE, 2.5);
        ctx.strokeStyle = 'rgba(70,92,52,0.9)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) {
          const gx = px + 6 + hash(x, y, 118 + i) * (TILE - 12);
          const gy = i % 2 ? py + TILE - 12 : py + 15;
          ctx.beginPath();
          ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
          ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4.4, gy - 6.4);
          ctx.stroke();
        }
      } else if (glyph === '=') {
        drawWater(ctx, px, py, x, y, time);
        ctx.fillStyle = '#8a5a30';
        ctx.fillRect(px, py + 12, TILE, TILE - 24);
        ctx.fillStyle = '#6d4423';
        for (let i = 0; i < 6; i++) ctx.fillRect(px + 4 + i * 11, py + 12, 2.6, TILE - 24);
        ctx.fillStyle = 'rgba(255,220,170,0.35)';
        for (let i = 0; i < 6; i++) ctx.fillRect(px + 7 + i * 11, py + 14, 3.4, TILE - 28);
        ctx.fillStyle = '#a9744f';
        ctx.fillRect(px, py + 10, TILE, 6);
        ctx.fillRect(px, py + TILE - 16, TILE, 6);
        ctx.fillStyle = '#5e3a1e';
        ctx.fillRect(px, py + 15, TILE, 2);
        ctx.fillRect(px, py + TILE - 17, TILE, 2);
        ctx.fillStyle = '#6d4c2f';
        for (const bx of [px + 5, px + TILE - 9]) {
          ctx.fillRect(bx, py + 4, 5, 14);
          ctx.fillRect(bx, py + TILE - 18, 5, 14);
        }
      } else if (glyph === 'H') {
        // Layered mound, size and seat jittered per tile: violet shadow
        // slope to the west, sunlit ochre crown — high ground you can read.
        const hw = 0.88 + hash(x, y, 130) * 0.24;
        const hx = px + 34 + (hash(x, y, 131) - 0.5) * 8;
        ctx.fillStyle = 'rgba(46,34,62,0.45)';
        ctx.beginPath(); ctx.ellipse(hx - 12, py + 56, 30 * hw, 9, -0.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6e5638';
        ctx.beginPath(); ctx.ellipse(hx, py + 50, 33 * hw, 17, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8f7146';
        ctx.beginPath(); ctx.ellipse(hx + 2, py + 43, 29 * hw, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b08d58';
        ctx.beginPath(); ctx.ellipse(hx + 3, py + 36, 24 * hw, 13.5, 0, 0, Math.PI * 2); ctx.fill();
        const crown = ctx.createLinearGradient(hx - 18, py + 20, hx + 20, py + 40);
        crown.addColorStop(0, '#c8a86a');
        crown.addColorStop(1, '#e8cc8e');
        ctx.fillStyle = crown;
        ctx.beginPath(); ctx.ellipse(hx + 4, py + 30, 18 * hw, 9.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(80,58,40,0.85)';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(hx + 2, py + 43, 29 * hw, 16, 0, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(hx + 3, py + 36, 24 * hw, 13.5, 0, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,214,140,0.8)';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.ellipse(hx + 4, py + 30, 18 * hw, 9.5, 0, -1.2, 0.5); ctx.stroke();
        ctx.strokeStyle = 'rgba(84,120,64,0.9)';
        ctx.lineWidth = 1.7;
        for (let i = 0; i < 4; i++) {
          const gx = px + 20 + hash(x, y, 95 + i) * 28;
          const gy = py + 27 + hash(x, y, 99 + i) * 8;
          ctx.beginPath();
          ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
          ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 4.5, gy - 7);
          ctx.stroke();
        }
        ctx.fillStyle = '#8d8578';
        ctx.beginPath();
        ctx.moveTo(px + 46, py + 52); ctx.lineTo(px + 56, py + 38); ctx.lineTo(px + 63, py + 52);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#b8b0a0';
        ctx.beginPath();
        ctx.moveTo(px + 56, py + 38); ctx.lineTo(px + 63, py + 52); ctx.lineTo(px + 56, py + 52);
        ctx.closePath(); ctx.fill();
      } else if (glyph === '^') {
        ctx.fillStyle = '#7d7468';
        ctx.beginPath();
        ctx.moveTo(px + 8, py + 60); ctx.lineTo(px + 26, py + 18); ctx.lineTo(px + 42, py + 34);
        ctx.lineTo(px + 54, py + 14); ctx.lineTo(px + 64, py + 60);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a89c8c';
        ctx.beginPath();
        ctx.moveTo(px + 26, py + 18); ctx.lineTo(px + 42, py + 34); ctx.lineTo(px + 34, py + 60); ctx.lineTo(px + 18, py + 60);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f2e8d8';
        ctx.beginPath();
        ctx.moveTo(px + 22, py + 27); ctx.lineTo(px + 26, py + 18); ctx.lineTo(px + 31, py + 27); ctx.lineTo(px + 26, py + 31);
        ctx.closePath(); ctx.fill();
      } else if (glyph === 'V') {
        drawHouse(ctx, px + 34, py + 38, 1.05, hash(x, y, 90) > 0.5 ? '#b5563c' : '#96506e');
        drawTree(ctx, px + 11, py + 58, 0.55, 1);
      } else if (glyph === 'F') {
        // Undergrowth shadow pool, then three trees whose seats and sizes
        // are seeded per tile so no two forest tiles stamp out identically.
        ctx.fillStyle = 'rgba(40,44,44,0.4)';
        ctx.beginPath(); ctx.ellipse(px + 34, py + 54, 31, 12, 0, 0, Math.PI * 2); ctx.fill();
        const seats = [
          [18, 54, 0.86], [49, 57, 1.02], [34, 36, 0.68], [55, 34, 0.55],
        ];
        seats.forEach(([ox, oy, s], i) => {
          if (i === 3 && hash(x, y, 140) < 0.45) return;
          drawTree(ctx,
            px + ox + (hash(x, y, 141 + i) - 0.5) * 9,
            py + oy + (hash(x, y, 145 + i) - 0.5) * 6,
            s * (0.88 + hash(x, y, 149 + i) * 0.3),
            (x + y + i) % 2);
        });
        // Ferns at the tree line.
        ctx.strokeStyle = 'rgba(52,84,52,0.95)';
        ctx.lineWidth = 1.7;
        for (let i = 0; i < 4; i++) {
          const gx = px + 9 + hash(x, y, 153 + i) * (TILE - 18);
          const gy = py + TILE - 7 - hash(x, y, 157 + i) * 7;
          ctx.beginPath();
          ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx - 5, gy - 5, gx - 8, gy - 3);
          ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + 1, gy - 7, gx + 3, gy - 9);
          ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + 6, gy - 5, gx + 9, gy - 3);
          ctx.stroke();
        }
      }
    }
  }
  // Grid lines: soft violet seams so every tile stays readable under overlays.
  ctx.strokeStyle = 'rgba(43,30,52,0.34)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= BOARD_W; x++) {
    ctx.moveTo(ORIGIN_X + x * TILE, ORIGIN_Y);
    ctx.lineTo(ORIGIN_X + x * TILE, ORIGIN_Y + BOARD_H * TILE);
  }
  for (let y = 0; y <= BOARD_H; y++) {
    ctx.moveTo(ORIGIN_X, ORIGIN_Y + y * TILE);
    ctx.lineTo(ORIGIN_X + BOARD_W * TILE, ORIGIN_Y + y * TILE);
  }
  ctx.stroke();
}

function drawHighlights(ctx, view, time) {
  const paint = (tiles, fill, stroke, width = 2) => {
    if (!tiles) return;
    for (const t of tiles.values ? tiles.values() : tiles) {
      const px = ORIGIN_X + t.x * TILE, py = ORIGIN_Y + t.y * TILE;
      ctx.fillStyle = fill;
      ctx.fillRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
  };

  // Danger zone first, underneath everything — but only as a whisper:
  // a barely-there rose tint, hairline hatching spaced wide apart, and a
  // small corner tick per threatened tile. Terrain, trees and figures stay
  // dominant; the firm perimeter below is the real signal, marking exactly
  // where threatened ground ends and safe ground begins.
  if (view.dangerTiles) {
    for (const t of view.dangerTiles.values()) {
      const px = ORIGIN_X + t.x * TILE, py = ORIGIN_Y + t.y * TILE;
      ctx.fillStyle = 'rgba(214,40,48,0.045)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,64,64,0.09)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let d = -TILE; d < TILE; d += 23) {
        ctx.moveTo(px + d, py + TILE);
        ctx.lineTo(px + d + TILE, py);
      }
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,84,84,0.5)';
      ctx.beginPath();
      ctx.moveTo(px + TILE - 11, py + 3);
      ctx.lineTo(px + TILE - 3, py + 3);
      ctx.lineTo(px + TILE - 3, py + 11);
      ctx.closePath();
      ctx.fill();
    }
    // Perimeter: a firm red edge only where danger meets safe ground.
    ctx.strokeStyle = 'rgba(255,72,72,0.78)';
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    for (const t of view.dangerTiles.values()) {
      const px = ORIGIN_X + t.x * TILE, py = ORIGIN_Y + t.y * TILE;
      const has = (x, y) => view.dangerTiles.has(`${x},${y}`);
      if (!has(t.x, t.y - 1)) { ctx.moveTo(px, py + 1.3); ctx.lineTo(px + TILE, py + 1.3); }
      if (!has(t.x, t.y + 1)) { ctx.moveTo(px, py + TILE - 1.3); ctx.lineTo(px + TILE, py + TILE - 1.3); }
      if (!has(t.x - 1, t.y)) { ctx.moveTo(px + 1.3, py); ctx.lineTo(px + 1.3, py + TILE); }
      if (!has(t.x + 1, t.y)) { ctx.moveTo(px + TILE - 1.3, py); ctx.lineTo(px + TILE - 1.3, py + TILE); }
    }
    ctx.stroke();
  }

  // Reachable strike ground: faint red frame. Actual targets get the loud
  // treatment below — solid wash, corner brackets, pulsing crosshair ring.
  paint(view.attackTiles, 'rgba(255,70,60,0.10)', 'rgba(255,110,100,0.4)');
  // Move tiles: a light sky glaze, bright frame and a centre stud. The
  // wash stays translucent so grass, forest and road read through it —
  // the frame and stud carry the "you can step here" signal, not the fill.
  if (view.moveTiles) {
    paint(view.moveTiles, 'rgba(56,150,255,0.21)', 'rgba(214,240,255,0.9)', 2.1);
    ctx.fillStyle = 'rgba(240,250,255,0.8)';
    for (const t of view.moveTiles.values()) {
      const c = tileCenter(t.x, t.y);
      ctx.beginPath(); ctx.arc(c.px, c.py + 22, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  paint(view.abilityTiles, 'rgba(190,110,255,0.19)', 'rgba(238,205,255,0.92)', 2.2);
  if (view.aoeTiles) paint(view.aoeTiles, 'rgba(255,140,40,0.33)', 'rgba(255,222,110,0.95)', 2.6);

  // Targetable enemies: corner brackets + pulsing ring around the figure.
  if (view.targetTiles) {
    const pulse = 1 + Math.sin(time * 6) * 0.06;
    for (const t of view.targetTiles.values()) {
      const px = ORIGIN_X + t.x * TILE, py = ORIGIN_Y + t.y * TILE;
      ctx.fillStyle = 'rgba(255,52,52,0.17)';
      ctx.fillRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
      ctx.strokeStyle = '#ffdf6b';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      const L = 15, o = 4;
      ctx.beginPath();
      ctx.moveTo(px + o, py + o + L); ctx.lineTo(px + o, py + o); ctx.lineTo(px + o + L, py + o);
      ctx.moveTo(px + TILE - o - L, py + o); ctx.lineTo(px + TILE - o, py + o); ctx.lineTo(px + TILE - o, py + o + L);
      ctx.moveTo(px + TILE - o, py + TILE - o - L); ctx.lineTo(px + TILE - o, py + TILE - o); ctx.lineTo(px + TILE - o - L, py + TILE - o);
      ctx.moveTo(px + o + L, py + TILE - o); ctx.lineTo(px + o, py + TILE - o); ctx.lineTo(px + o, py + TILE - o - L);
      ctx.stroke();
      const c = tileCenter(t.x, t.y);
      ctx.strokeStyle = 'rgba(255,80,80,0.95)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(c.px, c.py + 24, 25 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Hovered path: a bold gold route with a dark casing, step studs, an
  // arrowhead at the destination and the movement cost in a big badge.
  if (view.path && view.path.length > 1) {
    const points = view.path.map((step) => tileCenter(step.x, step.y));
    const trace = () => {
      ctx.beginPath();
      points.forEach((c, i) => { if (i === 0) ctx.moveTo(c.px, c.py + 10); else ctx.lineTo(c.px, c.py + 10); });
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(30,20,44,0.9)';
    ctx.lineWidth = 10;
    trace(); ctx.stroke();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 5.4;
    trace(); ctx.stroke();
    ctx.fillStyle = '#fff6dd';
    for (const c of points.slice(1, -1)) {
      ctx.beginPath(); ctx.arc(c.px, c.py + 10, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    const last = view.path[view.path.length - 1];
    const prev = view.path[view.path.length - 2];
    const c = tileCenter(last.x, last.y);
    const angle = Math.atan2(last.y - prev.y, last.x - prev.x);
    ctx.save();
    ctx.translate(c.px, c.py + 10);
    ctx.rotate(angle);
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(30,20,44,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(17, 0); ctx.lineTo(-6, -11); ctx.lineTo(-1, 0); ctx.lineTo(-6, 11);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(18,38,72,0.96)';
    ctx.beginPath(); ctx.arc(c.px + 23, c.py - 21, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#bfe3ff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '900 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(last.cost), c.px + 23, c.py - 20.5);
  }

  const ring = (tile, color, width, inset) => {
    if (!tile) return;
    const px = ORIGIN_X + tile.x * TILE, py = ORIGIN_Y + tile.y * TILE;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    roundRect(ctx, px + inset, py + inset, TILE - inset * 2, TILE - inset * 2, 9);
    ctx.stroke();
  };
  if (view.cursor) ring(view.cursor, 'rgba(255,255,255,0.9)', 2.4, 4);
  if (view.selected) {
    // Selected unit: breathing gold frame plus a soft halo under the figure.
    const pulse = 3 + Math.sin(time * 5) * 1.6;
    const c = tileCenter(view.selected.x, view.selected.y);
    const halo = ctx.createRadialGradient(c.px, c.py + 16, 4, c.px, c.py + 16, 42);
    halo.addColorStop(0, 'rgba(255,220,110,0.55)');
    halo.addColorStop(1, 'rgba(255,220,110,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.ellipse(c.px, c.py + 16, 42, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowColor = 'rgba(255,205,70,0.95)';
    ctx.shadowBlur = 13;
    ring(view.selected, '#ffd23e', 4, pulse);
    ctx.shadowBlur = 0;
    ring(view.selected, 'rgba(255,246,220,0.95)', 1.6, pulse + 3.4);
  }
  if (view.target) {
    ctx.shadowColor = 'rgba(255,60,70,0.9)';
    ctx.shadowBlur = 11;
    ring(view.target, '#ff4757', 4, 3);
    ctx.shadowBlur = 0;
  }
}

// One chibi guardian/raider figure. Class silhouettes differ by headgear,
// weapon and (for riders) the horse, so classes read at contact-sheet size.
export function drawFigure(ctx, unit, cx, cy, s, time, opts = {}) {
  const cls = CLASSES[unit.cls];
  const enemy = unit.team === 'enemy';
  const bob = opts.still ? 0 : Math.sin(time * 3.2 + unit.x * 1.3 + unit.y) * 1.6 * s;
  const flip = enemy ? -1 : 1;
  ctx.save();
  ctx.translate(cx + (unit.lungeX || 0), cy + bob + (unit.lungeY || 0));
  ctx.scale(flip * s, s);
  if (unit.acted && unit.team === 'player' && !opts.portrait) ctx.globalAlpha = 0.62;

  // Long ground shadow raking west, away from the low sun.
  ctx.fillStyle = 'rgba(40,28,54,0.46)';
  ctx.beginPath();
  ctx.ellipse(-7, 25, unit.cls === 'rider' || unit.cls === 'wildRider' ? 32 : 21, 7, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(40,28,54,0.3)';
  ctx.beginPath();
  ctx.ellipse(-14, 27, unit.cls === 'rider' || unit.cls === 'wildRider' ? 24 : 15, 4.6, -0.08, 0, Math.PI * 2);
  ctx.fill();

  const skin = enemy ? '#c9a189' : '#f2c49b';
  const main = cls.color;
  const accent = cls.accent;

  if (unit.cls === 'rider' || unit.cls === 'wildRider') {
    // Horse body, neck, head, legs, tail and saddle blanket.
    ctx.fillStyle = enemy ? '#4e3a45' : '#8a5a3b';
    ctx.beginPath(); ctx.ellipse(0, 12, 24, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, 8); ctx.lineTo(27, -8); ctx.lineTo(34, -4); ctx.lineTo(24, 12);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(31, -6, 8, 5, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = enemy ? '#2b1d3a' : '#5e3a24';
    ctx.beginPath();
    ctx.moveTo(12, 4); ctx.lineTo(24, -13); ctx.lineTo(28, -9); ctx.lineTo(18, 8);
    ctx.closePath(); ctx.fill(); // mane
    ctx.beginPath();
    ctx.moveTo(-22, 6); ctx.quadraticCurveTo(-32, 14, -29, 25); ctx.lineTo(-22, 22);
    ctx.closePath(); ctx.fill(); // tail
    ctx.strokeStyle = enemy ? '#4e3a45' : '#7a4c30';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const lx of [-16, -8, 10, 18]) {
      ctx.beginPath(); ctx.moveTo(lx, 19); ctx.lineTo(lx + (lx > 0 ? 2 : -2), 29); ctx.stroke();
    }
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(-11, 2); ctx.lineTo(11, 2); ctx.lineTo(8, 16); ctx.lineTo(-8, 16);
    ctx.closePath(); ctx.fill(); // saddle blanket
    ctx.fillStyle = accent;
    ctx.fillRect(-11, 13, 22, 3);
    // Rider legs over the saddle.
    ctx.strokeStyle = '#3a3a4a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-2, -2); ctx.lineTo(3, 12); ctx.stroke();
  } else {
    // Boots and legs.
    ctx.fillStyle = enemy ? '#33263d' : '#4a3b52';
    ctx.fillRect(-9, 12, 7, 12);
    ctx.fillRect(2, 12, 7, 12);
    ctx.fillStyle = '#2e2430';
    ctx.fillRect(-11, 22, 10, 4.5);
    ctx.fillRect(1, 22, 10, 4.5);
  }

  const torsoY = unit.cls === 'rider' || unit.cls === 'wildRider' ? -14 : -4;
  // Cloak / cape behind the torso.
  ctx.fillStyle = enemy ? 'rgba(43,29,58,0.95)' : main;
  ctx.globalAlpha *= 0.92;
  ctx.beginPath();
  ctx.moveTo(-11, torsoY - 8);
  ctx.quadraticCurveTo(-19, torsoY + 12, -13, torsoY + 24);
  ctx.lineTo(2, torsoY + 20);
  ctx.lineTo(4, torsoY - 8);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = unit.acted && unit.team === 'player' && !opts.portrait ? 0.62 : 1;

  // Torso armour / robe.
  const torsoGrad = ctx.createLinearGradient(-12, torsoY - 12, 12, torsoY + 18);
  torsoGrad.addColorStop(0, accent);
  torsoGrad.addColorStop(0.28, main);
  torsoGrad.addColorStop(1, enemy ? '#241832' : '#33506e');
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(-11, torsoY - 10);
  ctx.lineTo(11, torsoY - 10);
  ctx.lineTo(9, torsoY + 16);
  ctx.lineTo(-9, torsoY + 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(-11, torsoY - 10, 22, 3.4);
  ctx.fillStyle = accent;
  ctx.fillRect(-9, torsoY + 11, 18, 3.4); // belt / sash
  ctx.beginPath(); ctx.arc(0, torsoY + 1, 3.6, 0, Math.PI * 2); ctx.fill(); // chest gem

  // Arms.
  ctx.strokeStyle = main;
  ctx.lineWidth = 6.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, torsoY - 6); ctx.lineTo(-16, torsoY + 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(10, torsoY - 6); ctx.lineTo(16, torsoY + 4); ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(-16, torsoY + 7, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(16, torsoY + 5, 3.6, 0, Math.PI * 2); ctx.fill();

  // Weapons by class — the silhouette language of the board.
  ctx.save();
  ctx.translate(16, torsoY + 5);
  if (unit.cls === 'knight' || unit.cls === 'raider') {
    ctx.rotate(-0.7);
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.moveTo(0, -3); ctx.lineTo(24, -1.4); ctx.lineTo(29, 0); ctx.lineTo(24, 1.6); ctx.lineTo(0, 3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a5a30'; ctx.fillRect(-5, -1.6, 6, 3.2);
    ctx.fillStyle = accent; ctx.fillRect(0, -5, 3, 10);
  } else if (unit.cls === 'archer' || unit.cls === 'shadowArcher') {
    ctx.strokeStyle = '#7a4c30'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(4, 0, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.3;
    const ex = 4 + Math.cos(1.25) * 17, ey = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(ex, -ey); ctx.lineTo(-4, 0); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = '#d9c49a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(17, 0); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(12, -3); ctx.lineTo(12, 3); ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'mage' || unit.cls === 'fogMage' || unit.cls === 'healer') {
    ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(-3, 16); ctx.lineTo(7, -22); ctx.stroke();
    const orb = ctx.createRadialGradient(6, -27, 1, 8, -25, 10);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.45, accent);
    orb.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(8, -25, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(8, -25, 4.6, 0, Math.PI * 2); ctx.fill();
    if (unit.cls === 'healer') {
      ctx.fillStyle = '#7ee787';
      ctx.beginPath(); ctx.ellipse(1, -19, 5, 2.6, -0.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(14, -19, 5, 2.6, 0.7, 0, Math.PI * 2); ctx.fill();
    }
  } else if (unit.cls === 'rider' || unit.cls === 'wildRider') {
    ctx.rotate(0.5);
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(24, 0); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(24, -3.4); ctx.lineTo(34, 0); ctx.lineTo(24, 3.4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(12, 8); ctx.lineTo(20, 6); ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'captain') {
    ctx.rotate(-0.55);
    ctx.strokeStyle = '#5e3a24'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(22, 0); ctx.stroke();
    ctx.fillStyle = '#cfd8e3';
    ctx.beginPath();
    ctx.moveTo(14, -13); ctx.quadraticCurveTo(30, -8, 28, 4); ctx.quadraticCurveTo(20, 1, 14, 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(17, -3, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  // Knight / captain shield on the off arm.
  if (unit.cls === 'knight' || unit.cls === 'captain') {
    ctx.save();
    ctx.translate(-17, torsoY + 6);
    const shieldGrad = ctx.createLinearGradient(0, -13, 0, 15);
    shieldGrad.addColorStop(0, '#f2e3c2');
    shieldGrad.addColorStop(0.5, main);
    shieldGrad.addColorStop(1, '#2b3a55');
    ctx.fillStyle = shieldGrad;
    ctx.beginPath();
    ctx.moveTo(-9, -12); ctx.lineTo(9, -12); ctx.lineTo(9, 4);
    ctx.quadraticCurveTo(9, 13, 0, 17);
    ctx.quadraticCurveTo(-9, 13, -9, 4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(0, -2, 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-1.4, -11, 2.8, 20);
    ctx.restore();
  }

  // Head and headgear.
  const headY = torsoY - 21;
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(0, headY, 10.5, 0, Math.PI * 2); ctx.fill();
  // Eyes look toward the foe.
  ctx.fillStyle = '#2b1d2e';
  ctx.beginPath(); ctx.arc(3.4, headY + 0.5, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(8, headY + 0.5, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,40,0.8)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(5.6, headY + 4.4, 2.6, 0.25, Math.PI - 0.6); ctx.stroke();
  ctx.fillStyle = 'rgba(255,150,130,0.55)';
  ctx.beginPath(); ctx.arc(-3.4, headY + 4.6, 2.7, 0, Math.PI * 2); ctx.fill();

  if (unit.cls === 'knight') {
    ctx.fillStyle = '#cfd8e3';
    ctx.beginPath(); ctx.arc(0, headY - 1.5, 11.4, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-11.4, headY - 3, 22.8, 3.6);
    ctx.fillStyle = '#e2603f';
    ctx.beginPath();
    ctx.moveTo(-2, headY - 12);
    ctx.quadraticCurveTo(-14, headY - 17, -17, headY - 4);
    ctx.quadraticCurveTo(-8, headY - 8, -2, headY - 7);
    ctx.closePath(); ctx.fill(); // plume
    ctx.fillStyle = accent; ctx.fillRect(-1.4, headY - 12.6, 2.8, 9);
  } else if (unit.cls === 'archer' || unit.cls === 'shadowArcher') {
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(-12, headY + 8);
    ctx.quadraticCurveTo(-13, headY - 13, 1, headY - 14);
    ctx.quadraticCurveTo(14, headY - 12, 12, headY + 7);
    ctx.quadraticCurveTo(6, headY - 3, 0, headY - 3);
    ctx.quadraticCurveTo(-7, headY - 3, -12, headY + 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = enemy ? '#241832' : '#3a2a20';
    ctx.beginPath(); ctx.ellipse(-8, headY + 10, 4, 9, 0.25, 0, Math.PI * 2); ctx.fill(); // braid
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(9, headY - 8, 2.4, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === 'mage' || unit.cls === 'fogMage') {
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(-15, headY - 5);
    ctx.quadraticCurveTo(0, headY - 11, 15, headY - 5);
    ctx.quadraticCurveTo(0, headY - 1, -15, headY - 5);
    ctx.closePath(); ctx.fill(); // brim
    ctx.beginPath();
    ctx.moveTo(-8.5, headY - 6);
    ctx.quadraticCurveTo(-5, headY - 26, 7, headY - 33);
    ctx.quadraticCurveTo(4, headY - 20, 8.5, headY - 6);
    ctx.closePath(); ctx.fill(); // bent cone
    ctx.fillStyle = accent;
    ctx.fillRect(-8.5, headY - 9.5, 17, 3.4);
    ctx.beginPath(); ctx.arc(7, headY - 33, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = enemy ? '#8d99ae' : '#6d4c8f';
    ctx.beginPath(); ctx.ellipse(-9, headY + 9, 4.2, 10, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, headY + 8, 3.6, 8, -0.2, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === 'healer') {
    ctx.fillStyle = '#7a4a35';
    ctx.beginPath(); ctx.arc(0, headY - 2, 11.6, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-10.5, headY + 9, 4.4, 12, 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10.5, headY + 9, 4.4, 12, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, headY - 3.4, 10.8, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
    ctx.fillStyle = '#7ee787';
    ctx.beginPath(); ctx.ellipse(0, headY - 13.6, 4.6, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath(); ctx.arc(-10, headY - 7, 3, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === 'rider' || unit.cls === 'wildRider') {
    ctx.fillStyle = enemy ? '#33263d' : '#5e3a24';
    ctx.beginPath(); ctx.arc(0, headY - 2.5, 11.4, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-11.4, headY - 4.4, 22.8, 3.2);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-3, headY - 13);
    ctx.quadraticCurveTo(-17, headY - 12, -20, headY + 1);
    ctx.quadraticCurveTo(-10, headY - 3, -3, headY - 6);
    ctx.closePath(); ctx.fill(); // scarf streaming
    ctx.fillStyle = '#2b1d2e';
    ctx.fillRect(1, headY - 3.4, 9.6, 3.4); // riding goggles band
    ctx.fillStyle = '#a8dadc';
    ctx.beginPath(); ctx.arc(5.6, headY - 1.7, 2.5, 0, Math.PI * 2); ctx.fill();
  } else if (unit.cls === 'captain') {
    ctx.fillStyle = '#241832';
    ctx.beginPath(); ctx.arc(0, headY - 2, 12, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-12, headY - 4, 24, 4);
    ctx.fillStyle = '#e8dcc8';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 10, headY - 8);
      ctx.quadraticCurveTo(side * 19, headY - 17, side * 17, headY - 26);
      ctx.quadraticCurveTo(side * 12, headY - 18, side * 7, headY - 13);
      ctx.closePath(); ctx.fill(); // horns
    }
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, headY - 17); ctx.lineTo(3.4, headY - 9); ctx.lineTo(-3.4, headY - 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(20,12,28,0.92)';
    ctx.fillRect(-8, headY + 4.6, 17, 6.4); // war mask
    ctx.fillStyle = accent;
    for (let i = 0; i < 4; i++) ctx.fillRect(-5.5 + i * 4.4, headY + 6, 2, 3.4);
  } else {
    // Raider hood and mask.
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(-12, headY + 9);
    ctx.quadraticCurveTo(-13, headY - 13, 0, headY - 14);
    ctx.quadraticCurveTo(13, headY - 13, 12, headY + 9);
    ctx.quadraticCurveTo(5, headY - 2, 0, headY - 2);
    ctx.quadraticCurveTo(-6, headY - 2, -12, headY + 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(24,16,34,0.95)';
    ctx.fillRect(-7.5, headY + 3.8, 16.5, 6.8);
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(3.4, headY + 0.5, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(8, headY + 0.5, 1.7, 0, Math.PI * 2); ctx.fill();
  }

  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, torsoY - 8, 21, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// Short board label: heroes keep their name; raiders show their role word
// (full names live in the side panel, forecast and log) so pills stay narrow
// enough to sit side by side without stacking.
function boardLabel(unit) {
  if (unit.team === 'player' || unit.cls === 'captain') return unit.name;
  return unit.name.split(' ')[0];
}

// Plain-language intent line: what this raider will do and to whom.
function intentText(unit, view) {
  if (unit.team !== 'enemy' || !unit.intentId || !view.intentNames) return null;
  const targetName = view.intentNames[unit.intentId];
  if (!targetName) return null;
  return unit.maxRange > 1 ? `tembak ${targetName}` : `serang ${targetName}`;
}

// Lay out every name pill, then relax overlaps apart so labels never stack:
// pills push each other sideways (or vertically when in the same column)
// while staying inside the board.
function layoutPills(ctx, units, view) {
  const pills = new Map();
  for (const unit of units) {
    const cx = ORIGIN_X + unit.drawX * TILE + TILE / 2;
    const cy = ORIGIN_Y + unit.drawY * TILE + TILE / 2 + 6;
    const intent = intentText(unit, view);
    ctx.font = '800 12px "Segoe UI", sans-serif';
    const nameW = ctx.measureText(boardLabel(unit)).width;
    ctx.font = '800 10.5px "Segoe UI", sans-serif';
    const intentW = intent ? ctx.measureText(intent).width + 17 : 0;
    const w = Math.max(nameW, intentW) + 13;
    const h = intent ? 34 : 19;
    pills.set(unit.id, {
      unit, intent, w, h,
      x: Math.max(ORIGIN_X + 2, Math.min(ORIGIN_X + BOARD_W * TILE - w - 2, cx - w / 2)),
      y: Math.max(ORIGIN_Y + 2, cy - 64 - h),
      anchorX: cx, anchorY: cy,
    });
  }
  const list = [...pills.values()];
  for (let pass = 0; pass < 80; pass++) {
    let moved = false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + 4;
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + 3;
        if (overlapX <= 0 || overlapY <= 0) continue;
        moved = true;
        if (overlapX < overlapY || Math.abs((a.x + a.w / 2) - (b.x + b.w / 2)) > 14) {
          const dir = (a.x + a.w / 2) <= (b.x + b.w / 2) ? 1 : -1;
          a.x -= dir * overlapX / 2;
          b.x += dir * overlapX / 2;
        } else {
          const dir = (a.y + a.h / 2) <= (b.y + b.h / 2) ? 1 : -1;
          a.y -= dir * overlapY / 2;
          b.y += dir * overlapY / 2;
        }
        for (const p of [a, b]) {
          p.x = Math.max(ORIGIN_X + 2, Math.min(ORIGIN_X + BOARD_W * TILE - p.w - 2, p.x));
          p.y = Math.max(ORIGIN_Y + 2, Math.min(ORIGIN_Y + BOARD_H * TILE - p.h - 2, p.y));
        }
      }
    }
    if (!moved) break;
  }
  return pills;
}

// Tiny drawn status icons — shield, crossed swords, lightning — instead of
// cryptic letters.
function drawStatusIcon(ctx, kind, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#2b1d2e';
  ctx.strokeStyle = '#2b1d2e';
  if (kind === 'shield') {
    ctx.beginPath();
    ctx.moveTo(-4.4, -5); ctx.lineTo(4.4, -5); ctx.lineTo(4.4, 0.6);
    ctx.quadraticCurveTo(4.4, 4.6, 0, 6.2);
    ctx.quadraticCurveTo(-4.4, 4.6, -4.4, 0.6);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'atk') {
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.6, 4.6); ctx.lineTo(3.4, -3.4);
    ctx.moveTo(4.6, 4.6); ctx.lineTo(-3.4, -3.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3.4, -5.4); ctx.lineTo(5.2, -2.6); ctx.lineTo(2.2, -2.2);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-3.4, -5.4); ctx.lineTo(-5.2, -2.6); ctx.lineTo(-2.2, -2.2);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(1.6, -6); ctx.lineTo(-3.8, 1); ctx.lineTo(-0.4, 1);
    ctx.lineTo(-1.8, 6); ctx.lineTo(4, -1.2); ctx.lineTo(0.6, -1.2);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// Mini weapon glyph for the intent line: sword for melee, arrow for ranged.
function drawIntentIcon(ctx, ranged, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#ffb3ab';
  ctx.fillStyle = '#ffb3ab';
  ctx.lineWidth = 1.9; ctx.lineCap = 'round';
  if (ranged) {
    ctx.beginPath(); ctx.moveTo(-6, 3.4); ctx.lineTo(4.4, -3.4); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6.4, -4.8); ctx.lineTo(1.8, -4.6); ctx.lineTo(4.6, -1.6);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, 3.4); ctx.lineTo(-6.6, 0.6); ctx.lineTo(-3.8, 1.6);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.beginPath(); ctx.moveTo(-4.4, 4.4); ctx.lineTo(3.2, -3.2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5.4, -5.4); ctx.lineTo(4.8, -1.4); ctx.lineTo(1.4, -4.4);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-5.6, 1.8); ctx.lineTo(-2.6, 5); ctx.stroke();
  }
  ctx.restore();
}

function drawUnitOverlays(ctx, unit, cx, cy, view, pill) {
  // Team ring under the figure: filled, thick, unmistakable at a glance.
  ctx.fillStyle = unit.team === 'player' ? 'rgba(70,170,255,0.30)' : 'rgba(255,70,80,0.30)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 24, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.team === 'player' ? '#6fc4ff' : '#ff7078';
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 24, 9, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,248,235,0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 27.5, 10.8, 0, 0, Math.PI * 2); ctx.stroke();

  // Thick HP bar with a readable numeric readout and 10-HP ticks.
  const w = 56, h = 11, x = cx - w / 2, y = cy + 34;
  ctx.fillStyle = 'rgba(18,12,24,0.9)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,210,0.55)';
  ctx.lineWidth = 1;
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 5); ctx.stroke();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  if (frac > 0) {
    const hpGrad = ctx.createLinearGradient(x, y, x, y + h);
    if (frac > 0.5) { hpGrad.addColorStop(0, '#8fe388'); hpGrad.addColorStop(1, '#3fae54'); }
    else if (frac > 0.25) { hpGrad.addColorStop(0, '#ffd97a'); hpGrad.addColorStop(1, '#e89a2e'); }
    else { hpGrad.addColorStop(0, '#ff9d8a'); hpGrad.addColorStop(1, '#d63a34'); }
    ctx.fillStyle = hpGrad;
    roundRect(ctx, x, y, Math.max(6, w * frac), h, 3.5); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,14,24,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let hp = 10; hp < unit.maxHp; hp += 10) {
    const tx = x + w * (hp / unit.maxHp);
    ctx.moveTo(tx, y + 1.5); ctx.lineTo(tx, y + h - 1.5);
  }
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '900 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 3;
  ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, y + h / 2 + 0.5);
  ctx.shadowBlur = 0;

  // Name pill (position relaxed by layoutPills): high-contrast plate, with
  // the raider's intent as a second line — weapon icon + "serang/tembak X".
  if (pill) {
    const { x: px, y: py, w: pw, h: ph, intent } = pill;
    // Leader tick from pill to figure when relaxation moved it sideways.
    if (Math.abs(px + pw / 2 - cx) > 16) {
      ctx.strokeStyle = 'rgba(255,240,210,0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px + pw / 2, py + ph);
      ctx.lineTo(cx, cy - 56);
      ctx.stroke();
    }
    ctx.fillStyle = unit.team === 'player' ? 'rgba(16,42,74,0.9)' : 'rgba(58,18,34,0.9)';
    roundRect(ctx, px, py, pw, ph, 8); ctx.fill();
    ctx.strokeStyle = unit.team === 'player' ? 'rgba(143,208,255,0.9)' : 'rgba(255,154,162,0.9)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, px, py, pw, ph, 8); ctx.stroke();
    ctx.fillStyle = '#fff8ea';
    ctx.font = '800 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(boardLabel(unit), px + pw / 2, py + (intent ? 10.5 : ph / 2 + 0.5));
    if (intent) {
      ctx.strokeStyle = 'rgba(255,160,165,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px + 7, py + 19.5); ctx.lineTo(px + pw - 7, py + 19.5); ctx.stroke();
      ctx.font = '800 10.5px "Segoe UI", sans-serif';
      const textW = ctx.measureText(intent).width;
      const startX = px + pw / 2 - (textW + 16) / 2;
      drawIntentIcon(ctx, unit.maxRange > 1, startX + 6, py + 27.5);
      ctx.fillStyle = '#ffc4b8';
      ctx.textAlign = 'left';
      ctx.fillText(intent, startX + 16, py + 28);
      ctx.textAlign = 'center';
    }
  }

  // Status pips with drawn icons: shield, attack buff, charge.
  const pips = [];
  if (unit.shield > 0) pips.push(['#7fd4f7', 'shield']);
  if (unit.atkBuff > 0) pips.push(['#ffb347', 'atk']);
  if (unit.chargeBonus > 0) pips.push(['#ffd23e', 'bolt']);
  pips.forEach(([color, kind], i) => {
    const px = cx + 29 + i * 17, py = cy - 38;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px, py, 8.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,20,30,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
    drawStatusIcon(ctx, kind, px, py);
  });

  if (unit.team === 'player' && unit.acted) {
    ctx.fillStyle = 'rgba(30,24,40,0.9)';
    ctx.beginPath(); ctx.arc(cx - 29, cy - 38, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = '#a8e6a1'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 33.5, cy - 38); ctx.lineTo(cx - 30, cy - 34); ctx.lineTo(cx - 24, cy - 42.5);
    ctx.stroke();
  }
}

function drawEffects(ctx, view, time) {
  // Ambient drifting leaves and embers.
  for (let i = 0; i < 26; i++) {
    const speed = 9 + hash(i, 3) * 14;
    const lx = ((hash(i, 5) * 900 + time * speed) % 920) - 10;
    const ly = 60 + hash(i, 9) * 580 + Math.sin(time * 1.6 + i * 2.1) * 12;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(time * (0.8 + hash(i, 13)) + i);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,180,90,0.75)' : 'rgba(255,214,150,0.6)';
    ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  for (const fx of view.effects || []) {
    const c = tileCenter(fx.x, fx.y);
    if (fx.kind === 'ring') {
      const r = 14 + fx.t * 66;
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = Math.max(0, 1 - fx.t);
      ctx.lineWidth = 6 - fx.t * 3.6;
      ctx.beginPath(); ctx.ellipse(c.px, c.py + 16, r, r * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'burst') {
      // Fireball core first, then a wide ember spray — the AoE should read
      // across the whole board, not as a sparkle on one tile.
      const coreR = 16 + fx.t * 52;
      const core = ctx.createRadialGradient(c.px, c.py - 14, 2, c.px, c.py - 14, coreR);
      core.addColorStop(0, 'rgba(255,252,230,0.98)');
      core.addColorStop(0.35, 'rgba(255,196,90,0.9)');
      core.addColorStop(0.7, 'rgba(255,110,50,0.55)');
      core.addColorStop(1, 'rgba(200,60,40,0)');
      ctx.globalAlpha = Math.max(0, 1 - fx.t * 0.8);
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(c.px, c.py - 14, coreR, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 36; i++) {
        const angle = (i / 36) * Math.PI * 2 + hash(i, fx.x, fx.y) * 0.5;
        const dist = 10 + fx.t * (62 + hash(i, 21) * 58);
        const px = c.px + Math.cos(angle) * dist;
        const py = c.py - 10 + Math.sin(angle) * dist * 0.72 - fx.t * 24;
        ctx.globalAlpha = Math.max(0, 1 - fx.t * 0.85);
        ctx.fillStyle = i % 3 === 0 ? '#fff3c4' : i % 3 === 1 ? fx.color : '#ff6b3a';
        ctx.beginPath(); ctx.arc(px, py, 6.4 - fx.t * 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      const glow = ctx.createRadialGradient(c.px, c.py - 12, 2, c.px, c.py - 12, 92);
      glow.addColorStop(0, 'rgba(255,240,200,0.8)');
      glow.addColorStop(0.5, 'rgba(255,150,60,0.38)');
      glow.addColorStop(1, 'rgba(255,120,50,0)');
      ctx.globalAlpha = Math.max(0, 1 - fx.t);
      ctx.fillStyle = glow;
      ctx.fillRect(c.px - 96, c.py - 108, 192, 192);
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'heal') {
      for (let i = 0; i < 8; i++) {
        const px = c.px - 20 + i * 6 + Math.sin(time * 4 + i) * 3;
        const py = c.py + 18 - fx.t * 52 - (i % 3) * 7;
        ctx.globalAlpha = Math.max(0, 1 - fx.t);
        ctx.fillStyle = '#a8f0b0';
        ctx.fillRect(px - 1.6, py - 5, 3.2, 10);
        ctx.fillRect(px - 5, py - 1.6, 10, 3.2);
      }
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'projectile') {
      const from = tileCenter(fx.fromX, fx.fromY);
      const t = fx.t;
      const px = from.px + (c.px - from.px) * t;
      const py = (from.py - 26) + ((c.py - 26) - (from.py - 26)) * t - Math.sin(t * Math.PI) * 44;
      ctx.strokeStyle = 'rgba(255,240,200,0.85)';
      ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px - (c.px - from.px) * 0.07, py + 6);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.fillStyle = fx.color || '#ffd23e';
      ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Floating combat numbers: bold and thick-outlined with a pop-in scale,
  // sized to land hard without swallowing the name pills underneath —
  // in a crowded AoE the labels must stay readable next to the damage.
  for (const floater of view.floaters || []) {
    const c = tileCenter(floater.x, floater.y);
    const rise = floater.t * 46;
    const pop = floater.t < 0.16 ? 0.6 + (floater.t / 0.16) * 0.5
      : floater.t < 0.3 ? 1.1 - ((floater.t - 0.16) / 0.14) * 0.1 : 1;
    ctx.globalAlpha = floater.t > 0.78 ? Math.max(0, (1 - floater.t) / 0.22) : 1;
    ctx.font = `900 ${Math.round((floater.big ? 35 : 27) * pop)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6.5;
    ctx.strokeStyle = 'rgba(35,18,30,0.94)';
    const fy = c.py - 66 - rise;
    ctx.strokeText(floater.text, c.px, fy);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, c.px, fy);
    ctx.globalAlpha = 1;
  }
}

// Full board render: sky, terrain, highlights, units back-to-front, effects,
// and a warm sunset vignette tying the scene together.
export function drawBoard(ctx, view, time) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  drawSky(ctx, w, time);
  // Dusk meadow frame around the grid, darkening toward the corners.
  const frame = ctx.createLinearGradient(0, ORIGIN_Y, w, h);
  frame.addColorStop(0, '#4c5c3e');
  frame.addColorStop(0.6, '#3e4c3a');
  frame.addColorStop(1, '#2e3440');
  ctx.fillStyle = frame;
  ctx.fillRect(0, ORIGIN_Y + 4, w, h - ORIGIN_Y - 4);
  ctx.fillStyle = 'rgba(255,190,110,0.22)';
  ctx.fillRect(0, ORIGIN_Y + 4, w, 10);
  drawTerrain(ctx, view.map, time);
  drawHighlights(ctx, view, time);

  const sorted = view.units.filter((u) => u.alive).slice()
    .sort((a, b) => (a.drawY - b.drawY) || (a.drawX - b.drawX));
  // Figures first (bigger than v1, readable silhouettes), then every label
  // on top so pills and HP bars are never buried behind a neighbour.
  for (const unit of sorted) {
    const cx = ORIGIN_X + unit.drawX * TILE + TILE / 2;
    const cy = ORIGIN_Y + unit.drawY * TILE + TILE / 2 + 6;
    drawFigure(ctx, unit, cx, cy, 1.1, time);
  }
  if (!view.hideLabels) {
    const pills = layoutPills(ctx, sorted, view);
    for (const unit of sorted) {
      const cx = ORIGIN_X + unit.drawX * TILE + TILE / 2;
      const cy = ORIGIN_Y + unit.drawY * TILE + TILE / 2 + 6;
      drawUnitOverlays(ctx, unit, cx, cy, view, pills.get(unit.id));
    }
  }
  drawEffects(ctx, view, time);

  // Sunset grade over the whole scene, kept light: a warm breath from the
  // sun corner and violet shade opposite, so terrain colours stay true
  // and the board never turns to orange mud under the overlays.
  const wash = ctx.createLinearGradient(w, 0, 0, h);
  wash.addColorStop(0, 'rgba(255,166,88,0.11)');
  wash.addColorStop(0.45, 'rgba(255,150,90,0.03)');
  wash.addColorStop(1, 'rgba(72,44,96,0.12)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
  const vignette = ctx.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, h * 0.98);
  vignette.addColorStop(0, 'rgba(255,170,90,0)');
  vignette.addColorStop(1, 'rgba(52,24,58,0.27)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,217,138,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(ORIGIN_X - 3, ORIGIN_Y - 3, BOARD_W * TILE + 6, BOARD_H * TILE + 6);
}

// Bust portrait for the side card and the turn-order chips.
export function drawPortrait(canvas, unit, time = 1.2) {
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  ctx.clearRect(0, 0, size, size);
  const sky = ctx.createLinearGradient(0, 0, 0, size);
  if (unit.team === 'enemy') {
    sky.addColorStop(0, '#4a2c50'); sky.addColorStop(0.65, '#8a4a56'); sky.addColorStop(1, '#3a2440');
  } else {
    sky.addColorStop(0, '#ffb347'); sky.addColorStop(0.6, '#e2603f'); sky.addColorStop(1, '#7a3b5e');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(255,243,196,0.9)';
  ctx.beginPath(); ctx.arc(size * 0.78, size * 0.24, size * 0.11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(43,24,54,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.82);
  ctx.lineTo(size * 0.3, size * 0.58);
  ctx.lineTo(size * 0.55, size * 0.82);
  ctx.lineTo(size * 0.8, size * 0.62);
  ctx.lineTo(size, size * 0.82);
  ctx.lineTo(size, size); ctx.lineTo(0, size);
  ctx.closePath(); ctx.fill();
  const ghost = { ...unit, acted: false, flash: 0, lungeX: 0, lungeY: 0 };
  drawFigure(ctx, ghost, size / 2, size * 0.66, size / 62, time, { still: true, portrait: true });
}
