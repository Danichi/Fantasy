import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const creatureDir = join(root, 'public', 'assets', 'vendor', 'creatures');
mkdirSync(creatureDir, { recursive: true });

const creatureAssets = [
  ['stag.glb', 'https://raw.githubusercontent.com/Master-Coder-Sudo/Claude-gaming-world/main/public/models/creatures/stag.glb'],
  ['goblin.glb', 'https://raw.githubusercontent.com/Master-Coder-Sudo/Claude-gaming-world/main/public/models/creatures/goblin.glb'],
];

for (const [filename, url] of creatureAssets) {
  const target = join(creatureDir, filename);
  if (existsSync(target)) continue;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    writeFileSync(target, Buffer.from(await res.arrayBuffer()));
  } catch (error) {
    console.warn('[visual-assets] Could not fetch creature ' + filename + ':', error);
  }
}
