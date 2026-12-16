// Reading the spreadsheet of businesses (no database needed). Run with: npm test
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const { parse } = require('../bulk-invites.js');
const fx = f => fs.readFileSync(path.join(__dirname, 'fixtures', f));

test('the real 150-business workbook is read completely', () => {
  const ex = parse.extract(parse.readFile(fx('Debone_Verify_150_Business_Contacts.xlsx')));
  assert.equal(ex.contacts.length, 150); assert.equal(ex.contacts.filter(c => c.bad).length, 0);
  assert.equal(new Set(ex.contacts.map(c => c.email)).size, 150);
  assert.deepEqual(ex.contacts[0], { n: 2, business: 'Glorious Business Center', email: 'gloriouscafe@gmail.com', bad: '' });
});

test('columns are found by their heading in any order, and messy cells are cleaned or flagged', () => {
  const c = parse.extract(parse.readFile(fx('messy-contacts.xlsx'))).contacts, by = e => c.find(x => x.email === e);
  assert.equal(by('ade@gmail.com').business, 'Ade & Sons "Cyber" <Cafe>'); // trimmed, lower-cased, text kept as typed
  assert.match(c.find(x => x.business === 'Typo Ltd').bad, /did you mean a@gmail\.com/);
  assert.ok(c.find(x => x.business === 'Bad Row').bad); assert.ok(c.find(x => x.business === 'Dots').bad);
  assert.equal(by('joy@yahoo.com').business, 'Joy Centre'); // "mailto:" and a second address in the cell: the first one wins
  assert.equal(c.filter(x => x.email === 'ade@gmail.com').length, 2); // duplicates are kept here and removed later by the server check
});

test('a list with no heading row is understood from what is inside the columns', () => {
  const ex = parse.extract([['Chidi Digital', 'chidi@x.com'], ['Bola Print', 'bola@y.com.ng']]);
  assert.deepEqual(ex.contacts.map(c => [c.business, c.email]), [['Chidi Digital', 'chidi@x.com'], ['Bola Print', 'bola@y.com.ng']]);
});

test('CSV: quotes, semicolons, a byte-order mark and line breaks inside a cell', () => {
  const rows = parse.readFile(Buffer.from('\uFEFFBusiness Name;Email Address\r\n"Quote, Inc";q@x.com\r\n"Multi\nline";m@x.com\r\n'));
  assert.deepEqual(parse.extract(rows).contacts.map(c => [c.business, c.email]), [['Quote, Inc', 'q@x.com'], ['Multi line', 'm@x.com']]);
});

test('unreadable or unsuitable files give a clear message, never a crash', () => {
  assert.throws(() => parse.readFile(Buffer.from('PK\x03\x04 not really a zip')), e => /could not read that Excel file/.test(e.user));
  assert.throws(() => parse.readFile(Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0, 0, 0, 0])), e => /\.xls/.test(e.user));
  assert.match(parse.extract([['Name', 'Phone'], ['A', '080']]).error, /column of email addresses/);
});

test('the invitation email speaks to the business, escapes its name and carries the link and the unsubscribe line', () => {
  const mail = require('../mailer.js').create({ MAIL_TRANSPORT: 'test', MAIL_FROM: 'DEBONE <hello@test.com>' });
  const e = parse.buildEmail(mail, { business: 'Ade <script>&Sons', email: 'ade@x.com', url: 'https://s.test/app.html?agent=TOK', optoutUrl: 'https://s.test/unsubscribe.html?t=TOK', expires: Date.UTC(2027, 0, 20), domain: 's.test' });
  assert.match(e.subject, /^Ade <script>&Sons: your personal invitation/); assert.ok(!e.html.includes('<script>')); assert.match(e.html, /Ade &lt;script&gt;&amp;Sons/);
  for (const part of [e.html, e.text]) { assert.ok(part.includes('https://s.test/app.html?agent=TOK')); assert.ok(part.includes('ade@x.com')); assert.match(part, /20 January 2027/); assert.ok(part.includes('unsubscribe.html?t=TOK') || /Unsubscribe/.test(part)); }
  assert.ok(e.html.includes('Claim my agent account')); assert.ok(!/You received this because of activity on your DEBONE/.test(e.html)); // not the "you have an account" footer
});
