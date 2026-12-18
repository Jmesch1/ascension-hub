// Upload the clips listed in tools/ascension-manifest.json from media/<file>
// to the private Supabase `media` bucket, overwriting what's there.
// Needs the service key in .env.local (gitignored):  SUPABASE_SERVICE_KEY=...
// Usage: node tools/upload-clips.mjs [--dry-run]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const URL_ = 'https://nbrmvxnklnyomouttato.supabase.co';
const dry = process.argv.includes('--dry-run');

const envFile = path.join(root, '.env.local');
const env = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : '';
const key = (env.match(/^SUPABASE_SERVICE_KEY=(.+)$/m)?.[1] || '').trim().replace(/^["']|["']$/g, '');
if (!key && !dry) { console.error('No SUPABASE_SERVICE_KEY in .env.local'); process.exit(1); }

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'tools/ascension-manifest.json'), 'utf8'));
const auth = { Authorization: `Bearer ${key}`, apikey: key };

let ok = 0; const failed = [];
for (const { file } of manifest) {
  const local = path.join(root, 'media', file);
  if (!fs.existsSync(local)) { failed.push(`${file}: no local file`); continue; }
  const body = fs.readFileSync(local);
  if (dry) { ok++; continue; }
  const res = await fetch(`${URL_}/storage/v1/object/media/${file}`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'video/mp4', 'x-upsert': 'true', 'Cache-Control': 'max-age=3600' },
    body,
  });
  if (res.ok) { ok++; process.stdout.write(`\r${ok}/${manifest.length} uploaded`); }
  else failed.push(`${file}: HTTP ${res.status} ${(await res.text()).slice(0, 120)}`);
}
console.log(`\n${dry ? 'Dry run: ' : ''}${ok} of ${manifest.length} ${dry ? 'ready to upload' : 'uploaded'}`);

// Verify: list lclips/ in the bucket and compare byte sizes with the local files.
if (!dry && key) {
  const res = await fetch(`${URL_}/storage/v1/object/list/media`, {
    method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix: 'lclips/', limit: 1000 }),
  });
  const list = res.ok ? await res.json() : [];
  const size = Object.fromEntries(list.map(o => [o.name, o.metadata?.size]));
  let match = 0;
  for (const { file } of manifest) {
    const name = path.basename(file);
    const local = path.join(root, 'media', file);
    if (fs.existsSync(local) && size[name] === fs.statSync(local).size) match++;
    else failed.push(`${file}: bucket size ${size[name] ?? 'missing'} != local`);
  }
  console.log(`Verified: ${match} of ${manifest.length} match the local file size in the bucket`);
}
if (failed.length) { console.log('Problems:\n' + [...new Set(failed)].join('\n')); process.exit(1); }
