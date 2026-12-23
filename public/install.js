/* "Install app": a button on every page, and the one-tap prompt on /install where the phone allows it. */
(()=>{const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;let ev=null;
const btn=document.getElementById('doInstall'),say=t=>{const s=document.getElementById('state');if(s)s.textContent=t};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;if(btn)btn.hidden=false});
addEventListener('appinstalled',()=>{if(btn)btn.hidden=true;say('Installed. Find DEBONE on your home screen.')});
if(btn){btn.onclick=async()=>{if(!ev)return;ev.prompt();await ev.userChoice;ev=null;btn.hidden=true};if(standalone)say('You are already using the installed app.');
if(/iphone|ipad|ipod/i.test(navigator.userAgent)){const i=document.getElementById('ios');i.parentNode.insertBefore(i,document.getElementById('android'))}return}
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
