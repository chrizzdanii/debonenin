/* "Install app" for phones and computers. Where the browser allows it, one click opens its own install box. */
(()=>{const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;let ev=null;
const btn=document.getElementById('doInstall'),say=t=>{const s=document.getElementById('state');if(s)s.textContent=t};
const ua=navigator.userAgent,ios=/iphone|ipad|ipod/i.test(ua)||(/macintosh/i.test(ua)&&navigator.maxTouchPoints>1),android=/android/i.test(ua),computer=!ios&&!android;
const ask=async()=>{const e=ev;if(!e)return;ev=null;if(btn)btn.hidden=true;e.prompt();const c=await e.userChoice;if(c&&c.outcome==='dismissed')say('Not installed. You can use the steps below any time.')};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;if(btn)btn.hidden=false});
addEventListener('appinstalled',()=>{ev=null;if(btn)btn.hidden=true;say(computer?'Installed. Open DEBONE from your desktop, Start menu or Applications.':'Installed. Find DEBONE on your home screen.')});
/* every "Install app" link on the site: install at once if we can, otherwise the link opens /install as before */
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href="/install"]');
if(!a||!ev||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();ask()});
if(btn){btn.onclick=ask;if(standalone)say('You are already using the installed app.');
const mine=document.getElementById(ios?'ios':android?'android':'computer'),first=document.querySelector('section');
if(mine&&first&&mine!==first)first.parentNode.insertBefore(mine,first);return}
/* inside the dashboard on a phone: one small popup instead of a button squeezed into the top bar */
if(document.getElementById('root')){if(standalone)return;
const KEY='dv_install_later',snoozed=()=>{try{return Date.now()-Number(localStorage.getItem(KEY)||0)<12096e5}catch{return false}},snooze=()=>{try{localStorage.setItem(KEY,String(Date.now()))}catch{}};
let box=null;const close=()=>{if(box){box.remove();box=null}};
addEventListener('appinstalled',close);
const timer=setInterval(()=>{if(snoozed())return clearInterval(timer);
if(!matchMedia('(max-width:760px)').matches||!document.querySelector('#app .hero')||document.querySelector('.modal,.tour-pop'))return;
clearInterval(timer);
const el=(t,c,x)=>{const e=document.createElement(t);e.className=c;if(x)e.textContent=x;return e};
box=el('div','ipop');box.setAttribute('role','dialog');box.setAttribute('aria-label','Install the DEBONE app');
const img=el('img','');img.src='/icon-96.png';img.alt='';
const txt=el('div','ipop-t');txt.append(el('b','','Install the DEBONE app'),el('span','','Open your wallet from your home screen.'));
const yes=el('button','ipop-yes','Install'),no=el('button','ipop-no','Not now');yes.type=no.type='button';
no.onclick=()=>{snooze();close()};
yes.onclick=async()=>{snooze();if(!ev){location.href='/install';return}close();ev.prompt();await ev.userChoice;ev=null};
box.append(img,txt,no,yes);document.body.append(box)},2500);
return}
const bar=document.querySelector('.nav-r');if(standalone||!bar)return;
const a=document.createElement('a');a.className='get-app';a.href='/install';a.textContent='Install app';bar.prepend(a)})();
