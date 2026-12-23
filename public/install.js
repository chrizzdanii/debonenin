/* "Install app": a button on every page, and the one-tap prompt on /install where the phone allows it. */
(()=>{const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;let ev=null;
const btn=document.getElementById('doInstall'),say=t=>{const s=document.getElementById('state');if(s)s.textContent=t};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ev=e;if(btn)btn.hidden=false});
addEventListener('appinstalled',()=>{if(btn)btn.hidden=true;say('Installed. Find DEBONE on your home screen.')});
if(btn){btn.onclick=async()=>{if(!ev)return;ev.prompt();await ev.userChoice;ev=null;btn.hidden=true};if(standalone)say('You are already using the installed app.');
if(/iphone|ipad|ipod/i.test(navigator.userAgent)){const i=document.getElementById('ios');i.parentNode.insertBefore(i,document.getElementById('android'))}return}
if(standalone||!matchMedia('(max-width:900px)').matches)return;
const a=document.createElement('a');a.className='get-app';a.href='/install';a.textContent='Install app';document.body.appendChild(a)})();
