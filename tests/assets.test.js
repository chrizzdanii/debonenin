// Cached files must carry a version stamp that matches their content, or customers keep old code after a deploy.
const test = require('node:test'), assert = require('node:assert'), { spawnSync } = require('child_process'), path = require('path'), fs = require('fs');
test('every script and stylesheet reference is stamped with its current version (run: npm run stamp)', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'stamp.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});
test('the web fonts never block the first paint, and the installed app opens the real app address', () => {
  const root = path.join(__dirname, '..', 'public');
  for (const f of fs.readdirSync(root).filter(f => f.endsWith('.html'))) assert.ok(!/<link[^>]+fonts\.googleapis\.com\/css2/.test(fs.readFileSync(path.join(root, f), 'utf8')), f + ' has a blocking font link');
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8')).start_url, '/app');
});
