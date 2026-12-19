/* DEBONE Digital Hub - format rules for numbers customers type in (so nobody can submit "1234" and pay for a request that cannot work).
   Used by manual.js (the NIN modification forms) and server.js (the lookup services). The same NPC rule is repeated in public/manual.js
   so the form can tell the customer straight away; tests/validators.test.js checks that both copies agree.

   NPC certificate number (birth certificate or attestation of birth from the National Population Commission), digital format:
   17 characters = 2 letters (state / country code) + 15 digits. Source: the NIMC enrolment partner page "NPC Digital Certificates for NIN"
   (ninpassportandvisa.com/npcinfo). NPC's own site does not print the format, so if NPC ever changes it, change NPC_RE below and in
   public/manual.js (look for NPC_RE) and nothing else. */
'use strict';

const NPC_RE = /^[A-Z]{2}\d{15}$/;
const NPC_MSG = 'The NPC certificate number must be 17 characters: 2 letters followed by 15 digits, exactly as printed on the certificate.';
const NPC_FAKE = 'That does not look like a real NPC certificate number. Copy it exactly from the certificate.';

/* a run of digits that is obviously typed by hand: 000000, 123456, 987654, 121212, 123123 ... */
function patterned(d) {
  d = String(d);
  if (d.length < 6) return false;
  if (/^(\d)\1+$/.test(d)) return true;
  let up = true, down = true;
  for (let i = 1; i < d.length; i++) { const step = (Number(d[i]) - Number(d[i - 1]) + 10) % 10; if (step !== 1) up = false; if (step !== 9) down = false; }
  if (up || down) return true;
  for (let p = 2; p <= 3; p++) { if (d.length >= p * 3 && d.split('').every((c, i) => c === d[i % p])) return true; }
  return false;
}

/* the NPC certificate number: tidy it (capitals, no spaces or dashes) and check it. Returns { v } or { err } */
function npcNumber(raw) {
  const v = String(raw == null ? '' : raw).replace(/[\s\-]/g, '').toUpperCase();
  if (!NPC_RE.test(v)) return { err: NPC_MSG };
  if (patterned(v.slice(2))) return { err: NPC_FAKE };
  return { v };
}

/* Nigerian postal code (NIPOST): 6 digits. Returns { v } or { err } */
function postalCode(raw) {
  const v = String(raw == null ? '' : raw).replace(/[\s\-]/g, '');
  if (!/^\d{6}$/.test(v)) return { err: 'The postal code must be exactly 6 digits.' };
  if (/^(\d)\1+$/.test(v)) return { err: 'That does not look like a real postal code.' };
  return { v };
}

/* a place or occupation typed in a box: needs real letters, not "x" or "123" */
const looksLikeText = s => String(s).replace(/[^\p{L}]/gu, '').length >= 2;

/* a day written DD-MM-YYYY or YYYY-MM-DD must be a real calendar day, not 31-02-1990 or a future date */
function realDay(y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y >= 1900 && t.getTime() <= Date.now(); }

module.exports = { NPC_RE, NPC_MSG, NPC_FAKE, patterned, npcNumber, postalCode, looksLikeText, realDay };
