// Checks that every entry in tools/ascension-manifest.json has a real file under media/lclips (local staging copy).
import { readFileSync, statSync } from 'node:fs';
const root = new URL('..', import.meta.url);
const man = JSON.parse(readFileSync(new URL('tools/ascension-manifest.json', root), 'utf8'));
const bad = man.filter(m => { try { return statSync(new URL('media/' + m.file, root)).size === 0; } catch { return true; } });
console.log(`${man.length - bad.length} of ${man.length} manifest entries resolve to a real file under media/lclips`);
if (bad.length) { console.log('Missing: ' + bad.map(m => m.id).join(', ')); process.exit(1); }
