// Benteng Shadow — tactics engine: movement ranges, paths, combat forecasts,
// damage resolution, enemy intent and the raider AI's move/attack planning.

import { BOARD_W, BOARD_H, CLASSES, terrainAt } from './data.js';

export function makeUnit(spec, team, x, y) {
  const base = CLASSES[spec.cls];
  return {
    id: spec.id || `${team}-${spec.cls}-${x}-${y}`,
    name: spec.name,
    cls: spec.cls,
    team,
    x, y,
    hp: base.hp, maxHp: base.hp,
    atk: base.atk, def: base.def, move: base.move,
    minRange: base.minRange, maxRange: base.maxRange, speed: base.speed,
    cooldown: 0, acted: false, moved: false,
    shield: 0, atkBuff: 0, chargeBonus: 0,
    alive: true, intentId: null,
    drawX: x, drawY: y, flash: 0, lungeX: 0, lungeY: 0,
  };
}

export const key = (x, y) => `${x},${y}`;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Effective attack range: standing on a hill extends ranged weapons by one.
export function rangeOf(unit, map) {
  const hill = terrainAt(map, unit.x, unit.y);
  const bonus = unit.maxRange > 1 && hill && hill.rangeBonus ? hill.rangeBonus : 0;
  return { min: unit.minRange, max: unit.maxRange + bonus, hillBonus: bonus };
}

export function canHitFrom(unit, map, fromX, fromY, target) {
  const probe = { ...unit, x: fromX, y: fromY };
  const r = rangeOf(probe, map);
  const d = Math.abs(fromX - target.x) + Math.abs(fromY - target.y);
  return d >= r.min && d <= r.max;
}

// Dijkstra over terrain costs. Enemies block passage; allies may be passed
// through but not stopped on. Returns Map key -> {cost, prev}.
export function reachableTiles(unit, map, units, movePoints) {
  const budget = movePoints === undefined ? unit.move : movePoints;
  const best = new Map();
  const start = key(unit.x, unit.y);
  best.set(start, { x: unit.x, y: unit.y, cost: 0, prev: null });
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    const known = best.get(key(cur.x, cur.y));
    if (!known || cur.cost > known.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const terrain = terrainAt(map, nx, ny);
      if (!terrain || !Number.isFinite(terrain.cost)) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.team !== unit.team) continue;
      const cost = cur.cost + terrain.cost;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x: nx, y: ny, cost, prev: key(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Tiles occupied by anyone (except the mover's own start) cannot be destinations.
  for (const [k, tile] of [...best]) {
    const occupant = unitAt(units, tile.x, tile.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let k = key(x, y);
  while (k && reachable.has(k)) {
    const tile = reachable.get(k);
    path.unshift({ x: tile.x, y: tile.y, cost: tile.cost });
    k = tile.prev;
  }
  return path;
}

// Tiles from which `unit` could strike at least one enemy after moving —
// used to paint the red threat ring around reachable ground.
export function attackTilesFrom(unit, map, units, reachable) {
  const foes = units.filter((u) => u.alive && u.team !== unit.team);
  const tiles = new Map();
  for (const tile of reachable.values()) {
    for (const foe of foes) {
      const r = rangeOf({ ...unit, x: tile.x, y: tile.y }, map);
      for (let dx = -r.max; dx <= r.max; dx++) {
        for (let dy = -r.max; dy <= r.max; dy++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d < r.min || d > r.max) continue;
          const tx = tile.x + dx, ty = tile.y + dy;
          if (inBoard(tx, ty)) tiles.set(key(tx, ty), { x: tx, y: ty });
        }
      }
      break; // range shape is the same regardless of which foe prompted it
    }
  }
  return tiles;
}

// Every standable tile at least one living enemy could strike on its next
// activation: union of each raider's reachable ground expanded by its weapon
// range. Painted as the red danger zone so positioning reads at a glance.
export function threatTiles(map, units) {
  const tiles = new Map();
  for (const foe of units.filter((u) => u.alive && u.team === 'enemy')) {
    const reachable = reachableTiles(foe, map, units);
    for (const tile of attackTilesFrom(foe, map, units, reachable).values()) {
      const terrain = terrainAt(map, tile.x, tile.y);
      if (terrain && Number.isFinite(terrain.cost)) tiles.set(key(tile.x, tile.y), tile);
    }
  }
  return tiles;
}

export function targetsInRange(unit, map, units, fromX, fromY) {
  const fx = fromX === undefined ? unit.x : fromX;
  const fy = fromY === undefined ? unit.y : fromY;
  return units.filter((u) => u.alive && u.team !== unit.team && canHitFrom(unit, map, fx, fy, u));
}

// Full combat forecast shown before the player commits: damage, hit chance,
// crit chance, terrain bonuses on both sides, and the counter-attack.
export function forecast(attacker, defender, map, opts = {}) {
  const atkTerrain = terrainAt(map, attacker.x, attacker.y);
  const defTerrain = terrainAt(map, defender.x, defender.y);
  const atkPower = attacker.atk + (attacker.atkBuff || 0) + (attacker.chargeBonus || 0) + (opts.bonusAtk || 0);
  const defPower = defender.def + (defTerrain ? defTerrain.def : 0) + (defender.shield || 0);
  let damage = Math.max(1, atkPower - defPower);
  const critChance = opts.guaranteedCrit ? 100 : 8 + Math.max(0, attacker.speed - defender.speed) * 2;
  const critDamage = Math.round(damage * 1.6);
  let hitChance = 92 - (defTerrain ? defTerrain.avoid : 0) + Math.max(0, attacker.speed - defender.speed);
  if (opts.guaranteedHit) hitChance = 100;
  hitChance = Math.max(45, Math.min(100, hitChance));
  const lethal = damage >= defender.hp;

  let counter = null;
  const canCounter = !opts.noCounter && defender.alive && !lethal &&
    canHitFrom(defender, map, defender.x, defender.y, attacker);
  if (canCounter) {
    const counterAtk = defender.atk + (defender.atkBuff || 0);
    const counterDef = attacker.def + (atkTerrain ? atkTerrain.def : 0) + (attacker.shield || 0);
    counter = {
      damage: Math.max(1, counterAtk - counterDef),
      hitChance: Math.max(45, Math.min(100, 92 - (atkTerrain ? atkTerrain.avoid : 0))),
      lethal: Math.max(1, counterAtk - counterDef) >= attacker.hp,
    };
  }
  return {
    damage, critDamage, critChance, hitChance, lethal, counter,
    atkTerrainName: atkTerrain ? atkTerrain.name : '—',
    defTerrainName: defTerrain ? defTerrain.name : '—',
    defTerrainBonus: defTerrain ? defTerrain.def : 0,
    defAvoid: defTerrain ? defTerrain.avoid : 0,
    hillRange: rangeOf(attacker, map).hillBonus > 0,
  };
}

// Resolve one strike with the seeded RNG. Returns an event describing what
// happened so the UI can animate numbers, log lines and sound.
export function resolveStrike(attacker, defender, map, rng, opts = {}) {
  const fc = forecast(attacker, defender, map, opts);
  const hitRoll = rng() * 100;
  if (hitRoll >= fc.hitChance) {
    return { hit: false, crit: false, damage: 0, killed: false, forecast: fc };
  }
  const crit = rng() * 100 < fc.critChance;
  const damage = crit ? fc.critDamage : fc.damage;
  defender.hp = Math.max(0, defender.hp - damage);
  const killed = defender.hp <= 0;
  if (killed) defender.alive = false;
  return { hit: true, crit, damage, killed, forecast: fc };
}

// Which hero each raider currently intends to hunt — drawn as an intent bubble
// above the enemy so the player can plan around incoming damage.
export function computeIntents(units, map) {
  const heroes = units.filter((u) => u.alive && u.team === 'player');
  for (const foe of units.filter((u) => u.alive && u.team === 'enemy')) {
    let best = null, bestScore = -Infinity;
    for (const hero of heroes) {
      const reachable = reachableTiles(foe, map, units);
      let canStrike = false;
      for (const tile of reachable.values()) {
        if (canHitFrom(foe, map, tile.x, tile.y, hero)) { canStrike = true; break; }
      }
      const score = (canStrike ? 100 : 0) - manhattan(foe, hero) * 3 + (hero.maxHp - hero.hp) * 0.6
        + (hero.cls === 'healer' || hero.cls === 'mage' ? 8 : 0);
      if (score > bestScore) { bestScore = score; best = hero; }
    }
    foe.intentId = best ? best.id : null;
  }
}

// Plan one enemy activation: choose a destination tile and (optionally) a
// target, preferring kills, then damage, then defensive terrain, while
// archers keep their distance and the captain holds the fort ground.
export function planEnemyMove(foe, map, units, objective) {
  const heroes = units.filter((u) => u.alive && u.team === 'player');
  if (!heroes.length) return { path: [{ x: foe.x, y: foe.y }], target: null };
  const reachable = reachableTiles(foe, map, units);
  let best = null;

  for (const tile of reachable.values()) {
    const terrain = terrainAt(map, tile.x, tile.y);
    const terrainScore = terrain.def * 2.2 + terrain.avoid * 0.08 + (terrain.heal ? 1.5 : 0);
    let nearest = Infinity;
    for (const hero of heroes) nearest = Math.min(nearest, Math.abs(tile.x - hero.x) + Math.abs(tile.y - hero.y));

    let tileBestTarget = null, tileBestValue = -Infinity;
    for (const hero of heroes) {
      if (!canHitFrom(foe, map, tile.x, tile.y, hero)) continue;
      const ghost = { ...foe, x: tile.x, y: tile.y };
      const fc = forecast(ghost, hero, map);
      let value = fc.damage * (fc.hitChance / 100) * 4;
      if (fc.lethal) value += 60;
      if (hero.cls === 'healer' || hero.cls === 'mage') value += 7;
      value += (hero.maxHp - hero.hp) * 0.35;
      if (fc.counter) value -= fc.counter.damage * (fc.counter.hitChance / 100) * 2.4;
      if (value > tileBestValue) { tileBestValue = value; tileBestTarget = hero; }
    }

    let score;
    if (tileBestTarget) {
      score = 100 + tileBestValue + terrainScore;
      if (foe.minRange >= 2) score += Math.min(nearest, 4) * 1.6; // archers keep distance
    } else {
      // No strike available: close the distance, favouring cover on the way.
      score = -nearest * 6 + terrainScore;
      if (objective && objective.kind === 'hold') {
        // Raiders rush the fort tile in the hold map.
        const fortDist = Math.abs(tile.x - objective.x) + Math.abs(tile.y - objective.y);
        score += -fortDist * 7 + (fortDist === 0 ? 90 : 0);
      }
      if (foe.cls === 'captain') score -= Math.abs(tile.x - foe.x) + Math.abs(tile.y - foe.y) * 2;
    }
    if (!best || score > best.score) {
      best = { score, tile, target: tileBestTarget };
    }
  }

  const path = pathTo(reachable, best.tile.x, best.tile.y);
  return { path: path.length ? path : [{ x: foe.x, y: foe.y }], target: best.target, dest: best.tile };
}

// Star rating for a cleared map: speed against par and heroes left standing.
export function starRating(turnsUsed, parTurns, heroesAlive, heroesTotal) {
  let stars = 1;
  if (turnsUsed <= parTurns + 2) stars += 1;
  if (turnsUsed <= parTurns && heroesAlive === heroesTotal) stars += 1;
  else if (heroesAlive >= heroesTotal - 1 && turnsUsed <= parTurns + 1 && stars < 3) stars = Math.max(stars, 2);
  return Math.min(3, stars);
}

// Small deterministic RNG so staged screenshots and replays agree.
export function seededRng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
