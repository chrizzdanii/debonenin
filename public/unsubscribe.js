/* Unsubscribe page for the agent invitation emails. The token comes from the link in the email (?t=...). */
(() => {
  const $ = id => document.getElementById(id), tok = (new URLSearchParams(location.search).get('t') || '').trim();
  $('go').addEventListener('click', async () => {
    $('go').disabled = true; $('m').hidden = true;
    let r; try { r = await (await fetch('/api/agentinvite/optout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: tok }) })).json(); } catch { r = { ok: false, msg: 'Network problem. Please check your connection and try again.' }; }
    if (r.ok) { $('h').textContent = 'You are unsubscribed'; $('p').className = 'ok'; $('p').textContent = 'We will not send invitations to ' + r.email + ' again. Sorry for the interruption.'; $('go').hidden = true; }
    else { $('m').textContent = r.msg || 'Something went wrong. Please try again.'; $('m').hidden = false; $('go').disabled = false; }
  });
  if (!tok) { $('m').textContent = 'This unsubscribe link is incomplete. Please open the link from the email again.'; $('m').hidden = false; $('go').disabled = true; }
})();
