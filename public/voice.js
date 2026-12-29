/* Voice and smart finder: a customer says or types what they want ("abeg i wan buy data", "fund wallet", "verfication") and the site opens the right page.
   It only opens pages. It never pays, sends or submits anything. Matching ignores word order and tolerates spelling mistakes. */
const VOICE = (() => {
  /* ---------- words people use for each page (ids are the page ids used by the router) ---------- */
  const WORDS = {
    dashboard: 'home main start overview services all', wallet: 'wallet balance money account hub my money how much',
    deposit: 'fund deposit add topup top up paystack credit load put money pay in fund wallet add money', send: 'send transfer pay someone give friend p2p send money',
    transactions: 'transactions transaction history statement records record receipts spent spending money history debit', nin: 'nin national identity number verify verification slip nimc',
    phone: 'nin phone number mobile line by phone', demo: 'demographic demography surname date birth name search find nin by name', bvn: 'bvn bank verification number',
    bvnret: 'bvn phone retrieve retrieval recover forgot lost bvn number by phone', ipe: 'ipe clearance', personalization: 'personalisation personalization tracking id enrolment slip nin slip',
    validation: 'validation validate nin validation', requests: 'requests request orders order pending status track my orders', results: 'results result saved download slip pdf my results',
    agent: 'agent apply become agent reseller cheaper price verified', profile: 'profile settings name email phone details change name update details',
    security: 'security password pin 2fa two step recovery code authenticator delete account forgot pin change password transaction pin', referrals: 'refer referral earn invite bonus friends commission',
    support: 'support help ticket complain complaint problem issue contact customer care', guide: 'guide tour tutorial learn how to use instructions help me',
    data: 'data bundle bundles mtn glo airtel etisalat 9mobile internet gb mb sim', tv: 'tv cable dstv gotv startimes subscription decoder', electricity: 'electricity light nepa prepaid postpaid meter bill token phcn power',
    bvnmod: 'bvn modification modify change correct update bvn name phone number date of birth address',
    modify: 'modify modification change correct update edit name phone number address date of birth dob gender nin correction', attest: 'attestation attest nin attestation', dobold: 'date of birth dob above 5 years old age five years change birth date', ipemod: 'ipe modification clearance tracking id stuck modification', selfmod: 'self service modification blocked name address phone', delink: 'delink delinked delinking modification after', modjobs: 'my modification requests modification status track modification',
    book: 'book booking appointment enrolment enrollment enrol enroll new nin register capture fingerprint home service office visit schedule slot centre center queue', bulk: 'bulk upload excel spreadsheet many multiple batch csv template file sheet',
    exam: 'exam waec neco jamb nabteb pin scratch card result checker', more: 'more tax tin cac company vehicle driver licence passport voter card documents',
    'a/overview': 'admin overview summary stats', 'a/transfers': 'bank transfers pending approve receipts', 'a/fund': 'fund user customer wallet credit admin', 'a/p2p': 'user transfers p2p',
    'a/disputes': 'transfer reports disputes complaints reversal', 'a/holds': 'stuck orders refund stuck', 'a/report': 'sales report profit revenue', 'a/audit': 'audit log history admin actions',
    'a/reviews': 'reviews testimonials ratings how heard about us', 'review': 'rate review feedback testimonial', 'a/live': 'live analytics visitors online who is on the website page views today traffic', 'a/funnel': 'funnel signup sign up conversion drop off not funded', 'a/payments': 'paystack payments card', 'a/requests': 'agency requests orders', 'a/results': 'saved results',
    'a/users': 'users customers people accounts suspend', 'a/agents': 'agents invites agent applications', 'a/prices': 'prices set prices selling', 'a/vtu': 'data bills pricing vtu',
    'a/settings': 'support settings whatsapp', 'a/tickets': 'support tickets messages', 'a/notice': 'announcements notice news', 'a/system': 'system backup', 'a/bookings': 'bookings booking appointments enrolment enrollment visits home service'
  };
  const STOP = new Set('i me my we you the a an to of in on at for and or is am are it its this that please pls plz abeg abegi kindly want wan wanna need like would can could do how what where which show take go open find search looking look dey na with into inside from some something one let make help give get there here page section area part ooo o oh sha biko'.split(' '));
  const norm = s => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const tokens = s => { // "b v n" spoken letter by letter becomes "bvn"
    const raw = norm(s).split(' ').filter(Boolean), out = []; let run = '';
    raw.forEach(t => { if (t.length === 1 && /[a-z]/.test(t)) run += t; else { if (run) { out.push(run); run = ''; } out.push(t); } });
    if (run) out.push(run); return out;
  };
  const lev = (a, b, max) => { // edit distance, stops early when it is clearly too far
    if (Math.abs(a.length - b.length) > max) return max + 1; const p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { let prev = p[0]; p[0] = i; let best = p[0]; for (let j = 1; j <= b.length; j++) { const t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; if (p[j] < best) best = p[j]; } if (best > max) return max + 1; }
    return p[b.length];
  };
  const hits = (q, k) => { // how well one spoken/typed word matches one keyword: 1 exact, less for spelling slips or part words
    if (q === k) return 1; if (q.length < 3 || k.length < 3) return 0;
    if (q.length >= 4 && (k.startsWith(q) || q.startsWith(k)) && Math.min(q.length, k.length) >= 4) return 0.75;
    const max = Math.max(q.length, k.length) >= 8 ? 2 : Math.max(q.length, k.length) >= 5 ? 1 : 0; if (!max) return 0;
    return lev(q, k, max) <= max ? 0.8 : 0;
  };
  let CACHE = null, CACHE_KEY = '';
  const targets = () => { // pages this customer can really open right now, with their menu names
    const rows = new Map(); try { NAV().forEach(s => s[1].forEach(r => { if (!['logout', 'wa'].includes(r[0])) rows.set(r[0], { id: r[0], label: r[1], icon: r[2] }); })); } catch (e) { /* menu not ready */ }
    (typeof PAGES !== 'undefined' ? PAGES : []).forEach(p => { if (!rows.has(p.id)) rows.set(p.id, { id: p.id, label: p.t, icon: p.i }); });
    const key = [...rows.keys()].join(',') + (ME && ME.admin ? 'A' : '');
    if (CACHE && key === CACHE_KEY) return CACHE; CACHE_KEY = key;
    const list = [...rows.values()].map(t => ({ ...t, words: [...new Set([...tokens(t.label), ...tokens(WORDS[t.id] || '')].filter(w => !STOP.has(w)))] }));
    const df = {}; list.forEach(t => t.words.forEach(w => { df[w] = (df[w] || 0) + 1; }));
    list.forEach(t => { t.w = Object.fromEntries(t.words.map(w => [w, 1 / Math.pow(df[w], 0.35)])); });
    return CACHE = list;
  };
  /* returns pages best first: [{id,label,icon,score}] */
  function rank(text, only) {
    const q = [...new Set(tokens(text).filter(w => !STOP.has(w)))]; if (!q.length) return [];
    const list = targets().filter(t => !only || only.includes(t.id)), out = [];
    list.forEach(t => {
      let s = 0, matched = 0; q.forEach(w => { let best = 0, bw = 0; t.words.forEach(k => { const h = hits(w, k); if (h * t.w[k] > best) { best = h * t.w[k]; bw = h; } }); if (bw) { s += best; matched++; } });
      if (matched) out.push({ id: t.id, label: t.label, icon: t.icon, score: s * (0.7 + 0.3 * matched / q.length) });
    });
    return out.sort((a, b) => b.score - a.score);
  }
  /* one clear winner opens by itself; close calls are shown as buttons */
  function decide(text, only) {
    const r = rank(text, only); if (!r.length || r[0].score < 0.4) return { kind: 'none', list: [] };
    if (r.length > 1 && r[1].score >= r[0].score * 0.75) return { kind: 'many', list: r.filter(x => x.score >= r[0].score * 0.6).slice(0, 5) };
    return { kind: 'one', list: [r[0]] };
  }
  /* "the second one", "number 3", "last" while the assistant is waiting for a choice */
  const ORD = [[/\b(first|1st|number one|no 1|1)\b/, 0], [/\b(second|2nd|number two|no 2|2)\b/, 1], [/\b(third|3rd|number three|no 3|3)\b/, 2], [/\b(fourth|4th|number four|no 4|4)\b/, 3], [/\b(fifth|5th|number five|no 5|5)\b/, 4], [/\b(last|final)\b/, -1]];
  const ordinal = (text, n) => { const t = norm(text); if (t.split(' ').length > 5) return -2; for (const [re, i] of ORD) if (re.test(t)) { const k = i < 0 ? n - 1 : i; if (k < n) return k; } return -2; };
  const listWords = labels => labels.length < 2 ? labels.join('') : labels.slice(0, -1).join(', ') + ', or ' + labels[labels.length - 1];

  /* ---------- the woman's voice ---------- */
  const SS = window.speechSynthesis; let muted = false; try { muted = localStorage.getItem('dv_voice_mute') === '1'; } catch (e) { /* private mode */ }
  const FEMALE = /ezinne|abeo|aria|jenny|sonia|libby|natasha|clara|samantha|karen|tessa|moira|fiona|victoria|susan|hazel|zira|serena|kate|female|woman|google uk english female|google us english/i, MALE = /\bmale\b|david|mark|george|daniel|james|ryan|guy|fred|alex\b|thomas|oliver|prabhat|ravi/i;
  const pickVoice = () => {
    if (!SS) return null; const v = SS.getVoices().filter(x => /^en/i.test(x.lang)); if (!v.length) return null;
    const score = x => (/ezinne|abeo/i.test(x.name) ? 50 : 0) + (/en[-_]NG/i.test(x.lang) ? 30 : 0) + (FEMALE.test(x.name) && !MALE.test(x.name) ? 20 : 0) + (/natural|online|neural/i.test(x.name) ? 6 : 0) + (/en[-_](GB|US|ZA|AU)/i.test(x.lang) ? 2 : 0) - (MALE.test(x.name) && !FEMALE.test(x.name) ? 25 : 0);
    return v.sort((a, b) => score(b) - score(a))[0];
  };
  if (SS && SS.addEventListener) SS.addEventListener('voiceschanged', () => { /* the list loads late on some phones */ });
  function say(text, after) { // after() runs when she has finished speaking (or straight away when voice replies are off)
    let fired = false; const fire = () => { if (fired) return; fired = true; if (after) try { after(); } catch (e) { /* ok */ } };
    if (!SS || muted || !text) { if (after) setTimeout(fire, 250); return; } try {
      SS.cancel(); const u = new SpeechSynthesisUtterance(text), v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-NG';
      const female = v && FEMALE.test(v.name) && !MALE.test(v.name); u.rate = 0.95; u.pitch = female ? 1.05 : 1.3; u.volume = 1; u.onend = fire; u.onerror = fire; SS.speak(u);
      if (after) setTimeout(fire, Math.min(20000, 2500 + text.length * 90)); // some phones never send "end"
    } catch (e) { fire(); /* speech is a bonus: never break the page */ }
  }
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition, canListen = !!Rec;

  /* keeps the mic open through pauses: stops 1.8s after the speaker finishes, or after 15s in all */
  function hear(rec, got) {
    let quiet = null; const cap = setTimeout(() => rec.stop(), 15000);
    rec.continuous = true; rec.maxAlternatives = 5;
    rec.onresult = e => { let done = '', now = '', alts = [];
      for (let i = 0; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) { alts = [...r].map(a => done + a.transcript); done += r[0].transcript + ' '; } else now += r[0].transcript; }
      clearTimeout(quiet); quiet = setTimeout(() => rec.stop(), now ? 3000 : 1800); got((done + now).trim(), done.trim(), alts.map(a => a.trim())); };
    return () => { clearTimeout(quiet); clearTimeout(cap); };
  }

  /* ---------- the panel ---------- */
  function open(opts) {
    opts = opts || {}; let rec = null, listening = false, box, choice = null, closed = false;
    const status = h('div', { style: 'text-align:center;font-weight:700;font-size:17px;min-height:26px', role: 'status', 'aria-live': 'polite' }, '');
    const heard = h('div', { class: 'mut', style: 'text-align:center;min-height:22px;font-size:14px;margin:4px 0 10px' }, '');
    const results = h('div', { style: 'display:grid;gap:8px;margin-top:6px' });
    const inp = h('input', { placeholder: 'Or type it here, e.g. buy data', autocomplete: 'off', 'aria-label': 'Type what you are looking for', style: 'flex:1;min-width:0' });
    const mic = h('button', { type: 'button', class: 'vmic', 'aria-label': 'Tap and speak', title: 'Tap and speak' }, ic('mic', 30));
    const stopRec = () => { try { rec && rec.abort(); } catch (e) { /* already stopped */ } listening = false; mic.classList.remove('on'); };
    const close = () => { closed = true; stopRec(); try { SS && SS.cancel(); } catch (e) { /* ok */ } box.remove(); };
    const go = id => { close(); location.hash = '#/' + id; };
    const miss = text => { const t = String(text || '').trim(); if (t.length >= 3) fetch('/api/voice/miss', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phrase: t }), keepalive: true }).catch(() => {}); };
    const show = (list, numbered) => { results.replaceChildren(...list.map((r, i) => h('button', { type: 'button', class: 'btn out', style: 'justify-content:flex-start;gap:10px', on: { click: () => go(r.id) } }, ic(r.icon || 'search', 18), (numbered ? (i + 1) + '. ' : '') + r.label))); };
    /* the assistant names the services it found, waits, listens again and opens the one the customer names */
    function ask(list, tries) {
      choice = { ids: list.map(x => x.id), list, tries: tries || 0 }; show(list, true); status.textContent = 'Which service do you mean?';
      const labels = list.map(x => x.label), speech = (tries ? 'Please say the name once more. ' : 'I found ' + list.length + ' services that match. ') + listWords(labels) + '. Which one do you mean?';
      say(speech, () => { if (!closed && choice && canListen && !listening) listen(); });
    }
    function resolveChoice(t) {
      const ids = choice.ids, d = decide(t, ids);
      if (d.kind === 'one') { choice = null; return open1(d.list[0]); }
      if (d.kind === 'many') { if (choice.tries >= 2) { status.textContent = 'Tap the one you want.'; say('I am sorry, I could not tell which one. Please tap the one you want.'); show(d.list, true); choice = null; return; } return ask(d.list, choice.tries + 1); }
      const k = ordinal(t, choice.list.length); if (k >= 0) { const pick = choice.list[k]; choice = null; return open1(pick); }
      const all = decide(t); if (all.kind === 'one') { choice = null; return open1(all.list[0]); } // they changed their mind and named something else
      if (choice.tries >= 2) { status.textContent = 'Tap the one you want.'; say('I am sorry, I could not tell which one. Please tap the one you want.'); choice = null; return; }
      ask(choice.list, choice.tries + 1);
    }
    function open1(r) { status.textContent = 'Opening ' + r.label + '…'; results.replaceChildren(); say('Okay, opening ' + r.label + ' for you.'); setTimeout(() => go(r.id), 900); }
    function decideNow(text) {
      const t = String(text || '').trim(); results.replaceChildren(); if (!t) return;
      heard.textContent = '“' + t + '”'; if (choice) return resolveChoice(t); const d = decide(t); if (window.dvAssist) dvAssist('voice', t, d.kind === 'one' || d.kind === 'many');
      if (d.kind === 'one') open1(d.list[0]);
      else if (d.kind === 'many') ask(d.list, 0);
      else { status.textContent = 'Sorry, I did not find that.'; say('Sorry, I did not find that. Please try another word, or pick from the menu.'); miss(t); const sug = rank(t.split(' ')[0] || t).slice(0, 3); const pop = targets().filter(x => ['deposit', 'data', 'nin', 'bvn', 'transactions', 'support'].includes(x.id)).slice(0, 4); show(sug.length ? sug : pop); }
    }
    function listen(retried) {
      if (!canListen) return; stopRec(); heard.textContent = ''; if (!choice) results.replaceChildren(); status.textContent = 'Starting the microphone… tap Allow if asked.';
      try {
        rec = new Rec(); rec.lang = 'en-NG'; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false; let final = '', alts = [];
        rec.onstart = () => { listening = true; mic.classList.add('on'); status.textContent = choice ? 'I am listening… say which one.' : 'I am listening… say what you want.'; };
        const stopTimers = hear(rec, (t, f, a) => { heard.textContent = '“' + t + '”'; final = f; alts = a; });
        rec.onerror = e => { listening = false; mic.classList.remove('on'); status.textContent = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Please allow the microphone, then tap the mic again. You can also type below.' : e.error === 'no-speech' ? 'I did not hear anything. Tap the mic and try again.' : e.error === 'network' ? 'No internet for voice. You can type below.' : 'I could not hear you well. Tap the mic or type below.'; if (e.error === 'no-speech') { if (retried !== true) { rec.onend = () => { stopTimers(); if (!closed) listen(true); }; } else say('I did not hear anything. Please try again.'); } };
        rec.onend = () => { stopTimers(); if (closed) return; listening = false; mic.classList.remove('on'); if (!final && !/mic|allow|internet|hear/.test(status.textContent)) { status.textContent = 'I did not catch that. Tap the mic and try again, or type below.'; return; } if (final) { const best = alts.map(a => ({ a, d: decide(a, choice ? choice.ids : null) })).sort((x, y) => (y.d.list[0] ? y.d.list[0].score : 0) - (x.d.list[0] ? x.d.list[0].score : 0))[0]; decideNow(best && best.d.kind !== 'none' ? best.a : final); } };
        rec.start();
      } catch (e) { status.textContent = 'Voice is not working on this phone. Please type below.'; mic.classList.remove('on'); }
    }
    mic.onclick = () => listening ? stopRec() : listen();
    const typed = () => decideNow(inp.value); inp.addEventListener('keydown', e => { if (e.key === 'Enter') typed(); });
    const speaker = h('button', { type: 'button', class: 'btn out sm', 'aria-pressed': String(!muted), on: { click: e => { muted = !muted; try { localStorage.setItem('dv_voice_mute', muted ? '1' : '0'); } catch (x) { /* ok */ } e.currentTarget.textContent = muted ? 'Voice reply: off' : 'Voice reply: on'; if (muted && SS) SS.cancel(); } } }, muted ? 'Voice reply: off' : 'Voice reply: on');
    box = modal('What are you looking for?', h('p', { class: 'mut', style: 'margin:0 0 12px;text-align:center' }, canListen ? 'Tap the mic and just say it, for example “buy data”, “fund my wallet” or “NIN verification”.' : 'Voice is not supported in this browser, but you can type what you want below.'),
      canListen ? h('div', { style: 'display:flex;justify-content:center;margin:6px 0' }, mic) : '', status, heard, h('div', { style: 'display:flex;gap:8px' }, inp, h('button', { type: 'button', class: 'btn', on: { click: typed } }, 'Find')), results, canListen && SS ? h('div', { style: 'margin-top:12px;text-align:center' }, speaker) : '');
    box.querySelector('.btn:last-child') && box.querySelectorAll('.mbox > div:last-child .btn').forEach(b => b.addEventListener('click', () => { stopRec(); try { SS && SS.cancel(); } catch (e) { /* ok */ } }));
    if (canListen) listen(); else { status.textContent = 'Voice does not work in this browser (for example inside WhatsApp or Facebook). Open the site in Chrome or Safari, or type below.'; inp.focus(); }
    if (opts.text) { inp.value = opts.text; decideNow(opts.text); }
  }

  /* the card on the dashboard that tells people the voice finder exists */
  function card() {
    let hidden = false; try { hidden = localStorage.getItem('dv_voice_card') === '0'; } catch (e) { /* ok */ }
    if (hidden) return null;
    const c = h('div', { class: 'cd pad vcard', style: 'display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:14px' },
      h('button', { type: 'button', class: 'vmic on sm', 'aria-label': 'Search with your voice', on: { click: () => open() } }, ic('mic', 22)),
      h('div', { style: 'flex:1;min-width:210px' }, h('b', { style: 'font-size:15.5px' }, 'Struggling to find something?'), h('p', { class: 'mut', style: 'margin:3px 0 0;font-size:13.5px' }, canListen ? 'Tap the mic and just say it, like “buy data” or “fund wallet”. We will open it for you.' : 'Type what you want, like “buy data” or “fund wallet”, and we will open it for you.')),
      h('button', { type: 'button', class: 'btn sm', on: { click: () => open() } }, ic('mic', 15), canListen ? 'Search with voice' : 'Find it for me'),
      h('button', { type: 'button', class: 'sq', 'aria-label': 'Hide this tip', style: 'width:32px;height:32px', on: { click: () => { try { localStorage.setItem('dv_voice_card', '0'); } catch (e) { /* ok */ } c.remove(); } } }, ic('x', 15)));
    return c;
  }
  /* speak the customer's words into any text box: used by the chat assistant. Tap again to stop. */
  function dictate(o) {
    if (!canListen) return null; let rec = null, final = '', alts = [], done = false;
    const end = () => { if (done) return; done = true; o.onState && o.onState(false); };
    try {
      rec = new Rec(); rec.lang = 'en-NG'; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false;
      rec.onstart = () => { o.onState && o.onState(true); };
      const stopTimers = hear(rec, (t, f, a) => { o.onInterim && o.onInterim(t); final = f; alts = a; });
      rec.onerror = e => { end(); o.onError && o.onError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Please allow the microphone (tap the padlock next to the address), then try again.' : e.error === 'no-speech' ? 'I did not hear anything. Tap the mic and try again.' : e.error === 'network' ? 'Voice needs internet. You can type your question instead.' : 'I could not hear you well. Try again or type.'); };
      rec.onend = () => { stopTimers(); end(); if (final) o.onFinal && o.onFinal(final, alts); };
      rec.start();
    } catch (e) { end(); o.onError && o.onError('Voice is not working here. Please type your question.'); return null; }
    return { stop: () => { try { rec.stop(); } catch (e) { /* already stopped */ } } };
  }
  /* shared by the chat so it reads answers in the same woman's voice */
  const style = u => { const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-NG'; const female = v && FEMALE.test(v.name) && !MALE.test(v.name); u.rate = 0.95; u.pitch = female ? 1.05 : 1.3; return u; };
  return { open, card, rank, decide, ordinal, canListen, dictate, style, isMuted: () => muted };
})();
