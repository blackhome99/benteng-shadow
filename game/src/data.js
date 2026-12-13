// Benteng Shadow — game data: terrain rules, unit classes, and the three campaign maps.

export const BOARD_W = 12;
export const BOARD_H = 9;

// Terrain table: movement cost (Infinity = impassable), defence bonus, and the
// label the interface shows so positioning decisions are readable at a glance.
export const TERRAIN = {
  '.': { name: 'Padang', cost: 1, def: 0, avoid: 0 },
  R: { name: 'Jalan Batu', cost: 1, def: 0, avoid: 0 },
  F: { name: 'Hutan Shadow', cost: 2, def: 2, avoid: 15 },
  H: { name: 'Bukit', cost: 2, def: 1, avoid: 10, rangeBonus: 1 },
  '~': { name: 'Sungai', cost: Infinity, def: 0, avoid: 0 },
  '=': { name: 'Jembatan', cost: 1, def: 0, avoid: 0 },
  V: { name: 'Desa', cost: 1, def: 1, avoid: 5, heal: 6 },
  B: { name: 'Benteng', cost: 1, def: 3, avoid: 10, heal: 4 },
  '^': { name: 'Batu Karang', cost: Infinity, def: 0, avoid: 0 },
};

// Five player classes with distinct silhouettes and one signature ability each,
// plus the shadow-raider roster the enemy AI fields against them.
export const CLASSES = {
  knight: {
    label: 'Ksatria Benteng', hp: 34, atk: 11, def: 7, move: 4, minRange: 1, maxRange: 1, speed: 5,
    weapon: 'Pedang & Perisai', color: '#3e7cb1', accent: '#ffd23e',
    ability: { name: 'Benteng Hidup', cooldown: 3, kind: 'shield',
      desc: 'Perisai cahaya: +6 DEF dan pulih 5 HP untuk diri sendiri dan sekutu bersebelahan.' },
  },
  archer: {
    label: 'Pemanah Shadow', hp: 24, atk: 10, def: 4, move: 5, minRange: 2, maxRange: 3, speed: 8,
    weapon: 'Busur Panjang', color: '#5a9367', accent: '#ffe8a3',
    ability: { name: 'Tembakan Presisi', cooldown: 3, kind: 'snipe',
      desc: 'Satu tembakan jangkauan 2–5 yang pasti kena dan selalu kritikal.' },
  },
  mage: {
    label: 'Penyihir Ember', hp: 22, atk: 13, def: 3, move: 4, minRange: 1, maxRange: 2, speed: 6,
    weapon: 'Tongkat Ember', color: '#9d4edd', accent: '#ffb347',
    ability: { name: 'Ledakan Shadow', cooldown: 4, kind: 'aoe',
      desc: 'Ledakan area 3×3 di jangkauan 1–3: semua musuh di dalamnya terbakar.' },
  },
  healer: {
    label: 'Penyembuh Daun', hp: 24, atk: 7, def: 4, move: 5, minRange: 1, maxRange: 2, speed: 7,
    weapon: 'Tongkat Daun', color: '#e8b4b8', accent: '#7ee787',
    ability: { name: 'Cahaya Pulih', cooldown: 3, kind: 'heal',
      desc: 'Pulihkan 12 HP semua sekutu dalam radius 2 dan beri +3 ATK satu giliran.' },
  },
  rider: {
    label: 'Penunggang Angin', hp: 28, atk: 10, def: 5, move: 7, minRange: 1, maxRange: 1, speed: 9,
    weapon: 'Tombak Serbu', color: '#e2603f', accent: '#fff3c4',
    ability: { name: 'Serbuan Angin', cooldown: 3, kind: 'charge',
      desc: 'Bergerak lagi sejauh gerak penuh; serangan berikutnya +6 damage.' },
  },
  raider: {
    label: 'Perampok Bayangan', hp: 26, atk: 10, def: 4, move: 5, minRange: 1, maxRange: 1, speed: 6,
    weapon: 'Golok Gelap', color: '#4a3b52', accent: '#c77dff',
    ability: { name: 'Sayatan Gelap', cooldown: 99, kind: 'none', desc: '—' },
  },
  shadowArcher: {
    label: 'Pemanah Kabut', hp: 21, atk: 9, def: 3, move: 5, minRange: 2, maxRange: 3, speed: 8,
    weapon: 'Busur Kabut', color: '#3d5a5c', accent: '#a8dadc',
    ability: { name: 'Panah Kabut', cooldown: 99, kind: 'none', desc: '—' },
  },
  fogMage: {
    label: 'Penyihir Kabut', hp: 20, atk: 12, def: 2, move: 4, minRange: 1, maxRange: 2, speed: 6,
    weapon: 'Tongkat Kabut', color: '#5e548e', accent: '#caf0f8',
    ability: { name: 'Semburan Kabut', cooldown: 99, kind: 'none', desc: '—' },
  },
  wildRider: {
    label: 'Penunggang Liar', hp: 27, atk: 11, def: 4, move: 7, minRange: 1, maxRange: 1, speed: 9,
    weapon: 'Tombak Liar', color: '#6d3b47', accent: '#ffb3ab',
    ability: { name: 'Serbuan Liar', cooldown: 99, kind: 'none', desc: '—' },
  },
  captain: {
    label: 'Kapten Segara', hp: 46, atk: 14, def: 8, move: 4, minRange: 1, maxRange: 1, speed: 7,
    weapon: 'Kapak Segara', color: '#2b1d3a', accent: '#ff5964',
    ability: { name: 'Amukan Segara', cooldown: 99, kind: 'none', desc: '—' },
  },
};

// The five guardians of the dusk isles, in turn-order display order.
export const HEROES = [
  { id: 'raka', name: 'Raka', cls: 'knight' },
  { id: 'wulan', name: 'Wulan', cls: 'archer' },
  { id: 'sekar', name: 'Sekar', cls: 'mage' },
  { id: 'ayu', name: 'Ayu', cls: 'healer' },
  { id: 'bimo', name: 'Bimo', cls: 'rider' },
];

// Three maps, each 12×9. Rows are terrain glyphs from TERRAIN above; spawns
// place heroes on the west bank and raiders pressing in from the east.
export const MAPS = [
  {
    name: 'Jembatan Shadow',
    objective: 'Kalahkan semua perampok bayangan sebelum mereka menyeberangi sungai.',
    objectiveShort: 'Kalahkan semua perampok bayangan.',
    objectiveKind: 'rout',
    parTurns: 7,
    rows: [
      '..F...~..F..',
      '.F..H.~.F.H.',
      '....F.~....F',
      '..H...~..H..',
      'RRRRRR=RRRRR',
      '....F.~..F..',
      '.V..H.~.H...',
      '..F...~...F.',
      '...F..~.F...',
    ],
    heroes: [[1, 3], [0, 5], [1, 6], [0, 3], [2, 4]],
    enemies: [
      { cls: 'raider', name: 'Garda Bayangan', x: 8, y: 4 },
      { cls: 'raider', name: 'Perampok Sungai', x: 9, y: 3 },
      { cls: 'shadowArcher', name: 'Pemanah Kabut', x: 10, y: 2 },
      { cls: 'raider', name: 'Penyergap Rawa', x: 9, y: 6 },
      { cls: 'fogMage', name: 'Penyihir Kabut', x: 10, y: 5 },
      { cls: 'wildRider', name: 'Penunggang Liar', x: 11, y: 4 },
    ],
  },
  {
    name: 'Desa Kabut',
    objective: 'Tahan benteng desa selama 6 giliran — jangan biarkan musuh merebut tile benteng.',
    objectiveShort: 'Tahan benteng desa 6 giliran.',
    objectiveKind: 'hold',
    holdTurns: 6,
    parTurns: 6,
    rows: [
      '.F...^...F..',
      '..H..F..H.F.',
      '.F.V...V..H.',
      '...F.B.F....',
      'RRRRRBR..F..',
      '...F...F.H..',
      '.H.V.F.V....',
      '..F..H...F..',
      '.F....^...F.',
    ],
    heroes: [[4, 4], [3, 3], [3, 5], [4, 6], [2, 4]],
    enemies: [
      { cls: 'raider', name: 'Perampok Utara', x: 9, y: 2 },
      { cls: 'shadowArcher', name: 'Pemanah Kabut', x: 10, y: 3 },
      { cls: 'wildRider', name: 'Penunggang Liar', x: 11, y: 4 },
      { cls: 'raider', name: 'Perampok Selatan', x: 9, y: 6 },
      { cls: 'fogMage', name: 'Penyihir Kabut', x: 10, y: 5 },
      { cls: 'raider', name: 'Penyergap Kabut', x: 8, y: 7 },
      { cls: 'shadowArcher', name: 'Pemanah Senyap', x: 11, y: 1 },
    ],
  },
  {
    name: 'Benteng Terakhir',
    objective: 'Rebut benteng batu dan kalahkan Kapten Segara di gerbangnya.',
    objectiveShort: 'Kalahkan Kapten Segara di gerbang benteng.',
    objectiveKind: 'captain',
    parTurns: 9,
    rows: [
      '..F..~..F.BB',
      '.H...~.F..BB',
      '...F.~....B.',
      '..H..~.H.F..',
      'RRRRR=RRRRBR',
      '....F~..F...',
      '.V.H.~.H..F.',
      '..F..~...H..',
      '...F.~.F....',
    ],
    heroes: [[1, 4], [0, 3], [1, 6], [0, 5], [2, 3]],
    enemies: [
      { cls: 'captain', name: 'Kapten Segara', x: 10, y: 4 },
      { cls: 'raider', name: 'Pengawal Gerbang', x: 9, y: 3 },
      { cls: 'raider', name: 'Pengawal Benteng', x: 9, y: 5 },
      { cls: 'shadowArcher', name: 'Pemanah Menara', x: 10, y: 1 },
      { cls: 'fogMage', name: 'Penyihir Segara', x: 9, y: 6 },
      { cls: 'wildRider', name: 'Penunggang Liar', x: 8, y: 4 },
      { cls: 'raider', name: 'Perampok Sungai', x: 7, y: 2 },
      { cls: 'shadowArcher', name: 'Pemanah Kabut', x: 11, y: 7 },
    ],
  },
];

export function terrainAt(map, x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return TERRAIN[map.rows[y][x]];
}

export function glyphAt(map, x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return map.rows[y][x];
}
