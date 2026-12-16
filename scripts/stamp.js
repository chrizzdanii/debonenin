/* Adds ?v=<content hash> to every local .js/.css reference in public/*.html, so the files can be cached for a year and
   still update the moment they change. Run `npm run stamp` before every deploy (a test fails if you forget).
   `node scripts/stamp.js --check` only checks. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const dir = path.join(__dirname, '..', 'public'), check = process.argv.includes('--check');
const hashOf = f => crypto.createHash('sha1').update(fs.readFileSync(path.join(dir, f))).digest('hex').slice(0, 8);
let stale = [], changed = 0;
for (const page of fs.readdirSync(dir).filter(f => f.endsWith('.html'))) {
  const s = fs.readFileSync(path.join(dir, page), 'utf8');
  const out = s.replace(/((?:src|href)=")\/([a-z0-9._-]+\.(?:js|css))(?:\?v=[0-9a-f]+)?(")/gi, (m, a, f, z) => fs.existsSync(path.join(dir, f)) ? a + '/' + f + '?v=' + hashOf(f) + z : m);
  if (out !== s) { stale.push(page); if (!check) { fs.writeFileSync(path.join(dir, page), out); changed++; } }
}
if (check) { if (stale.length) { console.error('Stale asset versions in: ' + stale.join(', ') + '\nRun: npm run stamp'); process.exit(1); } console.log('Asset versions are current.'); }
else console.log('Stamped ' + changed + ' page(s).');
