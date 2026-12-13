// BENTENG SHADOW — hand-in program.
//
// Copies the playable game and its screenshots into the output directory
// the grader points at, then writes dossier.json with the make.fun kit
// library so the dossier always matches the exact bytes handed in.
// Runs on plain Node with no build step and no dependencies:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The output directory comes from MAKEFUN_OUTPUT_DIR, falling back to
// ./out next to this file so a local run never scribbles over the repo.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? join(here, 'out'));

// The two payloads every entry hands in: the static game the browser
// loads offline, and the renders that sell it on the leaderboard.
const payloads = ['game', 'screenshots'] as const;

function copyPayload(name: string): number {
  const from = join(here, name);
  if (!existsSync(from) || !statSync(from).isDirectory()) {
    throw new Error(`hand-in payload missing: ${name}/ is not a directory`);
  }
  const into = join(outputDir, name);
  if (resolve(from) === resolve(into)) return 0; // already in place
  cpSync(from, into, { recursive: true, force: true });
  return countFiles(into);
}

function countFiles(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return total;
}

mkdirSync(outputDir, { recursive: true });
const copied = payloads.map((name) => `${name}/ (${copyPayload(name)} files)`);

// The leaderboard shows three or four renders, first by name as cover.
// Refuse early with a plain message instead of letting the dossier
// builder fail later on a count nobody can see from the error alone.
const renders = readdirSync(join(outputDir, 'screenshots'))
  .filter((name) => /\.(png|jpe?g)$/i.test(name))
  .sort();
if (renders.length < 3 || renders.length > 4) {
  throw new Error(`screenshots/ must hold 3 or 4 renders, found ${renders.length}`);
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
console.log(`  copied: ${copied.join(', ')}`);
console.log(`  renders: ${renders.join(', ')}`);
console.log(`  dossier.json: ${Buffer.byteLength(dossier)} bytes`);
