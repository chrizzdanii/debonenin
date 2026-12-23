/* Photographs from Pexels (free licence, commercial use allowed). Illustrative people, not DEBONE staff or customers.
   To use your own pictures: put them in /public and change the addresses in P. A picture that fails to load is removed. */
(()=>{const u=id=>'https://images.pexels.com/photos/'+id+'/pexels-photo-'+id+'.jpeg?auto=compress&cs=tinysrgb&w=900';
const P={desk:[34690062,'A man working at an office desk'],lagos:[30678211,'A man using a laptop in a Lagos office'],boss:[34690060,'A smiling businessman seated on a desk'],home:[17791801,'A man using a laptop on a sofa in Abuja'],
phone:[5244048,'A woman using a smartphone'],cafe:[6816989,'A woman checking her phone at a table'],sofa:[5711715,'A woman smiling at her phone'],work:[1181255,'A woman with a phone and laptop'],call:[6457554,'A woman on a call at her laptop'],care:[5467562,'A customer support officer with a headset'],agent:[5318971,'A man taking a call while working'],finger:[13657523,'A woman scanning her fingerprint']};
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const el=(t,c,txt)=>{const e=document.createElement(t);if(c)e.className=c;if(txt)e.textContent=txt;return e};
/* a photo that cannot load gives way to the fallback artwork, or is removed */
const img=(k,back)=>{const i=el('img');i.alt=P[k][1];i.width=900;i.height=600;i.loading='lazy';i.onerror=()=>{if(back){i.onerror=null;i.src=back}else(i.closest('figure')||i).remove()};i.src=u(P[k][0]);return i};
const btn=(c,label,txt,fn)=>{const b=el('button',c,txt);b.type='button';b.setAttribute('aria-label',label);b.onclick=fn;return b};
const swipe=(node,go)=>{let x=null;node.addEventListener('touchstart',e=>x=e.touches[0].clientX,{passive:true});node.addEventListener('touchend',e=>{const d=e.changedTouches[0].clientX-x;if(Math.abs(d)>40)go(d<0?1:-1)},{passive:true})};

/* 1. opening slideshow: photo, a scanning beam, then a "done" stamp */
const art=document.querySelector('.hero .art');
if(art){const S=[['finger','Capturing fingerprint','NIN enrolment booked','/nin-enrollment-booking'],['phone','Checking NIN','NIN verified','/nin-verification'],['lagos','Checking BVN','BVN confirmed','/bvn-verification'],['cafe','Preparing slip','NIN slip ready','/nin-slip'],['agent','Opening agent desk','Agent price applied','/#agents']];
 const show=el('div','show'),ctl=el('div','ctl'),dots=el('div','dots');let n=0,paused=still,timer;
 const slides=S.map(([k,busy,done,href])=>{const a=el('a','slide');a.href=href;const i=img(k,'/art-hero.svg');i.loading='eager';const st=el('span','stamp');st.append(el('em','busy',busy+'…'),el('em','done','✓ '+done));a.append(i,el('span','beam'),st);show.appendChild(a);return a});
 const paint=()=>{slides.forEach((s,j)=>{s.classList.toggle('on',j===n);s.tabIndex=j===n?0:-1});[...dots.children].forEach((d,j)=>d.classList.toggle('on',j===n))};
 const arm=()=>{clearInterval(timer);if(!paused)timer=setInterval(()=>{n=(n+1)%S.length;paint()},5000)};
 const go=d=>{n=(n+d+S.length)%S.length;paint();arm()};
 S.forEach((x,j)=>dots.appendChild(btn('dot','Show picture '+(j+1),'',()=>go(j-n))));
 const pp=btn('arw','Pause or play the slideshow',paused?'▶':'❚❚',()=>{paused=!paused;pp.textContent=paused?'▶':'❚❚';show.classList.toggle('paused',paused);arm()});
 ctl.append(btn('arw','Previous picture','‹',()=>go(-1)),dots,pp,btn('arw','Next picture','›',()=>go(1)));
 if(paused)show.classList.add('paused');art.replaceChildren(show,ctl);swipe(show,go);paint();arm()}

/* 2. services: one row of picture cards with previous and next arrows */
const track=document.querySelector('#services .bento');
if(track){const M={'verification':'phone','slip':'cafe','bvn':'lagos','ipe':'work','validation':'desk','personalisation':'sofa','modification':'call','attestation':'boss','correction':'home','delink':'care','cac':'boss','vehicle':'agent','data':'phone','send':'sofa','enrol':'finger'};
 const keys=Object.keys(P);[...track.children].forEach((c,j)=>{const h=c.getAttribute('href')||'',m=Object.keys(M).find(k=>h.includes(k));const f=el('span','pic');f.appendChild(img(m?M[m]:keys[j%keys.length],'/art-office.svg'));c.prepend(f)});
 track.classList.add('track');const move=d=>track.scrollBy({left:d*(track.firstElementChild.offsetWidth+18),behavior:still?'auto':'smooth'});
 const nav=el('div','tnav'),prev=btn('arw','Previous services','‹',()=>move(-1)),next=btn('arw','Next services','›',()=>move(1));nav.append(prev,next);track.before(nav);
 const ends=()=>{prev.disabled=track.scrollLeft<5;next.disabled=track.scrollLeft>track.scrollWidth-track.clientWidth-5};track.addEventListener('scroll',ends,{passive:true});ends()}

/* 3. enrolment cards, gallery and page banners */
document.querySelectorAll('.ec img').forEach((i,j)=>{const back=i.src;i.onerror=()=>{i.onerror=null;i.src=back};i.src=u(P[j?'home':'finger'][0]);i.alt=P[j?'home':'finger'][1]});
const fig=(k,cap)=>{const f=el('figure','ph-f');f.appendChild(img(k));if(cap)f.appendChild(el('figcaption','',cap));return f};
const at=document.querySelector('#how');
if(at){const s=el('section','sec'),w=el('div','wrap'),g=el('div','gal');[['desk','Serve customers from your desk'],['home','Check results from home'],['care','Support when you need it'],['call','Book by phone'],['work','Pay bills and buy data'],['boss','Grow as an agent']].forEach(x=>g.appendChild(fig(...x)));w.append(el('h2','','One wallet for your whole day'),g);s.appendChild(w);at.after(s)}
const top=document.querySelector('.phero');
if(top){const p=location.pathname,k=/home-service/.test(p)?'home':/enrol/.test(p)?'finger':/contact|about/.test(p)?'care':/bulk|cac/.test(p)?'boss':['phone','work','call','lagos','cafe','sofa'][p.length%6];const w=el('div','wrap'),f=fig(k);f.classList.add('wide');w.appendChild(f);top.after(w)}
const seen=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');seen.unobserve(e.target)}}),{threshold:.15});
document.querySelectorAll('.ph-f').forEach(f=>seen.observe(f))})();
