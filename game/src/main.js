// Benteng Shadow — game controller: state, input, turn flow, enemy phase,
// abilities, interface panels and the staged screenshot states.

import { BOARD_W, BOARD_H, CLASSES, HEROES, MAPS, terrainAt, glyphAt } from './data.js';
import {
  makeUnit, key, manhattan, unitAt, rangeOf, reachableTiles, pathTo,
  attackTilesFrom, targetsInRange, threatTiles, forecast, resolveStrike,
  computeIntents, planEnemyMove, starRating, seededRng,
} from './engine.js';
import { TILE, ORIGIN_X, ORIGIN_Y, drawBoard, drawPortrait, pixelToTile } from './art.js';
import { sound } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const baseSeed = Number(params.get('seed') || 20261213);

const G = {
  mode: 'title', // title | play | end
  mapIndex: 0,
  map: MAPS[0],
  units: [],
  turn: 1,
  phase: 'player',
  selectedId: null,
  pendingTargetId: null,
  abilityMode: false,
  hover: null,
  cursor: { x: 2, y: 4 },
  reachable: null,
  path: null,
  busy: false,
  undo: null,
  kills: 0,
  log: [],
  effects: [],
  floaters: [],
  rng: seededRng(baseSeed),
  activeEnemyId: null,
  frozenTime: null,
  result: null,
};

const heroes = () => G.units.filter((u) => u.team === 'player');
const foes = () => G.units.filter((u) => u.team === 'enemy');
const aliveHeroes = () => heroes().filter((u) => u.alive);
const aliveFoes = () => foes().filter((u) => u.alive);
const selected = () => G.units.find((u) => u.id === G.selectedId) || null;
const byId = (id) => G.units.find((u) => u.id === id) || null;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nowSec = () => (G.frozenTime !== null ? G.frozenTime : performance.now() / 1000);

function logLine(text, kind = '') {
  G.log.unshift({ text, kind });
  G.log = G.log.slice(0, 30);
  renderLog();
}

function renderLog() {
  $('battle-log').innerHTML = G.log.slice(0, 9)
    .map((entry) => `<div class="${entry.kind}">${entry.text}</div>`).join('');
}

function addEffect(kind, x, y, extra = {}) {
  G.effects.push({ kind, x, y, born: nowSec(), dur: extra.dur || 0.7, ...extra });
}

function addFloater(x, y, text, color, big = false) {
  G.floaters.push({ x, y, text, color, big, born: nowSec(), dur: 1.25 });
}

function spawnUnits(map) {
  const units = [];
  HEROES.forEach((hero, i) => {
    const [x, y] = map.heroes[i];
    units.push(makeUnit(hero, 'player', x, y));
  });
  map.enemies.forEach((enemy, i) => {
    units.push(makeUnit({ ...enemy, id: `foe-${i}` }, 'enemy', enemy.x, enemy.y));
  });
  return units;
}

function newGame(mapIndex) {
  G.mapIndex = mapIndex;
  G.map = MAPS[mapIndex];
  G.units = spawnUnits(G.map);
  G.turn = 1;
  G.phase = 'player';
  G.mode = 'play';
  G.pendingTargetId = null;
  G.abilityMode = false;
  G.undo = null;
  G.kills = 0;
  G.effects = [];
  G.floaters = [];
  G.result = null;
  G.busy = false;
  G.rng = seededRng(baseSeed + mapIndex * 7919);
  G.log = [];
  computeIntents(G.units, G.map);
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  logLine(`Babak ${mapIndex + 1}: ${G.map.name} dimulai.`, 'sys');
  logLine(G.map.objective);
  logLine('Pilih unit biru, gerakkan ke tile biru, lalu serang musuh bertanda merah.');
  selectUnit(aliveHeroes()[0], true);
  showToast(`BABAK ${mapIndex + 1} · ${G.map.name.toUpperCase()}`);
  sound.turnPlayer();
  updateUI();
}

function showTitle() {
  G.mode = 'title';
  G.mapIndex = 0;
  G.map = MAPS[0];
  G.units = spawnUnits(G.map);
  // Pose the guardians mid-advance so the title sits over a living battlefield.
  const pose = { raka: [4, 4], wulan: [3, 3], sekar: [3, 6], ayu: [2, 5], bimo: [4, 5] };
  for (const unit of G.units) {
    if (pose[unit.id]) {
      [unit.x, unit.y] = pose[unit.id];
      unit.drawX = unit.x; unit.drawY = unit.y;
    }
  }
  const foePose = [[8, 4], [9, 3], [10, 2], [9, 6], [10, 5], [11, 4]];
  foes().forEach((unit, i) => {
    [unit.x, unit.y] = foePose[i];
    unit.drawX = unit.x; unit.drawY = unit.y;
  });
  G.turn = 1;
  G.phase = 'player';
  G.pendingTargetId = null;
  G.abilityMode = false;
  G.log = [];
  computeIntents(G.units, G.map);
  $('title-screen').classList.remove('hidden');
  $('end-screen').classList.add('hidden');
  logLine('Babak 3: rebut Benteng Terakhir dari Kapten Segara.');
  logLine('Babak 2: tahan Desa Kabut selama enam giliran.');
  logLine('Babak 1: pukul mundur perampok di Jembatan Shadow.');
  logLine('Gerombolan bayangan mendekati jembatan sungai.', 'sys');
  logLine('Lima penjaga Kepulauan Shadow bersiap mempertahankan benteng.');
  logLine('Tekan MULAI BERTEMPUR, atau pilih babak di layar judul.');
  selectUnit(byId('raka'), true);
  updateUI();
}

function showToast(text, ms = 1500) {
  const toast = $('phase-toast');
  toast.textContent = text;
  toast.classList.remove('hidden');
  if (G.frozenTime === null) {
    setTimeout(() => toast.classList.add('hidden'), ms);
  }
}

function selectUnit(unit, silent = false) {
  if (!unit) return;
  G.selectedId = unit.id;
  G.pendingTargetId = null;
  G.abilityMode = false;
  G.path = null;
  G.cursor = { x: unit.x, y: unit.y };
  refreshReachable();
  if (!silent) sound.select();
  updateUI();
}

function refreshReachable() {
  const unit = selected();
  if (!unit || unit.team !== 'player' || unit.acted || unit.moved || G.phase !== 'player' || G.mode !== 'play') {
    G.reachable = null;
    return;
  }
  G.reachable = reachableTiles(unit, G.map, G.units);
}

function currentMoveTiles() {
  if (!G.reachable) return null;
  const tiles = new Map(G.reachable);
  const unit = selected();
  if (unit) tiles.delete(key(unit.x, unit.y));
  return tiles;
}

function currentAttackTiles() {
  const unit = selected();
  if (!unit || G.mode !== 'play' || G.phase !== 'player' || unit.acted) return null;
  if (G.abilityMode) return null;
  if (G.reachable && !unit.moved) {
    return attackTilesFrom(unit, G.map, G.units, G.reachable);
  }
  const tiles = new Map();
  for (const foe of targetsInRange(unit, G.map, G.units)) {
    tiles.set(key(foe.x, foe.y), { x: foe.x, y: foe.y });
  }
  return tiles;
}

function abilityTiles() {
  const unit = selected();
  if (!unit || !G.abilityMode) return null;
  const kind = CLASSES[unit.cls].ability.kind;
  const tiles = new Map();
  if (kind === 'snipe') {
    for (const foe of aliveFoes()) {
      const d = manhattan(unit, foe);
      if (d >= 2 && d <= 5) tiles.set(key(foe.x, foe.y), { x: foe.x, y: foe.y });
    }
  } else if (kind === 'aoe') {
    for (let x = 0; x < BOARD_W; x++) {
      for (let y = 0; y < BOARD_H; y++) {
        const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
        if (d >= 1 && d <= 3) tiles.set(key(x, y), { x, y });
      }
    }
  }
  return tiles;
}

function aoeVictims(center) {
  return aliveFoes().filter((foe) => Math.abs(foe.x - center.x) + Math.abs(foe.y - center.y) <= 1
    && Math.abs(foe.x - center.x) <= 1 && Math.abs(foe.y - center.y) <= 1);
}

// Danger zone cache: recomputed only when a unit moves, falls or spawns,
// keyed by a cheap signature of every living unit's tile.
let dangerCache = { signature: '', tiles: null };
function currentDangerTiles() {
  if (G.mode !== 'play' || G.phase !== 'player') return null;
  const signature = `${G.mapIndex}|` + G.units
    .map((u) => `${u.id}:${u.alive ? `${u.x},${u.y}` : 'x'}`).join('|');
  if (dangerCache.signature !== signature) {
    dangerCache = { signature, tiles: threatTiles(G.map, G.units) };
  }
  return dangerCache.tiles;
}

// Enemies the selected hero can strike right now, from where they stand —
// these get the corner-bracket target markers on the board.
function currentTargetTiles() {
  const unit = selected();
  if (!unit || G.mode !== 'play' || G.phase !== 'player' || unit.acted || G.abilityMode) return null;
  const tiles = new Map();
  for (const foe of targetsInRange(unit, G.map, G.units)) {
    tiles.set(key(foe.x, foe.y), { x: foe.x, y: foe.y });
  }
  return tiles.size ? tiles : null;
}

function buildView() {
  const unit = selected();
  const pending = byId(G.pendingTargetId);
  const intentNames = {};
  for (const hero of heroes()) intentNames[hero.id] = hero.name;
  let aoe = null;
  if (G.abilityMode && unit && CLASSES[unit.cls].ability.kind === 'aoe' && G.hover) {
    aoe = new Map();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const x = G.hover.x + dx, y = G.hover.y + dy;
        if (x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H) aoe.set(key(x, y), { x, y });
      }
    }
  }
  const t = nowSec();
  for (const fx of G.effects) fx.t = Math.min(1, (t - fx.born) / fx.dur);
  for (const floater of G.floaters) floater.t = Math.min(1, (t - floater.born) / floater.dur);
  if (G.frozenTime === null) {
    G.effects = G.effects.filter((fx) => fx.t < 1);
    G.floaters = G.floaters.filter((floater) => floater.t < 1);
    for (const u of G.units) u.flash = Math.max(0, u.flash - 0.045);
  }
  return {
    map: G.map,
    units: G.units,
    moveTiles: G.abilityMode ? null : currentMoveTiles(),
    attackTiles: currentAttackTiles(),
    dangerTiles: currentDangerTiles(),
    targetTiles: currentTargetTiles(),
    hideLabels: G.mode === 'title',
    abilityTiles: abilityTiles(),
    aoeTiles: aoe,
    path: G.path,
    cursor: G.mode === 'play' ? G.cursor : null,
    selected: unit && G.mode === 'play' ? { x: unit.x, y: unit.y } : null,
    target: pending ? { x: pending.x, y: pending.y } : null,
    effects: G.effects,
    floaters: G.floaters,
    intentNames,
  };
}

function renderLoop() {
  const time = G.frozenTime !== null ? G.frozenTime : performance.now() / 1000;
  drawBoard(ctx, buildView(), time);
  requestAnimationFrame(renderLoop);
}

// ---------- interface panels ----------

function updateUI() {
  const unit = selected();
  $('objective-map').textContent = `Babak ${G.mapIndex + 1} · ${G.map.name}`;
  $('objective-banner').style.display = G.mode === 'title' ? 'none' : '';
  let objective = G.map.objectiveShort || G.map.objective;
  if (G.map.objectiveKind === 'hold' && G.mode === 'play') {
    objective += ` (Sisa ${Math.max(0, G.map.holdTurns - G.turn + 1)} giliran)`;
  }
  if (G.map.objectiveKind === 'rout' && G.mode === 'play') {
    objective += ` Musuh tersisa: ${aliveFoes().length}.`;
  }
  $('objective-text').textContent = objective;
  const phaseLabel = $('phase-label');
  phaseLabel.textContent = G.mode === 'title' ? 'SIAP BERTEMPUR'
    : G.mode === 'end' ? (G.result && G.result.won ? 'MENANG!' : 'KALAH')
    : G.phase === 'player' ? 'FASE PEMAIN' : 'FASE MUSUH';
  phaseLabel.classList.toggle('enemy', G.phase === 'enemy' && G.mode === 'play');
  $('turn-label').textContent = `Giliran ${G.turn} · Musuh ${aliveFoes().length}`;

  // Turn-order chips: guardians first, then raiders, each by speed.
  const order = [...heroes(), ...foes()].filter((u) => u.alive)
    .sort((a, b) => (a.team === b.team ? b.speed - a.speed : a.team === 'player' ? -1 : 1));
  const orderEl = $('turn-order');
  orderEl.innerHTML = '';
  order.forEach((u, i) => {
    if (i > 0 && order[i - 1].team !== u.team) {
      const arrow = document.createElement('span');
      arrow.className = 'order-arrow';
      arrow.textContent = '▸';
      orderEl.appendChild(arrow);
    }
    const chip = document.createElement('div');
    chip.className = `order-chip${u.team === 'enemy' ? ' enemy' : ''}`;
    const isActive = (G.phase === 'player' && u.id === G.selectedId && G.mode === 'play')
      || (G.phase === 'enemy' && u.id === G.activeEnemyId);
    if (isActive) chip.classList.add('active');
    if (u.team === 'player' && u.acted) chip.classList.add('done');
    chip.title = `${u.name} — ${CLASSES[u.cls].label} (${u.hp}/${u.maxHp} HP)`;
    const mini = document.createElement('canvas');
    mini.width = 68; mini.height = 68;
    drawPortrait(mini, u);
    chip.appendChild(mini);
    const hp = document.createElement('div');
    hp.className = 'chip-hp';
    hp.innerHTML = `<i style="width:${Math.max(0, (u.hp / u.maxHp) * 100)}%"></i>`;
    chip.appendChild(hp);
    orderEl.appendChild(chip);
  });

  if (unit) {
    const cls = CLASSES[unit.cls];
    drawPortrait($('unit-portrait'), unit);
    $('unit-name').textContent = unit.name;
    $('unit-class').textContent = `${cls.label} · ${cls.weapon}`;
    const frac = Math.max(0, unit.hp / unit.maxHp);
    $('unit-hpfill').style.width = `${frac * 100}%`;
    $('unit-hpfill').classList.toggle('low', frac <= 0.3);
    $('unit-hptext').textContent = `HP ${unit.hp} / ${unit.maxHp}`;
    const terrain = terrainAt(G.map, unit.x, unit.y);
    const status = [];
    if (terrain) status.push(`${terrain.name}${terrain.def ? ` +${terrain.def} DEF` : ''}${terrain.avoid ? `, hindar ${terrain.avoid}%` : ''}${terrain.heal ? `, pulih ${terrain.heal}` : ''}`);
    if (unit.shield > 0) status.push(`Perisai +${unit.shield} DEF`);
    if (unit.atkBuff > 0) status.push(`ATK +${unit.atkBuff}`);
    if (unit.chargeBonus > 0) status.push(`Serbuan +${unit.chargeBonus} damage`);
    if (unit.acted) status.push('Sudah bertindak');
    else if (unit.moved) status.push('Sudah bergerak — pilih aksi');
    $('unit-status').textContent = status.join(' · ');
    const range = rangeOf(unit, G.map);
    const rangeText = range.min === range.max ? `${range.max}` : `${range.min}–${range.max}`;
    const stats = [
      [unit.atk + unit.atkBuff, 'ATK'], [unit.def + unit.shield, 'DEF'],
      [unit.move, 'GERAK'], [rangeText, 'JARAK'], [unit.speed, 'CEPAT'],
      [unit.cooldown > 0 ? `${unit.cooldown} glr` : 'SIAP', 'CD'],
    ];
    $('unit-stats').innerHTML = stats.map(([v, label]) =>
      `<div class="stat"><b>${v}</b><span>${label}</span></div>`).join('');
    const ability = cls.ability;
    const abilityBtn = $('btn-ability');
    abilityBtn.textContent = unit.cooldown > 0
      ? `${ability.name} (${unit.cooldown})` : ability.name;
    abilityBtn.classList.toggle('ready', unit.cooldown === 0 && !unit.acted && unit.team === 'player');
    abilityBtn.disabled = !(G.mode === 'play' && G.phase === 'player' && !G.busy
      && unit.team === 'player' && !unit.acted && unit.cooldown === 0);
    $('ability-desc').textContent = ability.desc;
  }

  const canAct = G.mode === 'play' && G.phase === 'player' && !G.busy && unit
    && unit.team === 'player' && !unit.acted;
  $('btn-wait').disabled = !canAct;
  $('btn-undo').disabled = !(canAct && G.undo && G.undo.unitId === unit.id && !unit.acted);
  $('btn-end-turn').disabled = !(G.mode === 'play' && G.phase === 'player' && !G.busy);
  renderForecast();
  renderLog();
}

function forecastHtml(attacker, defender, opts = {}, title = null) {
  const fc = forecast(attacker, defender, G.map, opts);
  const counter = fc.counter
    ? `<div class="fline">Serangan balik: <b>${fc.counter.damage}</b> damage · kena <b>${fc.counter.hitChance}%</b>${fc.counter.lethal ? ' · <b style="color:#ff9d9d">BERBAHAYA!</b>' : ''}</div>`
    : '<div class="fline">Tanpa serangan balik.</div>';
  return {
    title: title || 'RAMALAN SERANGAN',
    html: `<div class="forecast-grid">
      <div class="fighter">
        <div class="fname">${attacker.name}</div>
        <div class="fclass">${CLASSES[attacker.cls].label} · ${fc.atkTerrainName}</div>
        <div class="fdmg">${fc.damage} <small style="font-size:11px;color:#f0d7ae">damage</small></div>
        <div class="fline">Kena <b>${fc.hitChance}%</b> · Kritis <b>${fc.critChance}%</b> (${fc.critDamage})</div>
        ${fc.hillRange ? '<div class="fbonus">Bukit: +1 jangkauan tembak</div>' : ''}
        ${attacker.chargeBonus ? `<div class="fbonus">Serbuan: +${attacker.chargeBonus} damage</div>` : ''}
      </div>
      <div class="versus">VS</div>
      <div class="fighter enemy-side">
        <div class="fname">${defender.name}</div>
        <div class="fclass">${CLASSES[defender.cls].label} · HP ${defender.hp}/${defender.maxHp}</div>
        <div class="fline">Terrain: <b>${fc.defTerrainName}</b>${fc.defTerrainBonus ? ` (+${fc.defTerrainBonus} DEF)` : ''}${fc.defAvoid ? `, hindar ${fc.defAvoid}%` : ''}</div>
        ${fc.lethal ? '<div class="fline" style="color:#ffd23e;font-weight:900">SERANGAN MEMATIKAN!</div>' : ''}
        ${counter}
      </div>
    </div>`,
  };
}

function renderForecast() {
  const unit = selected();
  const pending = byId(G.pendingTargetId);
  const body = $('forecast-body');
  const buttons = $('forecast-buttons');
  if (G.abilityMode && unit) {
    const ability = CLASSES[unit.cls].ability;
    $('forecast-title').textContent = `KEMAMPUAN · ${ability.name.toUpperCase()}`;
    if (ability.kind === 'aoe' && G.hover) {
      const victims = aoeVictims(G.hover);
      body.innerHTML = victims.length
        ? `Ledakan area 3×3 mengenai <b>${victims.map((v) => v.name).join(', ')}</b>. Tiap musuh menerima sekitar <b>${Math.max(1, unit.atk + 4 - 8)}–${unit.atk + 4}</b> damage api (dikurangi DEF &amp; terrain). Klik untuk meledakkan!`
        : 'Arahkan ke kelompok musuh — area oranye 3×3 menunjukkan jangkauan ledakan. Klik tile untuk meledakkan.';
    } else if (ability.kind === 'snipe') {
      body.innerHTML = 'Klik musuh bertanda ungu (jangkauan 2–5): tembakan <b>pasti kena</b> dan <b>selalu kritikal</b>. Esc untuk batal.';
    }
    buttons.classList.add('hidden');
    return;
  }
  if (pending && unit && pending.alive) {
    const view = forecastHtml(unit, pending);
    $('forecast-title').textContent = view.title;
    body.innerHTML = view.html;
    buttons.classList.remove('hidden');
    return;
  }
  buttons.classList.add('hidden');
  if (G.mode === 'title') {
    $('forecast-title').textContent = 'LIMA PENJAGA SHADOW';
    body.innerHTML = '<b>Raka</b> ksatria perisai · <b>Wulan</b> pemanah jangkauan 3 · '
      + '<b>Sekar</b> penyihir ledakan area · <b>Ayu</b> penyembuh &amp; pemberi buff · '
      + '<b>Bimo</b> penunggang serbuan cepat. Tiap kelas punya kemampuan khusus ber-cooldown — '
      + 'kombinasikan posisi terrain, ramalan serangan, dan niat musuh untuk menang tanpa kehilangan siapa pun.';
    return;
  }
  if (G.mode === 'end' && G.result) {
    $('forecast-title').textContent = G.result.won ? 'BABAK DIMENANGKAN' : 'BABAK GAGAL';
    body.innerHTML = `${G.result.text}<br><br>Musuh tumbang: <b>${G.kills}</b> · `
      + `Penjaga hidup: <b>${aliveHeroes().length}/${heroes().length}</b> · Giliran: <b>${G.turn}</b>. `
      + 'Pilih babak berikutnya, ulang babak ini untuk rating bintang lebih baik, atau kembali ke menu.';
    return;
  }
  $('forecast-title').textContent = 'RAMALAN SERANGAN';
  // Hovering an enemy in range previews the forecast without committing.
  if (unit && G.hover && G.mode === 'play' && G.phase === 'player' && !unit.acted) {
    const hovered = unitAt(G.units, G.hover.x, G.hover.y);
    if (hovered && hovered.team === 'enemy'
      && targetsInRange(unit, G.map, G.units).includes(hovered)) {
      const view = forecastHtml(unit, hovered);
      body.innerHTML = view.html + '<div style="margin-top:5px;color:#ffc98a;font-weight:700">Klik musuh untuk mengunci target, lalu SERANG.</div>';
      return;
    }
    const terrain = terrainAt(G.map, G.hover.x, G.hover.y);
    if (terrain) {
      body.innerHTML = `<b>${terrain.name}</b> — biaya gerak ${Number.isFinite(terrain.cost) ? terrain.cost : 'tak terlewati'}`
        + `${terrain.def ? `, +${terrain.def} DEF` : ''}${terrain.avoid ? `, hindar ${terrain.avoid}%` : ''}`
        + `${terrain.rangeBonus ? ', +1 jangkauan tembak' : ''}${terrain.heal ? `, pulih ${terrain.heal} HP tiap giliran` : ''}.`
        + '<br>Pilih unit, gerakkan ke tile biru, lalu klik musuh dalam jangkauan untuk ramalan lengkap.';
      return;
    }
  }
  body.textContent = 'Pilih unit, lalu arahkan ke musuh dalam jangkauan untuk melihat damage, peluang kena, crit, dan serangan balik sebelum menyerang.';
}

// ---------- actions ----------

async function animateMove(unit, path) {
  G.busy = true;
  updateUI();
  for (let i = 1; i < path.length; i++) {
    const from = { x: unit.drawX, y: unit.drawY };
    const to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit.drawX = from.x + (to.x - from.x) * (s / steps);
      unit.drawY = from.y + (to.y - from.y) * (s / steps) - Math.sin((s / steps) * Math.PI) * 0.08;
      await sleep(24);
    }
    unit.drawY = to.y;
    sound.step();
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.drawX = unit.x;
  unit.drawY = unit.y;
  G.busy = false;
}

async function moveSelectedTo(tile) {
  const unit = selected();
  if (!unit || !G.reachable) return;
  const path = pathTo(G.reachable, tile.x, tile.y);
  if (path.length < 2) return;
  G.undo = { unitId: unit.id, x: unit.x, y: unit.y };
  G.path = null;
  await animateMove(unit, path);
  unit.moved = true;
  sound.move();
  const terrain = terrainAt(G.map, unit.x, unit.y);
  logLine(`${unit.name} bergerak ke ${terrain.name}${terrain.def ? ` (+${terrain.def} DEF)` : ''}.`);
  const targets = targetsInRange(unit, G.map, G.units);
  if (targets.length) logLine(`${unit.name} bisa menyerang: ${targets.map((t) => t.name).join(', ')}.`, 'good');
  refreshReachable();
  computeIntents(G.units, G.map);
  updateUI();
}

function strikeSound(attacker, result) {
  if (!result.hit) { sound.miss(); return; }
  if (result.crit) { sound.crit(); return; }
  if (attacker.maxRange > 1 && attacker.cls !== 'healer') sound.bow();
  else if (attacker.cls === 'mage' || attacker.cls === 'fogMage' || attacker.cls === 'healer') sound.magic();
  else sound.sword();
}

async function performAttack(attacker, defender, opts = {}) {
  const ranged = manhattan(attacker, defender) > 1;
  if (ranged) {
    addEffect('projectile', defender.x, defender.y, {
      fromX: attacker.x, fromY: attacker.y, dur: 0.42,
      color: CLASSES[attacker.cls].accent,
    });
    sound.bow();
    await sleep(430);
  } else {
    attacker.lungeX = Math.sign(defender.x - attacker.x) * 13;
    attacker.lungeY = Math.sign(defender.y - attacker.y) * 9;
    await sleep(150);
    attacker.lungeX = 0; attacker.lungeY = 0;
  }
  const result = resolveStrike(attacker, defender, G.map, G.rng, opts);
  defender.flash = 0.9;
  strikeSound(attacker, result);
  if (!result.hit) {
    addFloater(defender.x, defender.y, 'MELESET!', '#bfe3ff');
    logLine(`${attacker.name} menyerang ${defender.name} — meleset! (${result.forecast.hitChance}% peluang kena, ${result.forecast.defTerrainName} membantu menghindar)`,
      attacker.team === 'player' ? 'bad' : 'good');
  } else {
    addEffect('burst', defender.x, defender.y, { color: result.crit ? '#ffd23e' : '#ff8c5a', dur: 0.55 });
    addFloater(defender.x, defender.y,
      result.crit ? `KRITIS -${result.damage}!` : `-${result.damage}`,
      result.crit ? '#ffd23e' : '#ff6b5e', result.crit);
    logLine(`${attacker.name} ${result.crit ? 'menghantam kritis' : 'menyerang'} ${defender.name}: ${result.damage} damage.`,
      attacker.team === 'player' ? 'good' : 'bad');
    sound.hurt();
  }
  if (result.killed) {
    addFloater(defender.x, defender.y, 'TUMBANG!', '#ffd98a', true);
    addEffect('ring', defender.x, defender.y, { color: '#ffd98a', dur: 0.8 });
    logLine(`${defender.name} tumbang!`, defender.team === 'enemy' ? 'good' : 'bad');
    sound.death();
    if (defender.team === 'enemy') G.kills += 1;
  }
  attacker.chargeBonus = 0;
  updateUI();
  await sleep(520);

  // Counter-attack when the defender survives and can reach back.
  if (!opts.noCounter && defender.alive && attacker.alive
    && targetsInRange(defender, G.map, G.units).includes(attacker)) {
    logLine(`${defender.name} membalas serangan!`, defender.team === 'enemy' ? 'bad' : 'good');
    await performAttack(defender, attacker, { noCounter: true });
  }
}

async function finishUnitAction(unit) {
  unit.acted = true;
  unit.moved = true;
  G.pendingTargetId = null;
  G.abilityMode = false;
  G.undo = null;
  computeIntents(G.units, G.map);
  refreshReachable();
  if (checkEnd()) { updateUI(); return; }
  const next = aliveHeroes().find((h) => !h.acted);
  if (next) {
    selectUnit(next, true);
    logLine(`Giliran ${next.name} (${CLASSES[next.cls].label}).`);
  } else {
    logLine('Semua penjaga sudah bertindak. Mengakhiri giliran…', 'sys');
    updateUI();
    await sleep(650);
    await endPlayerTurn();
    return;
  }
  updateUI();
}

async function confirmAttack() {
  const unit = selected();
  const target = byId(G.pendingTargetId);
  if (!unit || !target || G.busy) return;
  G.busy = true;
  G.pendingTargetId = null;
  updateUI();
  await performAttack(unit, target);
  G.busy = false;
  await finishUnitAction(unit);
}

async function useAbility() {
  const unit = selected();
  if (!unit || G.busy || unit.acted || unit.cooldown > 0) return;
  const ability = CLASSES[unit.cls].ability;
  if (ability.kind === 'snipe' || ability.kind === 'aoe') {
    G.abilityMode = !G.abilityMode;
    G.pendingTargetId = null;
    sound.select();
    logLine(G.abilityMode
      ? `${unit.name} menyiapkan ${ability.name} — klik target bertanda ungu.`
      : `${ability.name} dibatalkan.`);
    updateUI();
    return;
  }
  G.busy = true;
  unit.cooldown = ability.cooldown;
  if (ability.kind === 'shield') {
    const allies = aliveHeroes().filter((h) => manhattan(h, unit) <= 1);
    for (const ally of allies) {
      ally.shield = Math.max(ally.shield, 6);
      const healed = Math.min(5, ally.maxHp - ally.hp);
      ally.hp += healed;
      addEffect('ring', ally.x, ally.y, { color: '#7fd4f7', dur: 0.8 });
      addFloater(ally.x, ally.y, `PERISAI +6`, '#7fd4f7');
    }
    sound.heal();
    logLine(`${unit.name} memakai Benteng Hidup: ${allies.map((a) => a.name).join(', ')} terlindungi +6 DEF.`, 'good');
    updateUI();
    await sleep(650);
    G.busy = false;
    await finishUnitAction(unit);
  } else if (ability.kind === 'heal') {
    const allies = aliveHeroes().filter((h) => manhattan(h, unit) <= 2);
    for (const ally of allies) {
      const healed = Math.min(12, ally.maxHp - ally.hp);
      ally.hp += healed;
      ally.atkBuff = Math.max(ally.atkBuff, 3);
      addEffect('heal', ally.x, ally.y, { dur: 0.9 });
      addFloater(ally.x, ally.y, healed > 0 ? `+${healed} HP` : 'ATK +3', '#7ee787');
    }
    sound.heal();
    logLine(`${unit.name} memakai Cahaya Pulih: ${allies.map((a) => a.name).join(', ')} pulih dan ATK +3.`, 'good');
    updateUI();
    await sleep(750);
    G.busy = false;
    await finishUnitAction(unit);
  } else if (ability.kind === 'charge') {
    unit.chargeBonus = 6;
    unit.moved = false;
    G.undo = null;
    addEffect('ring', unit.x, unit.y, { color: '#ffd23e', dur: 0.7 });
    addFloater(unit.x, unit.y, 'SERBUAN!', '#ffd23e', true);
    sound.move();
    logLine(`${unit.name} memakai Serbuan Angin: bergerak lagi, serangan berikutnya +6 damage.`, 'good');
    G.busy = false;
    refreshReachable();
    updateUI();
  }
}

async function abilityTargetClicked(tile) {
  const unit = selected();
  if (!unit || G.busy) return;
  const ability = CLASSES[unit.cls].ability;
  const tiles = abilityTiles();
  if (!tiles || !tiles.has(key(tile.x, tile.y))) return;
  G.busy = true;
  G.abilityMode = false;
  unit.cooldown = ability.cooldown;
  updateUI();
  if (ability.kind === 'snipe') {
    const target = unitAt(G.units, tile.x, tile.y);
    if (target) {
      logLine(`${unit.name} melepaskan Tembakan Presisi ke ${target.name}!`, 'good');
      await performAttack(unit, target, { guaranteedHit: true, guaranteedCrit: true, bonusAtk: 2 });
    }
  } else if (ability.kind === 'aoe') {
    const victims = aoeVictims(tile);
    addEffect('burst', tile.x, tile.y, { color: '#ff8c3a', dur: 0.85 });
    addEffect('ring', tile.x, tile.y, { color: '#ffb347', dur: 0.9 });
    sound.explosion();
    logLine(`${unit.name} meledakkan Ledakan Shadow di (${tile.x + 1},${tile.y + 1})!`, 'good');
    await sleep(380);
    for (const victim of victims) {
      const terrain = terrainAt(G.map, victim.x, victim.y);
      const damage = Math.max(2, unit.atk + 4 - victim.def - (terrain ? terrain.def : 0));
      victim.hp = Math.max(0, victim.hp - damage);
      victim.flash = 0.9;
      addFloater(victim.x, victim.y, `-${damage}`, '#ffb347', true);
      if (victim.hp <= 0) {
        victim.alive = false;
        G.kills += 1;
        addFloater(victim.x, victim.y, 'TUMBANG!', '#ffd98a', true);
        logLine(`${victim.name} hangus dalam ledakan!`, 'good');
      } else {
        logLine(`${victim.name} terbakar ${damage} damage.`, 'good');
      }
    }
    if (!victims.length) logLine('Ledakan hanya mengenai tanah kosong.', 'bad');
    updateUI();
    await sleep(700);
  }
  G.busy = false;
  await finishUnitAction(unit);
}

function fortTiles() {
  const tiles = [];
  for (let x = 0; x < BOARD_W; x++) {
    for (let y = 0; y < BOARD_H; y++) {
      if (glyphAt(G.map, x, y) === 'B') tiles.push({ x, y });
    }
  }
  return tiles;
}

function checkEnd() {
  if (G.mode !== 'play') return true;
  if (!aliveHeroes().length) { showEnd(false, 'Semua penjaga tumbang. Benteng Shadow jatuh ke tangan bayangan…'); return true; }
  const kind = G.map.objectiveKind;
  if (kind === 'rout' && !aliveFoes().length) {
    showEnd(true, 'Sungai kembali tenang. Para perampok bayangan terpukul mundur dari Jembatan Shadow!');
    return true;
  }
  if (kind === 'captain') {
    const captain = foes().find((u) => u.cls === 'captain');
    if (captain && !captain.alive) {
      showEnd(true, 'Kapten Segara tumbang di gerbang benteng. Kepulauan Shadow bebas kembali!');
      return true;
    }
  }
  if (kind === 'hold') {
    const seized = aliveFoes().some((foe) => glyphAt(G.map, foe.x, foe.y) === 'B');
    if (seized) {
      showEnd(false, 'Perampok bayangan merebut tile benteng desa. Desa Kabut jatuh…');
      return true;
    }
    if (G.turn > G.map.holdTurns) {
      showEnd(true, 'Fajar menyingsing di Desa Kabut — benteng desa bertahan enam giliran penuh!');
      return true;
    }
  }
  return false;
}

function showEnd(won, text) {
  G.mode = 'end';
  G.result = { won, text };
  G.reachable = null;
  G.path = null;
  G.pendingTargetId = null;
  G.abilityMode = false;
  const stars = won ? starRating(G.turn, G.map.parTurns, aliveHeroes().length, heroes().length) : 0;
  const score = G.kills * 100 + aliveHeroes().reduce((sum, h) => sum + h.hp, 0) * 4
    + (won ? Math.max(0, (G.map.parTurns + 3 - G.turn)) * 60 : 0);
  $('end-kicker').textContent = won ? `BABAK ${G.mapIndex + 1} SELESAI` : `BABAK ${G.mapIndex + 1} GAGAL`;
  $('end-title').textContent = won ? 'KEMENANGAN!' : 'KEKALAHAN';
  $('end-stars').innerHTML = [1, 2, 3].map((i) =>
    `<span class="${i <= stars ? '' : 'dim'}">★</span>`).join('');
  $('end-text').textContent = text;
  $('end-stats').innerHTML = [
    [G.turn, 'GILIRAN'], [`${G.kills}`, 'MUSUH TUMBANG'],
    [`${aliveHeroes().length}/${heroes().length}`, 'PENJAGA HIDUP'], [score, 'SKOR'],
  ].map(([v, label]) => `<div class="stat"><b>${v}</b><span>${label}</span></div>`).join('');
  $('btn-next').style.display = won && G.mapIndex < MAPS.length - 1 ? '' : 'none';
  $('btn-next').textContent = 'BABAK BERIKUTNYA ▸';
  if (won && G.mapIndex === MAPS.length - 1) {
    $('end-text').textContent = `${text} Kamu menamatkan kampanye Benteng Shadow!`;
  }
  $('end-screen').classList.remove('hidden');
  if (won) sound.victory(); else sound.defeat();
  logLine(won ? `Kemenangan di ${G.map.name}!` : `Kekalahan di ${G.map.name}.`, 'sys');
}

async function endPlayerTurn() {
  if (G.mode !== 'play' || G.phase !== 'player' || G.busy) return;
  G.pendingTargetId = null;
  G.abilityMode = false;
  G.path = null;
  G.phase = 'enemy';
  showToast('FASE MUSUH');
  sound.turnEnemy();
  logLine('— Fase musuh —', 'sys');
  updateUI();
  await sleep(750);
  await enemyPhase();
}

async function enemyPhase() {
  G.busy = true;
  const fort = fortTiles()[0] || null;
  const objective = G.map.objectiveKind === 'hold' && fort
    ? { kind: 'hold', x: fort.x, y: fort.y } : null;
  for (const foe of foes().filter((u) => u.alive)) {
    if (G.mode !== 'play') break;
    G.activeEnemyId = foe.id;
    const plan = planEnemyMove(foe, G.map, G.units, objective);
    if (plan.path.length > 1) {
      await animateMove(foe, plan.path);
      G.busy = true;
      const terrain = terrainAt(G.map, foe.x, foe.y);
      logLine(`${foe.name} bergerak ke ${terrain.name}.`);
    }
    updateUI();
    if (checkEnd()) break;
    if (plan.target && plan.target.alive
      && targetsInRange(foe, G.map, G.units).includes(plan.target)) {
      await performAttack(foe, plan.target);
      G.busy = true;
    }
    computeIntents(G.units, G.map);
    updateUI();
    if (checkEnd()) break;
    await sleep(240);
  }
  G.activeEnemyId = null;
  G.busy = false;
  if (G.mode !== 'play') { updateUI(); return; }
  startPlayerTurn();
}

function startPlayerTurn() {
  G.turn += 1;
  G.phase = 'player';
  for (const hero of heroes()) {
    hero.acted = false;
    hero.moved = false;
    hero.shield = 0;
    hero.atkBuff = 0;
    hero.chargeBonus = 0;
    if (hero.cooldown > 0) hero.cooldown -= 1;
    if (hero.alive) {
      const terrain = terrainAt(G.map, hero.x, hero.y);
      if (terrain && terrain.heal && hero.hp < hero.maxHp) {
        const healed = Math.min(terrain.heal, hero.maxHp - hero.hp);
        hero.hp += healed;
        addEffect('heal', hero.x, hero.y, { dur: 0.9 });
        addFloater(hero.x, hero.y, `+${healed}`, '#7ee787');
        logLine(`${hero.name} pulih ${healed} HP di ${terrain.name}.`, 'good');
      }
    }
  }
  for (const foe of foes()) { foe.shield = 0; foe.atkBuff = 0; }
  G.undo = null;
  computeIntents(G.units, G.map);
  if (checkEnd()) { updateUI(); return; }
  showToast(`GILIRAN ${G.turn} · FASE PEMAIN`);
  sound.turnPlayer();
  logLine(`— Giliran ${G.turn}: fase pemain —`, 'sys');
  const first = aliveHeroes()[0];
  if (first) selectUnit(first, true);
  updateUI();
}

// ---------- input ----------

async function handleTileClick(tile) {
  if (G.mode !== 'play' || G.phase !== 'player' || G.busy || !tile) return;
  sound.unlock();
  G.cursor = tile;
  const unit = selected();
  const clicked = unitAt(G.units, tile.x, tile.y);

  if (G.abilityMode) {
    await abilityTargetClicked(tile);
    return;
  }
  if (clicked && clicked.team === 'player') {
    selectUnit(clicked);
    return;
  }
  if (!unit || unit.acted) return;
  if (clicked && clicked.team === 'enemy') {
    if (targetsInRange(unit, G.map, G.units).includes(clicked)) {
      G.pendingTargetId = clicked.id;
      sound.select();
      logLine(`Target dikunci: ${clicked.name}. Periksa ramalan, lalu tekan SERANG.`);
      updateUI();
    } else {
      logLine(`${clicked.name} di luar jangkauan ${unit.name} (${rangeOf(unit, G.map).min}–${rangeOf(unit, G.map).max}). Gerakkan ${unit.name} lebih dekat dulu.`, 'bad');
      updateUI();
    }
    return;
  }
  if (G.reachable && G.reachable.has(key(tile.x, tile.y)) && !unit.moved) {
    G.pendingTargetId = null;
    await moveSelectedTo(tile);
    return;
  }
  G.pendingTargetId = null;
  updateUI();
}

function canvasTile(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  return pixelToTile(px, py);
}

canvas.addEventListener('mousemove', (event) => {
  const tile = canvasTile(event);
  G.hover = tile;
  const unit = selected();
  if (tile && unit && G.reachable && !unit.moved && G.mode === 'play' && !G.abilityMode
    && G.reachable.has(key(tile.x, tile.y))) {
    G.path = pathTo(G.reachable, tile.x, tile.y);
  } else {
    G.path = null;
  }
  if (G.mode === 'play') renderForecast();
});

canvas.addEventListener('mouseleave', () => {
  G.hover = null;
  G.path = null;
  renderForecast();
});

canvas.addEventListener('click', (event) => {
  handleTileClick(canvasTile(event));
});

document.addEventListener('keydown', (event) => {
  if (G.mode === 'title' && (event.key === 'Enter' || event.key === ' ')) {
    newGame(0);
    return;
  }
  if (G.mode !== 'play' || G.busy) return;
  const moves = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
  };
  if (moves[event.key]) {
    const [dx, dy] = moves[event.key];
    G.cursor = {
      x: Math.max(0, Math.min(BOARD_W - 1, G.cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD_H - 1, G.cursor.y + dy)),
    };
    G.hover = G.cursor;
    const unit = selected();
    if (unit && G.reachable && !unit.moved && G.reachable.has(key(G.cursor.x, G.cursor.y))) {
      G.path = pathTo(G.reachable, G.cursor.x, G.cursor.y);
    } else G.path = null;
    event.preventDefault();
    renderForecast();
  } else if (event.key === 'Enter') {
    handleTileClick(G.cursor);
  } else if (event.key === 'Tab') {
    event.preventDefault();
    const ready = aliveHeroes().filter((h) => !h.acted);
    if (ready.length) {
      const idx = ready.findIndex((h) => h.id === G.selectedId);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
  } else if (['1', '2', '3', '4', '5'].includes(event.key)) {
    const hero = aliveHeroes()[Number(event.key) - 1];
    if (hero) selectUnit(hero);
  } else if (event.key === 'Escape') {
    G.abilityMode = false;
    G.pendingTargetId = null;
    $('help-screen').classList.add('hidden');
    updateUI();
  } else if (event.key === 'e' || event.key === 'E') {
    endPlayerTurn();
  } else if (event.key === 'u' || event.key === 'U') {
    undoMove();
  } else if (event.key === ' ') {
    event.preventDefault();
    waitUnit();
  }
});

async function waitUnit() {
  const unit = selected();
  if (!unit || unit.acted || G.busy || G.mode !== 'play' || G.phase !== 'player') return;
  logLine(`${unit.name} menunggu di ${terrainAt(G.map, unit.x, unit.y).name}.`);
  await finishUnitAction(unit);
}

function undoMove() {
  const unit = selected();
  if (!unit || !G.undo || G.undo.unitId !== unit.id || unit.acted || G.busy) return;
  unit.x = G.undo.x;
  unit.y = G.undo.y;
  unit.drawX = unit.x;
  unit.drawY = unit.y;
  unit.moved = false;
  G.undo = null;
  G.pendingTargetId = null;
  logLine(`Gerak ${unit.name} diurungkan.`);
  sound.select();
  refreshReachable();
  computeIntents(G.units, G.map);
  updateUI();
}

$('btn-start').addEventListener('click', () => { sound.unlock(); newGame(0); });
document.querySelectorAll('.map-btn').forEach((btn) => {
  btn.addEventListener('click', () => { sound.unlock(); newGame(Number(btn.dataset.map)); });
});
$('btn-attack').addEventListener('click', confirmAttack);
$('btn-cancel-attack').addEventListener('click', () => {
  G.pendingTargetId = null;
  updateUI();
});
$('btn-ability').addEventListener('click', useAbility);
$('btn-wait').addEventListener('click', waitUnit);
$('btn-undo').addEventListener('click', undoMove);
$('btn-end-turn').addEventListener('click', endPlayerTurn);
$('btn-restart').addEventListener('click', () => newGame(G.mapIndex));
$('btn-next').addEventListener('click', () => newGame(Math.min(MAPS.length - 1, G.mapIndex + 1)));
$('btn-retry').addEventListener('click', () => newGame(G.mapIndex));
$('btn-menu').addEventListener('click', showTitle);
$('btn-help').addEventListener('click', () => $('help-screen').classList.remove('hidden'));
$('btn-help-close').addEventListener('click', () => $('help-screen').classList.add('hidden'));
$('btn-sound').addEventListener('click', (event) => {
  const on = sound.toggle();
  event.currentTarget.textContent = on ? 'Suara: Hidup' : 'Suara: Mati';
});

// ---------- staged screenshot states (real game state, frozen clock) ----------

function place(unit, x, y, hp) {
  unit.x = x; unit.y = y;
  unit.drawX = x; unit.drawY = y;
  if (hp !== undefined) unit.hp = hp;
}

function stageShot(name) {
  G.frozenTime = 100;
  if (name === 'title') {
    showTitle();
    return;
  }
  if (name === 'battle') {
    newGame(0);
    G.turn = 3;
    G.kills = 1;
    place(byId('raka'), 5, 4, 29);
    place(byId('wulan'), 4, 4, 24);
    place(byId('sekar'), 3, 6, 22);
    place(byId('ayu'), 2, 5, 24);
    place(byId('bimo'), 4, 6, 25);
    byId('bimo').acted = true;
    byId('bimo').moved = true;
    const foePos = [[7, 4, 17], [8, 3, 26], [10, 2, 21], [8, 6, 22], [9, 5, 20], [10, 4, 27]];
    foes().forEach((foe, i) => place(foe, foePos[i][0], foePos[i][1], foePos[i][2]));
    G.log = [];
    logLine('Bimo menyerbu ke bukit selatan dan menunggu di sana.', 'good');
    logLine('Raka menahan mulut jembatan dengan perisainya.');
    logLine('Garda Bayangan terluka di ujung jembatan — Wulan mengunci target.');
    logLine('— Giliran 3: fase pemain —', 'sys');
    computeIntents(G.units, G.map);
    const battleIntents = ['wulan', 'raka', 'sekar', 'bimo', 'ayu', 'raka'];
    foes().forEach((foe, i) => { foe.intentId = battleIntents[i]; });
    selectUnit(byId('wulan'), true);
    G.pendingTargetId = foes()[0].id;
    G.cursor = { x: 7, y: 4 };
    G.hover = { x: 7, y: 4 };
    if (G.reachable && G.reachable.has(key(3, 2))) G.path = pathTo(G.reachable, 3, 2);
    $('phase-toast').classList.add('hidden');
    updateUI();
    return;
  }
  if (name === 'aoe') {
    newGame(2);
    G.turn = 5;
    G.kills = 2;
    place(byId('raka'), 6, 3, 26);
    place(byId('wulan'), 4, 3, 24);
    place(byId('sekar'), 7, 4, 20);
    place(byId('ayu'), 6, 6, 24);
    place(byId('bimo'), 7, 6, 23);
    byId('raka').shield = 6;
    byId('bimo').acted = true;
    byId('bimo').moved = true;
    const foePos = [[10, 4, 31], [9, 3, 15], [9, 5, 18], [10, 1, 21], [9, 6, 14], [8, 4, 19], [7, 2, 26], [11, 7, 21]];
    foes().forEach((foe, i) => place(foe, foePos[i][0], foePos[i][1], foePos[i][2]));
    G.log = [];
    logLine('Ayu menyembuhkan Bimo dan memberi buff ATK +3.', 'good');
    logLine('Raka memakai Benteng Hidup — perisai +6 DEF aktif.');
    logLine('Bimo menyerbu ke bukit dan menunggu di sana.', 'good');
    logLine('Sekar meledakkan Ledakan Shadow di gerbang benteng!', 'good');
    logLine('Empat musuh terbakar dalam area 3×3 — Kapten Segara ikut kena.', 'good');
    logLine('— Giliran 5: fase pemain —', 'sys');
    computeIntents(G.units, G.map);
    const aoeIntents = ['raka', 'sekar', 'bimo', 'wulan', 'ayu', 'sekar', 'wulan', 'ayu'];
    foes().forEach((foe, i) => { foe.intentId = aoeIntents[i]; });
    selectUnit(byId('sekar'), true);
    G.abilityMode = true;
    G.hover = { x: 9, y: 4 };
    G.cursor = { x: 9, y: 4 };
    addEffect('burst', 9, 4, { color: '#ff8c3a', dur: 0.85 });
    G.effects[G.effects.length - 1].born = G.frozenTime - 0.3;
    addEffect('ring', 9, 4, { color: '#ffb347', dur: 0.9 });
    G.effects[G.effects.length - 1].born = G.frozenTime - 0.35;
    addFloater(10, 4, '-9', '#ffb347', true);
    addFloater(9, 3, '-13', '#ffb347', true);
    addFloater(9, 5, '-13', '#ffb347', true);
    addFloater(8, 4, '-13', '#ffb347', true);
    // Late enough that the numbers have floated clear of the name pills.
    for (const floater of G.floaters) floater.born = G.frozenTime - 0.82;
    $('phase-toast').classList.add('hidden');
    updateUI();
    return;
  }
  if (name === 'victory') {
    newGame(2);
    G.turn = 8;
    G.kills = 6;
    place(byId('raka'), 9, 4, 27);
    place(byId('wulan'), 8, 3, 24);
    place(byId('sekar'), 8, 5, 19);
    place(byId('ayu'), 7, 4, 24);
    place(byId('bimo'), 10, 5, 22);
    const captain = foes().find((u) => u.cls === 'captain');
    place(captain, 10, 4, 0);
    captain.alive = false;
    foes().forEach((foe, i) => {
      if (foe !== captain && i % 2 === 0) foe.alive = false;
    });
    G.log = [];
    logLine('Wulan menembak jatuh Pemanah Menara dari bukit.', 'good');
    logLine('Ledakan Shadow Sekar membuka gerbang benteng.', 'good');
    logLine('Raka menahan serangan terakhir Kapten Segara.');
    logLine('Kapten Segara tumbang di gerbang benteng!', 'good');
    logLine('Benteng Terakhir kembali ke tangan penjaga shadow.', 'sys');
    computeIntents(G.units, G.map);
    selectUnit(byId('raka'), true);
    $('phase-toast').classList.add('hidden');
    showEnd(true, 'Kapten Segara tumbang di gerbang benteng. Kepulauan Shadow bebas kembali!');
    updateUI();
    return;
  }
  showTitle();
}

if (shotName) stageShot(shotName);
else showTitle();
renderLoop();
