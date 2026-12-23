/* DEBONE Digital Hub - NIN modification services that our team completes by hand:
   NIN modification, NIN attestation, NIN date of birth (above 5 years), IPE modification clearance,
   self-service modification and modification after delinking.

   There is no automatic provider for these. How it works:
   1. The customer picks a service, fills the form, confirms with their PIN (or password) and agrees to the consent agreement.
   2. The price is taken from the wallet at once and a job is saved. The admin gets an email and an in-app alert straight away.
   3. The admin opens Admin -> Modification Jobs, sees every detail with a copy button next to it, does the work, and taps
      "Mark completed" (the customer is told by email and in the app) or "Cannot complete" (the money goes back to the wallet).
   4. As soon as a job is finished the saved NIMC login and the uploaded certificate are deleted from the database.

   Needs supabase/12-manual-jobs.sql. Until that is run the rest of the site works as before and these pages say "being set up".
   Safety: the price is taken in one safe step, a job can be refunded only once, a double tap can never create two jobs (one-time
   operation id), the NIMC password is stored encrypted and is never sent to the customer or put in an email, and nothing here
   ever shows the customer where or how the work is done. */
'use strict';
const crypto = require('crypto');
const Mailer = require('./mailer');

module.exports = function mountManual(ctx) {
  const { app, auth, adm, wrap, limit, q, all, run, tx, audit, getSet, setSet, chargeH, holdClose, refund, log, tellUser, alertAdmin, proGate, getWT, normPhone, STATES, secret, express } = ctx;
  const esc = Mailer.esc, N = n => '₦' + Number(n || 0).toLocaleString('en-NG');

  /* ---------- the forms ---------- */
  const T = (k, label, o = {}) => ({ k, label, type: 'text', req: true, max: 80, ...o });
  /* Format rules. NPC digital certificate number: 2 letters + 15 digits (17 characters). Source: NPC e-CRVS digital birth ID format as published by NIMC enrolment partners.
     If NPC ever changes it, change NPC_RE here (and NPC_RE in public/manual.js) and nothing else. */
  const NPC_RE = /^[A-Z]{2}\d{15}$/;
  const NPC = (k, label, o = {}) => T(k, label, { type: 'npc', max: 24, ph: 'e.g. AB123456789012345', hint: '17 characters: 2 letters followed by 15 numbers. Copy it exactly from the NPC certificate.', ...o });
  const POSTAL = (k, label) => T(k, label, { type: 'postal', req: false, max: 10, ph: '6-digit postal code' });
  const PLACE = (k, label, o = {}) => T(k, label, { type: 'place', max: 80, ...o });
  const ADDRESS = (k, label, o = {}) => T(k, label, { type: 'address', max: 200, ...o });
  const NIN = T('nin', 'NIN number', { type: 'nin', ph: 'Enter your NIN', max: 14 });
  const NIN11 = { ...NIN, label: 'NIN', ph: '11-digit NIN' };
  const PHONE = (k, label, ph) => T(k, label, { type: 'phone', ph: ph || 'e.g. 08031234567', max: 14 });
  const NAME = (k, label, o = {}) => T(k, label, { type: 'name', ph: 'Enter ' + label.toLowerCase().replace(/ \(.*/, ''), ...o });
  const DATE = (k, label) => T(k, label, { type: 'date' });
  const SEL = (k, label, opts, o = {}) => T(k, label, { type: 'select', opts, ph: 'Select ' + label.toLowerCase(), ...o });
  const STATE = (k, label) => T(k, label, { type: 'state', ph: 'Select state' });
  const FILE = T('cert', 'Picture of the NPC certificate (JPG, PNG or PDF, 5 MB)', { type: 'file' });
  const GENDERS = ['Male', 'Female'], MARITAL = ['Single', 'Married', 'Divorced', 'Widowed', 'Separated'];
  const EDU = ['No formal education', 'Primary', 'Secondary', 'OND / NCE', 'HND / Bachelor’s degree', 'Master’s degree', 'Doctorate'];
  const TRACK = T('tracking', 'Modification tracking ID', { type: 'track', ph: 'e.g. 0TAYVH7SXOOJOYD', max: 20, hint: '10 to 20 letters and numbers. This is handled manually, so it can take a while. We update your history as soon as it is done. If it fails, your money comes back to your wallet automatically.' });
  const LOGIN = [T('nimc_email', 'Self-service email', { type: 'email', max: 120, sec: true }), T('nimc_pass', 'Self-service password', { type: 'secret', max: 100, sec: true })];
  const addr = (p = '') => [ADDRESS(p + 'addr1', 'House number and street', { max: 120 }), T(p + 'addr2', 'Address line 2 (optional)', { req: false, max: 120 }), PLACE(p + 'town', 'Town / city'), PLACE(p + 'lga', 'Local government area'), STATE(p + 'state', 'State'), POSTAL(p + 'postal', 'Postal code (optional)')];
  const parent = (p, who) => [NAME(p + 'sur', who + '’s surname'), NAME(p + 'first', who + '’s first name'), NAME(p + 'mid', who + '’s middle name' + (p === 'm_' ? ' (compulsory)' : ' (optional)'), { req: p === 'm_' }), STATE(p + 'soo', 'State of origin'), PLACE(p + 'lgo', 'LGA of origin'), PLACE(p + 'vil', 'Village / town')];
  const person = [NAME('first', 'First name'), NAME('last', 'Last name'), NAME('mid', 'Middle name (optional)', { req: false })];

  /* key: [service, type, npc, label, default price, fields, flags]
     npc = 'yes' (has the NPC certificate) or 'no' (we raise the attestation too); the type tile shows both prices */
  const V = {
    mod_name: ['modify', 'name', '', 'Update name', 5000, [...person, NIN]],
    mod_phone: ['modify', 'phone', '', 'Update phone number', 5000, [...person, NIN, PHONE('phone', 'New phone number', 'Enter new phone number')]],
    mod_dob_yes: ['modify', 'dob', 'yes', 'Update date of birth', 35000, [NIN, NPC('npc_no', 'NPC certificate number'), DATE('old_dob', 'Current date of birth'), DATE('new_dob', 'New date of birth'), FILE]],
    mod_dob_no: ['modify', 'dob', 'no', 'Update date of birth (we raise the attestation)', 55000, [
      { head: 'Applicant’s details' }, NAME('sur', 'Last name / surname'), NAME('first', 'First name'), NAME('mid', 'Middle name (optional)', { req: false }), PHONE('gsm', 'GSM', 'Enter phone number'), NIN, DATE('old_dob', 'Old date of birth'), DATE('new_dob', 'New date of birth'),
      SEL('gender', 'Gender', GENDERS), SEL('marital', 'Marital status', MARITAL), STATE('soo', 'State of origin'), PLACE('lgo', 'LGA of origin'), PLACE('town', 'Town / village of origin'),
      PLACE('pob', 'Place of birth'), STATE('sob', 'State of birth'), PLACE('lob', 'LGA of birth'), SEL('edu', 'Highest level of education', EDU), PLACE('occ', 'Occupation'),
      ADDRESS('res', 'Current residential address', { wide: true }), ADDRESS('work', 'Address of place of work', { wide: true }),
      { head: 'Father’s details' }, NAME('f_sur', 'Father’s surname'), NAME('f_first', 'Father’s first name'), STATE('f_soo', 'State of origin'), PLACE('f_lgo', 'LGA of origin'), PLACE('f_vil', 'Village / town'),
      { head: 'Mother’s details' }, ...parent('m_', 'Mother')]],
    mod_address: ['modify', 'address', '', 'Update address', 5000, [...person, ...addr(), NIN]],
    mod_gender: ['modify', 'gender', '', 'Update gender', 15000, [NIN, SEL('gender', 'New gender', GENDERS)]],

    attest: ['attest', 'attest', '', 'NIN attestation', 20000, [
      { head: 'Personal information' }, NIN11, NAME('sur', 'Surname'), NAME('first', 'First name'), NAME('mid', 'Middle name (optional)', { req: false }), DATE('dob', 'Date of birth'), PHONE('phone', 'Phone number', 'Enter phone number'), T('email', 'Email address', { type: 'email', max: 120 }),
      { head: 'Residential information' }, ADDRESS('addr', 'Address', { wide: true }), PLACE('town', 'Town / city'), STATE('state', 'State'), PLACE('lga', 'LGA'),
      { head: 'Origin information' }, STATE('soo', 'State of origin'), PLACE('lgo', 'LGA of origin'),
      { head: 'Father’s information' }, NAME('f_first', 'First name'), NAME('f_sur', 'Surname'), NAME('f_mid', 'Middle name (optional)', { req: false }), DATE('f_dob', 'Date of birth (optional)', { req: false }), T('f_town', 'Town / city (optional)', { req: false }), T('f_state', 'State (optional)', { req: false }), T('f_lga', 'LGA (optional)', { req: false }), T('f_addr', 'Address (optional)', { req: false, max: 200 }), T('f_soo', 'State of origin (optional)', { req: false }), T('f_lgo', 'LGA of origin (optional)', { req: false }),
      { head: 'Mother’s information' }, NAME('m_first', 'First name'), NAME('m_sur', 'Surname'), NAME('m_mid', 'Middle name (optional)', { req: false }), DATE('m_dob', 'Date of birth (optional)', { req: false }), T('m_town', 'Town / city (optional)', { req: false }), T('m_state', 'State (optional)', { req: false }), T('m_lga', 'LGA (optional)', { req: false }), T('m_addr', 'Address (optional)', { req: false, max: 200 }), T('m_soo', 'State of origin (optional)', { req: false }), T('m_lgo', 'LGA of origin (optional)', { req: false })]],

    dob5_a: ['dobold', 'a', '', '6 – 10 years', 80000, [NIN11, NAME('full', 'Full name as on NIN', { ph: 'Full name as on NIN', max: 120 }), STATE('state', 'State'), PLACE('lga', 'Local government', { ph: 'Enter local government' }), DATE('old_dob', 'Old date of birth'), DATE('new_dob', 'New date of birth')]],
    dob5_b: ['dobold', 'b', '', '11 – 15 years', 90000, [NIN11, NAME('full', 'Full name as on NIN', { ph: 'Full name as on NIN', max: 120 }), STATE('state', 'State'), PLACE('lga', 'Local government', { ph: 'Enter local government' }), DATE('old_dob', 'Old date of birth'), DATE('new_dob', 'New date of birth')]],

    ipe_mod: ['ipemod', 'ipe', '', 'Modification tracking ID', 900, [TRACK]],

    self_name: ['selfmod', 'name', '', 'Name', 15000, [NIN11, NAME('first', 'New first name'), NAME('mid', 'New middle name (optional)', { req: false }), NAME('sur', 'New surname')]],
    self_address: ['selfmod', 'address', '', 'Address', 15000, [NIN11, ...addr()]],
    self_phone: ['selfmod', 'phone', '', 'Phone number', 15000, [NIN11, PHONE('phone', 'New phone number')]],

    del_name: ['delink', 'name', '', 'Name', 5000, [NIN11, NAME('first', 'New first name'), NAME('mid', 'New middle name (optional)', { req: false }), NAME('sur', 'New surname'), ...LOGIN], { login: true }],
    del_phone: ['delink', 'phone', '', 'Phone number', 5000, [NIN11, PHONE('phone', 'New phone number'), ...LOGIN], { login: true }],
    del_address: ['delink', 'address', '', 'Address', 5000, [NIN11, ...addr(), ...LOGIN], { login: true }],
    del_dob_yes: ['delink', 'dob', 'yes', 'Date of birth', 35000, [NIN11, DATE('old_dob', 'Current date of birth'), DATE('new_dob', 'New date of birth'), NPC('npc_no', 'NPC certificate number'), FILE, ...LOGIN], { login: true }],
    del_dob_no: ['delink', 'dob', 'no', 'Date of birth (we raise the attestation)', 55000, [NIN11, DATE('old_dob', 'Current date of birth'), DATE('new_dob', 'New date of birth'), ...LOGIN], { login: true }],
  };
  const BVN = T('bvn', 'BVN number', { type: 'bvn', ph: 'Enter your BVN', max: 11 });
  const ENROL = [['access', 'Access Bank'], ['agency', 'Agency'], ['first', 'First Bank']];
  const both2 = extra => [['old_', 'OLD BVN DETAILS', 'current'], ['new_', 'NEW BVN DETAILS', 'new']].flatMap(([p, head, w]) => [{ head }, NAME(p + 'first', 'First name', { ph: 'Enter ' + w + ' first name' }), NAME(p + 'last', 'Last name', { ph: 'Enter ' + w + ' last name' }), NAME(p + 'mid', 'Middle name (optional)', { req: false }), ...(extra ? [extra(p)] : [])]);
  const BVN_FIELDS = { name: both2(), phone: both2(p => PHONE(p + 'phone', 'Phone number')), dob: both2(p => DATE(p + 'dob', 'Date of birth')), address: [{ head: 'ADDRESS DETAILS' }, ...addr()] };
  for (const [t, fl] of Object.entries(BVN_FIELDS)) for (const [e, bank] of ENROL) V['bvn_' + t + '_' + e] = ['bvnmod', t, e, { name: 'Update name', phone: 'Update phone number', dob: 'Update date of birth', address: 'Update address' }[t] + ' (' + bank + ')', 0, [BVN, NIN, ...fl]];
  const WRONG_FEE = 2000; // starting value only: the admin sets the fee on the prices page
  const SERVICES = {
    bvnmod: { id: 'bvnmod', title: 'BVN modification', sub: 'Update BVN records', icon: 'shield', pick: 'Select modification type', intro: 'Update your Bank Verification Number (BVN) information. Choose one change at a time. The price depends on your enrolment type.' },
    modify: { id: 'modify', title: 'NIN modification', sub: 'Update the details on a NIN', icon: 'badge', pick: 'Select modification type', intro: 'Update your National Identity Number (NIN) information. Select the type of modification you need and provide the required details.', tab: 'NIN Agency' },
    attest: { id: 'attest', title: 'NIN attestation', sub: 'Personal, parent and residence details', icon: 'file', intro: 'Complete NIN attestation by providing personal information, parent details and the required details. Fields marked * are required.', tab: 'NIN Agency' },
    dobold: { id: 'dobold', title: 'NIN DOB (above 5 years)', sub: 'Premium, manually reviewed service', icon: 'clock', pick: 'Choose age range', intro: 'Select an age range, then provide the applicant details. This changes a NIN date of birth by more than five years and is handled as a premium, manually reviewed service.', tab: 'NIN Agency', premium: true },
    ipemod: { id: 'ipemod', title: 'IPE modification clearance', sub: 'Clear the IPE on a NIN modification', icon: 'shield', pick: 'Submit IPE modification clearance', intro: 'Use this when a NIN modification is stuck with an IPE. Enter the modification tracking ID. When it is cleared you get a new tracking ID in your history.', tab: 'NIN Agency' },
    selfmod: { id: 'selfmod', title: 'Self service modification', sub: 'Name, address or phone when normal modification is blocked', icon: 'finger', pick: 'What do you want to change?', intro: 'Use this when a NIN cannot be modified the normal way: it was modified before, or the person has used the NIMC self-service portal. Our team makes the change by hand on NIMC self-service and may call the phone number on your account if they need anything from you.', tab: 'NIN Agency' },
    delink: { id: 'delink', title: 'Modification after delinking', sub: 'Name, phone, address or date of birth for a delinked NIN', icon: 'user', pick: 'What do you want to change?', intro: 'For a NIN that has been delinked. Our team makes the change on the person’s NIMC self-service account, so you must give that account’s email and password below.', tab: 'NIN Agency', login: true },
  };
  const TYPE_LABEL = { name: 'Update name', phone: 'Update phone number', dob: 'Update date of birth', address: 'Update address', gender: 'Update gender' };
  const KEYS = Object.keys(V), isKey = k => Object.prototype.hasOwnProperty.call(V, k);
  const fieldsOf = k => V[k][5].filter(f => f.k), flagsOf = k => V[k][6] || {};

  /* ---------- the consent agreement (bump VER when the words change: everyone is asked again) ---------- */
  const VER = 'v1';
  const CONSENT = {
    title: 'Consent & Authorization Agreement',
    intro: 'Please read this carefully. If you agree to these terms, tap “I agree”. If you do not, tap “Not agreed”; you will then not be able to submit this kind of request.',
    items: [
      ['Authorization', 'I authorize this platform and its agents to access and use my personal data, including my NIN, to process and modify my NIN record as requested.'],
      ['Not linked to NIMC', 'I understand this platform is not affiliated with NIMC, but I fully give my consent for this platform and its trusted agents to help me modify my NIN details on my behalf. This applies whether I am submitting the request myself or asking someone else (an agent) to do it for me.'],
      ['NIMC guideline', 'NIMC recommends that NIN modifications be done personally by the NIN owner on their own device. By using this platform, I confirm that, due to difficulty using the official portal, I voluntarily authorize you to proceed with the modification on my behalf, despite NIMC’s guideline.'],
      ['Owner’s consent', 'I confirm that I am either the NIN owner or have full consent and authorization from the NIN owner to act on their behalf, regardless of the device being used.'],
      ['If NIMC changes its rules', 'If NIMC in the future enforces a rule that modifications must strictly be done on the owner’s own device, this platform may no longer be able to process such requests unless compliant access is available.'],
      ['Fees and method', 'I agree to pay the fixed service fee shown, and I authorize the platform to use any lawful method or technology necessary to complete my modification, including uploading the supporting documents I have provided.'],
      ['Alias emails', 'This platform uses alias email addresses for modifications. They can only be used for login, their inboxes are not accessible, and NIMC may decide to stop accepting them for login and sign-up. I agree to this. If I prefer to use my own email, I must request an email update directly from NIMC after the modification is complete. If login details are given to me on request, I agree to use them exactly as given, and I understand I must start a delinking request with NIMC if I want to use the account on a different device. Any unauthorized change that may compromise the account is strictly prohibited, and the platform bears no responsibility for any resulting issue.'],
      ['Update delays', 'After a modification is submitted, NIMC can take 12 to 14 days or more to validate it, and this platform has no control over how long NIMC takes. After NIMC validates it, banks and SIM providers may take even longer to sync, because they save records and do not read live information. If I cannot wait, I will not submit. If I am modifying my NIN mainly for bank purposes and cannot afford to wait, I will not proceed now.'],
      ['NIMC delays and outages', 'If there is a delay, issue or network failure from NIMC, I agree to wait patiently until NIMC resolves it. I understand that submitting during such periods may result in failure, and that I should not send new requests until the issue is fixed.'],
      ['Wallet funds', 'Wallet funds cannot be withdrawn. This platform is designed for agents using it as part of their business, not as a banking tool.'],
      ['Failed services', 'If a service fails, the payment is refunded to my wallet, but it still cannot be withdrawn.'],
      ['No double submission', 'I will not submit the same request on another platform while it is being processed here. Doing so forfeits my payment because of processing costs.'],
      ['Acting for someone else', 'If I am submitting on behalf of someone else, I confirm that the NIN owner has authorized me to access and request modification of their details.'],
      ['Scope', 'This agreement applies to all past, current and future modification requests submitted through this platform.'],
      ['Final agreement', 'I agree to the terms above and authorize this platform to proceed with my NIN modification.'],
    ],
  };

  /* ---------- is the database ready, prices and switches ---------- */
  let OK = false, checkedAt = 0;
  const check = async () => { try { await q('SELECT status FROM manual_jobs LIMIT 1'); await q('SELECT 1 x FROM manual_consent LIMIT 1'); OK = true; } catch { OK = false; } checkedAt = Date.now(); return OK; };
  const ready = async () => OK || (Date.now() - checkedAt > 30000 && (await check()));
  const need = wrap(async (req, res, next) => (await ready()) ? next() : res.json({ ok: false, off: true, msg: 'This service is being set up. Please try again later.' }));
  const int = (v, d, hi = 5e6) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 && n <= hi ? n : d; };
  async function conf() {
    let p = {}; try { const j = JSON.parse((await getSet('manual_prices')) || '{}'); if (j && typeof j === 'object' && !Array.isArray(j)) p = j; } catch {}
    const on = (await getSet('manual_on')) !== '0', eta = String((await getSet('manual_eta')) || '').slice(0, 200);
    const rows = {};
    for (const k of KEYS) { const d = V[k][4], x = p[k] || {}; const a = int(x.a, d) || d, c = Math.max(int(x.p, a) || a, 0); rows[k] = { p: c, a, s: int(x.s, 0), on: x.on !== 0 && a > 0 } /* BVN stays off until the admin sets a price */; }
    const fee = String((await getSet('manual_wrongfee')) ?? ''), wrongFee = fee === '' ? WRONG_FEE : int(fee, WRONG_FEE);
    return { on, eta, rows, wrongFee };
  }
  const priceOf = (row, u) => u.admin || u.staff ? (row.s > 0 ? row.s : row.a) : u.agent ? row.a : row.p;

  /* ---------- helpers: encryption of the NIMC login, one-time ids, validation ---------- */
  const key = () => crypto.createHash('sha256').update('manual-login|' + String(secret() || '')).digest();
  const seal = t => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv), ct = Buffer.concat([c.update(String(t), 'utf8'), c.final()]); return [iv.toString('hex'), c.getAuthTag().toString('hex'), ct.toString('hex')].join('.'); };
  const unseal = s => { try { const [iv, tag, ct] = String(s || '').split('.'); if (!ct) return null; const d = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'hex')); d.setAuthTag(Buffer.from(tag, 'hex')); return Buffer.concat([d.update(Buffer.from(ct, 'hex')), d.final()]).toString('utf8'); } catch { return null; } };
  const refOf = () => 'MD' + Array.from(crypto.randomBytes(7), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
  const clean = s => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const isDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 1900 && d.getTime() <= Date.now(); };
  const MAGIC = { 'image/jpeg': b => b[0] === 0xff && b[1] === 0xd8, 'image/png': b => b.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])), 'application/pdf': b => b.slice(0, 4).toString() === '%PDF' };
  const MAX_FILE = 5 * 1024 * 1024;
  function fileOf(d) {
    const m = /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+\/=]+)$/.exec(String(d && d.dataUrl || ''));
    if (!m) return { err: 'Upload the certificate as a JPG, PNG or PDF file.' };
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > MAX_FILE) return { err: 'The certificate file is larger than 5 MB. Please upload a smaller file.' };
    if (buf.length < 200 || !MAGIC[m[1]](buf)) return { err: 'That file is not a valid JPG, PNG or PDF.' };
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }[m[1]];
    return { buf, mime: m[1], name: (String(d.name || '').replace(/[^\w.\- ]/g, '').slice(0, 60) || 'certificate.' + ext) };
  }
  function validate(k, body) {
    const out = {}, f = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
    for (const d of fieldsOf(k)) {
      if (d.type === 'file') continue;
      let v = d.type === 'secret' ? String(f[d.k] == null ? '' : f[d.k]) : clean(f[d.k]);
      if (!v) { if (d.req) return { err: d.label.replace(/ \(.*\)$/, '') + ' is required.' }; out[d.k] = ''; continue; }
      const nm = d.label.replace(/ \(.*\)$/, '');
      if (v.length > (d.max || 80)) return { err: nm + ' is too long.' };
      if (d.type === 'nin') { v = v.replace(/[\s-]/g, ''); if (!/^\d{11}$/.test(v)) return { err: 'The NIN must be exactly 11 digits.' }; }
      else if (d.type === 'bvn') { v = v.replace(/[\s-]/g, ''); if (!/^\d{11}$/.test(v)) return { err: 'The BVN must be exactly 11 digits.' }; }
      else if (d.type === 'phone') { const p = normPhone(v); if (!p) return { err: nm + ' must be a valid Nigerian number, like 08031234567.' }; v = p; }
      else if (d.type === 'date') { if (!isDate(v)) return { err: nm + ' is not a valid date.' }; if (v > new Date().toISOString().slice(0, 10) || v < '1900-01-01') return { err: nm + ' must be a real date between 1900 and today.' }; }
      else if (d.type === 'name') { if (!/^[\p{L}\p{M}][\p{L}\p{M}' .\-]*$/u.test(v)) return { err: nm + ' can only have letters, spaces, hyphens and apostrophes.' }; }
      else if (d.type === 'select') { const hit = d.opts.find(o => o.toLowerCase() === v.toLowerCase()); if (!hit) return { err: 'Choose a valid option for ' + nm.toLowerCase() + '.' }; v = hit; }
      else if (d.type === 'state') { const hit = STATES.find(o => o.toLowerCase() === v.toLowerCase()); if (!hit) return { err: 'Choose a valid state for ' + nm.toLowerCase() + '.' }; v = hit; }
      else if (d.type === 'track') { v = v.replace(/\s/g, ''); if (!/^[A-Za-z0-9]{10,20}$/.test(v)) return { err: 'The tracking ID must be 10 to 20 letters and numbers.' }; v = v.toUpperCase(); }
      else if (d.type === 'email') { if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return { err: nm + ' is not a valid email address.' }; }
      else if (d.type === 'npc') { v = v.replace(/[\s-]/g, '').toUpperCase(); if (!NPC_RE.test(v)) return { err: 'The NPC certificate number must be 17 characters: 2 letters followed by 15 numbers (for example AB123456789012345). Copy it exactly from the certificate.' }; const dg = v.slice(2); if (/^(\d)\1{14}$/.test(dg) || '12345678901234567890'.includes(dg) || '09876543210987654321'.includes(dg)) return { err: 'That NPC certificate number is not real. Copy it exactly from the certificate.' }; }
      else if (d.type === 'postal') { v = v.replace(/\s/g, ''); if (!/^\d{6}$/.test(v)) return { err: nm + ' must be 6 digits, or leave it empty.' }; }
      else if (d.type === 'place') { if (!/^[\p{L}\p{M}][\p{L}\p{M}0-9' .,()\/&\-]*$/u.test(v) || !/\p{L}.*\p{L}/u.test(v)) return { err: nm + ' must be a real name with letters, not just numbers or symbols.' }; }
      else if (d.type === 'address') { if (v.length < 5 || !/\p{L}/u.test(v) || !/^[\p{L}\p{M}0-9][\p{L}\p{M}0-9' .,()#\/&:;\-]*$/u.test(v)) return { err: nm + ' must be a proper address with letters and at least 5 characters.' }; }
      out[d.k] = v;
    }
    if (out.old_dob && out.new_dob && out.old_dob === out.new_dob) return { err: 'The new date of birth is the same as the current one.' };
    if (out.old_phone && out.old_phone === out.new_phone) return { err: 'The new phone number is the same as the current one.' };
    return { out };
  }

  const P = req => ({ ...(req.query || {}), ...(req.body || {}) }); // the pages call these with POST (api()); a plain GET works too
  const both = (path, ...h) => { app.get(path, ...h); app.post(path, ...h); };

  /* ---------- customer: pages ---------- */
  const STATUS = { new: 'Received', working: 'In progress', done: 'Completed', failed: 'Refunded' };
  const publicField = d => { const o = { k: d.k, label: d.label, type: d.type, req: !!d.req, max: d.max || 80 }; if (d.ph) o.ph = d.ph; if (d.opts) o.opts = d.opts; if (d.hint) o.hint = d.hint; if (d.wide) o.wide = 1; if (d.sec) o.sec = 1; return o; };
  both('/api/manual/catalog', auth, proGate, need, wrap(async (req, res) => {
    const c = await conf(), u = req.user, WT = getWT();
    const cons = await q('SELECT ver FROM manual_consent WHERE uid=?', u.id);
    const variants = KEYS.filter(k => c.rows[k].on).map(k => {
      const [service, type, npc, label, , fields, flags] = V[k];
      return { key: k, service, type, npc, label, price: priceOf(c.rows[k], u), login: !!flags && !!flags.login, file: fields.some(f => f.type === 'file'),
        fields: fields.map(f => f.head ? { head: f.head } : publicField(f)) };
    });
    res.json({ ok: true, wrongFee: c.wrongFee, on: c.on, eta: c.eta, bal: u.bal, pin: WT && WT.hasPin ? await WT.hasPin(u.id) : false, twofa: !!u.totp_on, accepted: !!cons && cons.ver === VER,
      consent: { ver: VER, title: CONSENT.title, intro: CONSENT.intro, items: CONSENT.items }, services: Object.values(SERVICES), types: TYPE_LABEL, states: STATES, variants });
  }));
  app.post('/api/manual/consent', auth, proGate, limit('mconsent', 20, 10 * 60e3), need, wrap(async (req, res) => {
    if (String(req.body.ver) !== VER) return res.json({ ok: false, msg: 'The agreement was updated. Please read it again.' });
    await run('INSERT INTO manual_consent(uid,ver) VALUES(?,?) ON CONFLICT (uid) DO UPDATE SET ver=EXCLUDED.ver, at=now()', req.user.id, VER);
    res.json({ ok: true });
  }));

  const ETA = async () => { const e = (await conf()).eta; return e ? ' ' + e : ''; };
  const WORDS = 'Request received. Your payment was successful and your request is now with our team. We will notify you by email and in the app as soon as it is completed.';
  app.post('/api/manual/submit', auth, proGate, limit('msubmit', 40, 10 * 60e3), express.json({ limit: '8mb' }), need, wrap(async (req, res) => {
    const b = req.body || {}, u = req.user, vk = String(b.variant || '');
    if (!isKey(vk)) return res.json({ ok: false, msg: 'Choose a service first.' });
    const c = await conf(); if (!c.on || !c.rows[vk].on) return res.json({ ok: false, msg: 'This service is not available right now. Please check back later.' });
    const cons = await q('SELECT ver FROM manual_consent WHERE uid=?', u.id);
    if ((!cons || cons.ver !== VER) && !String(vk).startsWith('bvn_')) return res.json({ ok: false, needConsent: true, msg: 'Please read and agree to the consent agreement first.' });
    const v = validate(vk, b.f); if (v.err) return res.json({ ok: false, msg: v.err });
    const isBvn = V[vk][0] === 'bvnmod'; if (isBvn && b.enrolOk !== true) return res.json({ ok: false, msg: 'Please tick the box to confirm your enrolment type.' });
    if (isBvn) { if (Number(b.fee) !== c.wrongFee) return res.json({ ok: false, msg: 'The wrong-enrolment fee has changed. Please reload the page and read it again.' }); v.out.agreed_fee = c.wrongFee; } // keep the fee this customer agreed to
    let file = null; if (fieldsOf(vk).some(f => f.type === 'file')) { file = fileOf(b.file); if (file.err) return res.json({ ok: false, msg: file.err }); }
    const op = String(b.opId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40); if (op.length < 8) return res.json({ ok: false, msg: 'Please refresh the page and try again.' });
    const dupOp = await q('SELECT ref FROM manual_jobs WHERE op=? AND uid=?', op, u.id); if (dupOp) return res.json({ ok: true, ref: dupOp.ref, repeat: true, msg: WORDS, bal: (await q('SELECT bal FROM users WHERE id=?', u.id)).bal });
    const WT = getWT(), bad = WT && WT.verify ? await WT.verify(u.id, b) : null; if (bad) return res.status(bad.status || 200).json(bad.body);
    const nin = v.out.nin || '', trk = v.out.tracking || '';
    const conds = [], args = [u.id, vk]; if (v.out.bvn) { conds.push("fields->>'bvn'=?"); args.push(v.out.bvn); } if (nin) { conds.push("fields->>'nin'=?"); args.push(nin); } if (trk) { conds.push("fields->>'tracking'=?"); args.push(trk); }
    const same = conds.length ? await q("SELECT ref FROM manual_jobs WHERE uid=? AND variant=? AND status IN ('new','working') AND (" + conds.join(' OR ') + ') LIMIT 1', ...args) : null;
    if (same) return res.json({ ok: false, msg: 'You already have an open request for this (' + same.ref + '). Wait until it is completed before sending another.' });
    const price = priceOf(c.rows[vk], u), label = V[vk][3], svc = SERVICES[V[vk][0]].title, full = svc + ' - ' + label;
    const hid = await chargeH(u.id, price, full); if (!hid) return res.json({ ok: false, msg: 'Not enough balance. Fund your wallet first.', bal: (await q('SELECT bal FROM users WHERE id=?', u.id)).bal });
    const sec = {}; for (const d of fieldsOf(vk)) if (d.sec) { sec[d.k] = v.out[d.k]; delete v.out[d.k]; }
    let ref = refOf();
    try {
      for (let i = 0; i < 4; i++) {
        try {
          await run('INSERT INTO manual_jobs(ref,uid,variant,svc,label,price,fields,secret,file_name,file_mime,file_data,op,consent_ver) VALUES(?,?,?,?,?,?,?::jsonb,?,?,?,?,?,?)',
            ref, u.id, vk, svc, label, price, JSON.stringify(v.out), Object.keys(sec).length ? seal(JSON.stringify(sec)) : null, file ? file.name : null, file ? file.mime : null, file ? file.buf : null, op, VER);
          break;
        } catch (e) { if (i === 3 || !/unique|duplicate/i.test(e.message)) throw e; if (/manual_jobs_op/.test(e.message)) { const d = await q('SELECT ref FROM manual_jobs WHERE op=?', op); if (d) { await refund(u.id, price); await holdClose(hid); return res.json({ ok: true, ref: d.ref, repeat: true, msg: WORDS }); } } ref = refOf(); }
      }
    } catch (e) { await refund(u.id, price).catch(() => {}); await holdClose(hid); throw e; }
    await holdClose(hid);
    await log(u.id, full, -price, 'submitted');
    await audit(u.email, 'manual_job', ref + ' ' + full + ' ' + N(price));
    const who = u.name || u.email;
    await alertAdmin('manual', 'New request to process: ' + full + ' (' + ref + ')', { title: 'New request waiting for you', intro: who + ' paid ' + N(price) + ' for ' + full + '.', lines: ['Reference: ' + ref, 'Open Modification Jobs in the admin, copy the details and do the work. The customer has been told they will be notified when it is done.'], hash: '/a/manual', req });
    await tellUser(u.id, 'order', 'Request received', 'We received your ' + full + ' request (' + ref + '). We will notify you as soon as it is completed.', '#/modjobs', 'We received your ' + svc + ' request',
      { title: 'Request received', intro: 'Thank you. We received your <b>' + esc(full) + '</b> request.', lines: ['Reference: ' + esc(ref), 'Amount paid: ' + esc(N(price)), 'Our team is now working on it. You will get an email and an in-app notification as soon as it is completed.' + esc(await ETA()), 'You can follow it any time under My Modification Requests.'] });
    res.json({ ok: true, ref, msg: WORDS + (await ETA()), price, bal: (await q('SELECT bal FROM users WHERE id=?', u.id)).bal });
  }));

  const mineView = r => ({ ref: r.ref, label: r.svc + ' - ' + r.label, price: r.price, status: r.status, statusText: STATUS[r.status] || r.status, at: r.at, done: r.done_at, note: r.status === 'done' || r.status === 'failed' ? r.note || '' : '' });
  both('/api/manual/mine', auth, proGate, need, wrap(async (req, res) => {
    const rows = await all('SELECT ref,svc,label,price,status,at,done_at,note FROM manual_jobs WHERE uid=? ORDER BY id DESC LIMIT 100', req.user.id);
    res.json({ ok: true, rows: rows.map(mineView) });
  }));

  /* ---------- admin ---------- */
  const fieldLabel = (vk, k) => { const d = fieldsOf(vk).find(f => f.k === k); return d ? d.label.replace(/ \((optional|compulsory)\)$/, '') : k; };
  const view = (r, full) => {
    const vk = r.variant, rows = [];
    if (full && isKey(vk)) { const f = r.fields || {}; for (const d of V[vk][5]) { if (d.head) { rows.push({ head: d.head }); continue; } if (d.type === 'file' || !(d.k in f)) continue; rows.push({ k: d.label.replace(/ \((optional|compulsory)\)$/, ''), v: f[d.k] || '—' }); } }
    return { id: r.id, ref: r.ref, uid: r.uid, name: r.name, email: r.email, phone: r.phone, svc: r.svc, label: r.label, price: r.price, status: r.status, at: r.at, started: r.started_at, done: r.done_at, by: r.done_by, note: r.note || '', hasFile: !!r.file_name, fileName: r.file_name || '', hasLogin: !!r.has_secret, rows };
  };
  const SEL_J = 'SELECT j.id,j.ref,j.uid,j.variant,j.svc,j.label,j.price,j.status,j.fields,j.note,j.at,j.started_at,j.done_at,j.done_by,j.file_name,(j.secret IS NOT NULL) has_secret,u.name,u.email,u.phone FROM manual_jobs j JOIN users u ON u.id=j.uid';
  both('/api/admin/manual/list', adm, need, wrap(async (req, res) => {
    const st = ['new', 'working', 'done', 'failed'].includes(P(req).status) ? P(req).status : '', open = P(req).status === 'open';
    const rows = await all(SEL_J + (open ? " WHERE j.status IN ('new','working')" : st ? ' WHERE j.status=?' : '') + ' ORDER BY (j.status IN (\'new\',\'working\')) DESC, j.id DESC LIMIT 200', ...(st && !open ? [st] : []));
    const cnt = Object.fromEntries((await all('SELECT status,COUNT(*)::int n FROM manual_jobs GROUP BY status')).map(r => [r.status, r.n]));
    res.json({ ok: true, rows: rows.map(r => view(r, false)), counts: cnt });
  }));
  both('/api/admin/manual/job', adm, need, wrap(async (req, res) => {
    const r = await q(SEL_J + ' WHERE j.id=?', Number(P(req).id) || 0); if (!r) return res.json({ ok: false, msg: 'Job not found.' });
    res.json({ ok: true, job: view(r, true) });
  }));
  app.post('/api/admin/manual/login', adm, limit('mlogin', 60, 10 * 60e3), need, wrap(async (req, res) => {
    const r = await q('SELECT ref,secret FROM manual_jobs WHERE id=?', Number(req.body.id) || 0); if (!r || !r.secret) return res.json({ ok: false, msg: 'No saved login for this job (it is deleted once the job is finished).' });
    const s = unseal(r.secret); if (!s) return res.json({ ok: false, msg: 'The saved login could not be read.' });
    await audit(req.user.email, 'manual_login_view', r.ref);
    res.json({ ok: true, login: JSON.parse(s) });
  }));
  app.get('/api/admin/manual/file', adm, need, wrap(async (req, res) => {
    const r = await q('SELECT ref,file_name,file_mime,file_data FROM manual_jobs WHERE id=?', Number(P(req).id) || 0);
    if (!r || !r.file_data) return res.status(404).send('No file (it is deleted once the job is finished).');
    await audit(req.user.email, 'manual_file_view', r.ref);
    res.set({ 'Content-Type': r.file_mime, 'Content-Disposition': 'attachment; filename="' + String(r.file_name).replace(/[^\w.\- ]/g, '') + '"', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }).send(r.file_data);
  }));
  app.post('/api/admin/manual/update', adm, limit('mupdate', 120, 10 * 60e3), need, wrap(async (req, res) => {
    const id = Number(req.body.id) || 0, action = String(req.body.action || ''), note = clean(req.body.note).slice(0, 400);
    const j = await q('SELECT id,ref,uid,svc,label,price,status,fields FROM manual_jobs WHERE id=?', id); if (!j) return res.json({ ok: false, msg: 'Job not found.' });
    const full = j.svc + ' - ' + j.label;
    if (action === 'start') {
      const r = await run("UPDATE manual_jobs SET status='working', started_at=COALESCE(started_at,now()), done_by=? WHERE id=? AND status='new'", req.user.email, id);
      return res.json({ ok: !!r.changes, msg: r.changes ? 'Marked as in progress.' : 'This job is not new any more.' });
    }
    if (action === 'done') {
      const r = await run("UPDATE manual_jobs SET status='done', done_at=now(), note=?, done_by=?, secret=NULL, file_data=NULL WHERE id=? AND status IN ('new','working')", note, req.user.email, id);
      if (!r.changes) return res.json({ ok: false, msg: 'This job is already finished.' });
      await audit(req.user.email, 'manual_done', j.ref + ' ' + full);
      await tellUser(j.uid, 'order', 'Your request is completed', 'Your ' + full + ' request (' + j.ref + ') has been completed.' + (note ? ' ' + note : ''), '#/modjobs', 'Your ' + j.svc + ' request is completed',
        { title: 'Your request is completed', intro: 'Good news. Your <b>' + esc(full) + '</b> request has been completed successfully.', lines: ['Reference: ' + esc(j.ref), note ? 'Note from our team: ' + esc(note) : '', j.svc === SERVICES.bvnmod.title ? 'Banks can take a while to show the change.' : 'NIMC can take 12 to 14 days or more to show the change, and banks and SIM providers can take longer. Please be patient.'].filter(Boolean) });
      return res.json({ ok: true, msg: 'Marked completed. The customer has been notified.' });
    }
    if (action === 'wrongtype') {
      if (j.svc !== SERVICES.bvnmod.title) return res.json({ ok: false, msg: 'Only BVN jobs have an enrolment type.' });
      const fl = typeof j.fields === 'string' ? JSON.parse(j.fields) : j.fields || {}, fee = int(fl.agreed_fee, WRONG_FEE), back = Math.max(j.price - fee, 0), why = 'Wrong enrolment type was selected, so ' + N(j.price - back) + ' was deducted.';
      const out = await tx(async X => {
        const r = await X.run("UPDATE manual_jobs SET status='failed', done_at=now(), note=?, done_by=?, secret=NULL, file_data=NULL WHERE id=? AND status IN ('new','working')", why, req.user.email, id);
        if (!r.changes) return false;
        if (back) { await refund(j.uid, back, X); await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', j.uid, full, back, 'refunded'); } return true;
      });
      if (!out) return res.json({ ok: false, msg: 'This job is already finished.' });
      await audit(req.user.email, 'manual_wrongtype', j.ref + ' refunded ' + N(back));
      await tellUser(j.uid, 'order', 'Request could not be completed', why + ' ' + N(back) + ' was returned to your wallet (' + j.ref + ').', '#/modjobs', 'Your BVN modification request could not be completed', { title: 'We could not complete your request', intro: esc(why), lines: ['Reference: ' + esc(j.ref), esc(N(back)) + ' has been returned to your wallet.'] });
      return res.json({ ok: true, msg: 'Refunded ' + N(back) + ' and told the customer.' });
    }
    if (action === 'fail') {
      if (note.length < 3) return res.json({ ok: false, msg: 'Type the reason. The customer will see it.' });
      const out = await tx(async X => {
        const r = await X.run("UPDATE manual_jobs SET status='failed', done_at=now(), note=?, done_by=?, secret=NULL, file_data=NULL WHERE id=? AND status IN ('new','working')", note, req.user.email, id);
        if (!r.changes) return false;
        await refund(j.uid, j.price, X); await X.run('INSERT INTO tx(uid,svc,amt,status) VALUES(?,?,?,?)', j.uid, full, j.price, 'refunded'); return true;
      });
      if (!out) return res.json({ ok: false, msg: 'This job is already finished.' });
      await audit(req.user.email, 'manual_failed', j.ref + ' ' + full + ' refunded ' + N(j.price));
      await tellUser(j.uid, 'order', 'Request could not be completed', 'Your ' + full + ' request (' + j.ref + ') could not be completed. ' + N(j.price) + ' was returned to your wallet. Reason: ' + note, '#/modjobs', 'Your ' + j.svc + ' request could not be completed',
        { title: 'We could not complete your request', intro: 'We are sorry. Your <b>' + esc(full) + '</b> request could not be completed.', lines: ['Reference: ' + esc(j.ref), 'Reason: ' + esc(note), esc(N(j.price)) + ' has been returned to your wallet. You can correct the details and try again.'] });
      return res.json({ ok: true, msg: 'Refunded ' + N(j.price) + ' to the customer and told them why.' });
    }
    res.json({ ok: false, msg: 'Unknown action.' });
  }));
  const pricesView = wrap(async (req, res) => {
    const c = await conf(), ok = await ready();
    res.json({ ok: true, wrongFee: c.wrongFee, ready: ok, on: c.on, eta: c.eta, rows: KEYS.map(k => ({ key: k, service: SERVICES[V[k][0]].title, label: V[k][3] + (V[k][2] === 'yes' ? ' (has NPC certificate)' : V[k][2] === 'no' ? ' (no NPC certificate)' : ''), def: V[k][4], p: c.rows[k].p, a: c.rows[k].a, s: c.rows[k].s, on: c.rows[k].on })) });
  });
  app.get('/api/admin/manual/prices', adm, pricesView); app.post('/api/admin/manual/prices', adm, (req, res, next) => req.body && req.body.rows ? next() : pricesView(req, res, next));
  app.post('/api/admin/manual/prices', adm, limit('mprices', 60, 10 * 60e3), wrap(async (req, res) => {
    const b = req.body || {}, cur = await conf(), out = {};
    for (const k of KEYS) { const x = (b.rows && b.rows[k]) || {}, o = cur.rows[k], a = int(x.a, o.a), p = int(x.p, o.p); const off = x.on === false || x.on === 0 || (!o.on && a === 0); if (!off && (a <= 0 || p <= 0)) return res.json({ ok: false, msg: 'Every price must be more than zero: ' + V[k][3] + '.' }); out[k] = { a, p, s: int(x.s, 0), on: x.on === false || x.on === 0 ? 0 : 1 }; }
    if (b.wrongFee != null && !(Number.isInteger(+b.wrongFee) && +b.wrongFee >= 0 && +b.wrongFee <= 1e6 && String(b.wrongFee).trim() !== '')) return res.json({ ok: false, msg: 'The wrong-enrolment fee must be a whole number, 0 or more.' });
    await setSet('manual_prices', JSON.stringify(out));
    if (b.wrongFee != null) await setSet('manual_wrongfee', String(+b.wrongFee));
    if (b.on != null) await setSet('manual_on', b.on ? '1' : '0');
    if (b.eta != null) await setSet('manual_eta', clean(b.eta).slice(0, 200));
    await audit(req.user.email, 'manual_prices', 'prices updated' + (b.on === false || b.on === 0 ? ', switched off' : ''));
    res.json({ ok: true, msg: 'Saved.' });
  }));

  /* finished jobs keep their record, but any NIMC login or certificate left on an old open job is never kept past 90 days */
  async function cleanup() { try { if (await ready()) await run("UPDATE manual_jobs SET secret=NULL, file_data=NULL WHERE at < now() - interval '90 days' AND (secret IS NOT NULL OR file_data IS NOT NULL)"); } catch {} }
  const priceList = async u => { const c = await conf(); return KEYS.filter(k => c.rows[k].on).map(k => ({ group: SERVICES[V[k][0]].title, label: V[k][3], price: priceOf(c.rows[k], u) })); }; // used by the downloadable price list
  return { check, ready, cleanup, VER, V, SERVICES, priceList };
};
