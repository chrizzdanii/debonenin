/* Each role has its own guide: agent and staff chapters are never inside the files a customer can download. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const pub = ['guide-content.js', 'guide-qa.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8')).join('');
test('agent and staff guide chapters are not in any public file', () => {
  for (const id of ['a-what', 'a-prices', 'a-business', 'a-rules', 't-staff']) assert.ok(!pub.includes(id), id);
  const r = require('../guide-roles.js'); assert.ok(r.parts.agent.sections.length >= 4); assert.equal(r.parts.staff.sections[0].id, 't-staff');
});
