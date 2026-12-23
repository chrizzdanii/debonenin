const test = require('node:test');
const assert = require('node:assert');

test('enrolment form rules: the shared checker accepts a good form and names what is wrong', () => {
  const EF = require('../public/enrol-fields.js');
  const good = { surname: 'Obi', firstname: 'Ada', dob: '05/03/1990', address: '12 Old Refinery Road', state: 'rivers', phone: '8031234567', height: '165' };
  const r = EF.check(good); assert.equal(r.form.dob, '1990-03-05'); assert.equal(r.form.state, 'Rivers'); assert.equal(r.form.phone, '08031234567');
  assert.match(EF.check({ ...good, dob: '31/02/1990' }).bad, /real date/);
  assert.match(EF.check({ ...good, surname: '' }).bad, /Surname/);
});
