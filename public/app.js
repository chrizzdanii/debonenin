(function(){var l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap';document.head.appendChild(l)})(); /* web fonts load after the page is shown, so a slow font server never blocks it */
/* Safety net: the browser's append() turns an empty value (null / undefined / false) into the visible words "null", "undefined" or "false".
   Skip empty values instead, so a section that has nothing to show can never print a stray word on any page. */
(()=>{const clean=a=>a.filter(x=>x!=null&&x!==false);for(const k of['append','prepend','replaceChildren'])for(const P of[Element.prototype,DocumentFragment.prototype]){const o=P[k];if(o)P[k]=function(...a){return o.apply(this,clean(a))}}})();
const $=s=>document.querySelector(s);
const h=(t,a,...k)=>{const e=document.createElement(t);for(const[x,v]of Object.entries(a||{})){if(x==='on'){for(const[n,f]of Object.entries(v))e.addEventListener(n,f)}else if(x==='class')e.className=v;else if(x==='html')e.innerHTML=v;else if(v!==false&&v!=null)e.setAttribute(x,v)}k.flat(9).forEach(c=>{if(c!=null&&c!==false)e.append(c.nodeType?c:document.createTextNode(String(c)))});return e};
/* static icon set (inline SVG paths, no user data) */
const I={
mic:'<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v4M8 22h8"/>',
x:'<path d="M18 6 6 18M6 6l12 12"/>',
dash:'<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14" r="1"/>',
plus:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',swap:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
phone:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',shieldck:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
finger:'<path d="M6 11a6 6 0 0 1 12 0v2M9 20c0-3 0-5 0-8a3 3 0 0 1 6 0c0 3 0 6-1 8M12 12v3c0 2-.5 3.5-1 5M6 15c0 2 0 3-.5 4M18 14c0 2-.5 4-1 5"/>',
search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',bell:'<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7zM10 20a2 2 0 0 0 4 0"/>',
sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
eyeoff:'<path d="M3 3l18 18M10.5 6.2A9.5 9.5 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.8M6.5 7.6A17 17 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4-.9"/>',
mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
tag:'<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
check:'<path d="M5 12l4 4 10-10"/>',circle:'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-5"/>',
bank:'<path d="M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/>',
pin:'<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',idcard:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c0-2 6-2 6 0M14 10h4M14 14h4"/>',
user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-5 7-5s7 1.5 7 5M16 5a3.5 3.5 0 0 1 0 7M22 20c0-3-2-4.5-4-5"/>',
car:'<path d="M4 16v-4l2-5h12l2 5v4zM4 16v2M20 16v2M4 12h16"/>',bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
brief:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
wa:'<path d="M3 21l1.5-5A9 9 0 1 1 8 19.5z"/><path d="M9 9c0 3 3 6 6 6l1-2-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>',
out:'<path d="M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M16 8l4 4-4 4M20 12H9"/>',
chev:'<path d="M11 6l-6 6 6 6M18 6l-6 6 6 6"/>',panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
badge:'<rect x="6" y="3" width="12" height="18" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M8 17c1-3 7-3 8 0"/>',
demo:'<path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3"/><circle cx="12" cy="10" r="2.5"/><path d="M7.5 17c1-3 8-3 9 0"/>',
receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',building:'<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',alert:'<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>',
chart:'<path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-8"/>',arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
down:'<path d="M12 4v12M6 12l6 6 6-6"/>',send:'<path d="M21 3L3 10.5l7 3 3 7z"/><path d="M10 13.5L21 3"/>',card:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',tv:'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',cap:'<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>'};
const brandEl=()=>h('div',{class:'brand'},h('img',{class:'lg lg-d',src:'/logo-h.png',alt:'DEBONE Digital Hub'}),h('img',{class:'lg lg-l',src:'/logo-h-light.png',alt:'DEBONE Digital Hub'}),h('img',{class:'lg-m',src:'/logo.svg',alt:''}));
try{document.documentElement.dataset.theme=localStorage.getItem('theme')||'light'}catch{}
const flipTheme=()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=t;try{localStorage.setItem('theme',t)}catch{}};
const ic=(n,s=18)=>h('span',{class:'ic',html:'<svg width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(I[n]||'')+'</svg>'});
const N=n=>'₦'+Number(n||0).toLocaleString('en-NG');
const fmt=s=>{const t=String(s),d=new Date(/(Z|[+-]\d\d:?\d\d)$/.test(t)?t:t.replace(' ','T')+'Z');if(isNaN(d))return s;const o=d.toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'});(window.DV_TIMES=window.DV_TIMES||{})[o]=d.getTime();return o};
const apiRaw=(a,d={})=>fetch('/api/'+a,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(r=>r.json().catch(()=>({ok:false,msg:'The service is temporarily unavailable. Before trying again, check Transactions to see whether you were charged.'}))).catch(()=>({ok:false,msg:'Network problem. Check your connection and try again.'}));
let _pend=0,_pt=0;
// a clear result popup after actions that matter. It waits a moment so a page change does not close it.
const POP={'run':['Done','Your request was successful.'],'vtu/buy':['Order successful','Your receipt is ready.'],'p2p/send':['Money sent',''],'manual/submit':['Request received','Track it under My Requests.'],'profile':['Saved','Your changes have been saved.']};
const resultPop=(a,x)=>{const p=POP[a];if(!p||!x||(a==='p2p/send'&&!x.ok))return x;
  setTimeout(()=>modal(x.ok?(x.submitted?'Order received':p[0]):'Not completed',h('p',{},x.msg||(x.ok?p[1]:'Something went wrong. Please try again.'))),450);return x};
// admin actions that affect customers or money ask first, so one wrong tap changes nothing
const RISK={
  'admin/user/status':d=>d.active?['Activate this account? The customer can sign in and use the wallet again.','Yes, activate']:['SUSPEND this customer? They are signed out at once and cannot use the account or wallet until you activate it again. They are also told by email.','Yes, suspend',true],
  'admin/paystack':d=>[d.on?'Turn ON Paystack payments for all customers?':'Turn OFF Paystack payments? Customers will not be able to pay with it.',d.on?'Yes, turn on':'Yes, turn off',!d.on],
  'admin/banktransfer':d=>[d.on?'Turn ON bank transfer funding?':'Turn OFF bank transfer funding? Customers will not be able to fund this way.',d.on?'Yes, turn on':'Yes, turn off',!d.on],
  'admin/regmode':()=>['Change who can register? This affects every new visitor.','Yes, change it'],
  'admin/invite/delete':()=>['Delete this invite code? It will stop working.','Yes, delete',true],
  'admin/vtu/switch':d=>d.on&&Object.values(d.on).some(v=>!v)?['Save these switches? Customers will see "temporarily unavailable" for every service that is off.','Yes, save',true]:null,
  'admin/announce/set':d=>d.maint_on?['Maintenance mode is ON in this form. Customers will be blocked from using services. Save?','Yes, save',true]:null,
  'admin/manual/update':d=>['Apply "'+String(d.action).replace(/_/g,' ')+'" to this customer job?','Yes, apply',/reject|refund|cancel|fail/i.test(d.action)],
  'admin/p2p/save':d=>d.on?null:['Turn OFF Send Money for all customers?','Yes, turn off',true]};
const guarded=async(a,d)=>{const r=RISK[a]&&RISK[a](d||{});
  if(r&&!await askOK(r[0],{yes:r[1],no:'No, cancel',danger:!!r[2]}))return{ok:false,cancelled:true,msg:'Cancelled. Nothing was changed.'};
  return apiRaw(a,d)};
const api=(a,d)=>{_pend++;clearTimeout(_pt);_pt=setTimeout(()=>{if(_pend>0)document.documentElement.classList.add('loading')},300);
  return guarded(a,d).then(x=>resultPop(a,x)).finally(()=>{_pend=Math.max(0,_pend-1);if(!_pend){clearTimeout(_pt);document.documentElement.classList.remove('loading')}})};
document.addEventListener('input',e=>{const t=e.target;if(!t||t.tagName!=='INPUT'||t.inputMode!=='numeric'||t.type==='number')return;
  const v=t.value,c=t.type==='password'?v.replace(/\D/g,''):v.replace(/[^\d+\s-]/g,'');if(c!==v){const p=t.selectionStart-(v.length-c.length);t.value=c;try{t.setSelectionRange(p,p)}catch(_){}}});
const FHINT={nin:'11 digits. To see your NIN, dial *346# on the phone linked to it.',bvn:'11 digits. To see your BVN, dial *565*0# on the phone linked to your bank.',phone:'The phone number, for example 08012345678.',number:'Digits only.'};
function toast(t){const e=h('div',{class:'toast'},t);document.body.append(e);setTimeout(()=>e.remove(),4200)}
let ME=null,CF={},SV={},PAGES=[],hideBal=(()=>{try{return localStorage.getItem('dv_hide_bal')==='1'}catch(e){return false}})(),tabSel='All Services',tileQ='';
const root=$('#root');
const copyTxt=t=>{navigator.clipboard&&navigator.clipboard.writeText(t).then(()=>toast('Copied'))};
const greet=()=>{const x=new Date().getHours();return x<12?'Good Morning':x<17?'Good Afternoon':'Good Evening'};

/* ===== payments helpers ===== */
const grossFor=a=>{if(!CF.passFee)return a;let g=Math.ceil(a/0.985);if(g>=2500)g=Math.ceil((a+100)/0.985);if(g-a>2000)g=a+2000;return g};
async function payList(m){
  const r=await api('pay/list');if(!r.ok||!r.rows.length)return;
  const c=h('div',{class:'cd pad ov',style:'margin-top:22px'},h('h3',{style:'margin:0 0 6px'},'Your recent payments'),h('p',{class:'mut',style:'margin-bottom:10px;font-size:13px'},'Paid but your balance has not changed? Press "Check now" next to the payment.'));
  const t=h('table',{class:'tbl'},h('tr',{},['Date','Amount','Status',''].map(x=>h('th',{},x))));
  r.rows.forEach(p=>{const st=h('span',{class:'badge '+(p.status==='paid'?'':p.status==='pending'?'y':'r')},p.status==='paid'?'credited':p.status==='pending'?'waiting':'needs review');
    const b=h('button',{class:'btn out sm'},'Check now');b.onclick=async()=>{b.disabled=true;const x=await api('pay/verify',{ref:p.ref});b.disabled=false;if(x.bal!=null)setBal(x.bal);toast(x.status==='paid'?'Payment confirmed. Wallet credited.':x.status==='failed'?'This payment did not go through.':'Not confirmed yet. If you have paid, try again in a minute.');if(x.status==='paid'){st.textContent='credited';st.className='badge';b.remove()}};
    t.append(h('tr',{},h('td',{class:'mut'},fmt(p.at)),h('td',{style:'font-weight:700'},N(p.amt)),h('td',{},st),h('td',{},p.status==='pending'?b:'')))});
  c.append(t);m.append(c);
}

/* every table cell gets its column title, so tables can turn into readable cards on a phone */
function labelTables(root){(root||document).querySelectorAll('table.tbl').forEach(t=>{const rows=[...t.querySelectorAll('tr')];const hd=rows.find(r=>r.children.length&&[...r.children].every(c=>c.tagName==='TH'));if(!hd)return;hd.classList.add('thr');const names=[...hd.children].map(c=>c.textContent.trim());rows.forEach(r=>{if(r===hd)return;[...r.children].forEach((c,i)=>{if(c.tagName==='TD'&&c.dataset.label==null)c.dataset.label=names[i]||''})})})}
try{new MutationObserver(()=>{clearTimeout(labelTables.t);labelTables.t=setTimeout(()=>labelTables(),30)}).observe(document.documentElement,{childList:true,subtree:true})}catch{}
/* ===== modal & terms ===== */
function modal(title,...body){const m=h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-label':title,on:{click:e=>{if(e.target===m)m.remove()}}},h('div',{class:'cd pad mbox'},h('h2',{style:'margin-bottom:10px'},title),body,h('div',{style:'margin-top:18px'},h('button',{class:'btn',on:{click:()=>m.remove()}},'Close'))));document.body.append(m);return m}

/* styled popups that replace the browser's plain OK/Cancel and text boxes: same words, proper look, works well on phones */
function dvDialog(title,text,{yes='Yes, continue',no='No, go back',field=null,danger=false}={}){
  return new Promise(res=>{
    const inp=field?h('textarea',{class:'ta',rows:3,maxlength:500,'aria-label':title,style:'margin-top:10px',placeholder:field.placeholder||''}):null;if(inp)inp.value=field.value||'';
    const ok=h('button',{class:'btn',type:'button'},yes),cn=h('button',{class:'btn out',type:'button'},no);if(danger)ok.style.background='var(--er)';
    const box=h('div',{class:'modal',role:'alertdialog','aria-modal':'true','aria-label':title,style:'z-index:1300'},h('div',{class:'cd pad mbox'},h('h2',{style:'margin-bottom:8px'},title),h('p',{style:'white-space:pre-line;margin:0'},text),inp,h('div',{style:'display:flex;gap:10px;margin-top:16px;flex-wrap:wrap'},ok,cn)));
    const done=v=>{box.remove();document.removeEventListener('keydown',key);res(v)},key=e=>{if(e.key==='Escape')done(field?null:false)};
    ok.onclick=()=>done(field?inp.value:true);cn.onclick=()=>done(field?null:false);box.addEventListener('click',e=>{if(e.target===box)done(field?null:false)});document.addEventListener('keydown',key);
    document.body.append(box);(inp||ok).focus()})}
const askOK=(text,o)=>dvDialog('Please confirm',text,o);
const askText=(text,value,o)=>dvDialog('Add a note',text,{yes:'Save',no:'Cancel',field:{value:value||''},...o});
const TERMS=[['Authorised use','Use these services only with the consent of the person whose details you check, and only for lawful purposes. Misuse can lead to account suspension and a report to the authorities.'],
['Data protection','We handle personal data in line with the Nigeria Data Protection Act 2023. Results are shown to you on screen. So that a lost download can be recovered and disputes can be settled, a copy of each successful result is kept for up to 30 days, visible only to our administrator, then deleted. Results of agency requests (IPE, validation, personalisation) are kept for 7 days so you can collect them. We do not sell data.'],
['Payments','You can fund your wallet with Paystack or by bank transfer. For a bank transfer you upload the receipt or send it to us on WhatsApp, and we credit your wallet once we have confirmed the money. We never see or store your card details. Paystack charges a processing fee; it is shown before you pay and is added to your payment, so your wallet is credited with the full amount you choose. Wallet balances are used only for services on this site.'],
['I closed the page. Do I pay again?','No. Every successful result is saved in My Results for 30 days. Open it again, view it or download the slip as many times as you like. It never costs anything.'],
  ['Charges and refunds','The price is shown before every check. If a check cannot be completed, or an agency request fails, the fee returns to your wallet automatically. Some lookup services charge even when no record is found; the result screen says so.'],
['Agent verification','Everyone can use every service. Verified agents pay lower prices than individuals. To apply you give your business details and upload an ID document. We use them only to decide your application and keep them while your account is active (documents of rejected applications are deleted after 90 days). Only our administrator can see them.'],
['Sending money to other users','Send Money moves naira from your wallet to another user’s wallet. It is free, instant and final: you confirm the recipient’s name and your transfer PIN before it is sent, and we cannot take it back on your request alone. Support may reverse a transfer only in a clear case of error or fraud, or if the receiver agrees, and only while the money is still in the receiver’s wallet. Daily limits apply, and are lower for new accounts. Send Money may be paused for an account that looks suspicious. We keep a record of each transfer (sender, receiver, amount, note and time) for our accounts and to settle disputes. The receiver sees your name and a hidden part of your email. Never send money to someone who promises a prize, loan or “activation”: those are scams.'],
['Your account','Keep your password, transfer PIN and recovery codes private. We store your PIN and recovery codes only in scrambled form, so we cannot read them back to you. Two-step login is recommended for everyone. Accounts used for fraud or abuse may be suspended, or stopped from sending money, without notice.']];
function showTerms(){modal('Terms & Privacy',TERMS.map(([t,b])=>[h('h4',{style:'margin:14px 0 4px'},t),h('p',{class:'mut'},b)]))}
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.modal').forEach(x=>x.remove())});

/* ===== auth ===== */
let PUBP=null;
async function authView(){
  let reg=false;const pub=await(PUBP?PUBP:api('public'));PUBP=null;
  const AGT=(new URLSearchParams(location.search).get('agent')||'').trim().slice(0,64);let agOk=false,agSub='';const agNote=h('div',{class:'hide',role:'alert',style:'margin:14px 0;padding:12px 14px;border-radius:12px;border:1px solid #f3b4b4;background:#fdecec;color:#9b1c1c;font-size:14px;font-weight:600'});
  const name=h('input',{type:'text',placeholder:'Your full name',autocomplete:'name'}),email=h('input',{type:'email',placeholder:'name@example.com',autocomplete:'email'}),pass=h('input',{type:'password',placeholder:'Password',autocomplete:'current-password'});
  const eye=h('button',{type:'button','aria-label':'Show or hide password',on:{click:()=>{pass.type=pass.type==='password'?'text':'password'}}},ic('eye'));
  const msg=h('div',{class:'msg',role:'alert'}),go=h('button',{class:'btn w'},'Sign in to account'),title=h('h2',{},'Welcome back'),sub=h('p',{class:'mut'},'Enter your credentials to securely access your account dashboard.');
  const phone=h('input',{type:'tel',placeholder:'08012345678',autocomplete:'tel',inputmode:'numeric',maxlength:16}),invite=h('input',{placeholder:'DV-XXXXXXXX',autocomplete:'off',maxlength:20}),trap=h('input',{name:'website',tabindex:'-1',autocomplete:'off','aria-hidden':'true',style:'position:absolute;left:-9999px;opacity:0;height:0;width:0'});
  /* account type: customer or agent. Agents give their business details and ID right here, and are approved by hand. */
  let acct='customer',agFile=null,agName='';
  const bz=h('input',{placeholder:'e.g. Chidi Digital Centre',autocomplete:'organization',maxlength:80}),adr=h('input',{placeholder:'Street, town',autocomplete:'street-address',maxlength:160}),reg_no=h('input',{placeholder:'Optional',autocomplete:'off',maxlength:40});
  const stSel=h('select',{},h('option',{value:''},'Choose your state'),(pub.states||[]).map(x=>h('option',{value:x},x)));
  const idIn=h('input',{type:'file',accept:'image/jpeg,image/png,image/webp,application/pdf'}),idNote=h('p',{class:'mut',style:'font-size:12.5px;margin-top:6px'},'');
  idIn.onchange=()=>{agFile=null;agName='';idNote.textContent='';const x=idIn.files[0];if(!x)return;if(x.size>2.5*1024*1024){idNote.textContent='That file is larger than 2.5 MB. Choose a smaller photo or PDF.';idIn.value='';return}agName=x.name;const fr=new FileReader();fr.onload=()=>{agFile=fr.result;idNote.textContent='Selected: '+x.name};fr.readAsDataURL(x)};
  const agAgree=h('input',{type:'checkbox'});
  const agS=h('div',{class:'agS'},
    h('div',{class:'areq'},h('b',{},'What you need to register as an agent'),h('ul',{},h('li',{},'A clear ID: NIN slip, voter’s card, driver’s licence, international passport or agent licence (JPG, PNG, WebP or PDF, up to 2.5 MB)'),h('li',{},'Your business or shop name and address, and your state'),h('li',{},'An active phone number (the mobile number you entered)'),h('li',{},'Optional: your agent licence or CAC number')),h('p',{},(pub.autoReview?'Your document is reviewed automatically, usually in a few seconds. Upload a correct, genuine ID in your own name: agent access is removed if the document is wrong. ':'We check every application by hand, usually within 24 hours. ')+'Until you are approved you can use every service at the customer price. Agent prices apply automatically once approved.')),
    h('label',{class:'lbl'},'Business or shop name *'),h('div',{class:'ig'},ic('brief',17),bz),
    h('label',{class:'lbl'},'Business address *'),h('div',{class:'ig'},ic('building',17),adr),
    h('label',{class:'lbl'},'State *'),h('div',{class:'ig'},ic('pin',17),stSel),
    h('label',{class:'lbl'},'Agent licence or CAC number'),h('div',{class:'ig'},ic('file',17),reg_no),
    h('label',{class:'lbl'},'Valid ID document *'),h('div',{class:'ig'},ic('idcard',17),idIn),idNote,
    h('label',{style:'display:flex;gap:10px;align-items:flex-start;font-size:13px;color:var(--mut);margin-top:14px'},agAgree,h('span',{},'I confirm the details and ID I provide are genuine and belong to me. I understand an agent account can be removed if they are false, and that my ID is seen only by the administrator.')));
  const mkType=(k,ico,t,d)=>{const b=h('button',{type:'button',class:'atype'+(k==='customer'?' on':''),'aria-pressed':String(k==='customer')},ic(ico,22),h('b',{},t),h('span',{},d));b.onclick=()=>setType(k);return b};
  const tC=mkType('customer','user','Customer','Verify for yourself at standard prices.'),tA=mkType('agent','badge','Agent','Serve your own clients at lower prices. Needs approval.');
  const setType=k=>{acct=k;tC.classList.toggle('on',k==='customer');tA.classList.toggle('on',k==='agent');tC.setAttribute('aria-pressed',String(k==='customer'));tA.setAttribute('aria-pressed',String(k==='agent'));paint();msg.textContent=''};
  const typeW=h('div',{},h('label',{class:'lbl'},'I am registering as'),h('div',{class:'atypes',role:'group','aria-label':'Account type'},tC,tA));
  const nmW=h('div',{class:'hide'},h('label',{class:'lbl'},'Full name'),h('div',{class:'ig'},ic('user'),name),h('label',{class:'lbl'},'Mobile number'),h('div',{class:'ig'},ic('phone'),phone),pub.regMode==='invite'&&!AGT?[h('label',{class:'lbl'},'Invite code'),h('div',{class:'ig'},ic('badge'),invite),h('p',{class:'mut',style:'font-size:12px;margin-top:6px'},'Registration is by invitation. Ask us for a code.')]:null,trap);
  const acW=h('div',{class:'hide'},pub.allAgents?h('div',{class:'areq'},h('b',{},'Agent prices are open to everyone right now'),h('p',{},'Just create your account. You get agent prices and agent services with no application or ID upload while this offer is on.')):typeW);
  const pwBar=h('i',{}),pwTxt=h('span',{class:'mut'},'Use at least 8 characters. A mix of letters and numbers is stronger.');
  const pwBox=h('div',{class:'pwm hide'},h('div',{class:'pwb'},pwBar),pwTxt);
  pass.addEventListener('input',()=>{const v=pass.value;let s=0;if(v.length>=8)s++;if(v.length>=12)s++;if(/[a-z]/.test(v)&&/[A-Z]/.test(v))s++;if(/\d/.test(v))s++;if(/[^A-Za-z0-9]/.test(v))s++;const lv=!v?0:v.length<8?1:s<=2?2:s<=3?3:4;pwBar.style.width=[0,25,50,75,100][lv]+'%';pwBar.className='l'+lv;pwTxt.textContent=[ 'Use at least 8 characters. A mix of letters and numbers is stronger.','Too short. Use at least 8 characters.','Okay. Add numbers or capital letters to make it stronger.','Good password.','Strong password.'][lv]});
  const agree=h('input',{type:'checkbox'});
  const heard=h('select',{'aria-label':'How did you hear about us?'},h('option',{value:''},'Select one (optional)'),['Google search','Facebook','Instagram','TikTok','WhatsApp','YouTube','Friend or family','Our office or signboard','A DEBONE agent','Flyer or poster','Radio or TV','Other'].map(o=>h('option',{value:o},o)));
  const heardW=h('div',{class:'hide'},h('label',{class:'lbl'},'How did you hear about us?'),h('div',{class:'ig'},heard));
  const agW=h('label',{class:'hide',style:'display:flex;gap:10px;align-items:flex-start;font-size:13px;color:var(--mut);margin-top:14px'},agree,h('span',{},'I agree to the ',h('a',{href:'/terms',target:'_blank',rel:'noopener',style:'color:var(--y);font-weight:600'},'Terms of Use'),' and ',h('a',{href:'/privacy',target:'_blank',rel:'noopener',style:'color:var(--y);font-weight:600'},'Privacy Policy'),', and I will only verify details with the owner’s consent.'));
  /* two-step layout for agents: 1 account details, 2 agent application */
  let step=1;
  const s1W=h('div',{},nmW,h('label',{class:'lbl'},'Email address'),h('div',{class:'ig'},ic('mail'),email),h('label',{class:'lbl'},'Password'),h('div',{class:'ig'},ic('lock'),pass,eye),pwBox,acW,heardW,agW);
  const who=h('p',{class:'mut',style:'font-size:13px;margin:0 0 12px'}),backS=h('button',{type:'button',class:'btn out sm',style:'margin-bottom:12px',on:{click:()=>{step=1;msg.textContent='';paint()}}},'← Back to account details');
  const s2W=h('div',{class:'hide'},backS,who,agS);
  const stp=(n,t)=>h('div',{class:'rstp'},h('i',{},String(n)),h('span',{},t)),sp1=stp(1,'Account'),sp2=stp(2,'Agent details'),stepper=h('div',{class:'rsteps hide',role:'group','aria-label':'Sign-up progress'},sp1,h('div',{class:'rsline'}),sp2);
  const rem=h('input',{type:'checkbox',id:'remember'});rem.checked=true; // on = stay signed in on this device for 30 days; off = signed out when the browser closes (use off on a shared phone or computer)
  const fgt=h('div',{class:'lrow'},h('label',{class:'rem',for:'remember'},rem,'Remember me'),h('a',{href:'#',class:pub.mailOn?'':'hide',on:{click:e=>{e.preventDefault();PRO.forgot(email.value)}}},'Forgot your password?'));
  function paint(){
    const ag=reg&&acct==='agent'&&!agOk;if(!ag)step=1;
    title.textContent=!reg?'Welcome back':agOk?'Agent registration':ag&&step===2?'Agent application':'Create your free account';
    const hh=root.querySelector('.auth .l h1');if(hh)hh.textContent=reg?'Open your account in one minute':'Fast and secure agency services and verifications';
    sub.textContent=!reg?'Enter your credentials to securely access your account dashboard.':agOk?(agSub||'You were invited to join as a verified agent. This link works once and only for you, so please do not share it.'):ag?(step===1?'Step 1 of 2: create your login. Next you will tell us about your business.':'Step 2 of 2: tell us about your business and upload a valid ID.'):'Join in under a minute. There is no sign-up fee. Fund your wallet when you are ready.';
    go.textContent=!reg?'Sign in to account':agOk?'Create agent account':ag?(step===1?'Next: agent details →':'Submit and create agent account'):'Create my account';
    s1W.classList.toggle('hide',step===2);s2W.classList.toggle('hide',step!==2);stepper.classList.toggle('hide',!ag);
    sp1.className='rstp'+(step===1?' on':' done');sp1.firstChild.textContent=step===1?'1':'✓';sp2.className='rstp'+(step===2?' on':'');
    who.textContent=step===2?'Applying as '+(name.value.trim()||email.value.trim())+' · '+phone.value.trim():'';
    fgt.classList.toggle('hide',reg);
    const a=root.querySelector('.auth');if(a)a.classList.toggle('reg',reg);
  }
  const setUrl=()=>{const p=new URLSearchParams(location.search);p.delete('signup');const s=p.toString();try{history.replaceState(null,'',(reg?'/register':'/login')+(s?'?'+s:'')+location.hash)}catch{}document.title=(reg?'Create your free account':'Sign in')+' – DEBONE Digital Hub'};
  const sw=h('a',{href:'#',style:'color:var(--y);font-weight:700'},'Create one now'),q=h('span',{class:'mut'},"Don't have an account? ");
  if(pub.regMode==='closed'){sw.classList.add('hide');q.textContent='New registrations are closed right now. Please contact support.'}
  sw.onclick=e=>{e.preventDefault();reg=!reg;nmW.classList.toggle('hide',!reg);acW.classList.toggle('hide',!reg);agW.classList.toggle('hide',!reg);heardW.classList.toggle('hide',!reg);pass.autocomplete=reg?'new-password':'current-password';pass.placeholder=reg?'At least 8 characters':'Password';paint();q.textContent=reg?'Already registered? ':"Don't have an account? ";sw.textContent=reg?'Sign in':'Create one now';msg.textContent='';setUrl();pwBox.classList.toggle('hide',!reg)};
  if((/^\/(register|signup)\/?$/.test(location.pathname)||/[?&](signup|type=agent)/.test(location.search))&&pub.regMode!=='closed'){sw.onclick({preventDefault(){}});if(/[?&]type=agent/.test(location.search))setType('agent')}
  if(pub.allAgents&&!agOk&&acct==='agent')setType('customer');
  setUrl();
  if(AGT){const lk=await api('agentlink/check',{token:AGT});sw.classList.add('hide');q.textContent='';
    if(lk.valid){agOk=true;sw.onclick({preventDefault(){}});sw.classList.add('hide');q.textContent='';title.textContent=lk.business?'Welcome, '+lk.business:'Agent registration';if(lk.email)agSub='You were invited to join as a verified agent. This invitation was made for '+lk.email+'. It works once and only for you, so please do not share it.';sub.textContent=agSub||'You were invited to join as a verified agent. This link works once and only for you, so please do not share it.';if(lk.email){email.value=lk.email;email.readOnly=true;email.setAttribute('aria-readonly','true');email.style.opacity='.8'}typeW.classList.add('hide');acct='customer';paint()}
    else{agNote.textContent=lk.msg;agNote.classList.remove('hide')}}
  const code=h('input',{placeholder:'123456 (or a recovery code)',autocomplete:'one-time-code',maxlength:12,autocapitalize:'characters'}),codeW=h('div',{class:'hide'},h('label',{class:'lbl'},'Authenticator code (or recovery code)'),h('div',{class:'ig'},ic('shield'),code));
  const submit=async()=>{if(reg&&!agree.checked){msg.textContent='Please accept the Terms & Privacy to continue.';return}
    const isAg=reg&&acct==='agent'&&!agOk;
    if(isAg&&step===1){const e1=name.value.trim().length<2?'Enter your full name.':!/^(0\d{10}|\+?234\d{10})$/.test(phone.value.replace(/[\s-]/g,''))?'Enter a valid Nigerian mobile number, for example 08012345678.':!/^\S+@\S+\.\S+$/.test(email.value.trim())?'Enter a valid email address.':pass.value.length<8?'Password must be at least 8 characters.':'';if(e1){msg.textContent=e1;return}msg.textContent='';step=2;paint();window.scrollTo({top:0,behavior:'smooth'});return}
    if(isAg){const e=bz.value.trim().length<2?'Enter your business or shop name.':adr.value.trim().length<5?'Enter your business address.':!stSel.value?'Choose your state.':!agFile?(idIn.files[0]?'Your ID is still loading. Wait a moment and try again.':'Upload a clear photo or PDF of a valid ID.'):!agAgree.checked?'Please confirm that your agent details and ID are genuine.':'';if(e){msg.textContent=e;return}}
    const label=go.textContent;go.disabled=true;const send=api(reg?'register':'login',{name:name.value,email:email.value,pass:pass.value,agree:agree.checked,code:code.value,remember:rem.checked,phone:phone.value,invite:invite.value,agentToken:agOk?AGT:'',website:trap.value,heard:heard.value,ref:(new URLSearchParams(location.search).get('ref')||''),...(isAg?{accountType:'agent',business:bz.value,address:adr.value,state:stSel.value,regno:reg_no.value,dataUrl:agFile,docName:agName,agentAgree:agAgree.checked}:{})});const r=isAg?await reviewPopup(send):await send;go.disabled=false;go.textContent=label;if(r.ok){if(agOk)history.replaceState(null,'',location.pathname+location.hash);boot();if(r.agentStatus)setTimeout(()=>toast(r.agentStatus==='approved'?'Account created. You are now a verified agent.':r.agentStatus==='rejected'?'Account created, but your ID was not accepted. Open Agent Verification to try again.':'Account created. Your agent application is under review.'),700)}else{if(isAg&&/email|phone number|password|invite|registration|Terms/i.test(r.msg||'')){step=1;paint()}if(r.needCode){codeW.classList.remove('hide');code.focus()}msg.textContent=r.msg||'Something went wrong.'}};
  [agree,agAgree,stSel].forEach(x=>x.addEventListener('change',()=>{msg.textContent=''}));[name,phone,email,pass,bz,adr,reg_no].forEach(x=>x.addEventListener('input',()=>{msg.textContent=''}));
  go.onclick=submit;pass.addEventListener('keydown',e=>{if(e.key==='Enter')submit()});code.addEventListener('keydown',e=>{if(e.key==='Enter')submit()});
  const fc=(i,t,d)=>h('div',{class:'fcard'},ic(i,20),h('div',{},h('b',{},t),h('span',{},d)));
  root.replaceChildren(h('div',{class:'auth'},
    h('div',{class:'l'},brandEl(),
      h('div',{},h('span',{class:'pill'},ic('shield',14),'Secure Access Portal')),
      h('h1',{},'Fast and secure agency services and verifications'),
      fc('shield','Secure by design','Encrypted connections and protected accounts.'),fc('bolt','Instant results','NIN, BVN, CAC, TIN and more in seconds, plus NIN modification.'),fc('wallet','One wallet','Fund once with Paystack and use every service.'),
      h('small',{class:'mut'},'© '+new Date().getFullYear()+' DEBONE Photos. All rights reserved.')),
    h('div',{class:'r'},h('div',{class:'acard'},PRO.noticeBar(pub),title,sub,agNote,stepper,s1W,s2W,fgt,codeW,msg,go,
      h('p',{style:'text-align:center;margin-top:16px'},q,sw),
      h('p',{class:'trust'},ic('lock',13),'Your details are encrypted and never sold or shared.'),
      h('p',{style:'text-align:center;margin-top:10px;font-size:12.5px'},h('a',{href:'/terms',target:'_blank',rel:'noopener',class:'mut'},'Terms'),' · ',h('a',{href:'/privacy',target:'_blank',rel:'noopener',class:'mut'},'Privacy'),' · ',h('a',{href:'/contact',target:'_blank',rel:'noopener',class:'mut'},'Contact'),pub.whatsapp?[' · ',h('a',{class:'mut',href:'https://wa.me/'+pub.whatsapp,target:'_blank',rel:'noopener'},(pub.mailOn?'WhatsApp support':'Forgot password? WhatsApp support'))]:null)))));
  paint();
  const rt=new URLSearchParams(location.search).get('reset');if(rt)PRO.resetModal(rt);
}
/* ===== pages & navigation ===== */
const LI={'Tax & TIN':'receipt','CAC':'building','ID documents':'idcard','Vehicle':'car','Bank & meter':'bank'};
function buildPages(list){
  SV={};list.forEach(s=>SV[s.key]=s);
  const b=[
    {id:'nin',t:'NIN Verification',i:'finger',tab:'Identity',hot:1,keys:['nin_premium','nin_standard','nin_regular','nin_vnin','nin_basic'],d:'Enter the 11-digit National Identity Number (NIN) below to query official NIMC records.',crumb:'Identity Verifications'},
    {id:'phone',t:'NIN via Phone',i:'phone',tab:'Identity',keys:['phone_premium','phone_standard','phone_regular'],d:'Enter the 11-digit phone number registered with the NIN.',crumb:'Identity Verifications'},
    {id:'demo',t:'NIN Demographic',i:'demo',tab:'Identity',keys:['nin_demo'],d:'Find a NIN record using personal details.',crumb:'Identity Verifications'},
    {id:'bvn',t:'BVN Verification',i:'shieldck',tab:'Identity',hot:1,keys:['bvn_premium','bvn_standard'],d:'Enter the 11-digit Bank Verification Number (BVN) below.',crumb:'Identity Verifications'},
    {id:'bvnret',t:'BVN Retrieval by Phone',i:'phone',tab:'Identity',hot:1,keys:['bvn_retrieval'],d:'Enter the phone number to find the BVN linked to it. Choose a slip type to also get the BVN slip as a PDF. If no BVN is found, you are not charged.',crumb:'Identity Verifications'},
    {id:'ipe',t:'IPE Clearance',i:'shield',tab:'NIN Agency',hot:1,keys:['ipe'],d:'Submit an IPE clearance request. Our team processes it and you track progress under My Requests.',crumb:'NIN Services'},
    {id:'validation',t:'NIN Validation',i:'circle',tab:'NIN Agency',keys:['validation'],d:'Submit a NIN validation request. Track the result under My Requests.',crumb:'NIN Services'},
    {id:'personalization',t:'NIN Personalisation',i:'badge',tab:'NIN Agency',keys:['personalization'],d:'Enter the enrolment tracking ID to get the NIN slip. Track the result under My Requests.',crumb:'NIN Services'}];
  const lk=list.filter(s=>s.kind==='lookup').map(s=>({id:s.key,t:s.label,i:LI[s.group]||'file',tab:'Business & ID',keys:[s.key],d:'Fill in the details below to run this check.',crumb:'More Verifications',grp:s.group}));
  PAGES=[...b,...lk].map(p=>({...p,keys:p.keys.filter(k=>SV[k]&&SV[k].active)})).filter(p=>p.keys.length);
}
/* Menu order: what people use every day comes first; admin tools are grouped by job; account and log out are always last.
   Everyone: Dashboard, wallet, services, orders, account.  Super admin only: the SUPER ADMIN block.  Customers only: Agent Verification. */
const ADMIN_MENU=()=>[['a/overview','Admin Overview','chart'],['a/live','Live Analytics','chart'],['a/assist','Chat & Voice History','help'],['a/reviews','Reviews & Sources','list'],['a/transfers','Bank Transfers','bank'],['a/fund','Fund Wallet','wallet'],['a/p2p','User Transfers','send'],['a/disputes','Transfer Reports','send'],['a/holds','Stuck Orders','clock'],['a/report','Sales Report','chart'],['a/audit','Audit Log','list'],['a/funnel','Sign-up Funnel','chart'],['a/payments','Paystack Payments','card'],['a/requests','Agency Requests','file'],['a/results','Saved Results','file'],['a/users','Users','users'],['a/agents','Agents & Invites','badge'],['a/prices','Set Prices','tag'],['a/vtu','Data & Bills Pricing','tag'],['a/manual','Modification Jobs','badge'],['a/bookings','Enrolment Bookings','clock'],['a/announce','Email Announcements','send'],['a/settings','Support Settings','gear'],['a/tickets','Support Tickets','help'],['a/notice','Announcements','bell'],['a/system','System & Backup','gear']];
const NAV=()=>[
  ['MAIN PORTAL',[['dashboard','Dashboard','dash','Live'],['book','NIN Enrolment','pin']]],
  ['IDENTITY & VERIFICATIONS',[['nin','NIN Verification','finger'],['phone','NIN via Phone','phone'],['demo','NIN Demographic','demo'],['bvn','BVN Verification','shieldck'],['bvnret','BVN by Phone','phone'],['more','More Verifications','idcard']]],
  ...(ME.admin?[['SUPER ADMIN',ADMIN_MENU()]]:[]),
  ['FINANCE & WALLET',[['wallet','My Wallet','wallet'],['deposit','Deposit / Fund','plus'],['send','Send Money','send'],['transactions','Transactions','swap']]],
  ...(VTU.navItems().length?[['DATA, TV & BILLS',VTU.navItems()]]:[]),
  ['NIN & BVN MODIFICATION',MAN.navItems()],
  ['BOOKING & BULK',[...BOOKING.navItems(),...BULKUP.navItems()]],
  ['NIN SERVICES',[['ipe','IPE Clearance','shield'],['personalization','NIN Personalisation','badge'],['validation','NIN Validation','circle']]],
  ['MY ORDERS',[['requests','My Requests','file'],['results','My Results','file']]],
  ['ACCOUNT & SUPPORT',[...(!ME.agent?[['agent','Agent Verification','badge']]:[]),['profile','Profile Settings','user'],['security','Security & Account','shield'],['referrals','Refer & Earn','gift'],['review','Rate DEBONE','help'],['support','Support Tickets','help'],['guide','Guide & Tour','book'],...(!ME.admin?[['prices','My Price List','tag']]:[]),['wa','Direct WhatsApp','wa','24/7'],['install','Install App','plus'],['logout','Log Out','out']]]];
const curView=()=>(location.hash.slice(2)||'dashboard').split('?')[0];
function sidebar(){
  const sb=h('aside',{class:'sb'},h('div',{class:'top'},brandEl(),h('button',{'aria-label':'Collapse menu',on:{click:toggleSide}},ic('chev',20))));
  NAV().forEach(([t,items])=>{sb.append(h('div',{class:'sec'},t));items.forEach(([v,l,i,bd])=>{
    const kids=[ic(i,19),h('span',{class:'lb'},l),bd?h('span',{class:'bd'},bd):null];
    if(v==='wa'){if(CF.whatsapp)sb.append(h('a',{class:'it',href:'https://wa.me/'+CF.whatsapp,target:'_blank',rel:'noopener'},kids))}
    else if(v==='install')sb.append(h('a',{class:'it',href:'/install',title:l},kids));
    else if(v==='logout')sb.append(h('button',{class:'it red',on:{click:async()=>{if(!await askOK('Log out of your account?'))return;await api('logout');location.href='/login'}}},kids));
    else sb.append(h('a',{class:'it','data-v':v,href:'#/'+v,title:l},kids))})});
  return sb;
}
function toggleSide(){const a=$('#app');if(innerWidth<=900)a.classList.toggle('open');else a.classList.toggle('mini')}
function topbar(){
  const inp=h('input',{placeholder:'Search services, NIN, BVN, wallet…',autocomplete:'off'}),dd=h('div',{class:'dd hide'});
  const find=()=>{const t=inp.value.trim().toLowerCase();dd.replaceChildren();if(!t){dd.classList.add('hide');return}
    const all=[...PAGES.map(p=>[p.id,p.t,p.i]),['wallet','My Wallet','wallet'],['deposit','Deposit / Fund','plus'],['send','Send Money','send'],['transactions','Transactions','swap'],['requests','My Requests','file'],['results','My Results','file'],['guide','Guide & Tour','book'],['agent','Agent Verification','badge'],['profile','Profile Settings','user'],['security','Security & Account','shield'],['support','Support Tickets','help'],['referrals','Refer & Earn','gift']].filter(x=>x[1].toLowerCase().includes(t)).slice(0,7);
    all.forEach(([v,l,i])=>dd.append(h('a',{href:'#/'+v,on:{click:()=>{inp.value='';dd.classList.add('hide')}}},ic(i,16),l)));
    if(!all.length){const sg=VOICE.rank(t).slice(0,4);if(sg.length){dd.append(h('div',{class:'mut',style:'padding:10px 14px 4px;font-size:12.5px'},'Did you mean:'));sg.forEach(r=>dd.append(h('a',{href:'#/'+r.id,on:{click:()=>{inp.value='';dd.classList.add('hide')}}},ic(r.icon||'search',16),r.label)))}else dd.append(h('div',{class:'mut',style:'padding:12px 14px'},'No matching service. Try the mic: just say what you want.'))}dd.classList.remove('hide')};
  inp.addEventListener('input',find);inp.addEventListener('keydown',e=>{if(e.key==='Enter'){const a=dd.querySelector('a');if(a)a.click()}});
  document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();inp.focus()}});
  const um=h('div',{class:'um hide'},h('a',{class:'it',href:'#/profile'},ic('user',17),'Profile Settings'),h('button',{class:'it red',on:{click:async()=>{if(!await askOK('Log out of your account?'))return;await api('logout');location.hash='';location.reload()}}},ic('out',17),'Log Out'));
  const uc=h('div',{class:'uc',role:'button',tabindex:'0',style:'cursor:pointer',on:{click:()=>um.classList.toggle('hide')}},h('div',{class:'av'},(ME.name||ME.email)[0].toUpperCase()),h('div',{style:'text-align:left'},h('b',{},(ME.name||ME.email.split('@')[0]).slice(0,18)),h('small',{},ME.admin?'Admin':ME.agent?'Verified agent':'Personal')),um);
  return h('div',{class:'tbar'},h('button',{class:'sq','aria-label':'Toggle menu',on:{click:toggleSide}},ic('panel',19)),h('div',{class:'srch'},h('div',{class:'ig'},ic('search',17),inp,h('kbd',{},'Ctrl K'),h('button',{class:'vtop',type:'button','aria-label':'Search with your voice',title:'Search with your voice',on:{click:()=>VOICE.open()}},ic('mic',17),h('span',{class:'vl'},'Speak'))),dd),
    h('button',{class:'sq','aria-label':'Take a tour',title:'Take a tour',on:{click:()=>startTour(ME.admin?'admin':'customer')}},ic('help',19)),
    h('button',{class:'sq','aria-label':'Switch light or dark mode',on:{click:flipTheme},html:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'}),
    h('a',{class:'sq inst',href:'/install','aria-label':'Install app',title:'Install app'},'⤓',h('span',{},'Install app')),
    PRO.bell(),uc);
}
function shell(){PRO.addIcons();root.replaceChildren(h('div',{id:'app'},sidebar(),h('div',{class:'mn'},topbar(),PRO.banners(),h('main',{id:'main'}),h('footer',{class:'foot'},'© 2026 DEBONE Photos · ',h('a',{href:'#',on:{click:e=>{e.preventDefault();showTerms()}}},'Terms & Privacy')))));window.addEventListener('click',e=>{if(!e.target.closest('.uc'))document.querySelectorAll('.um').forEach(x=>x.classList.add('hide'));if(!e.target.closest('.srch'))document.querySelectorAll('.dd').forEach(x=>x.classList.add('hide'))})}
const setBal=n=>{ME.bal=n;paintBal()};
const balTxt=()=>hideBal?'₦ ••••••':N(ME.bal);
const paintBal=()=>document.querySelectorAll('.balv').forEach(e=>e.textContent=balTxt());
// the balance shows by default; if the customer hides it, it stays hidden on this phone or computer until they show it again
const toggleBal=()=>{hideBal=!hideBal;try{localStorage.setItem('dv_hide_bal',hideBal?'1':'0')}catch(e){}paintBal()};
const crumb=(...p)=>h('div',{class:'crumb'},p.map((x,i)=>[i?' / ':'',i===p.length-1?h('b',{},x[0]):h('a',{href:x[1]||'#/dashboard'},x[0])]));
const titleRow=(icn,t,pill,...extra)=>h('div',{class:'trow'},h('div',{class:'tav'},ic(icn,18)),h('h1',{},t),pill?h('span',{class:'pill'},pill):null,h('div',{class:'sp'},extra,backBtn()));
const emptyBox=(i,t,s,act)=>h('div',{class:'empty'},h('div',{class:'ci'},ic(i,36)),h('b',{},t),h('span',{},s),act?h('div',{style:'margin-top:16px'},act):null);
const goBtn=(label,href,icn)=>h('a',{class:'btn',href},icn?ic(icn,16):null,label);
// when a request fails because the balance is too low, show a clear next step
const lowBal=why=>/balance|insufficient|not enough|fund/i.test(String(why||''))?goBtn('Fund my wallet','#/deposit','plus'):null;

/* ===== router ===== */
function render(){
  if(!ME)return;const v=curView(),m=$('#main');m.replaceChildren();$('#app').classList.remove('open');window.scrollTo(0,0);
  document.querySelectorAll('.it[data-v]').forEach(a=>a.classList.toggle('on',a.dataset.v===v||(v==='more'&&0)));
  const p=PAGES.find(x=>x.id===v);
  PREFS.mountMic();
  FUNNEL.track(v.startsWith('transfer/')?'transfer':v.startsWith('support/')?'support':v);
  setTimeout(()=>{const t=document.querySelector('#main h1');document.title=(CF.unread?'('+CF.unread+') ':'')+(t&&t.textContent.trim()?t.textContent.trim()+' – ':'')+'DEBONE Digital Hub'},350);
  if(p)return pageView(m,p);
  if(v.startsWith('transfer/'))return transferPage(m,decodeURIComponent(v.slice(9)));
  if(v.startsWith('support/'))return PRO.thread(m,decodeURIComponent(v.slice(8)));
  const map={book:BOOKING.page,bulk:BULKUP.page,'a/bookings':BOOKING.admin,'a/overview':async m=>{await aOverview(m);const at=m.children[1];at?at.after(agentSwitch()):m.prepend(agentSwitch())},bvnmod:MAN.bvnmod,modify:MAN.modify,attest:MAN.attest,dobold:MAN.dobold,ipemod:MAN.ipemod,selfmod:MAN.selfmod,delink:MAN.delink,modjobs:MAN.modjobs,'a/manual':MAN.admin,data:VTU.data,tv:VTU.tv,electricity:VTU.electricity,exam:VTU.exam,'a/vtu':VTU.admin,guide:guidePage,prices:pricesPage,results:resultsPage,agent:agentPage,'a/agents':aAgents,dashboard,wallet,deposit,send:SEND.page,'a/p2p':SEND.admin,'a/disputes':OPS.disputes,'a/holds':OPS.holds,'a/report':OPS.report,'a/audit':OPS.audit,'a/announce':OPS.announce,'a/funnel':FUNNEL.page,'a/live':LIVE.page,'a/assist':ASSIST.page,review:REVIEWS.write,'a/reviews':REVIEWS.admin,transactions,requests,profile,more,'a/transfers':aTransfers,'a/prices':aPrices,'a/users':aUsers,'a/fund':aFund,'a/results':aResults,'a/payments':aPayments,'a/requests':aRequests,'a/settings':aSettings,...PRO.routes};
  if(v.startsWith('a/')&&!ME.admin)return location.hash='#/dashboard';
  (map[v]||dashboard)(m);
}
// a popup belongs to the page it opened on: leaving the page closes it (the document review popup stays until it finishes)
window.addEventListener('hashchange',()=>document.querySelectorAll('.modal').forEach(x=>{if(!x.querySelector('.rvbox'))x.remove()}));
window.addEventListener('hashchange',render);

/* popup shown while an agent document is sent and checked. It stays at least 14 seconds on success; errors show at once.
   The steps name only what the server really does: it does not read what is written on the document. */
async function reviewPopup(call){
  const names=['Uploading your document securely','Checking the file type and size','Checking the file is clear enough','Recording your application','Preparing your result'],MIN=14000;
  const li=names.map(t=>h('li',{},h('i'),t)),fill=h('i');
  const md=h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-label':'Reviewing your document'},h('div',{class:'cd pad mbox rvbox'},h('div',{class:'ci'},ic('shield',34)),h('h2',{},'Reviewing your document'),h('p',{class:'mut'},'Please keep this page open.'),h('div',{class:'pbar'},fill),h('ul',{class:'rvsteps',role:'status'},li)));
  document.body.append(md);
  const t0=Date.now(),paint=()=>{const p=Math.min(.95,(Date.now()-t0)/MIN),n=Math.min(li.length-1,Math.floor(p*li.length));fill.style.width=p*100+'%';li.forEach((x,i)=>x.className=i<n?'done':i===n?'now':'')};
  paint();const timer=setInterval(paint,200);
  try{const r=await call;if(r&&r.ok){await new Promise(done=>setTimeout(done,Math.max(0,MIN-(Date.now()-t0))));fill.style.width='100%';li.forEach(x=>x.className='done');await new Promise(done=>setTimeout(done,600))}return r}
  finally{clearInterval(timer);md.remove()}
}

/* ===== dashboard ===== */
function hero(){
  const eye=h('button',{'aria-label':'Show or hide balance',on:{click:()=>{toggleBal();eye.replaceChildren(ic(hideBal?'eyeoff':'eye',22))}}},ic(hideBal?'eyeoff':'eye',22));
  return h('div',{class:'hero'},h('div',{class:'chips'},h('span',{class:'chip'},ic('wallet',14),ME.admin?'Super admin wallet':ME.staff?'Staff wallet':'Main wallet'),h('span',{class:'chip'},ic('shield',14),'Secure account'),h('span',{class:'chip'},ic('sun',14),greet()+', '+(ME.name||ME.email.split('@')[0]))),
    h('div',{class:'hl'},'AVAILABLE BALANCE'),h('div',{class:'big'},h('span',{class:'balv'},balTxt()),eye),
    h('div',{class:'hf'},h('div',{class:'acct'},ic('shield',16),(ONLY_ONLINE()?'Fund securely online: card, bank transfer or USSD':CF.paystackLive?'Fund by bank transfer, or with Paystack (card, USSD)':'Fund your wallet by bank transfer')),
      h('div',{class:'bt'},h('a',{class:'btn lt',href:'#/deposit'},ic('plus',16),'Fund Wallet'),h('a',{class:'btn dk',href:'#/send'},ic('send',15),'Send Money'),h('a',{class:'btn dk',href:'#/wallet'},'Wallet Hub',ic('arrow',14)))));
}
const tile=(t,i,hot,href,n,lock)=>h('a',{class:'tile',href},h('div',{class:'tc c'+(n%5)},ic(i,24),hot&&!lock?h('i',{class:'hot'},'HOT'):null,lock?h('i',{class:'hot lk'},'AGENTS'):null),h('span',{},t));
const ONLY_ONLINE=()=>CF&&CF.bankOn===false; // admin switched bank transfer off: customers just pick an amount and pay online, and the payment company is not named
function fundStart(){
  if(!CF.needsFunding||ME.admin)return null;
  const go=a=>{location.hash='#/deposit'+(a?'?amt='+a:'')};
  return h('div',{class:'cd pad fundc',style:'border:1px solid var(--pri,#0a7);display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:14px'},
    h('div',{style:'flex:1;min-width:230px'},h('b',{style:'font-size:16px'},'Add money to get started'),h('p',{class:'mut',style:'margin:4px 0 0;font-size:13.5px'},'Your wallet pays for every service. Add money once, then verify, buy data or pay bills in seconds. Bank transfer has no extra fee.')),
    h('div',{class:'famts',style:'display:flex;gap:8px;flex-wrap:wrap'},[500,1000,2000].map(a=>h('button',{class:'btn out sm',type:'button',on:{click:()=>go(a)}},N(a))),h('button',{class:'btn sm',type:'button',on:{click:()=>go()}},ic('plus',15),'Add money')));
}
function dashboard(m){
  const box=h('div',{class:'tiles'});
  const tabs=['All Services','Data & Bills','Identity','NIN Agency','Business & ID',...(ME.admin?['Admin']:[])];
  const ADM=ADMIN_MENU();
  const draw=()=>{box.replaceChildren();let n=0;const t=tileQ.toLowerCase();
    if(tabSel!=='Admin')VTU.tiles().filter(p=>(tabSel==='All Services'||p.tab===tabSel)&&p.t.toLowerCase().includes(t)).forEach(p=>box.append(tile(p.t,p.i,p.hot,'#/'+p.id,n++)));
    if(tabSel!=='Admin')[...BOOKING.tiles(),...BULKUP.tiles()].filter(p=>(tabSel==='All Services'||p.tab===tabSel)&&p.t.toLowerCase().includes(t)).forEach(p=>box.append(tile(p.t,p.i,p.hot,'#/'+p.id,n++)));
    if(tabSel!=='Admin')MAN.tiles().filter(p=>(tabSel==='All Services'||p.tab===tabSel)&&p.t.toLowerCase().includes(t)).forEach(p=>box.append(tile(p.t,p.i,p.hot,'#/'+p.id,n++)));
    if(tabSel!=='Admin')PAGES.filter(p=>(tabSel==='All Services'||p.tab===tabSel)&&p.t.toLowerCase().includes(t)).forEach(p=>box.append(tile(p.t,p.i,p.hot,'#/'+p.id,n++,p.keys.every(k=>SV[k].locked))));
    if(tabSel==='All Services'){[['Fund Wallet','plus',1,'#/deposit','fund wallet deposit'],['Send Money','send',1,'#/send','send money transfer wallet'],['History','clock',0,'#/transactions','history transactions']].filter(a=>(a[0]+' '+a[4]).toLowerCase().includes(t)).forEach(a=>box.append(tile(a[0],a[1],a[2],a[3],n++)))}
    if(ME.admin&&(tabSel==='Admin'||tabSel==='All Services'))ADM.filter(a=>a[1].toLowerCase().includes(t)).forEach(a=>box.append(tile(a[1],a[2],0,'#/'+a[0],n++)));
    const FIRST=['book','nin','deposit','phone','bvn','bvnret','demo'],rank=x=>{const id=x.getAttribute('href').slice(2),i=FIRST.indexOf(id);if(i>=0)return i;const p=PAGES.find(y=>y.id===id);return id.startsWith('a/')?90:p&&p.tab==='NIN Agency'?10:MAN.tiles().some(y=>y.id===id)?11:p?30:20};
    [...box.querySelectorAll('a.tile')].sort((a,b)=>rank(a)-rank(b)).forEach((x,i)=>{box.append(x);x.firstChild.className='tc c'+(i%5)});
    const seen=new Set();box.querySelectorAll('a.tile').forEach(x=>{const k=x.getAttribute('href');if(seen.has(k))x.classList.add('dup');seen.add(k)}); // hidden on phones only
    if(!box.children.length)box.append(h('p',{class:'mut'},'No service matches your search.'))};
  const tb=h('div',{class:'tabs'});
  const paintTabs=()=>{tb.querySelectorAll('.tab').forEach(b=>b.classList.toggle('on',b.textContent===tabSel))};
  tabs.forEach(t=>tb.append(h('button',{class:'tab',on:{click:()=>{tabSel=t;paintTabs();draw()}}},t)));
  const s=h('input',{placeholder:'Search service…',value:tileQ});s.addEventListener('input',()=>{tileQ=s.value;draw()});
  tb.append(h('div',{class:'ig'},ic('search',16),s));
  setTimeout(tellAccount,1500);
  m.append(hero(),fundStart()||'',VOICE.card()||'',h('div',{class:'cd pad',style:'margin-bottom:20px'},tb,box),agentBanner()||'');paintTabs();draw();
}
function more(m){
  m.append(crumb(['Dashboard'],['More Verifications']),titleRow('idcard','More Verifications','Instant API'));
  const c=h('div',{class:'cd pad'});let n=0;
  [...new Set(PAGES.filter(p=>p.tab==='Business & ID').map(p=>p.grp))].forEach(g=>{c.append(h('h3',{style:'margin:18px 0 14px;font-size:14px;color:var(--mut)'},g));
    const t=h('div',{class:'tiles'});PAGES.filter(p=>p.grp===g).forEach(p=>t.append(tile(p.t,p.i,0,'#/'+p.id,n++)));c.append(t)});
  m.append(c);
}

/* ===== progress bar shown while a request is running, and back button ===== */
function progressBox(title,steps){
  steps=steps||['Connecting securely…','Contacting the provider…','Fetching the record…','Preparing your result…'];
  const fill=h('i'),pct=h('b',{},'0%'),sub=h('span',{class:'mut'},steps[0]);
  const el=h('div',{class:'prog',role:'status','aria-live':'polite'},h('div',{class:'pt'},title||'Please wait…'),h('div',{class:'pbar'},fill),h('div',{class:'prow'},sub,pct),h('p',{class:'mut pn'},'Please keep this page open. This usually takes a few seconds.'));
  let v=0;const set=n=>{fill.style.width=n+'%';pct.textContent=Math.round(n)+'%'};
  const t=setInterval(()=>{if(!el.isConnected&&v>0){clearInterval(t);return}v+=(94-v)*0.05;set(v);sub.textContent=steps[Math.min(steps.length-1,Math.floor(v/(94/steps.length)))]},250);
  el.stop=()=>clearInterval(t);
  el.finish=()=>new Promise(r=>{clearInterval(t);set(100);sub.textContent='Done';setTimeout(r,450)});
  return el;
}
let NAVN=0;addEventListener('hashchange',()=>NAVN++);
const backBtn=()=>h('button',{class:'btn out sm backb',type:'button',on:{click:()=>{if(NAVN>0)history.back();else location.hash='#/dashboard'}}},'← Back');

/* ===== service page ===== */
function fmtVal(v,lab){ // nested records are shown as tidy labelled lines, never as JSON
  if(v===null||v===undefined)return '';
  if(Array.isArray(v)){const items=v.filter(i=>i!==''&&i!=null);if(items.every(i=>typeof i!=='object'))return items.join(', ');return h('div',{class:'sub2'},items.map(i=>h('div',{class:'sub1'},fmtVal(i,lab))))}
  if(typeof v==='object'){const e=Object.entries(v).filter(([,z])=>z!=null&&z!==false);return h('div',{},e.map(([k,z])=>h('div',{},h('span',{class:'mut'},lab(k)+': '),z===''||(Array.isArray(z)&&!z.length)?'None':typeof z==='object'?fmtVal(z,lab):String(z))))}
  return String(v);
}
function resultCard(x,pageId){
  if(x.data&&x.data['Amount paid']!=null&&!x.pdf&&!x.photo)return VTU.card(x.data); // data, TV, electricity and exam-pin receipts
  const d=x.data||{},LBL={nin:'NIN',rc_number:'RC number',tin:'TIN',bvn:'BVN',vin:'VIN',lga:'LGA',birthdate:'Date of birth',dob:'Date of birth',telephoneno:'Phone number',birthlga:'Birth LGA',birthstate:'Birth state',birthcountry:'Birth country',residence_state:'State of residence',residence_lga:'LGA of residence',residence_town:'Town',residence_adressline1:'Address',trackingid:'Tracking ID',newnin:'New NIN',newtrackingid:'New tracking ID'};
  const lab=k=>LBL[k.toLowerCase()]||k.replace(/_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
  const NAME=['firstname','first_name','middlename','middle_name','surname','last_name','lastname'],nm=['firstname','first_name','middlename','middle_name','surname','last_name','lastname'].map(k=>d[k]).filter(Boolean).join(' ');
  const showHead=!!(nm||x.photo),dl=h('dl',{class:'kv'});
  Object.entries(d).forEach(([k,v])=>{if(showHead&&(NAME.includes(k)||k==='nin'))return;const empty=v===''||v==null||(Array.isArray(v)&&!v.length);dl.append(h('dt',{},lab(k)),h('dd',{class:empty?'mut':''},empty?'None':fmtVal(v,lab)))});
  const head=showHead?h('div',{class:'person'},x.photo?h('img',{src:'data:image/jpeg;base64,'+x.photo,alt:'Photo'}):null,h('div',{},h('h3',{},nm||'Record found'),d.nin?h('div',{class:'nin'},'NIN ',h('b',{},d.nin)):null)):null;
  return h('div',{class:'cb'},h('span',{class:'badge'},ic('check',13),'Record found'),h('div',{style:'height:14px'}),head,dl,x.notice?h('p',{style:'color:var(--y);margin:0 0 14px'},x.notice):null,x.pdf?pdfBtn(x.pdf,pageId+'_slip.pdf'):null);
}
function pageResult(box,x,pageId){
  box.replaceChildren();
  if(x.submitted){box.append(emptyBox('circle','Request submitted',x.msg),h('div',{style:'text-align:center;padding-bottom:26px'},h('a',{class:'btn',href:'#/requests'},'Track request')));return}
  box.append(resultCard(x,pageId));
  if((x.ok||x.status==='completed')&&!x.submitted)box.append(h('p',{class:'mut',style:'font-size:12.5px;margin:-6px 20px 18px'},'Saved in ',h('a',{href:'#/results',style:'color:var(--y);font-weight:700'},'My Results'),' for 30 days. Closing this page is safe, and opening it again is free.'));
}
function pdfBtn(pdf,name){return h('button',{class:'btn',on:{click:()=>{const bin=atob(pdf),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const a=h('a',{href:URL.createObjectURL(new Blob([u],{type:'application/pdf'})),download:name});a.click()}}},ic('down',16),'Download slip (PDF)')}
function pageView(m,p){
  if(p.keys.every(k=>SV[k].locked)){m.append(crumb(['Dashboard'],[p.crumb,'#/dashboard'],[p.t]),titleRow(p.i,p.t,'Agents only'),h('div',{class:'cd pad',style:'max-width:620px'},emptyBox('lock','This service is for verified agents','Only verified agents can use '+p.t+'. Apply once and we will review your details.'),h('div',{style:'text-align:center'},h('a',{class:'btn',href:'#/agent'},ic('badge',16),'Apply to become a verified agent'))));return}
  let cur=SV[p.keys[0]];const async_=cur.kind==='async';
  m.append(crumb(['Dashboard'],[p.crumb,'#/'+(p.crumb==='More Verifications'?'more':'dashboard')],[p.t]),titleRow(p.i,p.t,async_?'Agency request':'Instant API'));
  const fields=h('div'),feeV=h('b',{},N(cur.price)),msg=h('div',{class:'msg'}),inputs={};
  const build=()=>{fields.replaceChildren();Object.keys(inputs).forEach(k=>delete inputs[k]);
    Object.entries(cur.fields).forEach(([k,l])=>{const ch=cur.choices&&cur.choices[k],opt=(cur.optional||[]).includes(k);const big=ch&&ch.length>40&&ch.every(c=>Array.isArray(c));const dlId='dl_'+cur.key+'_'+k;const i=big?(()=>{const m={};ch.forEach(c=>{m[c[0]]=c[0];m[c[1]+' ('+c[0]+')']=c[0];if(!(c[1] in m))m[c[1]]=c[0]});const x=h('input',{list:dlId,placeholder:'Type the bank name or code…',autocomplete:'off'});x.map=m;document.getElementById(dlId)?.remove();document.body.append(h('datalist',{id:dlId},ch.map(c=>h('option',{value:c[1]+' ('+c[0]+')'}))));return x})():ch?h('select',{},[h('option',{value:''},opt?'Not sure / any':'Choose…'),...ch.map(c=>h('option',{value:Array.isArray(c)?c[0]:c},Array.isArray(c)?c[1]:c))]):h('input',{placeholder:l,autocomplete:'off',inputmode:(/^(nin|bvn|phone|bankAccount|bankCode|bank_code|meter_number|tcc_number|tax_number)$/.test(k)||(k==='number'&&['bank_account','bank_account_match','tin_by_nin','tin_by_phone','tin_by_cac'].includes(cur.key)))?'numeric':null,maxlength:(k==='nin'||k==='bvn')?11:null});inputs[k]=i;
      const hint=h('small',{class:'fh'},FHINT[k]||'');
      if(k==='nin'||k==='bvn'){i.setAttribute('inputmode','numeric');i.maxLength=11;i.addEventListener('input',()=>{const n=i.value.replace(/\D/g,'').length;hint.textContent=n===0?FHINT[k]:n===11?'✓ 11 digits. Good.':n+' of 11 digits';hint.className='fh'+(n===11?' ok':'')})}
      fields.append(h('label',{class:'lbl'},l,' ',opt?null:h('i',{},'*')),h('div',{class:'ig'},ic(k==='nin'?'finger':k==='bvn'?'shieldck':'file',17),i),hint.textContent?hint:null)});feeV.textContent=N(cur.price);nudge();lowWarn()};
  const lowBox=h('div');
  const lowWarn=()=>{lowBox.replaceChildren();if(ME.admin||ME.bal>=cur.price)return;lowBox.append(h('div',{class:'lowb',role:'alert'},h('span',{},'Your balance is ',h('b',{},N(ME.bal)),'. This costs ',h('b',{},N(cur.price)),'.'),h('a',{class:'btn sm',href:'#/deposit'},ic('plus',14),'Fund wallet')))};
  const nudge=()=>{nudgeBox.replaceChildren();if(ME.admin||ME.agent||!(cur.agentPrice<cur.price))return;nudgeBox.append(h('a',{href:'#/agent',style:'display:block;margin:0 0 14px;padding:10px 12px;border-radius:10px;border:1px dashed var(--y);font-size:13px;text-decoration:none;color:inherit'},'Verified agents pay ',h('b',{},N(cur.agentPrice)),' for this. Get verified and save ',h('b',{},N(cur.price-cur.agentPrice)),' on every check.'))};
  const nudgeBox=h('div');
  const tier=p.keys.length>1?h('select',{on:{change:e=>{cur=SV[e.target.value];build()}}},p.keys.map(k=>h('option',{value:k},SV[k].label.replace(/^.*?- /,'')+' — '+N(SV[k].price)))):null;
  build();
  const res=h('div',{class:'cd'}),resBody=h('div');const emptyR=()=>resBody.replaceChildren(emptyBox('idcard','Results will appear here','Fill in the details on the left and click "'+(async_?'Submit Request':'Verify Now')+'" to begin.'));emptyR();
  res.append(h('div',{class:'ch r'},ic('user',18),async_?'Request Status':'Verification Result'),resBody);
  const go=h('button',{class:'btn w'},ic('search',17),async_?'Submit Request':'Verify Now');
  go.onclick=async()=>{msg.className='msg';msg.textContent='';
    for(const[k,l]of Object.entries(cur.fields)){const el=inputs[k],v=(el.value||'').trim(),opt=(cur.optional||[]).includes(k);
      if(!v&&!opt){msg.textContent='Please fill in: '+l+'.';el.focus();return}
      if((k==='nin'||k==='bvn')&&!/^\d{11}$/.test(v)){msg.textContent='A '+k.toUpperCase()+' has exactly 11 digits. You typed '+v.replace(/\D/g,'').length+'. Please check it. You have not been charged.';el.focus();return}}
    if(!await askOK(cur.label+' costs '+N(cur.price)+'. It will be paid from your wallet. Please check the details you typed before you continue.'))return;
    go.disabled=true;
    const f={};Object.keys(inputs).forEach(k=>{const v=inputs[k].value.trim(),m=inputs[k].map;f[k]=m&&v in m?m[v]:v});
    const pr=progressBox(async_?'Submitting your request…':'Verifying…');resBody.replaceChildren(pr);res.scrollIntoView({behavior:'smooth',block:'nearest'});
    const x=await api('run',{service:cur.key,f});go.disabled=false;
    if(x.bal!=null){setBal(x.bal)}
    if(!x.ok){pr.stop();const why=x.msg||'We could not complete this request. Please try again.';resBody.replaceChildren(emptyBox('alert','Request not completed',why,lowBal(why)));msg.textContent=why;return}
    await pr.finish();pageResult(resBody,x,p.id);if(x.submitted)CF.pending=(CF.pending||0)+1};
  const fc=h('div',{class:'cd'},h('div',{class:'ch'},ic('shield',18),p.t,h('span',{class:'pl2'},async_?'Agency Service':'Instant Verification')),
    h('div',{class:'cb'},h('p',{class:'d'},p.d),tier?[h('label',{class:'lbl'},'Slip type'),h('div',{class:'ig'},ic('tag',17),tier)]:null,nudgeBox,fields,
      h('div',{class:'fee'},ic('tag',18),h('span',{style:'font-weight:600'},ME.admin?'Provider price (no markup):':ME.staff?'Staff price:':ME.agent?'Agent price:':'Service Fee:'),feeV),
      h('div',{class:'sub'},h('span',{},'Prepaid wallet deduction'),h('span',{},'Wallet Balance: ',h('b',{class:'balv'},balTxt()))),lowBox,msg,go));
  m.append(h('div',{class:'two'},fc,res));
}

/* ===== wallet / deposit / transactions / requests / profile ===== */
function wallet(m){
  const eye=h('button',{class:'btn out',on:{click:()=>{toggleBal();eye.lastChild.textContent=hideBal?'Show Balances':'Hide Balances'}}},ic('eye',16),h('span',{},hideBal?'Show Balances':'Hide Balances'));
  m.append(crumb(['Dashboard'],['Wallet & Finance']),h('div',{class:'trow'},h('h1',{style:'font-size:24px'},'My Digital Wallet'),h('span',{class:'badge'},ic('check',13),'ACTIVE'),h('div',{class:'sp'},backBtn(),eye,h('a',{class:'btn out',href:'#/transactions'},ic('clock',16),'History'),h('a',{class:'btn out',href:'#/send'},ic('send',16),'Send Money'),h('a',{class:'btn',href:'#/deposit'},ic('plus',16),'Fund Wallet'))));
  m.append(h('p',{class:'mut',style:'margin:-14px 0 22px'},'Manage your funds, spending and wallet history.'));
  const card=h('div',{class:'wc'},h('div',{style:'display:flex;align-items:center;gap:12px'},h('div',{class:'chipc'}),h('span',{class:'badge y'},CF.paystackLive?'ONLINE PAYMENT READY':CF.bankOn!==false?'BANK TRANSFER':'PAYMENTS OFF')),
    h('div',{class:'hl'},'TOTAL AVAILABLE FUNDS'),h('div',{class:'big'},h('span',{class:'balv'},balTxt())),
    h('div',{class:'hl'},'FUNDING METHOD'),h('div',{style:'margin-top:6px;font-weight:600'},(ONLY_ONLINE()?'Secure online payment · Card, bank transfer, USSD':CF.paystackLive?'Bank transfer or Paystack · Card, USSD':'Bank transfer')),
    h('div',{class:'hl'},'ACCOUNT HOLDER'),h('div',{style:'margin-top:6px'},ME.name||ME.email));
  const st=(l,v,s,bv)=>h('div',{class:'cd stat'},h('small',{},l),h('b',{class:bv?'balv':null},v),h('span',{class:'mut',style:'font-size:12px'},s));
  const info=h('div',{class:'cd pad',style:'margin-top:16px'},h('h3',{style:'margin-bottom:6px'},'Wallet Status & Limits'),
    [['Status',h('span',{class:'badge'},'Active')],['Minimum deposit',N(100)],['Maximum single deposit',N(500000)],['Pending requests',String(CF.pending||0)]].map(([a,b])=>h('div',{class:'rowk'},h('span',{class:'mut'},a),h('b',{},b))));
  m.append(h('div',{class:'wg'},h('div',{},card,info),h('div',{},h('div',{class:'s3'},st('MAIN BALANCE',balTxt(),'Available to spend',true),st('TOTAL FUNDED',N(CF.funded),'All deposits'),st('TOTAL SPENT',N(CF.spent),'Verifications and services')),
    h('div',{class:'cd pad',style:'margin-top:16px'},h('h3',{style:'margin-bottom:10px'},'How funding works'),h('ul',{class:'ck'},[ONLY_ONLINE()?'Pay securely online (card, bank transfer or USSD).':'Pay securely with Paystack (card, bank transfer or USSD).','Your wallet is credited automatically once payment is confirmed.','Failed or empty checks are refunded to this wallet.','Successful results are saved in My Results for 30 days, so you can open them again for free.'].map(t=>h('li',{},ic('check',15),t)))))));
}
/* the customer's own account number: money sent to it credits the wallet by itself */
async function accountCard(host){
  const r=await api('va/get');if(!r.ok||(!r.on&&!r.account))return;
  const note=r.fee==='customer'?'The bank transfer charge is taken from the amount you send.':'No extra charge to you.';
  if(r.account){const a=r.account;
    host.replaceChildren(h('div',{class:'cd vacard'},h('div',{class:'vahead'},ic('bank',20),h('b',{},'Your personal account number'),h('span',{class:'vatag'},'Automatic')),
      h('div',{class:'vabody'},h('div',{class:'mut'},a.bank),h('div',{class:'vanum','aria-label':'Account number '+a.number.split('').join(' ')},a.number),h('div',{class:'vaname'},a.name),
        h('div',{class:'vabtns'},copyBtn(a.number,'Copy number'),h('button',{class:'btn out sm',type:'button',on:{click:async()=>{const x=await api('va/check');modal(x.ok?'Checking your transfer':'Please wait',h('p',{},x.msg))}}},'I have sent money')),
        h('p',{class:'mut'},'Transfer from any bank app at any time and your wallet is funded once the bank confirms it. Save this number as a beneficiary. '+note))));return}
  const ok=h('input',{type:'checkbox',id:'vaok'}),msg=h('div',{class:'msg',role:'alert'});
  const go=h('button',{class:'btn',type:'button',on:{click:async()=>{msg.textContent='';if(!ok.checked){msg.textContent='Please tick the box to agree first.';return}go.disabled=true;const x=await api('va/create',{consent:true});go.disabled=false;if(x.ok){await accountCard(host);modal('Your account number is ready',h('p',{},'Send money to it from any bank app to fund your wallet.'))}else msg.textContent=x.msg}}},'Get my account number');
  host.replaceChildren(h('div',{class:'cd vacard'},h('div',{class:'vahead'},ic('bank',20),h('b',{},'Get your own account number'),h('span',{class:'vatag'},'New')),
    h('div',{class:'vabody'},h('p',{},'One account number that is only yours. Transfer to it and your wallet is funded without uploading a receipt.'),h('p',{class:'mut'},note),
      h('label',{class:'vaok'},ok,h('span',{},'I agree that my name, email and phone number are shared with Paystack and its partner bank to create this account.')),msg,go)));
}
async function accountSettings(host){
  const r=await api('admin/va');if(!r.ok)return;
  const save=async d=>{const x=await api('admin/va',d);toast(x.msg);accountSettings(host)};
  const fee=h('select',{'aria-label':'Who pays the transfer charge',on:{change:()=>save({fee:fee.value})}},h('option',{value:'business'},'I pay the Paystack charge'),h('option',{value:'customer'},'Customer pays (taken from the amount)'));fee.value=r.fee;
  host.replaceChildren(h('div',{class:'cd pad',style:'margin-bottom:20px'},h('b',{},'Personal account numbers: '+(r.on?'ON':'OFF')),
    h('p',{class:'mut',style:'margin:6px 0 12px'},!r.ready?'First run supabase/15-virtual-accounts.sql in the Supabase SQL editor.':!r.key?'Add your Paystack secret key to the hosting settings first.':'Each customer can get an account number. Set your Paystack webhook URL to '+location.origin+'/api/paystack/webhook or wallets will not be credited.'),
    r.lastError?h('p',{class:'msg'},'Last failure from Paystack: '+r.lastError):'',h('div',{style:'display:flex;gap:10px;flex-wrap:wrap'},fee,h('button',{class:'btn sm',type:'button',disabled:!r.ready||!r.key,on:{click:async()=>{if(await askOK(r.on?'Turn off new account numbers? Money sent to existing ones is still credited.':'Turn on personal account numbers? Do this only after you have set the webhook URL.'))save({on:!r.on})}}},r.on?'Turn off':'Turn on'))));
}

/* tells a customer once that they can have their own account number. It waits if another popup is open and tries again next visit. */
async function tellAccount(){
  const seen=()=>{try{return localStorage.getItem('dv_va_seen')==='1'}catch(e){return false}};
  if(seen())return;
  const r=await api('va/get');
  if(!r.ok||!r.on||r.account||seen()||document.querySelector('.modal')||!/^(#\/?(dashboard)?)?$/.test(location.hash))return;
  try{localStorage.setItem('dv_va_seen','1')}catch(e){}
  modal('New: your own account number',h('p',{},'Fund your wallet by transferring to an account number that is only yours. No receipt to upload.'),h('button',{class:'btn w',type:'button',style:'margin-top:14px',on:{click:()=>{location.hash='#/deposit'}}},'Get my account number'));
}

function deposit(m){
  const live=!!CF.paystackLive,only=ONLY_ONLINE();let mode=only||live?'paystack':'bank';
  m.append(crumb(['Dashboard'],['Wallet','#/wallet'],['Deposit & Funding']),h('div',{class:'trow'},h('div',{},h('h1',{style:'font-size:24px'},'Fund Your Wallet'),h('p',{class:'mut'},only?(live?'Choose how much to add, then continue to pay securely.':'Funding is temporarily unavailable. Please try again later.'):live?'Pay by bank transfer or with Paystack.':'Fund your wallet by bank transfer. Paystack is temporarily unavailable.')),h('div',{class:'sp'},h('a',{class:'btn out',href:'#/wallet'},'← Back to Wallet'))));
  const amt=h('input',{type:'number',min:100,max:500000,step:1,inputmode:'numeric',placeholder:'Enter amount in naira'}),msg=h('div',{class:'msg',role:'alert'});
  {const pre=Number(new URLSearchParams((location.hash.split('?')[1]||'')).get('amt'));if(pre>=100&&pre<=500000)amt.value=pre}
  const go=only?h('button',{class:'btn w',disabled:!live},ic('card',17),'Continue to pay'):mode==='paystack'?h('button',{class:'btn w'},ic('card',17),'Pay with Paystack'):h('button',{class:'btn w'},ic('bank',17),'Continue to bank transfer');
  const quote=h('div',{class:'sub',style:'margin-top:0'});
  const upd=()=>{const a=Math.floor(Number(amt.value));quote.replaceChildren();if(mode==='paystack'&&a>=100&&a<=500000){const g=grossFor(a);quote.append(h('span',{},(only?'Payment fee: ':'Paystack fee: ')+N(g-a)),h('span',{},'You pay: ',h('b',{},N(g))))}};amt.addEventListener('input',upd);
  const bankTile=h('button',{class:'mt'+(mode==='bank'?' on':''),type:'button'},ic('bank',22),h('div',{},h('b',{},'Bank transfer'),h('span',{},'Send from any bank app · confirmed by us')));
  const psTile=h('button',{class:'mt'+(live?'':' off')+(mode==='paystack'?' on':''),type:'button'},ic('card',22),h('div',{},h('b',{},live?'Pay online (fastest)':'Paystack'),h('span',{},live?'Card · Bank transfer · USSD · wallet is credited at once':'Temporarily unavailable')),live?null:h('span',{class:'badge y',style:'margin-left:auto'},'Unavailable'));
  const pick=k=>{if(k==='paystack'&&!live){msg.textContent='Paystack is temporarily unavailable. Please fund your wallet by bank transfer.';return}mode=k;msg.textContent='';bankTile.classList.toggle('on',k==='bank');psTile.classList.toggle('on',k==='paystack');go.replaceChildren(ic(k==='bank'?'bank':'card',17),k==='bank'?'Continue to bank transfer':'Pay with Paystack');upd()};
  bankTile.onclick=()=>pick('bank');psTile.onclick=()=>pick('paystack');
  go.onclick=async()=>{go.disabled=true;msg.textContent='';
    if(mode==='bank'){const x=await api('transfer/create',{amount:Number(amt.value)});go.disabled=false;if(x.ok)location.hash='#/transfer/'+x.transfer.ref;else msg.textContent=x.msg;return}
    const x=await api('pay/init',{amount:Number(amt.value)});go.disabled=false;if(x.ok)location.href=x.url;else msg.textContent=x.msg};
  const left=h('div',{class:'cd pad'},only?null:h('div',{class:'mts'},live?psTile:bankTile,live?bankTile:psTile),
    only||CF.bankReady?null:h('p',{class:'msg'},'Bank transfer is not set up yet. Please contact support.'),
    h('label',{class:'lbl',style:only?'':'margin-top:18px'},'Amount'),h('div',{class:'ig'},ic('wallet',17),amt),h('div',{class:'qa'},[1000,2000,5000,10000,20000].map(n=>h('button',{class:'tab',on:{click:()=>{amt.value=n;upd()}}},N(n)))),quote,msg,go);
  const right=h('div',{},h('div',{class:'cd pad'},h('h3',{style:'margin-bottom:6px'},'Limits & Thresholds'),[['Minimum deposit',N(100)],['Maximum single deposit',N(500000)],...(only?[['Payment fee','Shown before you pay']]:[['Bank transfer fee','None']])].map(([a,b])=>h('div',{class:'rowk'},h('span',{class:'mut'},a),h('b',{},b)))),
    h('div',{class:'cd pad',style:'margin-top:16px'},h('h3',{style:'margin-bottom:8px'},only?'How it works':'How bank transfer works'),h('ol',{class:'how'},(only?['Enter the amount and press Continue to pay.','Choose card, bank transfer or USSD on the secure payment page.','Pay. You come straight back here.','Your wallet is credited automatically.']:['Enter the amount and continue.','Send exactly that amount to our account, using your reference.','Press “I have made the transfer” and upload your receipt.','We confirm it and your wallet is credited.']).map(t=>h('li',{},t)))));
  const va=h('div',{});m.append(va,h('div',{class:'g21'},left,right));accountCard(va);transferList(m);payList(m);
}
async function transferList(m){
  const r=await api('transfer/list');if(!r.ok||!r.rows.length)return;
  const c=h('div',{class:'cd pad ov',style:'margin-top:22px'},h('h3',{style:'margin:0 0 10px'},'Your bank transfers'));
  const t=h('table',{class:'tbl'},h('tr',{},['Date','Reference','Amount','Status',''].map(x=>h('th',{},x))));
  r.rows.forEach(p=>{const s=TSTAT[p.status]||[p.status,''];t.append(h('tr',{},h('td',{class:'mut'},fmt(p.at)),h('td',{class:'mono'},p.ref),h('td',{style:'font-weight:700'},N(p.status==='approved'&&p.credited?p.credited:p.amt)),h('td',{},h('span',{class:'badge '+s[1]},s[0])),h('td',{},['awaiting_transfer','awaiting_proof','rejected','proof_uploaded'].includes(p.status)?h('a',{class:'btn out sm',href:'#/transfer/'+p.ref},p.status==='proof_uploaded'?'View':'Continue'):'')))});
  c.append(t);m.append(c);
}
/* ===== bank transfer page: reference, bank details, receipt upload, live status ===== */
const TSTAT={awaiting_transfer:['Awaiting your transfer','y'],awaiting_proof:['Upload your receipt','y'],proof_uploaded:['Under review','y'],whatsapp_sent:['Confirming WhatsApp receipt','y'],approved:['Credited',''],rejected:['Receipt rejected','r'],cancelled:['Cancelled','r']};
function copyBtn(txt,label){label=label||'Copy';const b=h('button',{class:'btn out sm',type:'button'},ic('copy',14),label);b.onclick=async()=>{try{await navigator.clipboard.writeText(txt);b.lastChild.textContent='Copied';setTimeout(()=>{b.lastChild.textContent=label},1600)}catch{toast('Could not copy. Please select it and copy by hand.')}};return b}
async function transferPage(m,ref){
  m.append(crumb(['Dashboard'],['Wallet','#/wallet'],['Deposit','#/deposit'],['Bank transfer']));
  const root=h('div');m.append(root);
  const stepOf=s=>({awaiting_transfer:1,awaiting_proof:2,rejected:2,proof_uploaded:3,whatsapp_sent:3,approved:4}[s]||1);
  let tapped=false;
  const waNum=()=>String(CF.whatsapp||'').replace(/\D/g,'');
  const waLink=t=>'https://wa.me/'+waNum()+'?text='+encodeURIComponent(['Hello DEBONE, I have paid '+N(t.amount)+' into your account.','Reference: '+t.ref,'Name: '+(ME.name||''),'Email: '+ME.email,ME.phone?'Phone: '+ME.phone:'','My receipt is attached.'].filter(Boolean).join('\n'));
  const cancelBtn=err=>{const c=h('button',{class:'btn out sm',style:'margin-top:12px'},'Cancel this order');c.onclick=async()=>{if(!await askOK('Cancel this transfer order? If you already sent money, do not cancel.'))return;const x=await api('transfer/cancel',{ref});if(x.ok)location.hash='#/deposit';else err.textContent=x.msg};return c};
  const uploader=err=>{
    const file=h('input',{type:'file',accept:'image/jpeg,image/png,image/webp,application/pdf',class:'hide'}),prev=h('div',{class:'prev'}),send=h('button',{class:'btn w',disabled:true},ic('arrow',17),'Send receipt');
    const zone=h('div',{class:'drop',tabindex:'0',role:'button','aria-label':'Choose receipt'},ic('receipt',30),h('b',{},'Tap to choose your receipt'),h('span',{class:'mut'},'JPG, PNG, WebP or PDF, up to 2.5 MB'),prev);
    let chosen=null;const show=f=>{err.textContent='';if(!f)return;if(f.size>2.5*1024*1024){err.textContent='That file is larger than 2.5 MB. Please choose a smaller photo or PDF.';return}if(!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)){err.textContent='Please choose a JPG, PNG, WebP or PDF file.';return}
      chosen=f;send.disabled=false;prev.replaceChildren(f.type.startsWith('image/')?h('img',{src:URL.createObjectURL(f),alt:'Receipt preview'}):h('span',{class:'badge'},ic('file',13),f.name))};
    zone.onclick=()=>file.click();zone.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();file.click()}};file.onchange=()=>show(file.files[0]);
    zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')};zone.ondragleave=()=>zone.classList.remove('over');zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');show(e.dataTransfer.files[0])};
    send.onclick=()=>{if(!chosen)return;send.disabled=true;send.lastChild.textContent='Sending…';const rd=new FileReader();rd.onload=async()=>{const x=await api('transfer/proof',{ref,dataUrl:rd.result,name:chosen.name});if(x.ok)load();else{err.textContent=x.msg;send.disabled=false;send.lastChild.textContent='Send receipt'}};rd.onerror=()=>{err.textContent='Could not read that file.';send.disabled=false};rd.readAsDataURL(chosen)};
    return h('div',{},zone,file,send)};
  const waBlock=(t,err)=>{
    if(!waNum())return null;
    const a=h('a',{class:'btn wa w',href:waLink(t),target:'_blank',rel:'noopener'},ic('wa',18),'Open WhatsApp and send receipt');
    a.addEventListener('click',()=>{tapped=true;fetch('/api/transfer/whatsapp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ref}),keepalive:true,credentials:'same-origin'}).catch(()=>{});setTimeout(load,1800)}); // the link opens WhatsApp; the order is marked at the same moment
    const box=h('div',{},h('p',{class:'mut',style:'margin-bottom:12px;font-size:13px'},'WhatsApp opens with your reference already typed. Attach the receipt photo and press send. We confirm it and credit your wallet.'),a);
    if(tapped){const done=h('button',{class:'btn out sm',type:'button',style:'margin-top:10px'},'I have sent it on WhatsApp');done.onclick=async()=>{done.disabled=true;const x=await api('transfer/whatsapp',{ref});if(x.ok)load();else{done.disabled=false;err.textContent=x.msg}};box.append(done)}
    return box};
  const draw=t=>{
    const cur=stepOf(t.status),steps=h('ol',{class:'tsteps','aria-label':'Progress'},['Transfer','Receipt','Review','Credited'].map((x,i)=>h('li',{class:i+1<cur||t.status==='approved'?'done':i+1===cur?'now':''},h('span',{},i+1<cur||t.status==='approved'?ic('check',13):String(i+1)),x)));
    const amount=h('div',{class:'cd pad amtcard'},h('small',{class:'mut'},'AMOUNT TO SEND'),h('div',{class:'amtbig'},N(t.amount)),
      h('div',{class:'refrow'},h('span',{class:'mut'},'Your reference'),h('code',{class:'mono'},t.ref),copyBtn(t.ref)),h('p',{class:'mut',style:'font-size:12.5px;margin-top:8px'},'Put this reference in the transfer description (narration) so we can find your payment quickly.'));
    const banks=h('div',{class:'bankgrid'},(t.banks||[]).map(b=>h('div',{class:'cd pad bankcard'},h('span',{class:'badge'},ic('bank',13),b.bank),h('small',{class:'mut',style:'display:block;margin-top:12px'},'Account number'),h('div',{class:'acctrow'},h('code',{class:'mono acctnum'},b.number),copyBtn(b.number)),h('small',{class:'mut',style:'display:block;margin-top:8px'},'Account name'),h('b',{},b.name))));
    const act=h('div',{class:'cd pad',style:'margin-top:16px'});
    const err=h('div',{class:'msg',role:'alert'});
    if(t.status==='awaiting_transfer'){
      const b=h('button',{class:'btn w'},ic('check',17),'I have made the transfer');b.onclick=async()=>{b.disabled=true;const x=await api('transfer/made',{ref});b.disabled=false;if(x.ok)draw(x.transfer);else err.textContent=x.msg};
      const c=h('button',{class:'btn out sm',style:'margin-top:12px'},'Cancel this order');c.onclick=async()=>{if(!await askOK('Cancel this transfer order? If you already sent money, do not cancel.'))return;const x=await api('transfer/cancel',{ref});if(x.ok)location.hash='#/deposit';else err.textContent=x.msg};
      act.append(h('h3',{style:'margin-bottom:6px'},'Step 1: Send the money'),h('p',{class:'mut',style:'margin-bottom:14px'},'Send exactly ',h('b',{},N(t.amount)),' to one of the accounts above. Press the button only after you have sent it.'),b,err,c);
    }else if(t.status==='awaiting_proof'||t.status==='rejected'){
      const wa=waBlock(t,err),c=cancelBtn(err);
      act.append(t.status==='rejected'?h('div',{class:'rej'},h('b',{},'Why it was not accepted'),h('p',{},t.reason||'Please send a clearer receipt.')):document.createComment(''),
        h('h3',{style:'margin-bottom:6px'},t.status==='rejected'?'Send your receipt again':'Step 2: Send your receipt'),
        h('p',{class:'mut',style:'margin-bottom:14px'},wa?'Choose one: upload the receipt here, or send it to us on WhatsApp.':'A clear photo or PDF of the transfer receipt from your bank app.'),
        h('div',{class:'opt'},wa?h('b',{class:'optt'},ic('receipt',16),'Option 1: Upload it here'):null,uploader(err)),
        ...(wa?[h('div',{class:'or'},h('span',{},'OR')),h('div',{class:'opt'},h('b',{class:'optt'},ic('wa',16),'Option 2: Send it on WhatsApp'),wa)]:[]),err,c);
    }else if(t.status==='whatsapp_sent'){
      const num=waNum(),up=h('div',{class:'hide',style:'margin-top:14px'},uploader(err)),sw=h('button',{class:'btn out sm',type:'button'},'Upload the receipt here instead');sw.onclick=()=>{up.classList.remove('hide');sw.remove()};
      act.append(h('div',{class:'wait'},h('span',{class:'pulse'}),h('div',{},h('b',{},'Waiting for your WhatsApp receipt'),h('p',{class:'mut'},'Make sure the receipt photo is sent in the chat together with your reference '+t.ref+'. We confirm it and credit your wallet. This page updates by itself.'))),
        num?h('a',{class:'btn out w',style:'margin-top:14px',href:waLink(t),target:'_blank',rel:'noopener'},ic('wa',17),'Open WhatsApp again'):null,
        h('div',{style:'margin-top:12px'},sw),up,err,cancelBtn(err));
    }else if(t.status==='proof_uploaded'){
      act.append(h('div',{class:'wait'},h('span',{class:'pulse'}),h('div',{},h('b',{},'Receipt received'),h('p',{class:'mut'},(t.proofName||'Your receipt')+' is waiting for confirmation. This page updates by itself when we confirm it.'))));
    }else if(t.status==='approved'){
      act.append(h('div',{class:'okbox'},ic('check',26),h('div',{},h('b',{},N(t.credited||t.amount)+' has been added to your wallet.'),h('p',{class:'mut'},'Thank you. You can start using your balance now.'))),h('a',{class:'btn',style:'margin-top:14px',href:'#/wallet'},'Go to wallet'));
    }else act.append(h('p',{class:'mut'},'This transfer order was cancelled.'),h('a',{class:'btn',style:'margin-top:12px',href:'#/deposit'},'Start a new one'));
    const side=h('div',{},h('div',{class:'cd pad'},h('h3',{style:'margin-bottom:8px'},'How it works'),h('ol',{class:'how'},['Send the exact amount to one account.','Press “I have made the transfer”.','Upload your receipt, or send it to us on WhatsApp.','We confirm it and credit your wallet.'].map(x=>h('li',{},x)))),
      h('div',{class:'cd pad',style:'margin-top:16px'},h('h3',{style:'margin-bottom:6px'},'Need help?'),h('p',{class:'mut',style:'margin-bottom:10px'},'Send your reference and receipt to support if you have a question.'),CF.whatsapp?h('a',{class:'btn out sm',href:'https://wa.me/'+String(CF.whatsapp).replace(/\D/g,'')+'?text='+encodeURIComponent('Hello, my transfer reference is '+t.ref),target:'_blank',rel:'noopener'},'Chat on WhatsApp'):null));
    root.replaceChildren(h('div',{class:'trow'},h('div',{},h('h1',{style:'font-size:24px'},'Complete your payment'),h('p',{class:'mut'},'Reference ',h('b',{class:'mono'},t.ref))),h('div',{class:'sp'},h('span',{class:'badge '+(TSTAT[t.status]||['',''])[1]},(TSTAT[t.status]||[t.status])[0]))),steps,h('div',{class:'g21'},h('div',{},amount,banks,act),side));
  };
  let timer=null;
  async function load(){clearTimeout(timer);const r=await api('transfer/get',{ref});if(!document.body.contains(root))return;
    if(!r.ok){root.replaceChildren(emptyBox('receipt','Transfer not found',r.msg||''));return}
    draw(r.transfer);
    if(r.transfer.status==='approved'){const me=await api('me');if(me.ok)setBal(me.user.bal)}
    if(r.transfer.status==='proof_uploaded'||r.transfer.status==='whatsapp_sent')timer=setTimeout(load,15000)}
  const back=()=>{if(!document.body.contains(root))return document.removeEventListener('visibilitychange',back);if(!document.hidden&&tapped)load()};document.addEventListener('visibilitychange',back);
  load();
}
async function transactions(m){
  m.append(crumb(['Dashboard'],['Transactions']),titleRow('swap','Transactions'));const c=h('div',{class:'cd pad ov'});m.append(c);
  const r=await api('history');if(!r.rows||!r.rows.length)return c.append(emptyBox('swap','No activity yet','Fund your wallet and run a verification to get started.',goBtn('Fund my wallet','#/deposit','plus')));
  const t=h('table',{class:'tbl'},h('tr',{},['Service','Amount','Status','Date'].map(x=>h('th',{},x))));
  r.rows.forEach(x=>t.append(h('tr',{},h('td',{},ONLY_ONLINE()?String(x.svc).replace('(Paystack)','(online payment)'):x.svc),h('td',{style:'font-weight:700;color:'+(x.amt>0?'var(--ok)':x.amt<0?'var(--er)':'var(--mut)')},x.amt?(x.amt>0?'+':'-')+N(Math.abs(x.amt)):'—'),h('td',{},h('span',{class:'badge '+(/refund/.test(x.status)?'r':/credit|success/.test(x.status)?'':'y')},x.status)),h('td',{class:'mut'},fmt(x.at)))));
  c.append(t);
}
/* ===== order cards, shared by My Requests and Agency Requests ===== */
const ORD_STATES={pending:['Processing','clock','y'],review:['Under review','search','y'],completed:['Delivered','check','g'],failed:['Failed','x','r']};
function orderList(admin,actions){
  let rows=[],filter='all';
  const stats=h('div',{class:'ox-stats'}),list=h('div',{class:'ox-list'});
  const find=h('input',{type:'search',placeholder:admin?'Search service or email':'Search your orders','aria-label':'Search orders',on:{input:()=>paint()}});
  const group=x=>x.status==='review'?'pending':x.status;
  function paint(){
    stats.replaceChildren(...[['all','All orders','receipt'],['pending','In progress','clock'],['completed','Delivered','check'],['failed','Failed','x']].map(([k,t,i])=>h('button',{type:'button',class:'ox-stat '+k+(filter===k?' on':''),'aria-pressed':String(filter===k),on:{click:()=>{filter=k;paint()}}},ic(i,18),h('b',{},String(rows.filter(x=>k==='all'||group(x)===k).length)),h('span',{},t))));
    const q=find.value.trim().toLowerCase(),shown=rows.filter(x=>(filter==='all'||group(x)===filter)&&(x.label+' '+(x.email||'')).toLowerCase().includes(q));
    list.replaceChildren(...(shown.length?shown.map(x=>{const[s,i,c]=ORD_STATES[x.status]||[x.status,'circle','y'],open=group(x)==='pending',btns=actions(x,paint);
      return h('article',{class:'ox '+c},h('span',{class:'ox-ic'},ic(i,20)),
        h('div',{class:'ox-main'},h('b',{},x.label),admin?h('span',{},ic('mail',13),x.email||'-'):null,h('small',{},ic('clock',13),fmt(x.at)+(open?' · checked '+ordAgo(x.checked):''))),
        h('div',{class:'ox-side'},admin?h('strong',{},N(x.price)):null,h('span',{class:'ox-tag'},s)),
        btns.length?h('div',{class:'ox-act'},btns):null)}):[h('p',{class:'mut'},'No orders match. Choose another filter or clear the search.')]));
  }
  return{el:h('div',{},stats,h('div',{class:'ig'},ic('search',17),find),list),draw:r=>{rows=r;paint()}};
}
const ordAgo=t=>{if(!t)return 'not yet';const s=Math.max(0,(Date.now()-new Date(t).getTime())/1000);return s<90?'just now':s<3600?Math.round(s/60)+' min ago':s<86400?Math.round(s/3600)+' hr ago':Math.round(s/86400)+' d ago'};
async function requests(m){
  m.append(crumb(['Dashboard'],['NIN Services','#/dashboard'],['My Requests']),titleRow('file','My Requests','IPE · Validation · Personalisation · Data & bills'));
  const c=h('div',{class:'cd pad ov'}),out=h('div',{class:'cd',style:'margin-top:20px'});out.classList.add('hide');m.append(c,out);
  const r=await api('reqs');if(!r.rows||!r.rows.length)return c.append(emptyBox('file','No requests yet','IPE clearance, NIN validation, personalisation and any data, TV, electricity or exam-pin order that is still being confirmed appear here.',goBtn('Go to services','#/dashboard','dash')));
  const every=r.every||30,note=h('p',{class:'mut',style:'margin:0 0 14px;font-size:13px'});
  const view=orderList(false,(x,paint)=>{if(x.status==='failed')return[];
    const b=h('button',{class:'btn out sm'},ic('search',14),x.status==='completed'?'View result':'Check status');
    b.onclick=async()=>{const body=h('div',{},h('p',{class:'mut'},'Checking…'));modal(x.label,body);b.disabled=true;const y=await api('req/check',{id:x.id});b.disabled=false;if(y.bal!=null)setBal(y.bal);
      if(!y.ok)body.replaceChildren(h('p',{},y.msg));else if(y.status==='completed'){x.status='completed';paint();const b2=h('div');pageResult(b2,y,'result');body.replaceChildren(b2)}else{if(y.status==='failed'){x.status='failed';paint()}body.replaceChildren(h('p',{},y.msg))}};
    return[b]});
  c.append(note,view.el);
  function draw(rows){
    note.textContent=rows.some(x=>x.status==='pending'||x.status==='review')?'We check your pending requests for you about every '+every+' minutes and tell you the moment one is ready. This page also refreshes by itself. You can still press Check status any time.':'All your requests are finished.';
    view.draw(rows);
  }
  let known=Object.fromEntries(r.rows.map(x=>[x.id,x.status]));draw(r.rows);
  const timer=setInterval(async()=>{ // refresh while this page stays open
    if(!view.el.isConnected||curView()!=='requests'){clearInterval(timer);return}
    if(document.hidden||document.querySelector('.modal'))return;
    const y=await api('reqs');if(!y.rows)return;
    y.rows.forEach(x=>{if(known[x.id]&&known[x.id]!==x.status){toast(x.status==='completed'?'Good news: your '+x.label+' is ready.':'Update on your '+x.label+': '+x.status+'.')}known[x.id]=x.status});draw(y.rows);
  },60000);
}
function profile(m){
  m.append(crumb(['Dashboard'],['Profile Settings']),titleRow('user','Profile Settings'));
  const inp=a=>h('input',a),name=inp({value:ME.name||'',autocomplete:'name'}),phone=inp({type:'tel',inputmode:'tel',autocomplete:'tel',placeholder:'08012345678'}),
    gender=h('select',{},[['','Choose'],['female','Female'],['male','Male']].map(o=>h('option',{value:o[0]},o[1]))),dob=inp({type:'date',autocomplete:'bday'}),
    state=h('select',{},h('option',{value:''},'Choose your state')),city=inp({autocomplete:'address-level2'}),address=inp({autocomplete:'street-address'}),
    cur=inp({type:'password',autocomplete:'current-password',placeholder:'To change phone number or password'}),pass=inp({type:'password',placeholder:'At least 8 characters',autocomplete:'new-password'}),
    msg=h('div',{class:'msg',role:'alert'}),b=h('button',{class:'btn',disabled:true},'Save changes');
  name.maxLength=80;city.maxLength=60;address.maxLength=200;
  let extra=false;
  const more=h('div',{},[['Gender','user',gender],['Date of birth','clock',dob],['State','pin',state],['City or town','pin',city],['Home address','pin',address]].map(f=>h('label',{class:'lbl',style:'display:block'},f[0],h('div',{class:'ig'},ic(f[1]),f[2]))));
  const row=(label,icon,el,x)=>h('label',{class:'lbl',style:'display:block'},label,h('div',{class:'ig'},ic(icon),el,x||''));
  api('profile/get').then(r=>{if(!r.ok){msg.textContent=r.msg;return}b.disabled=false;phone.value=r.phone;extra=r.extra;if(!extra){more.remove();return}
    r.states.forEach(s=>state.append(h('option',{value:s},s)));const p=r.profile;gender.value=p.gender;dob.value=p.dob;state.value=p.state;city.value=p.city;address.value=p.address});
  b.onclick=async()=>{const d={name:name.value,phone:phone.value,current:cur.value,pass:pass.value};if(extra)Object.assign(d,{gender:gender.value,dob:dob.value,state:state.value,city:city.value,address:address.value});
    const x=await api('profile',d);msg.className='msg'+(x.ok?' good':'');msg.textContent=x.msg;if(x.ok){ME.name=name.value;if(x.phone){ME.phone=x.phone;phone.value=x.phone}cur.value='';pass.value=''}};
  const eyeP=h('button',{type:'button','aria-label':'Show or hide passwords',on:{click:()=>{const t=pass.type==='password'?'text':'password';pass.type=t;cur.type=t}}},ic('eye'));
  m.append(h('div',{class:'cd pad',style:'max-width:520px'},row('Full name (first name and surname)','user',name),row('Phone number','wa',phone),row('Email','mail',inp({value:ME.email,readonly:''})),more,
    row('Current password','lock',cur),row('New password (leave empty to keep yours)','lock',pass,eyeP),msg,b),PREFS.card());
}
/* ===== admin ===== */
function agentSwitch(){
  const title=h('b'),sub=h('p',{class:'mut'}),sw=h('button',{type:'button',role:'switch',class:'sw','aria-label':'Make everyone an agent',disabled:true},h('i')),card=h('div',{class:'cd pad swc'},h('div',{},title,sub),sw);let on=false;
  const paint=x=>{on=x.on;sw.disabled=false;sw.setAttribute('aria-checked',String(on));card.classList.toggle('on',on);title.textContent=on?'Everyone is an agent: ON':'Everyone is an agent: OFF';
    sub.textContent=on?'All '+x.users+' active users get agent prices and agent services. Switch off to return each person to their original role.':x.agents+' of '+x.users+' active users are agents or staff. Everyone has their original role.'};
  sw.onclick=async()=>{if(!await askOK(on?'Return every user to their original role?':'Give every user agent prices and agent-only services? Your profit on customer orders will drop while this is on.'))return;sw.disabled=true;const x=await api('admin/agent-mode',{on:!on});if(x.ok){paint(x);toast(x.on?'Everyone is now an agent':'Original roles restored')}else{sw.disabled=false;toast(x.msg)}};
  api('admin/agent-mode').then(x=>{if(x.ok)paint(x)});return card;
}
async function aOverview(m){
  m.append(crumb(['Dashboard'],['Admin Overview']),titleRow('chart','Admin Overview','Admin'));
  const r=await api('admin/stats');if(!r.ok)return m.append(h('p',{},r.msg));
  const st=(l,v,s)=>h('div',{class:'cd stat'},h('small',{},l),h('b',{},v),s?h('span',{class:'mut',style:'font-size:12px'},s):null);
  m.append(h('div',{class:'sg'},st('REGISTERED USERS',r.users),st('WALLET BALANCES HELD',N(r.held),'All users'),st('TOTAL FUNDED',N(r.funded),'Bank transfer + Paystack'),st('CUSTOMER SPENDING',N(r.revenue),'Net of refunds'),st('PENDING REQUESTS',r.pending),st('PAID ACTIONS TODAY',r.today)));
  const warn=[];if(!r.bankReady&&!r.paystack)warn.push('No payment method is set up. Open Bank Transfers and add your bank details so customers can fund wallets.');if(r.transfersPending)warn.push(r.transfersPending+' bank transfer(s) are waiting for your approval. Open Bank Transfers.');if(r.missing)warn.push(r.missing+' services have no provider price yet. Open Set Prices.');
  if(r.eaKey===false)warn.push('Data, cable TV, electricity and exam pins are not connected yet. Add EA_API_KEY in your Vercel Environment Variables and redeploy (see the README).');
  if(r.agentsPending)warn.push(r.agentsPending+' agent application(s) are waiting for your decision. Open Agents & Invites.');
  if(r.payPending)warn.push(r.payPending+' payment(s) are waiting for Paystack confirmation. Open Payments and press Re-check.');
  if(r.payReview)warn.push(r.payReview+' payment(s) need review (amount did not match). Check Paystack and refund if needed.');
  if(r.reqReview)warn.push(r.reqReview+' agency request(s) need review: the provider accepted them but gave no request id. Open Agency Requests.');
  if(r.seenOff)warn.push('Last-active times are switched off. In Supabase run the file supabase/8-last-active.sql once, then reload.');
  if(r.stuckOrders)warn.push(r.stuckOrders+' order(s) took money but never got a final answer. Open Stuck Orders and refund or mark delivered.');
  if(r.disputes)warn.push(r.disputes+' transfer(s) were reported by users. Open Transfer Reports.');
  if(r.reqStuck)warn.push(r.reqStuck+' agency request(s) have been pending for over 3 days. Open Agency Requests.');
  if(r.ledger!==r.held)warn.push('Wallet records do not add up (records '+N(r.ledger)+' vs balances '+N(r.held)+'). Do not edit the database by hand; contact your developer.');
  if(warn.length)m.append(h('div',{class:'cd pad',style:'margin-bottom:20px'},h('b',{},'Needs attention'),h('ul',{class:'ck',style:'margin-top:8px'},warn.map(w=>h('li',{style:'color:var(--y)'},ic('shield',15),w)))));
  const pc=h('button',{class:'btn out'},ic('globe',16),'Check provider connection');
  pc.onclick=async()=>{pc.disabled=true;const x=await api('admin/provider-check');pc.disabled=false;
    if(!x.reachable)return modal('Provider connection',h('p',{style:'color:var(--er)'},'No reply from verifyplatform.'),h('p',{class:'mut',style:'margin-top:8px'},'Check VP_API_KEY in your .env file and your internet connection, then restart the server.'));
    modal('Provider connection',h('p',{style:'color:var(--ok)'},'verifyplatform replied.'),h('p',{class:'mut',style:'margin-top:8px'},'Status: '+(x.status||'-')+' · Code: '+(x.code||'-')+(x.message?' · '+x.message:'')),x.balance!=null?h('p',{style:'margin-top:8px'},'Provider wallet balance: ',h('b',{},N(x.balance))):h('p',{class:'mut',style:'margin-top:8px'},'Balance was not included in the reply. Check it in your verifyplatform dashboard.'))};
  m.append(h('div',{style:'display:flex;gap:12px;flex-wrap:wrap;margin-bottom:22px'},h('a',{class:'btn',href:'#/a/prices'},ic('tag',16),'Set prices'),h('a',{class:'btn out',href:'#/a/payments'},'Payments'),h('a',{class:'btn out',href:'#/a/vtu'},'Data & bills'),h('a',{class:'btn out',href:'#/a/requests'},'Agency requests'),h('a',{class:'btn out',href:'#/a/users'},'Users'),pc));
  const c=h('div',{class:'cd pad ov'},h('h3',{style:'margin:0 0 10px'},'Recent admin activity & alerts'));
  if(!r.logs.length)c.append(h('p',{class:'mut'},'Nothing yet.'));else{const t=h('table',{class:'tbl'},h('tr',{},['When','Who','Action','Detail'].map(x=>h('th',{},x))));r.logs.forEach(l=>t.append(h('tr',{},h('td',{class:'mut'},fmt(l.at)),h('td',{},l.admin),h('td',{},h('span',{class:'badge y'},l.action)),h('td',{class:'mut'},l.detail))));c.append(t)}
  m.append(c);
}
async function aResults(m){
  m.append(crumb(['Dashboard'],['Saved Results']),titleRow('file','Saved Results','Admin'));
  m.append(h('p',{class:'mut',style:'margin:-8px 0 18px;max-width:780px'},'Every slip the provider returned is kept here for 30 days, even if the customer never saw it or the check was marked failed. Download it and send it to the customer. "needs review" means the provider replied with success but the app did not count it as one.'));
  const box=h('div',{class:'cd pad ov'});m.append(box);
  const load=async()=>{const r=await api('admin/results');box.replaceChildren();if(!r.ok)return box.append(h('p',{},r.msg));if(!r.rows.length)return box.append(h('p',{class:'mut'},'Nothing saved yet.'));
    const t=h('table',{class:'tbl'},h('tr',{},['When','Customer','Service','ID','Result','Slip',''].map(x=>h('th',{},x))));
    r.rows.forEach(x=>{const dl=h('button',{class:'btn sm',on:{click:async()=>{const d=await api('admin/result',{id:x.id});if(!d.ok)return toast(d.msg);
        const bin=atob(d.pdf),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);const l=h('a',{href:URL.createObjectURL(new Blob([u],{type:'application/pdf'})),download:x.label.replace(/\W+/g,'_')+'_'+x.id+'.pdf'});l.click()}}},ic('down',14),'Download');
      const raw=h('button',{class:'btn out sm',on:{click:async()=>{const d=await api('admin/result',{id:x.id});if(!d.ok)return toast(d.msg);
        const tech=h('button',{class:'btn out sm',style:'margin-top:14px',on:{click:async()=>{try{await navigator.clipboard.writeText(d.raw);toast('Reply copied. Paste it to provider support.')}catch{toast('Could not copy.')}}}},'Copy reply for provider support');
        modal(x.label+' · '+x.email,resultCard({data:d.info||{},photo:d.photo,pdf:d.pdf},'slip'),tech)}}},'View');
      const del=h('button',{class:'btn out sm',on:{click:async()=>{if(!await askOK('Delete this saved result?'))return;await api('admin/result/delete',{id:x.id});load()}}},'Delete');
      t.append(h('tr',{},h('td',{class:'mut'},fmt(x.at)),h('td',{},x.email),h('td',{},x.label),h('td',{class:'mut'},x.hint),h('td',{},h('span',{class:'badge '+(x.outcome==='success'||x.outcome==='completed'?'':'y')},x.outcome)),h('td',{},x.has_pdf?dl:h('span',{class:'mut'},'no PDF found')),h('td',{style:'white-space:nowrap'},raw,' ',del)))});
    box.append(t)};
  load();
}
function aPrices(m){
  m.append(crumb(['Dashboard'],['Admin'],['Set Prices']),titleRow('tag','Set Prices','Admin'));
  m.append(h('p',{class:'mut',style:'margin:-8px 0 18px;max-width:780px'},'Provider price is what the API charges you. Your admin account always pays this exact price, with no markup. Agent price and Individual price are what agents and customers pay. Staff price is what your staff accounts pay: leave it empty (or 0) and staff pay the provider price. Switch a service off to hide it.'));
  const missing=Object.values(SV).filter(s=>!s.cost).length;
  const sync=h('button',{class:'btn out',on:{click:async()=>{sync.disabled=true;const x=await api('admin/sync-prices');sync.disabled=false;toast(x.msg);const r=await api('me');if(r.ok){CF=r;ME=r.user;buildPages(r.services);render()}}}},ic('swap',15),'Sync provider prices');
  m.append(h('div',{style:'display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px'},sync,missing?h('span',{class:'badge r'},missing+' services have no provider price yet'):h('span',{class:'badge'},'All provider prices set')));
  const dl=(l,u)=>h('a',{class:'btn out sm',href:u,download:''},l);
  m.append(h('div',{class:'cd pad',style:'margin-bottom:16px'},h('h3',{style:'margin:0 0 4px'},'Download price list'),h('p',{class:'mut',style:'margin:0 0 12px;font-size:13.5px'},'A ready-made list of every service and today\'s price (including data, TV and NIN modification), to send to your agents.'),h('div',{style:'display:flex;gap:8px;flex-wrap:wrap'},h('b',{style:'align-self:center;font-size:13px'},'Agents:'),dl('Word','/api/admin/export/prices?role=agent&fmt=docx'),dl('PDF','/api/admin/export/prices?role=agent&fmt=pdf'),dl('Excel','/api/admin/export/prices?role=agent&fmt=xlsx'),h('b',{style:'align-self:center;font-size:13px;margin-left:10px'},'Customers:'),dl('Word','/api/admin/export/prices?role=customer&fmt=docx'),dl('PDF','/api/admin/export/prices?role=customer&fmt=pdf'),dl('Excel','/api/admin/export/prices?role=customer&fmt=xlsx'))));
  const c=h('div',{class:'cd pad ov'}),t=h('table',{class:'tbl ptbl'},h('tr',{},['Service','Group','Provider price','Staff price','Agent price','Individual price','Margin (agent / individual)','Active','Agents only',''].map(x=>h('th',{},x))));
  Object.values(SV).forEach(s=>{const cost=h('input',{type:'number',min:0,value:s.cost||0,'aria-label':'Provider price'}),price=h('input',{type:'number',min:0,value:s.sell,'aria-label':'Agent price'}),ind=h('input',{type:'number',min:0,value:s.sellInd,'aria-label':'Individual price'}),stf=h('input',{type:'number',min:0,step:1,value:s.sellStaff||'',placeholder:s.cost?String(s.cost):'provider','aria-label':'Staff price (empty = provider price)'}),mar=h('b',{}),act=h('button',{class:'sw'+(s.active?' on':''),'aria-label':'Active',on:{click:()=>{s.active=!s.active;act.classList.toggle('on',s.active)}}}),sv=h('button',{class:'btn out sm'},'Save');
    const lk=h('button',{class:'sw'+(s.agentOnly?' on':''),'aria-label':'Agents only',on:{click:()=>{s.agentOnly=!s.agentOnly;lk.classList.toggle('on',s.agentOnly)}}});
    const calc=()=>{if(!(+cost.value)){mar.textContent='—';mar.style.color='var(--mut)';return}const d=(+price.value||0)-(+cost.value||0),d2=(+ind.value||0)-(+cost.value||0);mar.textContent=(d>=0?'':'-')+N(Math.abs(d))+' / '+(d2>=0?'':'-')+N(Math.abs(d2));mar.style.color=d>=0&&(+ind.value||0)>=(+price.value||0)?'var(--ok)':'var(--er)'};calc();cost.oninput=price.oninput=ind.oninput=calc;
    sv.onclick=async()=>{const sp=Math.floor(+stf.value||0);if(sp>0&&+cost.value>0&&sp<+cost.value&&!await askOK('The staff price ('+N(sp)+') is below the provider price ('+N(+cost.value)+'). You will lose '+N(+cost.value-sp)+' on every staff order of '+s.label+'. Save it anyway?'))return;
      const x=await api('admin/price',{key:s.key,price:price.value,priceInd:ind.value,priceStaff:stf.value,cost:cost.value,active:s.active,agentOnly:!!s.agentOnly});if(x.ok){s.sellStaff=sp>0?sp:0;s.sell=+price.value;s.sellInd=Math.max(+ind.value||0,s.sell);s.cost=+cost.value;s.agentPrice=Math.max(s.sell,s.cost);s.price=s.cost>0?s.cost:s.sell;s.staffPrice=s.sellStaff>0?s.sellStaff:(s.cost>0?s.cost:s.agentPrice);buildPages(Object.values(SV));toast(s.label+' saved')}else toast(x.msg)};
    t.append(h('tr',{},h('td',{style:'font-weight:600'},s.label),h('td',{class:'mut'},s.group),h('td',{},cost),h('td',{},stf),h('td',{},price),h('td',{},ind),h('td',{},mar),h('td',{},act),h('td',{},lk),h('td',{},sv)))});
  c.append(t);m.append(c);
}
/* ===== admin: fund an agent or customer wallet after confirming a receipt that came on WhatsApp ===== */
function fundDialog(u,done){
  const op=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join(''); // one id per dialog: pressing twice or retrying can never credit twice
  const amt=h('input',{type:'number',min:1,max:1000000,step:1,inputmode:'numeric',placeholder:'e.g. 5000'}),note=h('input',{value:'Receipt confirmed on WhatsApp',maxlength:120}),err=h('div',{class:'msg',role:'alert'});let mm,busy=false;
  const go=h('button',{class:'btn w'},ic('wallet',17),'Continue');
  const ask=()=>{const v=Number(amt.value);if(!Number.isInteger(v)||v<1||v>1000000){err.textContent='Enter a whole amount from ₦1 to ₦1,000,000.';return}if(note.value.trim().length<3){err.textContent='Write a short note.';return}err.textContent='';
    const yes=h('button',{class:'btn'},'Yes, fund wallet'),no=h('button',{class:'btn out'},'No, go back');
    const cm=h('div',{class:'modal',role:'alertdialog','aria-modal':'true','aria-label':'Confirm funding',style:'z-index:1200'},h('div',{class:'cd pad mbox'},h('h2',{style:'margin-bottom:10px'},'Are you sure?'),h('p',{style:'margin-bottom:6px'},'You are about to add ',h('b',{},N(v)),' to the wallet of ',h('b',{},u.name||u.email),' (',u.email,').'),h('p',{class:'mut'},'The money is added immediately and cannot be undone. Only continue if you have confirmed the payment in your bank account.'),h('div',{style:'margin-top:18px;display:flex;gap:10px;flex-wrap:wrap'},yes,no)));
    document.body.append(cm);no.onclick=()=>cm.remove();yes.onclick=()=>{cm.remove();run(v)};no.focus()};
  const run=async v=>{if(busy)return;busy=true;go.disabled=true;const y=await api('admin/wallet/fund',{id:u.id,amount:v,note:note.value,opId:op});busy=false;go.disabled=false;
    if(y.ok){u.bal=y.bal;mm.remove();toast(y.msg);if(done)done(y)}else err.textContent=y.msg};
  go.onclick=ask;
  mm=modal('Fund wallet',h('p',{class:'mut',style:'margin-bottom:12px'},(u.name||u.email)+' · '+u.email+(u.phone?' · '+u.phone:'')),h('div',{class:'fbal'},h('span',{class:'mut'},'Current balance'),h('b',{},N(u.bal))),h('label',{class:'lbl'},'Amount to add (₦)'),h('div',{class:'ig'},ic('wallet',17),amt),h('label',{class:'lbl'},'Note (kept in the record)'),h('div',{class:'ig'},ic('file',17),note),err,go);
  setTimeout(()=>amt.focus(),50);
}
/* ===== admin: take money out of a wallet (mistakes, wrong transfers). Works for every user, including yourself ===== */
function deductDialog(u,done){
  const op=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
  const amt=h('input',{type:'number',min:1,max:1000000,step:1,inputmode:'numeric',placeholder:'e.g. 5000'}),note=h('input',{placeholder:'e.g. Funded by mistake',maxlength:120}),err=h('div',{class:'msg',role:'alert'});let mm,busy=false;
  const go=h('button',{class:'btn w'},ic('wallet',17),'Continue');
  const ask=()=>{const v=Number(amt.value);if(!Number.isInteger(v)||v<1||v>1000000){err.textContent='Enter a whole amount from ₦1 to ₦1,000,000.';return}if(v>u.bal){err.textContent='This wallet only has '+N(u.bal)+'.';return}if(note.value.trim().length<3){err.textContent='Write a short reason.';return}err.textContent='';
    const yes=h('button',{class:'btn'},'Yes, deduct'),no=h('button',{class:'btn out'},'No, go back');
    const cm=h('div',{class:'modal',role:'alertdialog','aria-modal':'true','aria-label':'Confirm deduction',style:'z-index:1200'},h('div',{class:'cd pad mbox'},h('h2',{style:'margin-bottom:10px'},'Are you sure?'),h('p',{style:'margin-bottom:6px'},'You are about to remove ',h('b',{},N(v)),' from the wallet of ',h('b',{},u.name||u.email),' (',u.email,').'),h('p',{class:'mut'},'The money is taken out immediately. It is recorded with your reason.'),h('div',{style:'margin-top:18px;display:flex;gap:10px;flex-wrap:wrap'},yes,no)));
    document.body.append(cm);no.onclick=()=>cm.remove();yes.onclick=()=>{cm.remove();run(v)};no.focus()};
  const run=async v=>{if(busy)return;busy=true;go.disabled=true;const y=await api('admin/wallet/deduct',{id:u.id,amount:v,note:note.value,opId:op});busy=false;go.disabled=false;
    if(y.ok){u.bal=y.bal;mm.remove();if(u.email===ME.email)setBal(y.bal);toast(y.msg);if(done)done(y)}else err.textContent=y.msg};
  go.onclick=ask;
  mm=modal('Deduct from wallet',h('p',{class:'mut',style:'margin-bottom:12px'},(u.name||u.email)+' · '+u.email+(u.phone?' · '+u.phone:'')),h('div',{class:'fbal'},h('span',{class:'mut'},'Current balance'),h('b',{},N(u.bal))),h('label',{class:'lbl'},'Amount to deduct (₦)'),h('div',{class:'ig'},ic('wallet',17),amt),h('label',{class:'lbl'},'Reason (kept in the record)'),h('div',{class:'ig'},ic('file',17),note),err,go);
  setTimeout(()=>amt.focus(),50);
}
function aFund(m){
  m.append(crumb(['Dashboard'],['Admin'],['Fund Wallet']),titleRow('wallet','Fund or Deduct Wallet','Admin'));
  m.append(h('p',{class:'mut',style:'margin:-8px 0 16px;max-width:780px'},'Made a mistake? Use Deduct to take money back out of any wallet, including your own. When a receipt arrives on WhatsApp and you have confirmed the money in your bank account, find the agent or customer here and type the amount to add to their wallet. Every funding is recorded with your note.'));
  const s=h('input',{placeholder:'Search by name, email or phone',autocomplete:'off','aria-label':'Search users'}),list=h('div',{class:'ulist',style:'margin-top:16px'});
  const load=async()=>{const q=s.value.trim(),r=await api('admin/users',{q});list.replaceChildren();
    if(!r.rows||!r.rows.length){list.append(emptyBox('users','No users found','Try a different name, email or phone number.'));return}
    r.rows.slice(0,60).forEach(u=>{const self=u.email===ME.email,ok=u.active&&!self;
      list.append(h('div',{class:'cd pad urow'},h('div',{class:'uinfo'},h('b',{},u.name||'No name'),h('span',{class:'mut'},u.email),h('span',{class:'mut'},u.phone||'No phone'),h('div',{class:'ubadges'},h('span',{class:'badge '+(u.agent_status==='approved'||u.agent_status==='staff'?'':'y')},u.agent_status==='staff'?'Staff':u.agent_status==='approved'?'Agent':'Customer'),u.active?null:h('span',{class:'badge r'},'Suspended'))),
        h('div',{class:'uact'},h('button',{class:'btn out',on:{click:()=>customerDialog(u.id)}},'View details'),h('div',{class:'ubal'},h('small',{class:'mut'},'Balance'),h('b',{},N(u.bal))),h('button',{class:'btn',disabled:ok?null:'',on:{click:()=>fundDialog(u,()=>load())}},ic('plus',16),'Fund wallet'),h('button',{class:'btn out',disabled:u.bal>0?null:'',on:{click:()=>deductDialog(u,()=>load())}},ic('wallet',16),self?'Deduct (mine)':'Deduct'))))})};
  let tm;s.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(load,300)});
  m.append(h('div',{class:'ig',style:'max-width:520px'},ic('search',16),s),list);load();
}
/* admin: everything about one customer on one screen */
async function customerDialog(id){
  const r=await api('admin/user/details',{id});if(!r.ok)return toast(r.msg||'Could not load this customer.');
  const u=r.user,when=v=>v?fmt(v):'—',role=u.agent_status==='staff'?'Staff':u.agent_status==='approved'?'Agent':'Customer';
  const pairs=list=>h('table',{class:'tbl kv'},list.map(([k,v])=>h('tr',{},h('th',{style:'text-align:left;white-space:nowrap'},k),h('td',{style:'word-break:break-word'},v==null||v===''?'—':String(v)))));
  const sec=(title,head,rows)=>h('details',{style:'margin-top:12px'},h('summary',{style:'cursor:pointer;font-weight:700'},title+' ('+rows.length+')'),rows.length?h('div',{class:'ov',style:'overflow:auto'},h('table',{class:'tbl'},h('tr',{},head.map(x=>h('th',{},x))),rows.map(row=>h('tr',{},row.map(c=>h('td',{},c==null||c===''?'—':String(c))))))):h('p',{class:'mut'},'Nothing yet.'));
  const tel=String(u.phone||'').replace(/^0/,'234').replace(/\D/g,'');
  const box=h('div',{style:'max-height:65vh;overflow:auto'},
    h('div',{style:'display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px'},u.phone?h('a',{class:'btn out sm',href:'tel:'+u.phone},'Call'):null,tel?h('a',{class:'btn out sm',href:'https://wa.me/'+tel,target:'_blank',rel:'noopener'},'WhatsApp'):null,h('a',{class:'btn out sm',href:'mailto:'+u.email},'Email')),
    pairs([['Name',u.name],['Email',u.email],['Phone',u.phone],['Account type',role],['Status',u.active?'Active':'Suspended'],['Joined',when(u.created)],['Accepted terms',when(u.agreed_at)],['Email confirmed','email_verified' in u?(u.email_verified?'Yes':'No'):'—'],['Two-step login',u.totp_on?'On':'Off'],['Last login',when(u.last_login)],['Last active',when(u.last_seen)],['Last page',u.last_page],['Wallet balance',N(u.bal)],['Total funded',N(r.money.funded)],['Total spent',N(r.money.spent)]]),
    r.agent.map((a,i)=>h('details',{style:'margin-top:12px',open:i?null:''},h('summary',{style:'cursor:pointer;font-weight:700'},'Business details ('+a.status+')'),pairs([['Business',a.business],['Phone',a.phone],['Address',a.address],['State',a.state],['CAC / licence',a.regno],['Applied',when(a.at)],['Reason if rejected',a.reason]]),a.has_doc?h('a',{class:'btn out sm',href:'/api/admin/agent/'+a.id+'/doc',target:'_blank',rel:'noopener'},'View ID document'):null)),
    sec('Transactions',['Date','Service','Amount','Status'],r.tx.map(x=>[when(x.at),x.svc,N(x.amt),x.status])),
    sec('Agency requests',['Date','Service','Fee','Status'],r.requests.map(x=>[when(x.at),x.label,N(x.price),x.status])),
    sec('NIN modification jobs',['Date','Reference','Service','Fee','Status'],r.jobs.map(x=>[when(x.at),x.ref,x.label,N(x.price),x.status])),
    sec('Bank transfers',['Date','Reference','Amount','Credited','Status'],r.deposits.map(x=>[when(x.at),x.ref,N(x.amt),x.credited?N(x.credited):'—',x.status])),
    sec('Paystack payments',['Date','Reference','Amount','Status'],r.paystack.map(x=>[when(x.at),x.ref,N(x.amt),x.status])),
    sec('Money sent and received',['Date','Reference','Direction','Other person','Amount'],r.sent.map(x=>[when(x.at),x.ref,x.out?'Sent':'Received',x.other,N(x.amt)])),
    sec('Enrolment bookings',['Date','Reference','Type','Name','Phone','Visit day','Status'],r.bookings.map(x=>[when(x.at),x.ref,x.kind,x.name,x.phone,x.day?String(x.day).slice(0,10):'',x.status])),
    sec('Support tickets',['Date','Subject','Status'],r.tickets.map(x=>[when(x.at),x.subject,x.status])));
  const md=modal(u.name||u.email,box);md.querySelector('.mbox').style.maxWidth='760px';
}
function aUsers(m){
  m.append(crumb(['Dashboard'],['Admin'],['Users']),titleRow('users','Users','Admin'));
  const s=h('input',{placeholder:'Search by name, email or phone',autocomplete:'off'}),list=h('div',{class:'cd pad ov',style:'margin-top:20px'});
  const pickOne=(opts,label)=>{const e=h('select',{'aria-label':label},opts.map(([v,t])=>h('option',{value:v},t)));e.onchange=()=>load();return e};
  const show=pickOne([['all','Everyone'],['online','Online now'],['today','Active in last 24 hours'],['away','Away 30 days or more'],['never','Never funded wallet'],['unfinished','Started payment, never finished']],'Show'),
    by=pickOne([['joined','Date joined'],['active','Last active'],['name','Name'],['email','Email'],['balance','Wallet balance'],['funded','Total funded']],'Sort by'),
    order=pickOne([['desc','Descending (newest / highest first)'],['asc','Ascending (oldest / lowest / A to Z)']],'Order'),count=h('span',{class:'badge'});
  const load=async()=>{const r=await api('admin/users',{q:s.value,show:show.value,sort:by.value,dir:order.value});list.replaceChildren();
    count.textContent=r.online==null?'':r.online+' online now';count.hidden=r.online==null;
    if(!r.rows||!r.rows.length){list.append(emptyBox('users','No users found','Try a different search or filter.'));return}
    const bl=await api('admin/p2p/blocked');const blocked=new Set(bl&&bl.ok?bl.ids:[]);
    const t=h('table',{class:'tbl utbl','data-sort':'off'},h('tr',{},['Name','Email','Phone','Balance','Funded','Joined','Last active','Last page','Status','Agent',''].map(x=>h('th',{},x))));
    r.rows.forEach(u=>{const self=u.email===ME.email;
      const st=h('button',{class:'btn out sm',disabled:self?'':null,on:{click:async()=>{const x=await api('admin/user/status',{id:u.id,active:!u.active});toast(x.msg);if(x.ok)load()}}},u.active?'Suspend':'Activate');
      const fb=u.active&&!self?h('button',{class:'btn sm',on:{click:()=>fundDialog(u,()=>load())}},'Fund wallet'):null;
      const stf=u.agent_status==='staff';
      const sb=!self?h('button',{class:'btn out sm',on:{click:async()=>{if(!await askOK(stf?'Remove staff access from '+u.email+'?':'Make '+u.email+' a staff account? It pays the staff price (the provider price unless you set one under Set Prices) and has no admin access.'))return;const x=await api('admin/user/staff',{id:u.id,staff:!stf});toast(x.msg);if(x.ok)load()}}},stf?'Remove staff':'Make staff'):null;
      const ag=stf?null:h('button',{class:'btn out sm',on:{click:async()=>{const x=await api('admin/user/agent',{id:u.id,status:u.agent_status==='approved'?'none':'approved'});toast(x.msg);if(x.ok)load()}}},u.agent_status==='approved'?'Remove agent':'Make agent');
      const t2=u.totp_on&&!self?h('button',{class:'btn out sm',on:{click:async()=>{if(!await askOK('Turn off two-step login for '+u.email+'?\n\nOnly do this after you have confirmed it is really the owner (registered email, phone number, recent transactions). The user will be signed out on every device and notified.'))return;const x=await api('admin/user/2fa-reset',{id:u.id});toast(x.msg);if(x.ok)load()}}},'Reset 2-step'):null;
      const bk=!self&&bl&&bl.ok&&!(u.email===ME.email)?h('button',{class:'btn out sm',on:{click:async()=>{const on=!blocked.has(u.id);if(!await askOK((on?'Stop ':'Allow ')+u.email+(on?' from sending money to other users? They can still receive money and use everything else.':' to send money to other users again?')))return;const x=await api('admin/p2p/block',{id:u.id,blocked:on});toast(x.msg);if(x.ok)load()}}},blocked.has(u.id)?'Allow sending':'Block sending'):null;
      const rs=h('button',{class:'btn out sm',on:{click:async()=>{if(!await askOK('Set a temporary password for '+u.email+'?'))return;const x=await api('admin/user/reset',{id:u.id});if(x.ok)modal('Temporary password',h('p',{class:'mut'},'Share this with '+u.email+' privately. They can change it under Profile Settings.'),h('div',{class:'ig',style:'margin-top:12px'},ic('lock'),h('input',{readonly:'',value:x.temp})));else toast(x.msg)}}},'Reset password');
      t.append(h('tr',{},h('td',{},h('button',{class:'btn out sm',title:'View full details',on:{click:()=>customerDialog(u.id)}},u.name||'View details')),h('td',{},u.email),h('td',{class:'mut'},u.phone||'—'),h('td',{style:'font-weight:700'},N(u.bal)),h('td',{},N(u.funded)),h('td',{class:'mut'},u.created?fmt(u.created):'—'),h('td',{class:'mut',style:'white-space:nowrap',title:u.last_login?'Last login: '+fmt(u.last_login):''},u.online?h('span',{class:'badge'},'● Online'):r.seen===false?h('span',{title:'Run supabase/8-last-active.sql in Supabase once to turn this on'},'Setup needed'):u.last_seen||u.last_login?fmt(u.last_seen||u.last_login):'Not yet'),h('td',{class:'mut',title:u.last_page_at?fmt(u.last_page_at):''},u.last_page?FUNNEL.say(u.last_page):'—'),h('td',{},h('span',{class:'badge '+(u.active?'':'r')},u.active?'Active':'Suspended')),h('td',{},h('span',{class:'badge '+(u.agent_status==='approved'||u.agent_status==='staff'?'':u.agent_status==='pending'?'y':'r')},u.agent_status==='staff'?'staff':u.agent_status==='approved'?'verified':u.agent_status==='pending'?'waiting':u.agent_status==='rejected'?'rejected':'not verified')),h('td',{style:'display:flex;gap:8px;flex-wrap:wrap'},fb,st,rs,t2,bk,sb,ag)))});
    list.append(t)};
  let tm;s.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(load,300)});
  m.append(h('div',{class:'ig',style:'max-width:420px'},ic('search',16),s),h('div',{class:'sortbar'},h('label',{},'Show ',show),h('label',{},'Sort by ',by),h('label',{},'Order ',order),count),list);load();
}
function showCodes(c,codes,done){ // the 8 recovery codes are shown ONCE: save them, they are never shown again
  const txt=codes.join('\n'),ok=h('input',{type:'checkbox','aria-label':'I saved my recovery codes'}),fin=h('button',{class:'btn',disabled:''},'Done');
  ok.onchange=()=>{fin.disabled=!ok.checked};fin.onclick=done;
  const dl=h('button',{class:'btn out',type:'button'},ic('copy',16),'Copy all');dl.onclick=()=>copyTxt(txt);
  c.replaceChildren(h('h3',{style:'margin:0 0 8px'},'Your recovery codes'),h('p',{class:'mut',style:'margin:0 0 12px'},'If you lose your phone, each code lets you sign in ONCE without the authenticator app. Save them now (a screenshot, a password manager or paper). They are not shown again.'),
    h('div',{class:'cd pad',style:'font-family:ui-monospace,monospace;font-size:16px;line-height:2;letter-spacing:1px;display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:0 14px;margin-bottom:12px'},codes.map(x=>h('div',{},x))),
    h('div',{style:'display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px'},dl),h('label',{style:'display:flex;gap:8px;align-items:center;margin-bottom:12px'},ok,'I have saved these codes'),fin);
}
function twofaCard(m){
  const c=h('div',{class:'cd pad',style:'max-width:620px;margin-top:20px'});m.append(c);
  const head=()=>[h('h3',{style:'margin:0 0 8px'},'Two-step login'),h('span',{class:'badge '+(CF.twofa?'':'y')},CF.twofa?'On':'Off')];
  const draw=()=>{
    const msg=h('div',{class:'msg',role:'alert'});
    if(CF.twofa){
      const pw=h('input',{type:'password',placeholder:'Your password',autocomplete:'current-password'}),cd=h('input',{placeholder:'6-digit code or a recovery code',maxlength:12,autocomplete:'off'}),b=h('button',{class:'btn out'},'Turn off'),rc=h('div',{style:'margin:16px 0 4px'});
      b.onclick=async()=>{const x=await api('2fa/disable',{pass:pw.value,code:cd.value});if(x.ok){CF.twofa=false;toast(x.msg);draw()}else msg.textContent=x.msg};
      c.replaceChildren(...head(),h('p',{class:'mut',style:'margin:12px 0'},'Signing in needs your password and a 6-digit code from your authenticator app.'),h('div',{class:'ig'},ic('lock'),pw),h('div',{style:'height:10px'}),h('div',{class:'ig'},ic('shield'),cd),msg,b,rc);
      api('2fa/recovery/status').then(r=>{if(!r.ok||!r.ready)return;const mk=h('button',{class:'btn out sm',type:'button'},'Make new recovery codes');mk.onclick=()=>{if(!pw.value||!cd.value.trim()){msg.textContent='Type your password and a current 6-digit authenticator code above, then press the button again.';return}mk.disabled=true;api('2fa/recovery/new',{pass:pw.value,code:cd.value}).then(x=>{mk.disabled=false;if(x.ok)showCodes(c,x.codes,draw);else msg.textContent=x.msg})};rc.replaceChildren(h('hr',{style:'border:0;border-top:1px solid var(--bd,#2a2a2a);margin:14px 0'}),h('b',{},'Recovery codes: '+r.left+' left'),h('p',{class:'mut',style:'margin:6px 0 10px'},r.left?'Use one if you lose your phone. Each works once.':'You have none left. Make new ones now.'),mk)});return;
    }
    const b=h('button',{class:'btn'},'Set up two-step login');
    b.onclick=async()=>{const x=await api('2fa/setup');if(!x.ok){msg.textContent=x.msg;return}
      const cd=h('input',{placeholder:'6-digit code',inputmode:'numeric',maxlength:7,autocomplete:'off'}),m2=h('div',{class:'msg',role:'alert'}),go=h('button',{class:'btn'},'Turn on');
      go.onclick=async()=>{const y=await api('2fa/enable',{code:cd.value});if(y.ok){CF.twofa=true;toast(y.msg);if(y.codes&&y.codes.length)showCodes(c,y.codes,draw);else draw()}else m2.textContent=y.msg};
      c.replaceChildren(...head(),h('ol',{class:'mut',style:'padding-left:18px;margin:12px 0'},['Install Google Authenticator, Microsoft Authenticator or Authy on your phone.','Add an account and choose "Enter a setup key" (or tap the link below on your phone).','Type this key (spaces do not matter), then enter the 6-digit code it shows.'].map(t=>h('li',{style:'margin:4px 0'},t))),
        h('div',{class:'ig'},ic('lock'),h('input',{readonly:'',value:x.secret.match(/.{1,4}/g).join(' ')}),h('button',{'aria-label':'Copy key',on:{click:()=>copyTxt(x.secret)}},ic('copy',16))),
        h('p',{class:'mut',style:'margin:10px 0'},'On your phone: ',h('a',{href:x.url,style:'color:var(--y)'},'open in authenticator app')),
        h('label',{class:'lbl'},'Code from the app'),h('div',{class:'ig'},ic('shield'),cd),m2,go)};
    c.replaceChildren(...head(),h('p',{class:'mut',style:'margin:12px 0'},'Adds a 6-digit code from your phone to your sign-in. Strongly recommended: it protects your wallet and data even if your password leaks. Keep a safe note of your setup key in case you lose your phone.'),msg,b);
  };draw();
}
function aSettings(m){
  m.append(crumb(['Dashboard'],['Admin'],['Support Settings']),titleRow('gear','Support Settings','Admin'));
  const wa=h('input',{value:CF.whatsapp||'',placeholder:'2348012345678',inputmode:'numeric'}),msg=h('div',{class:'msg',role:'alert'}),b=h('button',{class:'btn'},'Save settings');
  b.onclick=async()=>{const x=await api('admin/settings',{whatsapp:wa.value});msg.className='msg'+(x.ok?' good':'');msg.textContent=x.msg;if(x.ok)CF.whatsapp=wa.value.replace(/\D/g,'')};
  const hook=location.origin+'/api/paystack/webhook';
  m.append(h('div',{class:'cd pad',style:'max-width:620px'},h('label',{class:'lbl',style:'margin-top:0'},'Support WhatsApp number (country code, no +)'),h('div',{class:'ig'},ic('wa'),wa),msg,b),
    h('div',{class:'cd pad',style:'max-width:620px;margin-top:20px'},h('h3',{style:'margin:0 0 8px'},'Paystack'),h('span',{class:'badge '+(CF.paystack?'':'r')},CF.paystack?'Key is set':'Key is not set'),
      h('p',{class:'mut',style:'margin:12px 0 8px'},'In your Paystack dashboard, set this as the webhook URL:'),h('div',{class:'ig'},ic('globe'),h('input',{readonly:'',value:hook}),h('button',{'aria-label':'Copy',on:{click:()=>copyTxt(hook)}},ic('copy',16)))));
  const act=h('input',{type:'checkbox'}),actCard=h('div',{class:'cd pad',style:'max-width:620px;margin-top:20px'},h('h3',{style:'margin:0 0 8px'},'Recent activity popup'),h('p',{class:'mut',style:'margin-bottom:10px'},'Shows visitors real payments and completed services from the last 3 days, with no names. When nothing has happened, nothing shows.'),h('label',{class:'optt'},act,'Show the popup'));
  api('admin/activity').then(x=>{act.checked=!!x.on});act.onchange=async()=>{const x=await api('admin/activity',{on:act.checked});if(x.ok)toast(x.on?'Popup is on.':'Popup is off.')};m.append(actCard);
  const box=h('textarea',{rows:5,style:'width:100%',placeholder:'24/12/2026, nin enrolment, 5000, R0012\n25/12/2026, photo, 20000, R0013'}),note=h('p',{class:'mut',role:'status',style:'margin:8px 0;white-space:pre-line'}),saved=h('div'),add=h('button',{class:'btn'},'Add records');
  const office=async body=>{const x=await api('admin/activity/office',body);if(!x.ok){note.textContent=x.msg;return}
    note.textContent=(body.lines||body.file?x.added+' added.'+(x.bad.length?'\n'+x.bad.join('\n'):'')+'\n':'')+'Services you can type: '+x.kinds.join(', ')+'.';if(body.lines&&!x.bad.length)box.value='';
    saved.replaceChildren(...x.rows.map(r=>h('div',{class:'rowk'},h('span',{},r.day+' · '+r.what+(r.amt?' · '+N(r.amt):'')+' · '+r.ref),h('button',{class:'btn out sm',on:{click:()=>office({remove:r.ref})}},'Remove'))))};
  add.onclick=()=>office({lines:box.value});
  const file=h('input',{type:'file',accept:'.xlsx,.csv','aria-label':'Excel file of office records',style:'display:block;margin:6px 0'});
  file.onchange=()=>{const f=file.files[0];if(!f)return;if(f.size>2e6){note.textContent='That file is too big. Keep it under 2 MB.';return}const fr=new FileReader();fr.onload=async()=>{note.textContent='Reading your file…';await office({file:fr.result});file.value=''};fr.readAsDataURL(f)};
  const sample=h('button',{class:'btn out sm',type:'button',on:{click:()=>h('a',{href:URL.createObjectURL(new Blob(['Date,Service,Amount,Receipt number\n'],{type:'text/csv'})),download:'office-records-template.csv'}).click()}},'Download template');office({});
  const mbox=h('textarea',{rows:5,style:'width:100%',placeholder:'NIN slip download is available on your dashboard'}),mnote=h('p',{class:'mut',role:'status',style:'margin:8px 0;white-space:pre-line'}),msave=h('button',{class:'btn'},'Save messages');
  const msgs=async body=>{const x=await api('admin/activity/messages',body);if(!x.ok){mnote.textContent=x.msg;return}if(!x.bad.length)mbox.value=x.list.join('\n');mnote.textContent=body.lines==null?'':x.list.length+' saved.'+(x.bad.length?'\n'+x.bad.join('\n'):'')};
  msave.onclick=()=>msgs({lines:mbox.value});msgs({});
  actCard.append(h('h4',{style:'margin:14px 0 4px'},'Your messages'),h('p',{class:'mut',style:'margin-bottom:8px'},'One per line: offers, price promos, services. They show in the popup as "From DEBONE".'),mbox,msave,mnote);
  actCard.append(h('h4',{style:'margin:14px 0 4px'},'Office records'),h('p',{class:'mut',style:'margin-bottom:8px'},'Real sales and services only, one per line: date, service, amount, receipt number. Leave the amount empty if you prefer. Records show for 14 days. Receipt numbers are never shown to visitors.'),box,add,h('p',{class:'mut',style:'margin:14px 0 4px'},'Or upload an Excel (.xlsx) or CSV file with four columns: Date, Service, Amount, Receipt number.'),file,sample,note,saved);
  twofaCard(m);
}
async function aTransfers(m){
  const dva=h('div',{});accountSettings(dva);
  m.append(crumb(['Dashboard'],['Admin'],['Bank Transfers']),titleRow('bank','Bank Transfers','Admin'));
  m.append(h('p',{class:'mut',style:'margin:-8px 0 16px;max-width:780px'},'Customers send money to your account, then upload the receipt or send it on WhatsApp. Check your bank alert, then approve (the wallet is credited once) or reject with a reason. To credit someone directly, use Fund Wallet.'));
  const set=h('div',{class:'cd pad',style:'margin-bottom:18px'}),list=h('div',{class:'cd pad ov'});m.append(dva,set,list);
  let filter='review';
  async function drawSettings(){
    const r=await api('admin/bank');if(!r.ok)return;set.replaceChildren(h('h3',{style:'margin-bottom:4px'},'Where customers send money'),h('p',{class:'mut',style:'margin-bottom:14px;font-size:13px'},'These details are shown to customers on the transfer page. Fill at least one account.'));
    const rows=r.accounts.map((a,i)=>({bank:h('input',{placeholder:'Bank (e.g. OPay)',value:a.bank}),name:h('input',{placeholder:'Account name',value:a.name}),number:h('input',{placeholder:'Account number',value:a.number,inputmode:'numeric',maxlength:20})}));
    rows.forEach((x,i)=>set.append(h('div',{class:'bkrow'},h('b',{style:'min-width:70px'},'Account '+(i+1)),x.bank,x.name,x.number)));
    const msg=h('div',{class:'msg',role:'alert'}),sv=h('button',{class:'btn'},'Save bank details');sv.onclick=async()=>{sv.disabled=true;const x=await api('admin/bank/save',{accounts:rows.map(z=>({bank:z.bank.value,name:z.name.value,number:z.number.value}))});sv.disabled=false;msg.className='msg'+(x.ok?' good':'');msg.textContent=x.msg;if(x.ok){const me=await api('me');if(me.ok){CF=me}}};
    const ps=h('div',{class:'psrow'},h('div',{},h('b',{},'Paystack for customers: '),h('span',{class:'badge '+(r.paystackOn?'':'y')},r.paystackOn?'Available':'Temporarily unavailable'),h('p',{class:'mut',style:'font-size:12.5px;margin-top:4px'},r.paystackKey?'When off, customers who choose Paystack see “temporarily unavailable” and are pointed to bank transfer.':'Add PAYSTACK_SECRET to your .env file before you can turn Paystack on.')),
      h('button',{class:'btn out',disabled:!r.paystackKey&&!r.paystackOn,on:{click:async()=>{const x=await api('admin/paystack',{on:!r.paystackOn});toast(x.msg);if(x.ok){const me=await api('me');if(me.ok)CF=me;drawSettings()}}}},r.paystackOn?'Turn off':'Turn on'));
    const bk=h('div',{class:'psrow'},h('div',{},h('b',{},'Bank transfer for customers: '),h('span',{class:'badge '+(r.bankOn?'':'y')},r.bankOn?'Available':'Off'),h('p',{class:'mut',style:'font-size:12.5px;margin-top:4px'},r.bankOn?'When you turn this off, customers only pick an amount and press Continue to pay. They are taken to the online payment page and the word Paystack is not shown to them. Bank transfers already started can still be finished.':'Customers now only pick an amount and pay online. Turn this on to let them pay by bank transfer again.')),
      h('button',{class:'btn out',on:{click:async()=>{const x=await api('admin/banktransfer',{on:!r.bankOn});toast(x.msg);if(x.ok){const me=await api('me');if(me.ok)CF=me;drawSettings()}}}},r.bankOn?'Turn off':'Turn on'));
    set.append(msg,sv,h('hr',{class:'sep'}),bk,h('hr',{class:'sep'}),ps);
  }
  const TAB=h('div',{class:'qa',style:'margin-bottom:14px'});
  async function drawList(){
    const r=await api('admin/transfers');list.replaceChildren();TAB.replaceChildren(...[['review','Needs action'],['all','All']].map(([k,l])=>h('button',{class:'tab'+(filter===k?' on':''),on:{click:()=>{filter=k;drawList()}}},l)));list.append(TAB);
    if(!r.rows)return list.append(h('p',{},r.msg||'Could not load.'));
    const rows=r.rows.filter(x=>filter==='all'||['proof_uploaded','whatsapp_sent','awaiting_proof'].includes(x.status));
    if(!rows.length)return list.append(emptyBox('bank',filter==='all'?'No transfers yet':'Nothing waiting','New transfers appear here when customers upload receipts.'));
    const t=h('table',{class:'tbl'},h('tr',{},['Updated','Customer','Reference','Amount','Status','Receipt',''].map(x=>h('th',{},x))));
    rows.forEach(x=>{const s=TSTAT[x.status]||[x.status,''],open=['awaiting_transfer','awaiting_proof','proof_uploaded','whatsapp_sent','rejected'].includes(x.status),ph=x.phone?'234'+String(x.phone).replace(/\D/g,'').replace(/^0/,''):'';
      const rc=x.status==='whatsapp_sent'?h('div',{},h('span',{class:'badge y'},ic('wa',13),'WhatsApp'),ph?h('a',{href:'https://wa.me/'+ph+'?text='+encodeURIComponent('Hello, about your payment ref '+x.ref+' (₦'+x.amt+')'),target:'_blank',rel:'noopener',class:'btn out sm',style:'margin-top:6px'},'Open chat'):null):x.has_proof?h('a',{href:'/api/admin/transfer/'+x.ref+'/receipt',target:'_blank',rel:'noopener',class:'btn out sm'},ic('receipt',14),'View'):h('span',{class:'mut'},'none');
      const ap=h('button',{class:'btn sm',on:{click:()=>approve(x)}},'Approve'),rj=h('button',{class:'btn out sm',on:{click:()=>reject(x)}},'Reject');
      t.append(h('tr',{},h('td',{class:'mut'},fmt(x.upd)),h('td',{},x.email||'-'),h('td',{class:'mono'},x.ref),h('td',{style:'font-weight:700'},N(x.status==='approved'&&x.credited?x.credited:x.amt)),h('td',{},h('span',{class:'badge '+s[1]},s[0]),x.dup?h('div',{style:'color:var(--er);font-size:11.5px;margin-top:4px'},'Same receipt as '+x.dup):null),h('td',{},rc),h('td',{style:'white-space:nowrap'},open?[ap,' ',x.status==='rejected'?null:rj]:null)))});
    list.append(t);
  }
  function approve(x){
    const amt=h('input',{type:'number',min:1,value:x.amt,inputmode:'numeric'}),err=h('div',{class:'msg',role:'alert'});let mm;
    const go=h('button',{class:'btn'},'Approve and credit wallet');
    const ask=()=>{const v=Number(amt.value);if(!Number.isInteger(v)||v<1){err.textContent='Enter the amount you received.';return}err.textContent='';
      const yes=h('button',{class:'btn'},'Yes, approve'),no=h('button',{class:'btn out'},'No, go back');
      const cm=h('div',{class:'modal',role:'alertdialog','aria-modal':'true','aria-label':'Confirm approval',style:'z-index:1200'},h('div',{class:'cd pad mbox'},h('h2',{style:'margin-bottom:10px'},'Are you sure?'),h('p',{style:'margin-bottom:6px'},'You are about to approve ',h('b',{},N(v)),' for ',h('b',{},x.email||'this customer'),' (',x.ref,').'),h('p',{class:'mut'},'This credits their wallet immediately and cannot be undone. Only continue if you have seen the money in your bank account.'),h('div',{style:'margin-top:18px;display:flex;gap:10px;flex-wrap:wrap'},yes,no)));
      document.body.append(cm);no.onclick=()=>cm.remove();yes.onclick=()=>{cm.remove();run()};no.focus()};
    go.onclick=ask;
    const run=async()=>{go.disabled=true;let y=await api('admin/transfer/approve',{ref:x.ref,amount:Number(amt.value)});
      if(!y.ok&&y.dup&&await askOK(y.msg+'\n\nApprove anyway?'))y=await api('admin/transfer/approve',{ref:x.ref,amount:Number(amt.value),force:true});
      go.disabled=false;if(y.ok){mm.remove();toast(y.msg);drawList()}else err.textContent=y.msg};
    const img=x.has_proof&&/^image\//.test(x.proof_mime||'')?h('img',{src:'/api/admin/transfer/'+x.ref+'/receipt',alt:'Receipt',class:'rcpt'}):null;
    mm=modal('Approve '+x.ref,h('p',{class:'mut',style:'margin-bottom:12px'},(x.email||'Customer')+' asked to fund '+N(x.amt)+'. '+(x.status==='whatsapp_sent'?'The receipt was sent on WhatsApp: find it in your chat and check your bank alert first.':'Check your bank alert first.')),img,h('label',{class:'lbl'},'Amount you actually received (₦)'),h('div',{class:'ig'},ic('wallet',17),amt),err,go);
  }
  function reject(x){
    const why=h('textarea',{rows:3,placeholder:'Tell the customer why (they will see this)',maxlength:300}),err=h('div',{class:'msg',role:'alert'});let mm;
    const go=h('button',{class:'btn'},'Reject receipt');go.onclick=async()=>{go.disabled=true;const y=await api('admin/transfer/reject',{ref:x.ref,reason:why.value});go.disabled=false;if(y.ok){mm.remove();toast(y.msg);drawList()}else err.textContent=y.msg};
    mm=modal('Reject '+x.ref,h('p',{class:'mut',style:'margin-bottom:12px'},'The customer can upload a new receipt.'),why,err,go);
  }
  drawSettings();drawList();
}
function outreachCards(){
  const box=h('div'),card=(title,text,...btns)=>h('div',{class:'cd pad',style:'margin-bottom:16px'},h('b',{},title),h('p',{class:'mut',style:'margin:6px 0 12px'},text),h('div',{style:'display:flex;gap:10px;flex-wrap:wrap'},btns));
  const loop=async(path,b)=>{b.disabled=true;let x;do{x=await api(path,{});if(x.ok&&x.left)b.textContent='Sending… '+x.left+' left'}while(x.ok&&x.left);toast(x.ok?'Emails sent':x.msg);draw()};
  const draw=async()=>{const u=await api('admin/unpaid/get'),g=await api('admin/bonus/get');if(!u.ok||!g.ok)return;
    const rem=h('button',{class:'btn sm',disabled:!u.count||!u.mailReady?'':null,on:{click:async()=>{if(await askOK('Email '+u.count+' people who started a payment and did not pay?'))loop('admin/unpaid/send',rem)}}},'Email '+u.count+' people');
    const give=h('button',{class:'btn sm',disabled:g.count&&g.ready?null:'',on:{click:async()=>{if(!await askOK('Credit ₦100 to '+g.count+' users? This costs '+N(g.total)+' and cannot be undone.'))return;give.disabled=true;const x=await api('admin/bonus/give',{});toast(x.msg);draw()}}},'Give ₦100 to '+g.count+' users');
    const tell=h('button',{class:'btn out sm',on:{click:()=>loop('admin/bonus/mail',tell)}},'Email '+g.emails+' credited users');
    box.replaceChildren(card('Unfinished payments',!u.mailReady?'Set up your email service first.':!u.cron?'Automatic sending needs CRON_SECRET in your hosting settings.':'Automatic sending is '+(u.auto?'ON':'OFF')+'. Recent attempts get the usual follow-up. Attempts older than 30 days get one email, then one more after 7 days.',h('button',{class:'btn out sm',on:{click:async()=>{await api('admin/unpaid/auto',{on:!u.auto});draw()}}},u.auto?'Turn automatic off':'Turn automatic on'),rem),
      card('Welcome bonus',g.ready?'New sign-ups get ₦100: '+(g.signup?'ON':'OFF')+'. Existing users not yet credited cost up to '+N(g.total)+'. One per person.':'First run supabase/17-bonus.sql in Supabase.',h('button',{class:'btn out sm',on:{click:async()=>{await api('admin/bonus/signup',{on:!g.signup});draw()}}},g.signup?'Stop for new sign-ups':'Start for new sign-ups'),give,g.emails?tell:''))};
  draw();return box;
}
async function aPayments(m){
  m.append(crumb(['Dashboard'],['Admin'],['Payments']),titleRow('card','Payments','Admin'));
  const c=h('div',{class:'cd pad ov'}),re=h('button',{class:'btn'},ic('swap',15),'Re-check all waiting payments');
  re.onclick=async()=>{re.disabled=true;const x=await api('admin/pay/recheck',{});re.disabled=false;toast(x.msg);render()};
  m.append(h('p',{class:'mut',style:'margin:-8px 0 16px;max-width:760px'},'Every Paystack payment attempt. "Waiting" means Paystack has not confirmed it yet (the customer may have abandoned it). Confirmed payments are credited automatically.'),h('div',{style:'margin-bottom:16px'},re),c);
  c.before(outreachCards());
  const r=await api('admin/payments');if(!r.rows||!r.rows.length)return c.append(emptyBox('card','No payments yet','Payments appear here when customers fund their wallets.'));
  const t=h('table',{class:'tbl'},h('tr',{},['Date','Customer','Wallet credit','Customer paid','Status'].map(x=>h('th',{},x))));
  r.rows.forEach(p=>t.append(h('tr',{},h('td',{class:'mut'},fmt(p.at)),h('td',{},p.email||'-'),h('td',{style:'font-weight:700'},N(p.amt)),h('td',{},N(p.charged||p.amt)),h('td',{},h('span',{class:'badge '+(p.status==='paid'?'':p.status==='pending'?'y':'r')},p.status==='paid'?'credited':p.status==='pending'?'waiting':'needs review')))));
  c.append(t);
}
async function aRequests(m){
  m.append(crumb(['Dashboard'],['Admin'],['Agency Requests']),titleRow('file','Agency Requests','Admin'));
  const c=h('div',{class:'cd pad ov'});
  m.append(h('p',{class:'mut',style:'margin:-8px 0 16px;max-width:760px'},'IPE, validation and personalisation requests. Data, TV, electricity and exam-pin orders appear here too when the provider has not given a final answer. If one needs review, check it with the provider, then press Mark delivered (customer keeps the charge) or Refund customer.'),c);
  const r=await api('admin/requests');if(!r.rows||!r.rows.length)return c.append(emptyBox('file','No requests yet','Agency requests from customers appear here.'));
  const ago=t=>{if(!t)return 'not yet';const s=Math.max(0,(Date.now()-new Date(t).getTime())/1000);return s<90?'just now':s<3600?Math.round(s/60)+' min ago':s<86400?Math.round(s/3600)+' hr ago':Math.round(s/86400)+' d ago'};
  c.append(h('p',{class:'mut',style:'margin:0 0 14px;font-size:13px'},'Pending requests are re-checked automatically about every '+(r.every||30)+' minutes. Press Check to look right now.'));
  const view=orderList(true,x=>{if(x.status!=='pending'&&x.status!=='review')return[];
    const chk=h('button',{class:'btn out sm'},ic('search',14),'Check'),rf=h('button',{class:'btn out sm ox-danger'},ic('swap',14),'Refund customer'),dn=h('button',{class:'btn sm'},ic('check',14),'Mark delivered');
    dn.onclick=async()=>{const note=await askText('Note shown to the customer (optional)','Delivered.');if(note===null)return;const y=await api('admin/req/complete',{id:x.id,note});toast(y.msg);if(y.ok)render()};
    chk.onclick=async()=>{chk.disabled=true;const y=await api('admin/req/check',{id:x.id});chk.disabled=false;toast(y.status==='completed'?'Completed.':y.msg||'Checked.');if(y.status==='completed'||y.status==='failed')render()};
    rf.onclick=async()=>{if(!await askOK('Refund '+N(x.price)+' to '+x.email+' and close this request?'))return;const y=await api('admin/req/refund',{id:x.id});toast(y.msg);if(y.ok)render()};
    return[chk,dn,rf]});
  view.draw(r.rows);c.append(view.el);
}

/* ===== agent verification ===== */
function agentBanner(){
  const st=ME.agentStatus||'none';if(ME.admin||ME.staff||ME.agent||st==='approved')return null;
  const txt=st==='pending'?['Your agent application is being reviewed','You can keep using every service meanwhile. Agent prices apply as soon as it is approved.']:st==='rejected'?['Your agent application was not approved','Open it to see the reason and apply again.']:['Become a verified agent and pay lower prices','Everyone can use every service. Verified agents get the lower agent price on all of them. Apply once; it takes about 2 minutes.'];
  return h('a',{class:'cd pad banner',href:'#/agent',style:'display:flex;gap:14px;align-items:center;margin-bottom:20px;border-color:var(--y)'},ic('badge',26),h('div',{style:'flex:1'},h('b',{},txt[0]),h('div',{class:'mut',style:'font-size:13px'},txt[1])),h('span',{class:'btn sm'},st==='pending'?'View status':'Open'));
}
async function agentPage(m){
  m.append(crumb(['Dashboard'],['Agent Verification']),titleRow('badge','Agent Verification',ME.admin?'Admin':null));
  const r=await api('agent/status');if(!r.ok)return m.append(h('p',{},r.msg||'Could not load.'));
  const c=h('div',{class:'cd pad',style:'max-width:640px'});m.append(c);
  const st=r.status;ME.agentStatus=st;
  if(st==='approved'&&!ME.agent&&!ME.admin){const r2=await api('me');if(r2.ok){CF=r2;ME=r2.user;buildPages(r2.services)}}
  if(st==='approved'){c.append(emptyBox('circle','You are a verified agent','You pay the lower agent price on every service.'));return}
  if(ME.agent&&!ME.admin&&st!=='approved'){c.append(emptyBox('circle','You have agent prices right now','Agent prices are open to everyone at the moment, so you do not need to apply.'));return}
  if(st==='pending'){c.append(emptyBox('clock','Application under review','Submitted '+fmt(r.app&&r.app.at)+'. Our team is checking your details. You can close this page; agent prices apply automatically once approved.'));return}
  if(st==='rejected'&&r.app)c.append(h('div',{class:'cd pad',style:'border-color:var(--er);margin-bottom:18px'},h('b',{style:'color:var(--er)'},'Your last application was not approved'),h('p',{class:'mut',style:'margin-top:6px'},r.app.reason||'No reason was given.')));
  const f=(l,i,ph)=>{const x=h('input',{placeholder:ph||'',autocomplete:'off'});return[x,h('label',{class:'lbl'},l),h('div',{class:'ig'},ic(i,17),x)]};
  const [bn,bnL,bnW]=f('Business or shop name *','brief','e.g. Chidi Digital Centre'),[ph,phL,phW]=f('Mobile number *','phone','08012345678'),[ad,adL,adW]=f('Business address *','building','Street, town'),[rg,rgL,rgW]=f('Agent licence or CAC number (optional)','file','');
  ph.value=r.phone||'';
  const sel=h('select',{},h('option',{value:''},'Choose your state'),r.states.map(x=>h('option',{value:x},x))),file=h('input',{type:'file',accept:'image/jpeg,image/png,image/webp,application/pdf'}),msg=h('div',{class:'msg',role:'alert'}),go=h('button',{class:'btn w'},'Submit application');
  let data=null,name='';file.onchange=()=>{msg.textContent='';data=null;const x=file.files[0];if(!x)return;if(x.size>2.5*1024*1024){msg.textContent='That file is larger than 2.5 MB. Choose a smaller photo or PDF.';file.value='';return}name=x.name;const fr=new FileReader();fr.onload=()=>{data=fr.result};fr.readAsDataURL(x)};
  go.onclick=async()=>{go.disabled=true;msg.textContent='';const send=api('agent/apply',{business:bn.value,phone:ph.value,address:ad.value,state:sel.value,regno:rg.value,dataUrl:data,name}),x=data?await reviewPopup(send):await send;go.disabled=false;go.textContent='Submit application';if(x.ok){if(x.status==='approved'){const me=await api('me');if(me.ok){CF=me;ME=me.user;buildPages(me.services);shell()}toast('Approved. You are now a verified agent.')}else toast(x.status==='rejected'?'Your ID was not accepted. See the reason below and try again.':'Application submitted');render()}else msg.textContent=x.msg};
  c.append(h('p',{class:'mut',style:'margin-bottom:6px'},r.autoReview?'Tell us about your business and upload a valid ID in your own name. Your document is reviewed automatically, usually in a few seconds. Upload a correct, genuine ID: agent access is removed if the document is wrong.':'Tell us about your business and upload a valid ID. We review every application by hand. Your documents are seen only by our administrator.'),bnL,bnW,phL,phW,adL,adW,h('label',{class:'lbl'},'State *'),h('div',{class:'ig'},ic('pin',17),sel),rgL,rgW,
    h('label',{class:'lbl'},'ID document *'),h('p',{class:'mut',style:'font-size:12.5px;margin:-4px 0 8px'},'NIN slip, voter’s card, driver’s licence, international passport or agent licence. Photo (JPG, PNG, WebP) or PDF, up to 2.5 MB. Make sure it is clear and readable.'),h('div',{class:'ig'},ic('idcard',17),file),msg,go);
}
async function agentLinksCard(m){
  const lk=h('div',{class:'cd pad ov',style:'margin-bottom:20px'},h('h3',{style:'margin:0 0 6px'},'Agent registration links'),h('p',{class:'mut',style:'margin-bottom:14px;max-width:760px'},'Make one link for each person you want as an agent. Whoever registers with it becomes a verified agent at once. A link works for ONE person and ONE time only: after someone registers, it stops working. Send it privately, for example on WhatsApp.'));
  const url=t=>location.origin+'/app?agent='+t,wa=(t,n)=>'https://wa.me/?text='+encodeURIComponent('Hello'+(n?' '+n:'')+', please use this link to register as an agent on DEBONE Digital Hub. It works only once, for you alone, so do not share it:\n'+url(t));
  const note=h('input',{placeholder:'Agent name, e.g. Mr Ade',maxlength:80,'aria-label':'Agent name'}),days=h('input',{type:'number',min:1,max:90,value:7,'aria-label':'Valid for days',style:'max-width:90px'}),mk=h('button',{class:'btn'},ic('plus',16),'Generate link');
  const shareBox=(t,n)=>[h('p',{class:'mut',style:'margin-bottom:10px'},'Send this link to '+(n||'the agent')+'. It works once, for one person only.'),h('div',{class:'ig'},ic('badge'),h('input',{readonly:'',value:url(t),'aria-label':'Registration link',on:{click:e=>e.target.select()}}),h('button',{'aria-label':'Copy link',on:{click:()=>copyTxt(url(t))}},ic('copy',16))),h('div',{style:'display:flex;gap:10px;flex-wrap:wrap;margin-top:14px'},h('button',{class:'btn',on:{click:()=>copyTxt(url(t))}},ic('copy',16),'Copy link'),h('a',{class:'btn wa',href:wa(t,n),target:'_blank',rel:'noopener'},ic('wa',16),'Send on WhatsApp'))];
  mk.onclick=async()=>{mk.disabled=true;const x=await api('admin/agentlink/create',{note:note.value,days:days.value});mk.disabled=false;if(x.ok){const n=note.value.trim();note.value='';modal('Agent link ready',...shareBox(x.token,n));draw()}else toast(x.msg)};
  lk.append(h('div',{style:'display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:16px'},h('div',{class:'ig',style:'flex:1;min-width:200px'},ic('user'),note),h('label',{class:'mut'},'Valid for (days)'),days,mk));
  const list=h('div',{}); lk.append(list);
  async function draw(){const r=await api('admin/agentlinks');list.replaceChildren();
    if(!r.ok){list.append(h('p',{class:'msg'},r.msg||'Could not load links.'));return}
    if(!r.rows.length){list.append(h('p',{class:'mut'},'No links yet. Type the agent’s name above and press Generate link.'));return}
    const t=h('table',{class:'tbl'},h('tr',{},['For','Created','Expires','Status','Actions'].map(x=>h('th',{},x))));
    r.rows.forEach(c=>{const used=!!c.used_at,off=!!c.revoked_at,exp=!used&&!off&&c.gone,live=!used&&!off&&!exp;
      const st=used?h('span',{class:'badge'},'Used by '+(c.used_name||c.used_email||'?')+' · '+fmt(c.used_at)):off?h('span',{class:'badge r'},'Cancelled'):exp?h('span',{class:'badge r'},'Expired'):h('span',{class:'badge y'},'Waiting to be used');
      const acts=h('div',{style:'display:flex;gap:8px;flex-wrap:wrap'});
      if(live){const v=h('button',{class:'btn out sm'},'Show link');v.onclick=()=>modal('Agent link',...shareBox(c.token,c.note));const cn=h('button',{class:'btn out sm'},'Cancel');cn.onclick=async()=>{if(!await askOK('Cancel this link? The person will no longer be able to register with it.'))return;const x=await api('admin/agentlink/revoke',{token:c.token});toast(x.msg);draw()};acts.append(v,cn)}
      t.append(h('tr',{},h('td',{},h('b',{},c.note||'—')),h('td',{class:'mut'},fmt(c.created)),h('td',{class:'mut'},c.expires_at?fmt(c.expires_at):'—'),h('td',{},st),h('td',{style:live?'display:flex;gap:8px;flex-wrap:wrap':''},live?acts:'')))});
    list.append(h('div',{class:'ov'},t))}
  await draw(); return lk;
}
async function automationCard(){
  const c=h('div',{class:'cd pad ov',style:'margin-bottom:20px'},h('h3',{style:'margin:0 0 6px'},'Automation'));
  const r=await api('admin/automation');if(!r.ok){c.append(h('p',{class:'mut'},r.msg||'Could not load.'));return c}
  if(!r.mailOn)c.append(h('p',{class:'msg'},'Email is not set up, so no automatic emails are being sent.'));
  [['agent','Review agent documents automatically'],['followup','Email people whose payment was not completed'],['booking','Confirm office enrolment bookings automatically'],['tickets','Close answered tickets after 7 quiet days'],['digest','Send me one daily summary of what is waiting']].forEach(([k,label])=>{
    const box=h('input',{type:'checkbox'});box.checked=!!r.cfg[k];
    box.onchange=async()=>{const x=await api('admin/automation',{save:{[k]:box.checked}});toast(x.ok?'Saved.':x.msg||'Could not save.');if(!x.ok)box.checked=!box.checked};
    c.append(h('label',{style:'display:flex;gap:10px;align-items:center;margin:8px 0'},box,label))});
  c.append(h('h3',{style:'margin:18px 0 8px'},'Unfinished payments we asked about'));
  if(!r.followups.length)c.append(h('p',{class:'mut'},'None yet.'));
  else{const t=h('table',{class:'tbl'},h('tr',{},['Sent','Customer','Amount','Their answer'].map(x=>h('th',{},x))));
    r.followups.forEach(f=>t.append(h('tr',{},h('td',{class:'mut'},fmt(f.at)),h('td',{},h('div',{},f.name||'—'),h('div',{class:'mut',style:'font-size:12px'},f.email)),h('td',{},'₦'+Number(f.amt||0).toLocaleString('en-NG')),h('td',{},f.answer||h('span',{class:'mut'},'No answer yet'),f.note?h('div',{class:'mut',style:'font-size:12px'},f.note):null))));c.append(t)}
  return c;
}
async function aAgents(m){
  m.append(crumb(['Dashboard'],['Admin'],['Agents & Invites']),titleRow('badge','Agents & Invites','Admin'));
  const r=await api('admin/agents');if(!r.ok)return m.append(h('p',{},r.msg));
  const modeCard=h('div',{class:'cd pad',style:'margin-bottom:20px'},h('h3',{style:'margin:0 0 6px'},'Who can register'),h('p',{class:'mut',style:'margin-bottom:12px;max-width:720px'},'Open: anyone can create an account and use every service at the individual price; they get the lower agent price once you verify them as agents. Invite only: a person needs a one-time code from you to register. Closed: nobody new can register.'));
  const opts=[['open','Open'],['invite','Invite only'],['closed','Closed']],row=h('div',{style:'display:flex;gap:10px;flex-wrap:wrap'});
  const paint=()=>row.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.m===r.mode));
  opts.forEach(([v,l])=>{const b=h('button',{class:'tab','data-m':v,on:{click:async()=>{const x=await api('admin/regmode',{mode:v});toast(x.msg);if(x.ok){r.mode=v;paint()}}}},l);row.append(b)});paint();modeCard.append(row);m.append(modeCard);
  const q=h('div',{class:'cd pad ov',style:'margin-bottom:20px'},h('h3',{style:'margin:0 0 10px'},'Agent applications'));
  if(!r.rows.length)q.append(h('p',{class:'mut'},'No applications yet.'));
  else{const t=h('table',{class:'tbl'},h('tr',{},['Date','Applicant','Business','State','Document','Status',''].map(x=>h('th',{},x))));
    r.rows.forEach(a=>{const view=a.has_doc?h('a',{class:'btn out sm',href:'/api/admin/agent/'+a.id+'/doc',target:'_blank',rel:'noopener'},'View ID'):h('span',{class:'mut'},'deleted');
      const act=h('div',{style:'display:flex;gap:8px;flex-wrap:wrap'});
      if(a.status==='pending'){const ok=h('button',{class:'btn sm'},'Approve'),no=h('button',{class:'btn out sm'},'Reject');
        ok.onclick=async()=>{if(a.dup&&!await askOK('This same ID image was used in another application. Approve anyway?'))return;const x=await api('admin/agent/decide',{id:a.id,approve:true});toast(x.msg);if(x.ok)render()};
        no.onclick=()=>{const why=h('input',{placeholder:'Reason shown to the applicant'}),msg=h('div',{class:'msg'}),go=h('button',{class:'btn'},'Reject application');const md=modal('Reject application',h('div',{class:'ig'},ic('file'),why),msg);go.onclick=async()=>{const x=await api('admin/agent/decide',{id:a.id,approve:false,reason:why.value});if(x.ok){md.remove();toast(x.msg);render()}else msg.textContent=x.msg};md.querySelector('.mbox').insertBefore(go,md.querySelector('.mbox').lastChild)};
        act.append(ok,no)}
      t.append(h('tr',{},h('td',{class:'mut'},fmt(a.at)),h('td',{},h('div',{},a.name||'—'),h('div',{class:'mut',style:'font-size:12px'},a.email+' · '+a.phone)),h('td',{},h('div',{},a.business),h('div',{class:'mut',style:'font-size:12px'},a.address+(a.regno?' · '+a.regno:''))),h('td',{},a.state),h('td',{},view,a.dup?h('div',{class:'badge r',style:'margin-top:6px'},'repeat image'):null),h('td',{},h('span',{class:'badge '+(a.status==='approved'?'':a.status==='pending'?'y':'r')},a.status),a.reason?h('div',{class:'mut',style:'font-size:12px;margin-top:4px'},a.reason):null,a.status==='pending'&&r.notes&&r.notes[a.id]?h('div',{class:'mut',style:'font-size:12px;margin-top:4px'},'Automatic check: '+r.notes[a.id]):null),h('td',{},act)))});
    q.append(t)}
  m.append(q);
  m.append(await automationCard());
  m.append(await BULK.card());
  m.append(await agentLinksCard());
  const inv=h('div',{class:'cd pad ov'},h('h3',{style:'margin:0 0 6px'},'Invite codes'),h('p',{class:'mut',style:'margin-bottom:12px'},'A code works once and expires. Send it to the person privately. Only needed when registration is "Invite only".'));
  const note=h('input',{placeholder:'Who is it for? (optional)'}),days=h('input',{type:'number',min:1,max:90,value:7,style:'max-width:90px'}),mk=h('button',{class:'btn'},'Create code');
  mk.onclick=async()=>{const x=await api('admin/invite/create',{note:note.value,days:days.value});if(x.ok){modal('New invite code',h('p',{class:'mut'},'Copy it and send it to the person. It works once.'),h('div',{class:'ig',style:'margin-top:12px'},ic('badge'),h('input',{readonly:'',value:x.code}),h('button',{'aria-label':'Copy',on:{click:()=>copyTxt(x.code)}},ic('copy',16))));render()}else toast(x.msg)};
  inv.append(h('div',{style:'display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px'},h('div',{class:'ig',style:'flex:1;min-width:200px'},ic('file'),note),h('label',{class:'mut'},'Valid for (days)'),days,mk));
  const ir=await api('admin/invites');
  if(ir.ok&&ir.rows.length){const t=h('table',{class:'tbl'},h('tr',{},['Code','For','Expires','Status',''].map(x=>h('th',{},x))));
    ir.rows.forEach(c=>{const used=!!c.used_at,exp=c.expires_at&&new Date(c.expires_at)<new Date();const del=h('button',{class:'btn out sm'},'Delete');del.onclick=async()=>{await api('admin/invite/delete',{code:c.code});render()};
      t.append(h('tr',{},h('td',{style:'font-family:monospace'},c.code),h('td',{class:'mut'},c.note||'—'),h('td',{class:'mut'},fmt(c.expires_at)),h('td',{},h('span',{class:'badge '+(used?'':exp?'r':'y')},used?'used by '+(c.used_email||'?'):exp?'expired':'unused')),h('td',{},used?'':del)))});inv.append(t)}
  m.append(inv);
}

/* ===== boot ===== */
const slowApi=(a,ms)=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);return fetch('/api/'+a,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',signal:c.signal}).then(r=>r.json()).catch(()=>null).finally(()=>clearTimeout(t))};
function retryCard(){root.replaceChildren(h('div',{style:'min-height:100vh;display:grid;place-items:center;padding:24px'},h('div',{class:'cd pad',style:'max-width:420px;text-align:center'},h('h2',{style:'margin-bottom:8px'},'Almost there'),h('p',{class:'mut',style:'margin:0 0 16px'},'We are still connecting. Your data is safe. Tap the button to continue.'),h('button',{class:'btn w',type:'button',on:{click:()=>{root.replaceChildren();boot()}}},'Continue'))));window.addEventListener('online',()=>{if(!ME){root.replaceChildren();boot()}},{once:true})}
async function boot(){
  const slow=setTimeout(()=>{if(!root.childNodes.length)root.append(h('p',{class:'mut',style:'text-align:center;padding:40px 20px'},'Loading your dashboard…'))},4000);
  PUBP=api('public');
  guideInit();await PRO.handleVerify();
  /* Never show the "Slow connection" card on the first hiccup: try again quietly (a sleeping server or a weak network often needs a second go). */
  let r=null;
  for(let n=0;n<4&&r===null;n++){
    if(n)await new Promise(ok=>setTimeout(ok,Math.min(1500*n,4000)));
    r=await slowApi('me',n?15000:20000);
    if(r===null&&navigator.onLine===false){await new Promise(ok=>{window.addEventListener('online',ok,{once:true});setTimeout(ok,15000)})}
  }
  clearTimeout(slow);
  if(r===null){PUBP=null;return retryCard()}
  if(!r.ok){ME=null;return authView()}
  ME=r.user;CF=r;buildPages(r.services);shell();
  if(/^\/(login|register|signup)\/?$|\/app\.html$/.test(location.pathname)){try{history.replaceState(null,'','/app'+location.search+location.hash)}catch{}}
  if(!location.hash)location.hash='#/dashboard';render();maybeWelcome();
  const ref=new URLSearchParams(location.search).get('paid');
  if(ref){history.replaceState(null,'','/app'+location.hash);const x=await api('pay/verify',{ref});
    if(x.ok){setBal(x.bal);toast(x.status==='paid'?'Payment received. Your wallet has been credited.':x.status==='failed'?'That payment failed. You were not charged.':'Payment is still processing. Your wallet updates once it clears.')}}
}
boot();
