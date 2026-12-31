/* Bank and UPI messages. Part 1 reads one message and has no page code, so it can be tested alone. */
function readSms(body,sender=''){
  const t=String(body).replace(/\s+/g,' ').trim(),no=why=>({skip:why});
  if(sender&&/^\+?[\d\s-]{8,}$/.test(sender))return no('person');              // banks send from names like VM-HDFCBK, never from a phone number
  if(/\botp\b|one[- ]time|verification code|passcode/i.test(t))return no('otp');
  if(/\b(declined|failed|unsuccessful|insufficient|could not be|not processed|rejected)\b/i.test(t))return no('failed');
  if(/will be (auto-?)?(debited|deducted|charged)|to be (debited|deducted)/i.test(t))return no('notice');
  if(/will be credited|is due|due (on|date|by|for)|min(imum)?\.? (amt|amount) due|total due|has requested|requesting|requested money|collect request|pre-?approved|eligible|apply now|\boffer\b|win up|upcoming|scheduled|e-?statement|statement (is|for|of)|reminder/i.test(t)&&!/\b(has been|was|is|been) (debited|credited)|debited (from|by|for)|^sent /i.test(t))return no('notice');
  const DEB=/\b(debited|spent|withdrawn|sent|deducted|paid|purchase|used (?:at|for)|txn of|transaction of|transferred|charged)\b/i,CRE=/\b(credited|received|deposited|refund(?:ed)?|reversed)\b/i;
  const d=t.search(DEB),c=t.search(CRE);if(d<0&&c<0)return no('no movement');
  const card=/credit ?card|\bcard\b/i.test(t)&&!/debit ?card/i.test(t),bill=card&&/payment.{0,60}(received|credited)|(received|credited).{0,40}payment/i.test(t);
  let out=d>=0&&(c<0||d<c);if(/refund|reversed/i.test(t)&&c>=0)out=false;if(bill)out=false;
  // Amount: skip balances and limits, then take the first one
  let amount=0;for(const m of t.matchAll(/(?:\b(?:rs|inr)\b\.?|₹)\s*:?\s*([\d,]+(?:\.\d{1,2})?)/gi)){if(/(bal(?:ance)?|limit|lmt|outstanding|due|remaining)[^a-z\d]{0,6}(?:is|:|-)?\s*$/i.test(t.slice(Math.max(0,m.index-18),m.index)))continue;amount=+m[1].replace(/,/g,'');break}
  if(!amount){const m=t.match(/(?:debited|credited)\s+(?:by|with|for)\s+([\d,]+(?:\.\d{1,2})?)/i);if(m)amount=+m[1].replace(/,/g,'')}
  if(!amount){const m=t.match(/([\d,]+\.\d{2})\s+(?:debited|credited)/i);if(m)amount=+m[1].replace(/,/g,'')}
  if(!(amount>0)||amount>1e9)return no('no amount');
  const last=(t.match(/(?:a\/?c|acct?|account|card)\b[^\d*x]{0,22}[x*.\s-]*(\d{3,6})\b/i)||t.match(/[x*]{1,}(\d{3,6})\b/i)||[])[1]?.slice(-4)||'';
  const ref=(t.match(/\/(\d{12})\//)||t.match(/\b(?:ref(?:erence)?|refno|rrn|utr|upi|imps|neft|txn ?id)\b[^\d]{0,14}(\d{9,18})\b/i)||[])[1]||'';
  const atm=out&&/\batm\b|cash withdrawal|withdrawn/i.test(t);
  // Name of the other side
  const END='(?=\\s+(?:on|ref|refno|via|thru|through|from|using|dated|dt|for|with|is|has|not|avl|and|upi|by|at|towards|\\d{1,2}[-/]\\d)\\b|\\s*[,;(]|\\s*\\.(?!\\w)|\\s+-|\\s*$)',tidy=s=>{
    s=(s||'').replace(/^(vpa|mr\.?|mrs\.?|ms\.?|m\/s\.?)\s+/i,'').trim();if(/@/.test(s))s=s.split('@')[0].replace(/[._-]?\d{4,}.*$/,'').replace(/[._-]+/g,' ');s=s.replace(/[*_+]+/g,' ').replace(/\s+/g,' ').trim();
    if(!/[a-z]{2}/i.test(s)||/^(a\/?c|acct?|account|your|you|the|upi|bank|block|report|sms|inr|rs|dispute|card)\b/i.test(s))return '';
    return (s===s.toUpperCase()||s===s.toLowerCase()?s.toLowerCase().replace(/(^|\s)\S/g,x=>x.toUpperCase()):s).slice(0,40)};
  let name='';const tries=out?['trf to\\s+','transferred to\\s+','payment to\\s+','\\bto\\s+(?:vpa\\s+)?','\\bat\\s+','towards\\s+','\\bon\\s+(?=[a-z])','info[: ]+(?:upi[-/])?']:['\\bfrom\\s+(?:vpa\\s+)?','\\bby\\s+(?=[a-z])','transfer from\\s+','info[: ]+'];
  if(out){const m=t.match(/;\s*([^;]{2,40}?)\s+credited/i);if(m)name=tidy(m[1])}
  if(!name){const m=t.match(/UPI\/(?:P2[AMP]|DR|CR)\/\d+\/([^\/\s.][^\/.]{1,40}?)(?=[\/.]|\s+(?:not|sms|avl)\b|$)/i);if(m)name=tidy(m[1])}
  for(const p of tries){if(name)break;for(const m of t.matchAll(new RegExp(p+'((?:[^.;,(]|\\.(?=\\w))+?)'+END,'gi'))){name=tidy(m[1]);if(name)break}}
  const bank=(t.match(/\b(HDFC|ICICI|SBI|Axis|Kotak|PNB|Canara|Union|IDFC FIRST|IDFC|IndusInd|Yes|Federal|Indian Overseas|Indian|Central|UCO|IDBI|RBL|AU|Bandhan|HSBC|Citi|Paytm|BOB|BOI)\b/)||[])[1]||(String(sender).match(/(HDFC|ICICI|SBI|AXIS|KOTAK|PNB|CANB|BOB|UNION|IDFC|INDUS|YES|FED|IOB|UCO|IDBI|RBL|PAYTM)/i)||[])[1]?.toUpperCase()||'';
  return {out,amount,last,ref,name,atm,card,bill,bank};
}

function smsDate(t,todayIso){   // only needed for pasted messages, which carry no time of their own
  const M='janfebmaraprmayjunjulaugsepoctnovdec';let y,m,d,x;
  if(x=t.match(/\b(20\d\d)-(\d\d)-(\d\d)/))[,y,m,d]=x;else if(x=t.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})\b/))[,d,m,y]=x;else if(x=t.match(/\b(\d{1,2})[- ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[- ,]*(\d{4}|\d{2})\b/i)){[,d,m,y]=x;m=M.indexOf(m.toLowerCase())/3+1}else return '';
  y=+y<100?2000+ +y:+y;const u=new Date(Date.UTC(y,m-1,d)),s=isNaN(u)?'':u.toISOString().slice(0,10);return u.getUTCDate()===+d&&u.getUTCMonth()===m-1&&s<=todayIso&&s>'2015'?s:'';
}
/* Part 2: turning messages into Money entries */
(()=>{
if(typeof money==='undefined'||!money)return;
const cfg=()=>S.sms??={on:false,since:0,seen:0,book:'',acc:{},cat:{},used:{},text:{}};
const app=()=>window.Android&&Android.smsBuild?.()===true;
const book=()=>money.find(cfg().book)||money.book();
const idFor=(r,body,date)=>'sms'+hash(r.ref?r.ref:body.replace(/\s+/g,' ')+iso(new Date(date))).toString(36)+(r.ref?hash(r.ref+'r').toString(36):hash(body.length+body).toString(36));
const days=(a,b)=>Math.abs(new Date(a)-new Date(b))/864e5,minor=(r,b)=>Math.round(r.amount*10**dec(b.cur));
/* Something already typed in, or paid in a group, for the same amount within a day? Then count it once. */
function twin(b,amt,out,date){
  const used=new Set(Object.values(cfg().used));
  return money.all(b).find(t=>!String(t.id).startsWith('sms')&&!cfg().used[t.id]&&!used.has(t.id)&&!t.far&&days(t.date,date)<=1&&(t.netKey?(out?-t.flow===amt:t.flow===amt):out?t.spend===amt:t.income===amt));
}
function add(msg){   // {body, from, at} -> 'new' | 'known' | 'same' | 'skip'
  const c=cfg(),b=book(),r=readSms(msg.body,msg.from);if(r.skip)return 'skip';
  const id=idFor(r,msg.body,msg.at),date=iso(new Date(msg.at)),amt=minor(r,b),acc=money.acc(c.acc[r.last],b)?c.acc[r.last]:'',old=b.tx.find(t=>t.id===id);
  if(r.bill){   // "payment received on your credit card": the bank side already made an entry, so turn that into a transfer
    const x=b.tx.find(t=>!t.deleted&&t.src==='sms'&&t.type==='expense'&&t.amount===amt&&days(t.date,date)<=4&&t.last!==r.last);
    if(x&&acc){touch(Object.assign(x,{type:'transfer',to:acc,cat:'',desc:'Card bill'}));return 'known'}return 'skip'}
  if(old){      // same reference, other direction: money moved between two of your own accounts
    if(!old.deleted&&!old.ok&&r.last&&old.last&&r.last!==old.last&&(old.type==='expense')!==r.out&&old.type!=='transfer'){const [f,t]=r.out?[acc,old.acc]:[old.acc,acc];if(f&&t){touch(Object.assign(old,{type:'transfer',acc:f,to:t,cat:'',desc:'Between accounts'}));return 'known'}}
    return 'known'}
  const same=twin(b,amt,r.out,date);if(same){c.used[same.id]=id;b.tx.push(touch({id,type:r.out?'expense':'income',amount:amt,desc:r.name,cat:'other',acc,to:'',date,repeat:'',note:'',by:'',src:'sms',last:r.last,ok:true,deleted:true}));return 'same'}
  const cash=r.atm&&b.acc.find(a=>a.kind==='cash'&&!a.deleted),k=r.name.toLowerCase(),L=r.out?money.OUT:money.IN;
  const cat=c.cat[k]||(L.find(x=>x[3]?.test(r.name+' '+(r.out?'':msg.body)))||L.at(-1))[0];
  b.tx.push(touch({id,type:cash&&acc?'transfer':r.out?'expense':'income',amount:amt,desc:r.atm?'Cash withdrawal':r.name||(r.out?'Payment':'Money received')+(r.bank?` (${r.bank})`:''),cat:cash&&acc?'':cat,acc,to:cash&&acc?cash.id:'',date,repeat:'',note:'',by:'',src:'sms',last:r.last,ok:false,deleted:false}));
  c.text[id]=msg.body.slice(0,400);const K=Object.keys(c.text);if(K.length>400)delete c.text[K[0]];
  if(r.last&&!(r.last in c.acc))c.acc[r.last]='';if(r.last)(c.name??={})[r.last]=(r.bank?r.bank+' ':'')+(r.card?'card':'account');
  return 'new';
}
function take(list){
  const n={new:0,known:0,same:0,skip:0};for(const m of list.sort((a,b)=>a.at-b.at)){n[add(m)]++;cfg().seen=Math.max(cfg().seen,m.at)}
  save();render();
  if(n.new||n.same)toast(`${n.new} new from messages${n.same?`, ${n.same} already entered`:''}`,n.new?'Check':'',n.new?()=>review():undefined);
  return n;
}
function pull(){if(!cfg().on||!app()||!Android.smsAllowed())return;let l=[];try{l=JSON.parse(Android.smsRead(cfg().seen?String(cfg().seen-6e4):String(cfg().since)))}catch{}if(l.length)take(l)}
const waiting=()=>book().tx.filter(t=>t.src==='sms'&&!t.ok&&!t.deleted).sort((a,b)=>b.date.localeCompare(a.date)||b.updated-a.updated);

/* --- screens --- */
const accs=()=>book().acc.filter(a=>!a.deleted);
function review(){
  const W=waiting(),b=book(),c=cfg(),un=Object.keys(c.acc).filter(l=>!c.acc[l]);if(S.book!==b.id&&W.length){S.book=b.id}
  if(!W.length&&!un.length){close();return}
  sheet('From your messages',`${un.length?`<p style="margin-bottom:8px">Which account is each number?</p><div class="card" style="margin-bottom:16px">${un.map(l=>`<div class="item"><span class="grow">${esc(c.name?.[l]||'Account')}<br><span class="mute">ending ${esc(l)}</span></span><select data-sl="${esc(l)}" style="width:150px" aria-label="Account ending ${esc(l)}"><option value="">Choose</option>${accs().map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}<option value="+">+ Add new</option></select></div>`).join('')}</div>`:''}
  ${W.length?`<p class="mute" style="margin-bottom:8px">Already counted in Money. Tap one to change it.</p><div class="card">${W.slice(0,100).map(t=>{const k=t.type==='transfer'?['','🔄','Moved']:money.cat(t.cat);return `<div class="item" style="gap:4px"><button class="grow row" data-act="smsEdit" data-id="${t.id}" style="text-align:left;padding:0;gap:10px;min-height:44px"><span class="ic">${k[1]}</span><span class="grow"><b class="cut" style="display:block">${esc(t.desc)}</b><b class="num ${t.type==='income'?'pos':''}" style="font-weight:600">${t.type==='income'?'+':''}${fmt(t.amount,b.cur)}</b> <span class="mute">${niceDate(t.date)}</span></span></button><button class="icon" data-act="smsOk" data-id="${t.id}" aria-label="Correct"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg></button><button class="icon neg" data-act="smsDel" data-id="${t.id}" aria-label="Delete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button></div>`}).join('')}</div>`:''}`,
  W.length?`<button class="btn p w" data-act="smsAll">All ${W.length} are correct</button>`:'<button class="btn p w" data-act="close">Done</button>');
}
const find=id=>book().tx.find(t=>t.id===id);
function setup(){
  const c=cfg();
  sheet('Entries from bank messages',app()?c.on?`<p style="margin-bottom:12px">On. New bank and UPI messages become entries in <b>${esc(book().name)}</b> when the app is open, or the next time you open it.</p>
    ${Object.keys(c.acc).length?`<h2>Accounts</h2><div class="card">${Object.keys(c.acc).map(l=>`<div class="item"><span class="grow">${esc(c.name?.[l]||'Account')} ending ${esc(l)}</span><select data-sl="${esc(l)}" style="width:150px" aria-label="Account ending ${esc(l)}"><option value="">Not set</option>${accs().map(a=>`<option value="${a.id}" ${c.acc[l]===a.id?'selected':''}>${esc(a.name)}</option>`).join('')}<option value="+">+ Add new</option></select></div>`).join('')}</div>`:''}
    <p style="margin-top:16px"><button class="btn d" data-act="smsOff">Turn off</button></p>`
    :`<p style="margin-bottom:10px">HisaabLekhaa can look through your SMS for bank and UPI payments and add them to Money. You can change or delete every entry.</p><p class="mute" style="margin-bottom:14px">Messages are read on this phone only. OTPs, offers and messages from people are ignored. The message itself is never sent anywhere.</p>
    <label class="f"><span>Start from</span><select id="sms0"><option value="0">Today</option><option value="m">Start of this month</option><option value="3">Last 3 months</option></select></label><label class="f"><span>Add to</span><select id="smsb">${money.list().map(b=>`<option value="${b.id}" ${b===money.book()?'selected':''}>${esc(b.name)}</option>`).join('')}</select></label>`
    :`<p style="margin-bottom:12px">${window.Android?'This edition cannot read SMS by itself. In your messages app, press and hold a bank message, choose Share, then HisaabLekhaa. You can also paste it here.':'A website cannot read your SMS. Paste a bank message here and it becomes an entry.'}</p><label class="f"><span>Bank or UPI message</span><textarea id="smst" rows="6" placeholder="Rs 240.00 debited from A/c XX1234..."></textarea></label>`,
  app()?c.on?'':'<button class="btn p w" data-act="smsOn">Allow and turn on</button>':'<button class="btn p w" data-act="smsPaste">Make an entry</button>');
}
function one(text){   // shared or pasted: add it, then open it for checking
  const r=readSms(text);if(r.skip)return toast({otp:'That is an OTP message, so nothing was added',failed:'That payment failed, so nothing was added',notice:'That is a reminder or offer, not a payment'}[r.skip]||'No payment found in that message');
  const day=smsDate(text,today()),at=day?+new Date(day+'T12:00'):Date.now();if(!cfg().on)cfg().book=money.book().id;const id=idFor(r,text,at),seen=cfg().seen,was=add({body:text,from:'',at});cfg().seen=seen;S.book=book().id;save();
  close(()=>{go('#/m/entries');if(was==='skip')return toast('Nothing to add from that message');if(was==='same')return toast('You already have an entry for this payment');if(find(id)&&!find(id).deleted)ACT.mOpen({id});if(was==='known')toast('This message was already added')});
}
Object.assign(ACT,{
  smsSetup:setup,smsReview:review,
  smsPaste:()=>one($('#smst').value),
  smsOn:()=>{const c=cfg(),v=$('#sms0').value,d=new Date();d.setHours(0,0,0,0);if(v==='m')d.setDate(1);if(v==='3')d.setMonth(d.getMonth()-3);c.since=+d;c.seen=0;c.book=$('#smsb').value;save();Android.smsAllowed()?window.smsResult(true):Android.smsAsk()},
  smsOff:()=>{cfg().on=false;close(()=>{save();render();toast('Turned off. Entries already added are kept.')})},
  smsOk:d=>{find(d.id).ok=true;touch(find(d.id));save();render();review()},
  smsDel:d=>{const t=find(d.id);t.deleted=true;touch(t);save();render();review();toast('Deleted','Undo',()=>{t.deleted=false;touch(t);save();render();if(dlg.open)review()})},
  smsAll:()=>{waiting().forEach(t=>{t.ok=true;touch(t)});close(()=>{save();render();toast('Done')})},
  smsEdit:d=>{close(()=>{render();ACT.mOpen({id:d.id})})}
});
document.addEventListener('change',e=>{
  const l=e.target.dataset.sl;if(!l)return;const c=cfg(),b=book();let v=e.target.value;
  if(v==='+'){const n=c.name?.[l]||'Account';v=uid();b.acc.push(touch({id:v,name:`${n} ${l}`,kind:/card/.test(n)?'card':'bank',open:0,since:today(),deleted:false}));toast('Added. Set its balance in Accounts.')}
  c.acc[l]=v;for(const t of b.tx)if(t.src==='sms'&&t.last===l&&!t.deleted&&!t.acc&&v){t.acc=v;touch(t)}
  save();render();e.target.closest('.sb').querySelector('[data-act=smsOff]')?0:review();
});
/* called by the Android side */
window.smsResult=ok=>{if(!ok){toast('Permission was not given. Nothing is read.','Open settings',()=>Android.appSettings());return}cfg().on=true;save();const go1=()=>{render();pull();if(!waiting().length)toast('On. No bank payments found yet.')};dlg.open?close(go1):go1()};
window.smsNew=pull;window.smsShared=t=>dlg.open?close(()=>one(t)):one(t);
sms={
  /* counted once: recording a bill in a group retires the matching bank message, and the other way round */
  absorb(id,amt,out,date,g){const c=cfg(),b=money.list().find(b=>b.tx.some(t=>t.src==='sms'))||book();if(g&&g.cur!==b.cur||c.used[id])return;
    const x=b.tx.find(t=>t.src==='sms'&&!t.deleted&&t.type===(out?'expense':'income')&&t.amount===amt&&days(t.date,date)<=1);if(!x)return;
    x.deleted=true;touch(x);c.used[id]=x.id;save();render();toast('Matched with a bank message, so it is counted once','Undo',()=>{x.deleted=false;touch(x);save();render()});return x},
  learn(t){if(t.src==='sms'&&t.desc&&t.cat){cfg().cat[t.desc.toLowerCase()]=t.cat}},
  text:id=>cfg().text[id]||'',
  card(){if(money.book()!==book())return '';const n=waiting().length,u=cfg().on&&Object.values(cfg().acc).some(v=>!v);return n||u?`<div class="card" style="margin-bottom:14px"><button class="item" data-act="smsReview"><span class="ic">💬</span><span class="grow"><b>${n?`${n} ${n>1?'entries':'entry'} from messages`:'Match your bank accounts'}</b><br><span class="mute">${n?'Check they are right':'Tell the app which account is which'}</span></span></button></div>`:''},
  row:()=>`<button class="btn sm" data-act="smsSetup">💬 ${cfg().on?'Bank messages: on':app()?'Add from bank messages':'Add from a bank message'}</button>`
};
render();pull();const s0=window.Android?.shared?.();if(s0)smsShared(s0);
})();
