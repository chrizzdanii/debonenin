// Format rules for numbers customers type in (validators.js) and the matching copy used by the form in public/manual.js. No database needed. Run with: npm test
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const V = require('../validators');

// load the form script in a sandbox so we can run its own copy of the rule
const sandbox = { window: {}, document: { addEventListener() {} }, console, crypto: {}, location: {} };
vm.createContext(sandbox); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'manual.js'), 'utf8'), sandbox);
const MAN = sandbox.window.MAN;

const GOOD = ['LA482910375628104', 'la 482910375628104', 'ab-482910375628104', ' FC 901234567812345 '];
const SHAPE = ['', '1', '55', '1234', 'NPC123', 'LA48291037562810', 'LA4829103756281045', 'L1482910375628104', '12482910375628104', 'LA48291037562810X', 'LA4829103756281O4'];
const FAKE = ['AB123456789012345', 'AB000000000000000', 'AB111111111111111', 'AB987654321098765', 'AB121212121212121', 'AB123123123123123'];

test('a real-looking NPC certificate number (2 letters + 15 digits) is accepted and tidied', () => {
  for (const g of GOOD) { const r = V.npcNumber(g); assert.ok(r.v, g); assert.match(r.v, /^[A-Z]{2}\d{15}$/); }
  assert.equal(V.npcNumber('la 482910375628104').v, 'LA482910375628104');
});
test('random numbers like 1234, wrong lengths and obvious patterns are refused', () => {
  for (const b of SHAPE) assert.match(V.npcNumber(b).err || '', /17 characters/, JSON.stringify(b));
  for (const b of FAKE) assert.match(V.npcNumber(b).err || '', /real NPC/, b);
});
test('the form script and the server agree on every sample', () => {
  for (const x of [...GOOD, ...SHAPE, ...FAKE]) { const a = V.npcNumber(x), b = MAN.checkNpc(x); assert.equal(!!a.err, !!b.err, JSON.stringify(x)); if (a.err) assert.equal(a.err, b.err); else assert.equal(a.v, b.v); }
  for (const x of ['500001', '1234', '000000', '12345a', '50 00 01']) { const a = V.postalCode(x), b = MAN.checkPostal(x); assert.equal(!!a.err, !!b.err, x); }
});
test('postal codes are 6 digits; real days only; place names need letters', () => {
  assert.equal(V.postalCode('500001').v, '500001'); assert.ok(V.postalCode('1234').err); assert.ok(V.postalCode('000000').err);
  assert.equal(V.realDay(1990, 2, 28), true); assert.equal(V.realDay(1990, 2, 31), false); assert.equal(V.realDay(2999, 1, 1), false); assert.equal(V.realDay(1850, 1, 1), false);
  assert.equal(V.looksLikeText('Ikeja'), true); assert.equal(V.looksLikeText('x'), false); assert.equal(V.looksLikeText('123'), false);
});
