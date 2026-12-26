/* Answer page for the "your payment was not completed" email. The answer is only sent when the button is pressed,
   so email scanners that open links cannot answer for anyone. */
(() => {
  const $ = id => document.getElementById(id), p = new URLSearchParams(location.search);
  $('f').addEventListener('submit', async e => {
    e.preventDefault();
    const m = $('m'), go = $('go'), r = document.querySelector('input[name=r]:checked');
    const show = t => { m.textContent = t; m.hidden = false; };
    if (!r) return show('Please choose an answer.');
    go.disabled = true; m.hidden = true;
    let x;
    try { x = await (await fetch('/api/payfollow/reason', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ u: p.get('u'), s: p.get('s'), t: p.get('t'), reason: r.value, note: $('n').value }) })).json(); }
    catch { x = { ok: false, msg: 'Could not send. Check your connection and try again.' }; }
    if (!x.ok) { go.disabled = false; return show(x.msg || 'Could not send.'); }
    $('h').textContent = 'Thank you'; $('p').textContent = x.msg; $('f').hidden = true;
  });
})();
