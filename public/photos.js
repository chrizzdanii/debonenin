/* Photographs from Pexels (free licence, commercial use allowed). Illustrative people, not DEBONE staff or customers.
   To use your own pictures: put them in /public and change the addresses in P. A picture that fails to load is removed. */
(()=>{const u=id=>'https://images.pexels.com/photos/'+id+'/pexels-photo-'+id+'.jpeg?auto=compress&cs=tinysrgb&w=900';
const P={desk:[34690062,'A man working at an office desk'],lagos:[30678211,'A man using a laptop in a Lagos office'],boss:[34690060,'A smiling businessman seated on a desk'],home:[17791801,'A man using a laptop on a sofa in Abuja'],
phone:[5244048,'A woman using a smartphone'],cafe:[6816989,'A woman checking her phone at a table'],sofa:[5711715,'A woman smiling at her phone'],work:[1181255,'A woman with a phone and laptop'],call:[6457554,'A woman on a call at her laptop'],care:[5467562,'A customer support officer with a headset'],agent:[5318971,'A man taking a call while working']};
const el=(t,c)=>{const e=document.createElement(t);if(c)e.className=c;return e};
const img=(k,lazy)=>{const i=el('img');if(lazy)i.loading='lazy';i.alt=P[k][1];i.width=900;i.height=600;i.onerror=()=>{const f=i.closest('figure');(f||i).remove()};i.src=u(P[k][0]);return i};
const fig=(k,cap)=>{const f=el('figure','ph-f');f.appendChild(img(k,true));if(cap){const c=el('figcaption');c.textContent=cap;f.appendChild(c)}return f};
const art=document.querySelector('.hero .art');
if(art){art.classList.add('show');['cafe','lagos','sofa'].forEach(k=>art.appendChild(img(k)));
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){let n=0;setInterval(()=>{const a=[...art.querySelectorAll('img')];a.forEach(x=>x.classList.remove('on'));n=(n+1)%a.length;a[n].classList.add('on')},4500)}
 art.firstElementChild.classList.add('on');
 const at=document.querySelector('#services');if(at){const s=el('section','sec'),w=el('div','wrap'),h=el('h2'),g=el('div','gal');h.textContent='One wallet for your whole day';
  [['phone','Verify your NIN from your phone'],['desk','Serve customers from your desk'],['home','Check results from home'],['care','Support when you need it'],['agent','Earn more as an agent'],['work','Pay bills and buy data']].forEach(x=>g.appendChild(fig(...x)));
  w.append(h,g);s.appendChild(w);at.after(s)}}
const top=document.querySelector('.phero');
if(top){const path=location.pathname,k=/home-service/.test(path)?'home':/enrol/.test(path)?'desk':/contact|about/.test(path)?'care':/bulk|cac/.test(path)?'boss':['phone','work','call','lagos','cafe','sofa'][path.length%6];
 const w=el('div','wrap');w.appendChild(fig(k));w.firstChild.classList.add('wide');top.after(w)}
const seen=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');seen.unobserve(e.target)}}),{threshold:.15});
document.querySelectorAll('.ph-f').forEach(f=>seen.observe(f))})();
