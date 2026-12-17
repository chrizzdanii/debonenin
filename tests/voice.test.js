// Voice and smart finder: wrong spelling, scrambled word order and everyday wording must still find the right page. Run with: npm test
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {}, localStorage: { getItem() { return null; }, setItem() {} }, ME: { admin: false }, PAGES: [
  { id: 'nin', t: 'NIN Verification', i: 'finger' }, { id: 'bvn', t: 'BVN Verification', i: 'x' }, { id: 'bvnret', t: 'BVN Retrieval by Phone', i: 'x' }, { id: 'phone', t: 'NIN via Phone', i: 'x' },
  { id: 'ipe', t: 'IPE Clearance', i: 'x' }, { id: 'validation', t: 'NIN Validation', i: 'x' }, { id: 'personalization', t: 'NIN Personalisation', i: 'x' }, { id: 'demo', t: 'NIN Demographic', i: 'x' }],
  NAV: () => [['MAIN', [['dashboard', 'Dashboard', 'dash']]], ['FIN', [['wallet', 'My Wallet', 'w'], ['deposit', 'Deposit / Fund', 'p'], ['send', 'Send Money', 's'], ['transactions', 'Transactions', 't']]],
    ['BILLS', [['data', 'Buy Data', 'p'], ['tv', 'Cable TV', 't'], ['electricity', 'Electricity', 'b'], ['exam', 'Exam Pins', 'c']]], ['ID', [['more', 'More Verifications', 'i']]],
    ['ORD', [['requests', 'My Requests', 'f'], ['results', 'My Results', 'f']]], ['ACC', [['agent', 'Agent Verification', 'b'], ['profile', 'Profile Settings', 'u'], ['security', 'Security & Account', 's'], ['referrals', 'Refer & Earn', 'g'], ['support', 'Support Tickets', 'h'], ['guide', 'Guide & Tour', 'b'], ['wa', 'Direct WhatsApp', 'x'], ['logout', 'Log Out', 'o']]]] };
vm.createContext(ctx);
const V = vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'voice.js'), 'utf8') + '\n;VOICE', ctx);
const top = s => { const d = V.decide(s); return d.list.length ? d.list[0].id : null; };

test('everyday wording, scrambled order and filler words find the right page', () => {
  const cases = { 'buy data': 'data', 'abeg i wan buy data': 'data', 'data bundle mtn': 'data', 'fund my wallet': 'deposit', 'wallet fund': 'deposit', 'i want to add money': 'deposit', 'put money inside my wallet': 'deposit', 'send money to my friend': 'send',
    'transaction history': 'transactions', 'history of my transactions': 'transactions', 'nin verification': 'nin', 'verification nin': 'nin', 'pay dstv': 'tv', 'cable subscription': 'tv', 'light bill': 'electricity', 'prepaid meter token': 'electricity',
    'waec pin': 'exam', 'refer and earn': 'referrals', 'invite friends bonus': 'referrals', 'i forgot my pin': 'security', 'change password': 'security', 'i have a problem': 'support', 'become an agent': 'agent', 'my orders': 'requests', 'saved slip': 'results' };
  for (const [say, id] of Object.entries(cases)) assert.equal(top(say), id, '"' + say + '"');
});

test('spelling mistakes, voice mishearing and letter by letter spelling still match', () => {
  const cases = { 'verfication nin': 'nin', 'walet': 'wallet', 'tranfer money': 'send', 'electrcity': 'electricity', 'tranzactions': 'transactions', 'b v n': 'bvn', 'bvn verificaton': 'bvn', 'cabel tv': 'tv', 'depossit': 'deposit', 'refferal': 'referrals', 'securty': 'security', 'N I N': 'nin' };
  for (const [say, id] of Object.entries(cases)) assert.equal(top(say), id, '"' + say + '"');
});

test('unclear phrases show choices and nonsense finds nothing; tiny words are not guessed', () => {
  assert.equal(V.decide('verification').kind, 'many');
  assert.ok(V.decide('verification').list.length >= 2);
  assert.equal(V.decide('zzzz qqqq').kind, 'none');
  assert.equal(V.decide('').kind, 'none');
  assert.equal(V.decide('the').kind, 'none');
  assert.notEqual(top('tx'), 'transactions', 'two letter words are never guessed');
});

test('customers never get admin pages, and admins do', () => {
  assert.ok(!V.rank('users customers').some(r => r.id.startsWith('a/')));
  ctx.ME.admin = true; ctx.NAV = () => [['A', [['a/users', 'Users', 'u'], ['a/funnel', 'Sign-up Funnel', 'c']]], ['M', [['deposit', 'Deposit / Fund', 'p']]]];
  assert.equal(V.decide('signup funnel').list[0].id, 'a/funnel');
});
