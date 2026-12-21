// Read the app's data.json (Gluminou/ogame-data) with the reports in clear text.
//   node tools/donnees.mjs [path/to/data.json] > clair.json
// Since 1.23.0 the spy reports (og_targets) and combat reports (og_hist) are stored compressed: each item has
// z = LZString.compressToUTF16(text) instead of text. This prints the same file with text put back in each item.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const LZString = createRequire(import.meta.url)('../src/lz-string.js');
const file = process.argv[2] || 'data.json';
const doc = JSON.parse(readFileSync(file, 'utf8'));
const data = doc.data || doc;
for (const k of ['og_targets', 'og_hist']) {
  if (typeof data[k] !== 'string') continue;
  const list = JSON.parse(data[k]).map(x => {
    if (!x || typeof x !== 'object' || typeof x.z !== 'string' || typeof x.text === 'string') return x;
    const o = { ...x, text: LZString.decompressFromUTF16(x.z) }; delete o.z; return o;
  });
  data[k] = list; // a list, no longer a JSON string, so it can be read directly
}
process.stdout.write(JSON.stringify(doc, null, 1) + '\n');
