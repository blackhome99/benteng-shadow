// BENTENG SHADOW — hand-in program.
//
// Copies the playable game into the output directory the grader points
// at, decodes the leaderboard renders from embedded base64 text (so the
// entry needs no binary files in the repo), then writes dossier.json
// with the make.fun kit library so the dossier always matches the exact
// bytes handed in. Plain Node, no build step, no dependencies:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The output directory comes from MAKEFUN_OUTPUT_DIR, falling back to
// ./out next to this file so a local run never scribbles over the repo.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { RENDERS } from './screenshots-data.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? join(here, 'out'));

mkdirSync(outputDir, { recursive: true });

// Payload one: the static game the browser loads offline.
const gameFrom = join(here, 'game');
if (!existsSync(gameFrom) || !statSync(gameFrom).isDirectory()) {
  throw new Error('hand-in payload missing: game/ is not a directory');
}
const gameInto = join(outputDir, 'game');
if (resolve(gameFrom) !== resolve(gameInto)) {
  cpSync(gameFrom, gameInto, { recursive: true, force: true });
}

// Payload two: the renders that sell the game on the leaderboard,
// decoded from text so a text-only repo still hands in real images.
// The first render by name becomes the cover, so names carry order.
const shotsInto = join(outputDir, 'screenshots');
mkdirSync(shotsInto, { recursive: true });
const renders = Object.keys(RENDERS).sort();
for (const name of renders) {
  writeFileSync(join(shotsInto, name), Buffer.from(RENDERS[name], 'base64'));
}
if (renders.length < 3 || renders.length > 4) {
  throw new Error(`screenshots must hold 3 or 4 renders, found ${renders.length}`);
}

// Caps mirror the bounty gate: the text budget shapes the dossier bytes,
// the rest only refuse input the scorer would refuse anyway, so a local
// failure here means the same failure at scoring time — never a surprise.
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(`BENTENG SHADOW hand-in ready in ${outputDir}`);
console.log(`  game files: ${readdirSync(gameInto, { recursive: true }).length}`);
console.log(`  renders: ${renders.join(', ')}`);
console.log(`  dossier.json: ${Buffer.byteLength(dossier)} bytes`);
