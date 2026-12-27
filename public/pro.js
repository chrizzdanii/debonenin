/* DEBONE professional features (browser side): notifications, notices, support tickets, receipts and statements, referrals,
   security and account, and the admin tools for them. Loaded before app.js; it uses app.js helpers (h, ic, api, modal, toast...) only when called. */
const PRO=(()=>{
const ICONS={help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',book:'<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 7h6"/>',gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-2 0-4-1-4-3s3-2 4 3c1-5 4-5 4-3s-2 3-4 3z"/>',download:'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',print:'<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>',share:'<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 11l7.6-4M8.2 13l7.6 4"/>',chat:'<path d="M4 5h16v11H9l-5 4z"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'};
const addIcons=()=>{for(const[k,v]of Object.entries(ICONS))if(!I[k])I[k]=v};
const ago=s=>{const t=String(s),d=new Date(/(Z|[+-]\d\d:?\d\d)$/.test(t)?t:t.replace(' ','T')+'Z'),m=Math.max(0,Math.round((Date.now()-d)/6e4));return isNaN(m)?'':m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' hr ago':Math.round(m/1440)+' d ago'};
const save=(name,text,type)=>{const a=h('a',{href:URL.createObjectURL(new Blob([text],{type:type||'application/json'})),download:name});document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500)};
const say=(el,x)=>{el.className='msg'+(x.ok?' good':'');el.textContent=x.msg||''};
const stBadge=s=>h('span',{class:'badge '+(s==='closed'?'':s==='answered'?'y':'r')},s==='open'?'Open':s==='answered'?'Answered':'Closed');
const field=(label,el,icn)=>[h('label',{class:'lbl'},label),icn?h('div',{class:'ig'},ic(icn),el):el];

/* ---------- notices on top of every page ---------- */
const noticeBar=src=>{const o=[];
  if(src&&src.maintenance)o.push(h('div',{class:'bar bm',role:'status'},ic('clock',18),h('span',{},h('b',{},'Maintenance: '),src.maintenance.msg)));
  if(src&&src.announce)o.push(h('div',{class:'bar b-'+src.announce.kind,role:'status'},ic(src.announce.kind==='warn'?'bell':src.announce.kind==='good'?'check':'help',18),h('span',{},src.announce.text)));
  return h('div',{class:'bars'},o)};
const banners=()=>{const w=noticeBar(CF);
  if(CF.mailOn&&CF.emailVerified===false){const b=h('button',{class:'btn out sm'},'Send me the link');b.onclick=async()=>{b.disabled=true;const x=await api('email/resend');b.disabled=false;toast(x.msg||'Done')};w.append(h('div',{class:'bar b-info b-mail'},ic('mail',18),h('span',{},'Please confirm your email address so we can send you receipts and reset links.'),b))}
  return w};

/* tap a notification: read it in full in a popup, with a button that takes you to the right page */
function notifPopup(n){
  const go=n.link?h('button',{class:'btn',type:'button'},'Open'):null,cl=h('button',{class:'btn out',type:'button'},go?'Close':'Got it');
  const box=h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-label':n.title},h('div',{class:'cd pad mbox'},
    h('div',{style:'display:flex;gap:12px;align-items:flex-start'},h('div',{class:'ci',style:'flex:none;width:42px;height:42px'},ic('bell',20)),h('div',{style:'min-width:0'},h('h2',{style:'margin:0 0 4px;font-size:18px'},n.title),h('small',{class:'mut'},ago(n.at)+' · '+fmt(n.at)))),
    n.body?h('p',{style:'white-space:pre-line;margin:14px 0 0;line-height:1.55'},n.body):null,
    h('div',{style:'display:flex;gap:10px;margin-top:18px;flex-wrap:wrap'},go,cl)));
  const close=()=>{box.remove();document.removeEventListener('keydown',key)},key=e=>{if(e.key==='Escape')close()};
  cl.onclick=close;if(go)go.onclick=()=>{close();location.hash=n.link.startsWith('#')?n.link:'#/dashboard'};box.addEventListener('click',e=>{if(e.target===box)close()});document.addEventListener('keydown',key);
  document.body.append(box);(go||cl).focus()}

/* ---------- notification bell ---------- */
let bellTimer=0;
function bell(){
  addIcons();
  const badge=h('i',{class:'nbadge hide'}),panel=h('div',{class:'npanel hide',role:'dialog','aria-label':'Notifications'}),btn=h('button',{class:'sq',type:'button','aria-label':'Notifications','aria-haspopup':'true',style:'position:relative'},ic('bell',19),badge),box=h('div',{class:'nwrap'},btn,panel);
  const paint=n=>{CF.unread=n;badge.textContent=n>9?'9+':String(n);badge.classList.toggle('hide',!n)};paint(CF.unread||0);
  const load=async()=>{const r=await api('notifs');if(!r.rows){panel.replaceChildren(h('div',{class:'nempty'},r.msg||'Could not load.'));return}paint(r.unread);
    const mk=h('button',{class:'btn out sm',type:'button'},'Mark all read');mk.onclick=async e=>{e.stopPropagation();const x=await api('notifs/read',{all:true});paint(x.unread||0);load()};
    panel.replaceChildren(h('div',{class:'nhead'},h('b',{},'Notifications'),r.unread?mk:null),
      r.rows.length?h('div',{class:'nlist'},r.rows.map(n=>{const it=h('button',{class:'nit'+(n.seen?'':' un'),type:'button'},h('b',{},n.title),n.body?h('span',{},n.body):null,h('small',{},ago(n.at)));
        it.onclick=async()=>{panel.classList.add('hide');if(!n.seen){n.seen=1;const x=await api('notifs/read',{id:n.id});paint(x.unread||0)}notifPopup(n)};return it})):h('div',{class:'nempty'},'Nothing yet. Receipts, refunds and replies will show up here.'))};
  btn.onclick=e=>{e.stopPropagation();panel.classList.toggle('hide');if(!panel.classList.contains('hide'))load()};
  window.addEventListener('click',e=>{if(!e.target.closest('.nwrap'))panel.classList.add('hide')});
    const check=async()=>{if(!ME)return;const r=await api('notifs');if(!r.rows)return;const was=CF.unread||0;paint(r.unread);document.title=(r.unread?'('+r.unread+') ':'')+document.title.replace(/^\(\d+\) /,'');
    if(r.unread>was){PREFS.ping();const n=r.rows.find(x=>!x.seen);if(n)toast('New notification: '+n.title)}};
  clearInterval(bellTimer);bellTimer=setInterval(check,45000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
  return box}

/* ---------- printing and receipts ---------- */
function printNode(node){const a=h('div',{id:'printArea'},node);document.body.append(a);const done=()=>{a.remove();window.removeEventListener('afterprint',done)};window.addEventListener('afterprint',done);setTimeout(()=>window.print(),60);setTimeout(done,120000)}
const sign=n=>(n>0?'+':n<0?'-':'')+N(Math.abs(n));
const receiptNode=r=>{const row=(a,b)=>h('div',{class:'dvrow'},h('span',{},a),h('b',{},b));
  return h('div',{class:'dvr'},h('div',{class:'dvh'},h('b',{},'DEBONE Digital Hub'),h('span',{},'Transaction receipt')),h('div',{class:'dva'},r.amt?sign(r.amt):'—'),h('div',{class:'dvs'},r.status),
    row('Receipt no',r.no),row('Date',fmt(r.at)),row('Description',r.svc||'—'),row('Customer',r.name||r.email),row('Email',r.email),r.phone?row('Phone',r.phone):null,
    h('p',{class:'mut dvnote'},'Keep this receipt as proof. If something is wrong, open a support ticket and quote the receipt number.'))};
async function receipt(id){const x=await api('receipt',{id});if(!x.ok)return toast(x.msg||'Could not open the receipt.');
  const r=x.receipt,txt='DEBONE receipt '+r.no+' · '+(r.amt?sign(r.amt):'')+' · '+r.svc+' · '+fmt(r.at)+' · '+r.status;
  const pr=h('button',{class:'btn'},ic('print',16),'Print / Save as PDF'),sh=h('button',{class:'btn out'},ic('share',16),'Share');
  pr.onclick=()=>printNode(receiptNode(r));sh.onclick=()=>{if(navigator.share)navigator.share({title:'DEBONE receipt '+r.no,text:txt}).catch(()=>{});else{copyTxt(txt)}};
  modal('Receipt',receiptNode(r),h('div',{style:'display:flex;gap:10px;flex-wrap:wrap;margin-top:14px'},pr,sh))}

/* ---------- transactions with receipts and statements ---------- */
const iso=d=>d.toISOString().slice(0,10);
async function transactions(m){
  addIcons();m.append(crumb(['Dashboard'],['Transactions']),titleRow('swap','Transactions'));
  const from=h('input',{type:'date',value:iso(new Date(Date.now()-30*864e5))}),to=h('input',{type:'date',value:iso(new Date())}),csv=h('button',{class:'btn out sm'},ic('download',15),'Download Excel (CSV)'),pr=h('button',{class:'btn out sm'},ic('print',15),'Print statement'),msg=h('div',{class:'msg',role:'alert'});
  const get=async()=>{const x=await api('statement',{from:from.value,to:to.value});if(!x.ok){msg.textContent=x.msg||'Could not load the statement.';return null}msg.textContent='';return x};
  csv.onclick=async()=>{const x=await get();if(!x)return;if(!x.rows.length){msg.textContent='No transactions in these dates.';return}
    const q=v=>'"'+String(v).replace(/"/g,'""')+'"',lines=[['Receipt no','Date','Description','Amount (NGN)','Status'].map(q).join(',')].concat(x.rows.map(r=>[r.no,fmt(r.at),r.svc,r.amt,r.status].map(q).join(',')));
    save('DEBONE-statement-'+x.from+'-to-'+x.to+'.csv','\ufeff'+lines.join('\r\n'),'text/csv;charset=utf-8')};
  pr.onclick=async()=>{const x=await get();if(!x)return;if(!x.rows.length){msg.textContent='No transactions in these dates.';return}
    const t=h('table',{class:'tbl'},h('tr',{},['Receipt','Date','Description','Amount','Status'].map(c=>h('th',{},c))),x.rows.map(r=>h('tr',{},h('td',{},r.no),h('td',{},fmt(r.at)),h('td',{},r.svc),h('td',{},r.amt?sign(r.amt):'—'),h('td',{},r.status))));
    printNode(h('div',{class:'dvr stm'},h('div',{class:'dvh'},h('b',{},'DEBONE Digital Hub'),h('span',{},'Account statement')),h('p',{},(x.name||x.email)+' · '+x.email),h('p',{},'Period: '+x.from+' to '+x.to),h('p',{},h('b',{},'Money in: '+N(x.totals.in)+'   ·   Money out: '+N(x.totals.out)+'   ·   '+x.totals.count+' entries')),t,x.truncated?h('p',{class:'mut'},'Only the first 5,000 entries are shown. Choose a shorter period to see the rest.'):null))};
  m.append(h('div',{class:'cd pad',style:'margin-bottom:16px'},h('b',{},'Statement'),h('p',{class:'mut',style:'margin:4px 0 10px'},'Choose dates, then download for Excel or print / save as PDF.'),h('div',{class:'stmform',style:'display:flex;gap:10px;align-items:center;flex-wrap:wrap'},h('label',{class:'mut'},'From ',from),h('label',{class:'mut'},'To ',to),csv,pr),msg));
  const c=h('div',{class:'cd pad ov'});m.append(c);
  const r=await api('history');if(!r.rows||!r.rows.length)return c.append(emptyBox('swap','No activity yet','Fund your wallet and run a verification to get started.'));
  const t=h('table',{class:'tbl'},h('tr',{},['Service','Amount','Status','Date',''].map(x=>h('th',{},x))));
  r.rows.forEach(x=>{const b=x.id&&x.amt?h('button',{class:'btn out sm',type:'button','aria-label':'Open receipt'},ic('receipt',14),'Receipt'):null;if(b)b.onclick=()=>receipt(x.id);
    const tr=h('tr',{class:b?'rowlink':'',tabindex:b?'0':null,title:b?'Tap to open the receipt':null});if(b){tr.addEventListener('click',()=>receipt(x.id));tr.addEventListener('keydown',e=>{if(e.key==='Enter')receipt(x.id)});b.addEventListener('click',e=>e.stopPropagation())}
    tr.append(h('td',{},x.svc),h('td',{style:'font-weight:700;color:'+(x.amt>0?'var(--ok)':x.amt<0?'var(--er)':'var(--mut)')},x.amt?sign(x.amt):'—'),h('td',{},h('span',{class:'badge '+(/refund/.test(x.status)?'r':/credit|success/.test(x.status)?'':'y')},x.status)),h('td',{class:'mut'},fmt(x.at)),h('td',{},b));t.append(tr)});
  c.append(t);labelTables(c)}

/* ---------- support tickets (customer) ---------- */
async function support(m){
  addIcons();m.append(crumb(['Dashboard'],['Support Tickets']),titleRow('help','Support Tickets','We reply here and by email'));
  const r=await api('tickets/list');if(!r.ok)return m.append(h('div',{class:'cd pad'},r.msg||'Could not load.'));
  const cat=h('select',{},r.cats.map(c=>h('option',{value:c},c))),sub=h('input',{placeholder:'Short subject, for example: Data not delivered',maxlength:100}),body=h('textarea',{rows:5,maxlength:2000,placeholder:'Tell us what happened. Include the phone or meter number, the amount and the time if you can.',class:'ta'}),msg=h('div',{class:'msg',role:'alert'}),go=h('button',{class:'btn'},ic('chat',16),'Send ticket');
  go.onclick=async()=>{go.disabled=true;const x=await api('tickets/new',{category:cat.value,subject:sub.value,body:body.value});go.disabled=false;say(msg,x);if(x.ok){toast(x.msg);location.hash='#/support/'+x.id}};
  m.append(h('div',{class:'cd pad',style:'max-width:680px'},h('h3',{style:'margin:0 0 4px'},'Open a new ticket'),h('p',{class:'mut',style:'margin:0 0 6px'},'Faster than chat for payment and order problems. We keep the whole conversation in one place.'),h('div',{class:'lowb',style:'background:var(--yt);border-color:var(--y);color:var(--txt);margin:8px 0 4px'},h('span',{},'Charged but nothing came? First check ',h('a',{href:'#/transactions',style:'font-weight:700;color:var(--y)'},'History'),' and ',h('a',{href:'#/requests',style:'font-weight:700;color:var(--y)'},'My Requests'),'. Many orders finish a few minutes later.')),field('What is it about?',cat),field('Subject',sub),field('Message',body),h('small',{class:'fh',id:'tkc'},'0 / 2000'),msg,go));
  body.addEventListener('input',()=>{const c=document.getElementById('tkc');if(c)c.textContent=body.value.length+' / 2000'});
  const c=h('div',{class:'cd pad ov',style:'margin-top:20px'});m.append(c);
  if(!r.rows.length)return c.append(emptyBox('chat','No tickets yet','Tickets you open will appear here with our replies.'));
  const t=h('table',{class:'tbl'},h('tr',{},['Subject','Status','Updated',''].map(x=>h('th',{},x))));
  r.rows.forEach(x=>t.append(h('tr',{},h('td',{},x.subject),h('td',{},stBadge(x.status)),h('td',{class:'mut'},ago(x.upd)),h('td',{},h('a',{class:'btn out sm',href:'#/support/'+x.id},'Open')))));
  c.append(t);labelTables(c)}
const bubbles=(msgs,mine)=>h('div',{class:'thread'},msgs.map(x=>h('div',{class:'bub '+((x.staff?1:0)===mine?'me':'them')},h('small',{},(x.staff?'DEBONE Support':'You')+' · '+fmt(x.at)),h('p',{},x.body))));
async function thread(m,id){
  addIcons();m.append(crumb(['Dashboard'],['Support Tickets','#/support'],['Ticket']));
  const r=await api('tickets/get',{id:Number(id)});if(!r.ok)return m.append(h('div',{class:'cd pad'},r.msg||'Ticket not found.'));
  const t=r.ticket;m.append(titleRow('chat',t.subject,t.category));
  const box=h('div',{class:'cd pad',style:'max-width:720px'},h('div',{style:'margin-bottom:10px'},stBadge(t.status),' ',h('span',{class:'mut'},'Opened '+fmt(t.at))),bubbles(r.msgs,0));m.append(box);
  if(t.status==='closed')return box.append(h('p',{class:'mut',style:'margin-top:14px'},'This ticket is closed. Reply below to open it again.'),replyBox());
  box.append(replyBox());
  function replyBox(){const body=h('textarea',{rows:4,maxlength:2000,class:'ta',placeholder:'Write your reply'}),msg=h('div',{class:'msg',role:'alert'}),go=h('button',{class:'btn'},'Send reply'),cl=h('button',{class:'btn out'},'Close ticket');
    go.onclick=async()=>{go.disabled=true;const x=await api('tickets/reply',{id:t.id,body:body.value});go.disabled=false;if(x.ok)return render();say(msg,x)};
    cl.onclick=async()=>{await api('tickets/close',{id:t.id});toast('Ticket closed');render()};
    return h('div',{style:'margin-top:16px'},body,msg,h('div',{style:'display:flex;gap:10px;flex-wrap:wrap'},go,t.status!=='closed'?cl:null))}}

/* ---------- refer and earn ---------- */
async function referrals(m){
  addIcons();m.append(crumb(['Dashboard'],['Refer & Earn']),titleRow('gift','Refer & Earn'));
  const r=await api('referral');if(!r.ok)return m.append(h('div',{class:'cd pad'},r.msg||'Could not load.'));
  const copy=(v,l)=>h('div',{class:'ig'},ic('copy'),h('input',{readonly:'',value:v,'aria-label':l}),h('button',{type:'button','aria-label':'Copy '+l,on:{click:()=>copyTxt(v)}},ic('copy',16)));
  const wa=h('a',{class:'btn',target:'_blank',rel:'noopener',href:'https://wa.me/?text='+encodeURIComponent('Join DEBONE Digital Hub for fast NIN, BVN, data, TV and bill services. Sign up with my link: '+r.link)},ic('wa',16),'Share on WhatsApp');
  m.append(h('div',{class:'cd pad',style:'max-width:620px'},h('p',{class:'mut',style:'margin-top:0'},r.bonus>0?'Invite friends. When someone you invite completes their first paid order, you earn '+N(r.bonus)+' in your wallet. It is paid once per person.':'Invite friends and agents to DEBONE Digital Hub with your personal link. Referral bonuses are not switched on right now, but your invited list is tracked here.'),
    h('label',{class:'lbl'},'Your referral code'),copy(r.code,'referral code'),h('label',{class:'lbl'},'Your invite link'),copy(r.link,'invite link'),h('div',{style:'margin-top:16px'},wa)),
    h('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;max-width:620px;margin:16px 0'},h('div',{class:'cd pad'},h('small',{class:'mut'},'People invited'),h('h2',{style:'margin:4px 0 0'},String(r.rows.length))),h('div',{class:'cd pad'},h('small',{class:'mut'},'Bonus earned'),h('h2',{style:'margin:4px 0 0'},N(r.earned)))));
  const c=h('div',{class:'cd pad ov',style:'max-width:620px'});m.append(c);
  if(!r.rows.length)return c.append(emptyBox('users','No one yet','Share your link. People you invite appear here.'));
  const t=h('table',{class:'tbl'},h('tr',{},['Who','Joined','First order'].map(x=>h('th',{},x))));r.rows.forEach(x=>t.append(h('tr',{},h('td',{},x.who),h('td',{class:'mut'},fmt(x.at)),h('td',{},h('span',{class:'badge '+(x.paid?'':'y')},x.paid?'Done':'Waiting')))));c.append(t);labelTables(c)}

/* ---------- security and account ---------- */
function security(m){
  addIcons();m.append(crumb(['Dashboard'],['Security & Account']),titleRow('shield','Security & Account'));
  m.append(h('p',{class:'mut',style:'max-width:620px;margin:-6px 0 16px'},'Two-step login protects your wallet even if someone learns your password. It takes about two minutes to set up.'));
  twofaCard(m);
  const pw=h('div',{class:'cd pad',style:'max-width:620px;margin-top:20px'},h('h3',{style:'margin:0 0 8px'},'Password'),h('p',{class:'mut',style:'margin:0'},'Changing your password signs you out on every other device.'),h('a',{class:'btn out',href:'#/profile',style:'margin-top:12px'},'Change password'));
  const ex=h('button',{class:'btn out'},ic('download',16),'Download my data'),exm=h('div',{class:'msg',role:'alert'});
  ex.onclick=async()=>{ex.disabled=true;const x=await api('account/export');ex.disabled=false;if(!x.ok)return say(exm,x);save('DEBONE-my-data-'+iso(new Date())+'.json',JSON.stringify(x.data,null,2));say(exm,{ok:true,msg:'Downloaded.'})};
  const dp=h('input',{type:'password',autocomplete:'current-password',placeholder:'Your password'}),dc=h('input',{placeholder:'Authenticator code (if you use one)',inputmode:'numeric',maxlength:7,autocomplete:'off'}),dt=h('input',{placeholder:'Type DELETE to confirm',autocomplete:'off'}),dm=h('div',{class:'msg',role:'alert'}),dd=h('button',{class:'btn out danger'},ic('trash',16),'Delete my account');
  dd.onclick=async()=>{if(!await askOK('This permanently deletes your account and personal details. It cannot be undone. Continue?'))return;dd.disabled=true;const x=await api('account/delete',{pass:dp.value,code:dc.value,confirm:dt.value});dd.disabled=false;if(x.ok){location.hash='';location.reload()}else say(dm,x)};
  m.append(pw,h('div',{class:'cd pad',style:'max-width:620px;margin-top:20px'},h('h3',{style:'margin:0 0 8px'},'Your data'),h('p',{class:'mut',style:'margin:0 0 12px'},'Download a copy of your profile, wallet history, requests and support tickets.'),ex,exm),
    ME.admin?null:h('div',{class:'cd pad',style:'max-width:620px;margin-top:20px;border-color:var(--er)'},h('h3',{style:'margin:0 0 8px;color:var(--er)'},'Delete account'),h('p',{class:'mut',style:'margin:0 0 12px'},'Removes your name, email, phone number and saved results for good. Your wallet must be empty and nothing may be pending. Payment records stay without your personal details, as financial rules require.'),h('div',{class:'ig'},ic('lock'),dp),h('div',{style:'height:10px'}),h('div',{class:'ig'},ic('shield'),dc),h('div',{style:'height:10px'}),h('div',{class:'ig'},ic('file'),dt),dm,dd))}

/* ---------- sign-in helpers ---------- */
function forgot(prefill){
  const em=h('input',{type:'email',placeholder:'name@example.com',autocomplete:'email',value:prefill||''}),msg=h('div',{class:'msg',role:'alert'}),go=h('button',{class:'btn'},'Send reset link');
  go.onclick=async()=>{go.disabled=true;const x=await api('pw/forgot',{email:em.value});go.disabled=false;say(msg,x)};
  em.addEventListener('keydown',e=>{if(e.key==='Enter')go.click()});
  modal('Forgot your password?',h('p',{class:'mut'},'Enter the email you registered with. We will send a link to choose a new password. It works once and expires in 30 minutes.'),h('div',{class:'ig'},ic('mail'),em),msg,go)}
function resetModal(token){
  const p1=h('input',{type:'password',autocomplete:'new-password',placeholder:'At least 8 characters'}),p2=h('input',{type:'password',autocomplete:'new-password',placeholder:'Repeat the new password'}),msg=h('div',{class:'msg',role:'alert'}),go=h('button',{class:'btn'},'Save new password');
  go.onclick=async()=>{if(p1.value!==p2.value)return say(msg,{msg:'The two passwords do not match.'});go.disabled=true;const x=await api('pw/reset',{token,pass:p1.value});go.disabled=false;say(msg,x);if(x.ok){history.replaceState(null,'',location.pathname);go.classList.add('hide');toast(x.msg)}};
  modal('Choose a new password',h('div',{class:'ig'},ic('lock'),p1),h('div',{style:'height:10px'}),h('div',{class:'ig'},ic('lock'),p2),msg,go)}
async function handleVerify(){const t=new URLSearchParams(location.search).get('verify');if(!t)return;history.replaceState(null,'',location.pathname+location.hash);const x=await api('email/verify',{token:t});setTimeout(()=>toast(x.msg||'Done'),600)}

/* ---------- admin ---------- */
async function aTickets(m){
  addIcons();m.append(crumb(['Dashboard'],['Admin'],['Support Tickets']),titleRow('help','Support Tickets','Admin'));
  let cur='open';const tabs=h('div',{style:'display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap'}),list=h('div',{class:'cd pad ov'}),det=h('div',{class:'cd pad',style:'margin-top:20px'});det.classList.add('hide');m.append(tabs,list,det);
  const draw=async()=>{tabs.replaceChildren(...[['open','Open'],['answered','Answered'],['closed','Closed'],['all','All']].map(([k,l])=>h('button',{class:'btn '+(cur===k?'':'out')+' sm',on:{click:()=>{cur=k;det.classList.add('hide');draw()}}},l)));
    const r=await api('admin/tickets/list',{status:cur==='all'?'':cur});list.replaceChildren();if(!r.ok)return list.append(r.msg||'Could not load.');
    if(!r.rows.length)return list.append(emptyBox('chat','No tickets here','Nothing to answer right now.'));
    const t=h('table',{class:'tbl'},h('tr',{},['From','Subject','Status','Updated',''].map(x=>h('th',{},x))));
    r.rows.forEach(x=>t.append(h('tr',{},h('td',{},x.name||x.email,h('br'),h('small',{class:'mut'},x.email)),h('td',{},x.subject,h('br'),h('small',{class:'mut'},x.category)),h('td',{},stBadge(x.status)),h('td',{class:'mut'},ago(x.upd)),h('td',{},h('button',{class:'btn out sm',on:{click:()=>open(x.id)}},'Open')))));
    list.append(t);labelTables(list)};
  async function open(id){const r=await api('admin/tickets/get',{id});if(!r.ok)return toast(r.msg);const t=r.ticket;det.classList.remove('hide');
    const body=h('textarea',{rows:4,maxlength:2000,class:'ta',placeholder:'Write your reply to the customer'}),msg=h('div',{class:'msg',role:'alert'}),send=h('button',{class:'btn'},'Send reply'),sc=h('button',{class:'btn out'},'Reply and close'),cl=h('button',{class:'btn out'},'Close without reply');
    const go=async close=>{const x=await api('admin/tickets/reply',{id,body:body.value,close});if(x.ok){toast('Sent');open(id);draw()}else say(msg,x)};send.onclick=()=>go(false);sc.onclick=()=>go(true);cl.onclick=async()=>{await api('admin/tickets/close',{id});toast('Closed');det.classList.add('hide');draw()};
    det.replaceChildren(h('h3',{style:'margin:0 0 4px'},t.subject),h('p',{class:'mut',style:'margin:0 0 12px'},(t.name||'')+' · '+t.email+(t.phone?' · '+t.phone:'')+' · wallet '+N(t.bal)+' · '+t.category),bubbles(r.msgs,1),body,msg,h('div',{style:'display:flex;gap:10px;flex-wrap:wrap'},send,sc,cl));det.scrollIntoView({behavior:'smooth',block:'nearest'})}
  draw()}
async function aNotice(m){
  addIcons();m.append(crumb(['Dashboard'],['Admin'],['Announcements']),titleRow('bell','Announcements & Site Settings','Admin'));
  const r=await api('admin/announce/get');if(!r.ok)return m.append(h('div',{class:'cd pad'},r.msg||'Could not load.'));
  const chk=(on,label)=>{const i=h('input',{type:'checkbox'});i.checked=!!on;return[i,h('label',{style:'display:flex;gap:10px;align-items:center;margin:14px 0 6px;font-weight:700'},i,label)]};
  const [aOn,aLbl]=chk(r.announce_on,'Show an announcement to everyone'),at=h('input',{value:r.announce_text,maxlength:300,placeholder:'For example: MTN data is slow today. Airtel and Glo are normal.'}),ak=h('select',{},[['info','Information (blue)'],['warn','Warning (amber)'],['good','Good news (green)']].map(([v,l])=>h('option',{value:v},l)));ak.value=r.announce_kind;
  const [mOn,mLbl]=chk(r.maint_on,'Maintenance mode (customers cannot place paid orders; funding stays open; you can still test)'),mt=h('input',{value:r.maint_msg,maxlength:200,placeholder:'We are updating our system. Back at 5pm. Your wallet is safe.'});
  const [sOn,sLbl]=chk(r.signup_alert,'Email me when someone creates an account'),rb=h('input',{type:'number',min:0,max:5000,value:r.referral_bonus,inputmode:'numeric'}),lb=h('input',{type:'number',min:0,max:100000,value:r.low_bal,inputmode:'numeric'}),msg=h('div',{class:'msg',role:'alert'}),go=h('button',{class:'btn'},'Save');
  go.onclick=async()=>{go.disabled=true;const x=await api('admin/announce/set',{announce_on:aOn.checked,announce_text:at.value,announce_kind:ak.value,maint_on:mOn.checked,maint_msg:mt.value,referral_bonus:Number(rb.value||0),low_bal:Number(lb.value||0),signup_alert:sOn.checked});go.disabled=false;say(msg,x);if(x.ok){CF.announce=aOn.checked&&at.value?{text:at.value,kind:ak.value}:null;CF.maintenance=mOn.checked?{msg:mt.value||'We are doing quick maintenance. Please check back in a few minutes.'}:null;const bar=document.querySelector('.bars');if(bar)bar.replaceWith(banners())}};
  m.append(h('div',{class:'cd pad',style:'max-width:680px'},h('h3',{style:'margin:0'},'Announcement'),aLbl,h('div',{class:'ig'},ic('bell'),at),h('div',{style:'height:10px'}),h('div',{class:'ig'},ic('tag'),ak),h('h3',{style:'margin:26px 0 0'},'Maintenance'),mLbl,h('div',{class:'ig'},ic('clock'),mt),
    h('h3',{style:'margin:26px 0 0'},'Admin email alerts'),sLbl,h('p',{class:'mut',style:'margin:2px 0 0;font-size:12.5px'},'Alerts for payments, agent applications and orders needing review are always sent. This one is for every new sign-up; switch it off if you get too many.'),h('h3',{style:'margin:26px 0 0'},'Referral bonus'),h('p',{class:'mut',style:'margin:6px 0 8px'},'Naira paid once to the person who invited a customer, after that customer completes their first paid order. 0 turns it off.'),h('div',{class:'ig'},ic('gift'),rb),
    h('h3',{style:'margin:26px 0 0'},'Low balance alert'),h('p',{class:'mut',style:'margin:6px 0 8px'},'Customers get a notification (once a day) when an order leaves their wallet below this amount. 0 turns it off.'),h('div',{class:'ig'},ic('wallet'),lb),msg,go))}
async function aSystem(m){
  addIcons();m.append(crumb(['Dashboard'],['Admin'],['System & Backup']),titleRow('gear','System & Backup','Admin'));
  const r=await api('admin/system');if(!r.ok)return m.append(h('div',{class:'cd pad'},r.msg||'Could not load.'));
  const row=(ok,t,fix)=>h('div',{style:'display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line)'},h('span',{class:'badge '+(ok?'':'r'),style:'min-width:58px;text-align:center'},ok?'Ready':'Fix'),h('div',{},h('b',{},t),ok?null:h('div',{class:'mut',style:'font-size:13px'},fix)));
  m.append(h('div',{class:'cd pad',style:'max-width:760px'},h('h3',{style:'margin:0 0 6px'},'Health check'),
    row(r.db,'Database','Check DATABASE_URL in Vercel and that Supabase is running.'),row(r.proReady,'New features tables (reset, notifications, tickets, referrals)','Run supabase/4-pro-features.sql once in the Supabase SQL editor.'),
    row(r.env.verify,'Verification provider key (VP_API_KEY)','Add VP_API_KEY in Vercel, then redeploy.'),row(r.env.easyaccess,'Data, TV and bills key (EA_API_KEY)','Add EA_API_KEY in Vercel, then redeploy.'),row(r.env.paystack,'Paystack key (PAYSTACK_SECRET)','Add PAYSTACK_SECRET in Vercel, then redeploy.'),
    row(r.env.mail,'Email service ('+r.mail.provider+')','Create a free Brevo account, verify your sender email, then add BREVO_API_KEY and MAIL_FROM in Vercel and redeploy.'),row(r.env.cron,'Scheduled jobs secret (CRON_SECRET)','Add CRON_SECRET in Vercel so payments and requests are rechecked automatically.'),row(r.env.site,'Website address (BASE_URL)','Set BASE_URL to your real https address so email links point to your site.')));
  const mt=h('button',{class:'btn out'},ic('mail',16),'Send me a test email'),mm=h('div',{class:'msg',role:'alert'});mt.onclick=async()=>{mt.disabled=true;const x=await api('admin/mailtest');mt.disabled=false;say(mm,x)};
  m.append(h('div',{class:'cd pad',style:'max-width:760px;margin-top:20px'},h('h3',{style:'margin:0 0 6px'},'Email'),h('p',{class:'mut',style:'margin:0 0 10px'},'Receipts, reset links and notices are sent by email when the service is ready.'),mt,mm,
    r.mails.length?h('div',{class:'ov',style:'margin-top:12px'},h('table',{class:'tbl'},h('tr',{},['When','To','Subject','Result'].map(x=>h('th',{},x))),r.mails.map(x=>h('tr',{},h('td',{class:'mut'},ago(x.at)),h('td',{},x.to_email),h('td',{},x.subject),h('td',{},h('span',{class:'badge '+(x.status==='sent'?'':'r'),title:x.err||''},x.status)))))):null));
  const bk=h('button',{class:'btn'},ic('download',16),'Download full backup (JSON)'),bm=h('div',{class:'msg',role:'alert'});bk.onclick=async()=>{bk.disabled=true;const x=await api('admin/backup');bk.disabled=false;if(!x.ok)return say(bm,x);save('DEBONE-backup-'+iso(new Date())+'.json',JSON.stringify(x.data));say(bm,{ok:true,msg:'Downloaded. Keep the file private: it holds customer details.'})};
  m.append(h('div',{class:'cd pad',style:'max-width:760px;margin-top:20px'},h('h3',{style:'margin:0 0 6px'},'Backup'),h('p',{class:'mut',style:'margin:0 0 10px'},'A copy of users, wallet history, payments, requests, prices and settings. Passwords, ID documents and payment proofs are never included. Also keep Supabase automatic backups switched on (Supabase, Project Settings, Database, Backups).'),bk,bm),
    h('div',{class:'cd pad ov',style:'max-width:760px;margin-top:20px'},h('h3',{style:'margin:0 0 6px'},'Recent errors'),r.errors.length?h('table',{class:'tbl'},h('tr',{},['When','What happened'].map(x=>h('th',{},x))),r.errors.map(x=>h('tr',{},h('td',{class:'mut'},ago(x.at)),h('td',{},x.detail)))):h('p',{class:'mut',style:'margin:0'},'No errors recorded. You also get an email (at most one every 15 minutes) if something breaks.')));
  labelTables(m)}

return {banners,noticeBar,bell,forgot,resetModal,handleVerify,addIcons,routes:{transactions,support,referrals,security,'a/tickets':aTickets,'a/notice':aNotice,'a/system':aSystem},thread};
})();
