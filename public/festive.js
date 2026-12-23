/* Christmas and New Year touches. Runs 1 Dec to 6 Jan (Lagos time), then does nothing. Preview any day with ?festive=1 */
(function () {
  var d = document, now = new Date(Date.now() + 36e5), m = now.getUTCMonth(), day = now.getUTCDate();
  if (!(m === 11 || (m === 0 && day <= 6)) && !/[?&]festive=1/.test(location.search)) return;
  var newYear = m === 0 || (m === 11 && day > 26), hello = newYear ? 'Happy New Year from DEBONE' : 'Merry Christmas from DEBONE';
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function store(s, k, v) { try { return v ? window[s].setItem(k, v) : window[s].getItem(k); } catch (e) { return null; } }
  var inApp = /^\/(app|login|register|signup)/.test(location.pathname), key = 'xmas-' + (newYear ? 'ny' : 'x') + now.getUTCFullYear();
  if (inApp) { d.documentElement.classList.add('xm'); }
  else if (!store('localStorage', key)) {
    var bar = el('aside', 'xm-bar'), x = el('button', 'xm-x', '×'), lights = el('div', 'xm-lights');
    for (var i = 0; i < 40; i++) lights.appendChild(el('i'));
    lights.setAttribute('aria-hidden', 'true'); x.type = 'button'; x.setAttribute('aria-label', 'Close greeting');
    x.onclick = function () { bar.remove(); store('localStorage', key, '1'); };
    bar.appendChild(el('p', '', '🎄 ' + hello)); bar.appendChild(x); bar.appendChild(lights);
    d.body.insertBefore(bar, d.body.firstChild);
  }
  var main = d.getElementById('main');
  if (location.pathname === '/' && main && main.firstElementChild) {
    var s = el('section', 'xm-promo'), box = el('div', 'wrap');
    box.appendChild(el('h2', '', newYear ? 'Start the new year with your records in order' : 'Travelling this Christmas? Check your NIN details first'));
    box.appendChild(el('p', '', 'Confirm your details now, and book enrolment help if something needs fixing.'));
    [['/nin-verification', 'Verify my NIN'], ['/nin-enrollment-booking', 'Book enrolment help']].forEach(function (l) { var a = el('a', '', l[1]); a.href = l[0]; box.appendChild(a); });
    s.appendChild(box); main.insertBefore(s, main.firstElementChild.nextSibling);
  }
  if (!inApp && !store('sessionStorage', 'xm-stars') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    store('sessionStorage', 'xm-stars', '1');
    var sky = el('div', 'xm-sky'); sky.setAttribute('aria-hidden', 'true');
    for (var n = 0; n < 16; n++) { var st = el('span', '', '✦'); st.style.left = (n * 6.3 + 2) + '%'; st.style.animationDelay = (n * 7 % 16) / 5 + 's'; sky.appendChild(st); }
    d.body.appendChild(sky); setTimeout(function () { sky.remove(); }, 9000);
  }
})();
