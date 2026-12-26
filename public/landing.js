(function(){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Figtree:wght@400;500;600;700&display=swap';document.head.appendChild(l)})(); /* web fonts load after the page is shown, so a slow font server never blocks it */
(function(){
var d=document,r=d.documentElement;
try{var t=localStorage.getItem('theme');if(t)r.dataset.theme=t;else if(matchMedia('(prefers-color-scheme: dark)').matches)r.dataset.theme='dark'}catch(e){}
d.addEventListener('DOMContentLoaded',function(){
var b=d.getElementById('theme');if(b)b.onclick=function(){var n=r.dataset.theme==='dark'?'light':'dark';r.dataset.theme=n;try{localStorage.setItem('theme',n)}catch(e){}};
var m=d.getElementById('burger'),menu=d.getElementById('menu');
if(m)m.onclick=function(){var o=menu.classList.toggle('open');m.setAttribute('aria-expanded',o)};
if(menu)menu.addEventListener('click',function(e){if(e.target.tagName==='A'){menu.classList.remove('open');m&&m.setAttribute('aria-expanded','false')}});
var els=d.querySelectorAll('.r');
if(!('IntersectionObserver' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches){els.forEach(function(e){e.classList.add('in')});return}
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12});
els.forEach(function(e){io.observe(e)});
});
})();
(function(){if(matchMedia('(max-width:760px)').matches===false&&!matchMedia('(max-width:760px)').addEventListener)return;
var d=document;function mk(){if(d.getElementById('mbar')||/^\/(login|register|app)/.test(location.pathname))return;
var b=d.createElement('div');b.id='mbar';b.innerHTML='<a class="ml" href="/login">Login</a><a class="mr" href="/register">Register free</a>';d.body.appendChild(b);d.body.classList.add('hasmbar')}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',mk);else mk()})();

/* On a service page, Login and Register remember that service, so people land on it after signing in instead of the dashboard. */
(function(){
var TO={'nin-enrollment-booking':'book','nin-enrollment-office-appointment':'book','nin-enrollment-requirements':'book','home-service-nin-enrollment':'book',
'nin-verification':'nin','nin-slip':'nin','how-to-verify-nin-with-phone-number':'phone','bvn-verification':'bvn','how-to-check-bvn':'bvn',
'ipe-clearance':'ipe','what-is-ipe-clearance':'ipe','ipe-modification-clearance':'ipemod','nin-validation':'validation','nin-personalisation':'personalization',
'nin-modification':'modify','nin-date-of-birth-correction':'modify','how-to-change-details-on-nin':'modify','nin-delinking-and-self-service-modification':'delink','nin-attestation':'attest',
'cac-tin-verification':'more','vehicle-and-id-verification':'more','data-and-bills':'data','send-money':'send','bulk-nin-validation-excel-upload':'bulk'};
var to=TO[location.pathname.replace(/^\/|\.html$|\/$/g,'')];if(!to)return;
function go(){document.querySelectorAll('a[href="/login"],a[href="/register"]').forEach(function(a){a.setAttribute('href',a.getAttribute('href')+'#/'+to)})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go()})();

/* when the owner opens agent prices to everyone, the home page says so */
fetch('/api/public',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json()).then(j=>{const s=document.getElementById('agents');if(!j.allAgents||!s)return;const h=s.querySelector('h2'),p=h&&h.nextElementSibling;if(h)h.textContent='Agent prices are open to everyone right now.';if(p)p.textContent='Create a free account and pay agent prices on every service. No application is needed while this is on.'}).catch(()=>{});
