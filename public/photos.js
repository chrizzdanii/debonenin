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
 track.classList.add('track','flow','four');
/* one card at a time, in an endless loop, and only while the row is on screen. It rests with whole cards showing. */
const cards=[...track.children];cards.forEach(c=>c.classList.remove('r'));
const copies=cards.map(c=>{const k=c.cloneNode(true);k.setAttribute('aria-hidden','true');k.tabIndex=-1;k.querySelectorAll('img').forEach(i=>i.onerror=()=>{i.onerror=null;i.src='/art-office.svg'});track.appendChild(k);return k});
const loop=()=>copies[0].offsetLeft-cards[0].offsetLeft;
let paused=still,hover=false,focus=false,seen=false,started=false,timer,anim=0;
const step=()=>cards[0].offsetWidth+18;
const glide=to=>{cancelAnimationFrame(anim);const from=track.scrollLeft,t0=performance.now(),dur=still?0:800;
 const f=t=>{const k=dur?Math.min(1,(t-t0)/dur):1;track.scrollLeft=from+(to-from)*(1-Math.pow(1-k,3));if(k<1)anim=requestAnimationFrame(f)};anim=requestAnimationFrame(f)};
const move=d=>{const w=loop(),s=step();let i=Math.round(track.scrollLeft/s);
 if(d>0&&i>=cards.length){track.scrollLeft-=w;i-=cards.length}else if(d<0&&i<=0){track.scrollLeft+=w;i+=cards.length}glide((i+d)*s)};
const arm=(wait=3200)=>{clearTimeout(timer);if(seen&&!paused)timer=setTimeout(()=>{if(!hover&&!focus&&!document.hidden)move(1);arm()},wait)};
const rest=()=>arm(5000);
/* starts when at least half of the row has been scrolled into view, and stops when it leaves */
new IntersectionObserver(es=>{seen=es[0].intersectionRatio>=.5;if(seen){if(!started){started=true;track.classList.add('go-in')}arm(2000)}else clearTimeout(timer)},{threshold:[0,.5]}).observe(track);
track.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')hover=true});track.addEventListener('pointerleave',()=>hover=false);
track.addEventListener('focusin',e=>focus=e.target.matches(':focus-visible'));track.addEventListener('focusout',()=>focus=false);
track.addEventListener('touchstart',()=>{cancelAnimationFrame(anim);clearTimeout(timer)},{passive:true});
track.addEventListener('touchend',()=>{rest();setTimeout(()=>glide(Math.round(track.scrollLeft/step())*step()),350)},{passive:true});
const nav=el('div','tnav'),pp=btn('arw','Pause or play the services',paused?'▶':'❚❚',()=>{paused=!paused;pp.textContent=paused?'▶':'❚❚';arm(300)});
nav.append(btn('arw','Previous services','‹',()=>{move(-1);rest()}),pp,btn('arw','Next services','›',()=>{move(1);rest()}));track.before(nav)}

/* 3. enrolment cards, gallery and page banners */
document.querySelectorAll('.ec img').forEach((i,j)=>{const back=i.src;i.onerror=()=>{i.onerror=null;i.src=back};i.src=u(P[j?'home':'finger'][0]);i.alt=P[j?'home':'finger'][1]});
const fig=(k,cap)=>{const f=el('figure','ph-f');f.appendChild(img(k));if(cap)f.appendChild(el('figcaption','',cap));return f};
const at=document.querySelector('#wallet');
if(at){const s=el('section','sec alt'),w=el('div','wrap'),g=el('div','gal');[['desk','Serve customers from your desk'],['home','Check results from home'],['care','Support when you need it'],['call','Book by phone'],['work','Pay bills and buy data'],['boss','Grow as an agent']].forEach(x=>g.appendChild(fig(...x)));w.append(el('h2','','One wallet for your whole day'),g);s.appendChild(w);s.style.paddingTop='0';at.after(s)}
const top=document.querySelector('.phero');
if(top){const p=location.pathname,k=/home-service/.test(p)?'home':/enrol/.test(p)?'finger':/contact|about/.test(p)?'care':/bulk|cac/.test(p)?'boss':['phone','work','call','lagos','cafe','sofa'][p.length%6];const w=el('div','wrap'),f=fig(k);f.classList.add('wide');w.appendChild(f);top.after(w)}
const seen=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');seen.unobserve(e.target)}}),{threshold:.15});
document.querySelectorAll('.ph-f').forEach(f=>seen.observe(f))})();
