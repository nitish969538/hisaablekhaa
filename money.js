/* Money: books of personal or family accounts, income, spending and budgets.
   Three rules keep Money and Split in step:
   1. Spending is your share of a group bill, not the whole bill.
   2. An account goes down by what you actually paid.
   3. Settling up moves money between people. It is neither income nor spending.
   A book stays on this phone unless its owner turns on backup. In a backed-up book, each person's shared
   expenses are mirrored as small records, because family members may not be in the same groups. */
(()=>{
const next=u=>Math.max(Date.now(),(u||0)+1);
const blank=o=>({id:uid(),name:'My money',cur:S.pref?.cur||'INR',updated:1,auto:true,rates:{},ru:1,acc:[],tx:[],budgets:{},link:{},grp:{},mir:{},def:'',...o});
const KINDS=[['bank','🏦','Bank'],['cash','💵','Cash'],['wallet','📱','Wallet'],['card','💳','Credit card'],['invest','📈','Investment']];
const kind=k=>KINDS.find(x=>x[0]===k)||KINDS[0];

/* --- reading untrusted data: backups and records from Firebase --- */
const okId=v=>typeof v==='string'&&/^[\w-]{1,60}$/.test(v)&&!(v in {}),txt=(v,n=80)=>typeof v==='string'?v.slice(0,n):'',num=v=>Number.isFinite(v)&&Math.abs(v)<1e14?Math.round(v):0,okDate=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(new Date(v))?v:today();
const okKey=k=>okId(k)||(typeof k==='string'&&k.startsWith('c_')&&cleanCat(k)===k);
const okMap=(o,f,ok=okId)=>{const r={};for(const [k,v] of Object.entries(o||{}))if(ok(k)){const x=f(v);if(x!=null)r[k]=x}return r};
const tidyAcc=a=>a&&okId(a.id)?{id:a.id,name:txt(a.name,40)||'Account',kind:kind(a.kind)[0],open:num(a.open),since:okDate(a.since),deleted:!!a.deleted,updated:num(a.updated)||1}:null;
const tidyTx=t=>t&&okId(t.id)&&['expense','income','transfer'].includes(t.type)&&num(t.amount)>0?{id:t.id,type:t.type,amount:num(t.amount),desc:txt(t.desc),cat:cleanCat(t.cat),acc:okId(t.acc)?t.acc:'',to:okId(t.to)?t.to:'',date:okDate(t.date),repeat:['week','month'].includes(t.repeat)?t.repeat:'',note:txt(t.note,500),by:okId(t.by)?t.by:'',...(t.src==='sms'?{src:'sms',last:/^\d{3,4}$/.test(t.last)?t.last:'',ok:!!t.ok}:{}),deleted:!!t.deleted,updated:num(t.updated)||1}:null;
const tidyRates=r=>Object.fromEntries(Object.entries(r||{}).filter(([k,v])=>CURS.includes(k)&&Number.isFinite(v)&&v>0));
const arr=v=>Array.isArray(v)?v:[];
const tidy=b=>blank({id:okId(b.id)?b.id:uid(),name:txt(b.name,40)||'My money',cur:CURS.includes(b.cur)?b.cur:'INR',updated:num(b.updated)||1,auto:b.auto!==false,rates:tidyRates(b.rates),ru:num(b.ru)||1,def:okId(b.def)?b.def:'',acc:arr(b.acc).map(tidyAcc).filter(Boolean),tx:arr(b.tx).map(tidyTx).filter(Boolean),
  budgets:okMap(b.budgets,x=>x&&num(x.v)>=0?{v:num(x.v),u:num(x.u)||1}:null,okKey),link:okMap(b.link,x=>x&&(x.a===''||okId(x.a))?{a:x.a,u:num(x.u)||1}:null),grp:okMap(b.grp,x=>x?{on:!!x.on,u:num(x.u)||1}:null)});
/* The first version kept a single book with a simpler shape */
const fromOld=m=>tidy({...m,id:'',budgets:okMap(m.budgets,v=>({v,u:1})),link:okMap(m.link,a=>({a,u:1})),grp:okMap(m.off,v=>v?{on:false,u:1}:null)});
const read=j=>Array.isArray(j.books)?j.books.filter(b=>b&&typeof b==='object').map(tidy).filter(b=>!empty(b)):j.money&&typeof j.money==='object'?[fromOld(j.money)].filter(b=>!empty(b)):[];
const empty=b=>!b.acc.length&&!b.tx.length&&!Object.keys(b.budgets).length;
const newest=(mine,theirs)=>{for(const t of theirs){const i=mine.findIndex(x=>x.id===t.id);if(i<0)mine.push(t);else if(t.updated>mine[i].updated)mine[i]=t}};
const newestMap=(mine,theirs)=>{for(const k in theirs)if(!mine[k]||theirs[k].u>mine[k].u)mine[k]=theirs[k]};

if(S.money&&!S.books)S.books=[fromOld(S.money)];delete S.money;
const books=()=>S.books?.length?S.books:(S.books=[blank()]);
const M=()=>books().find(b=>b.id===S.book)||books()[0];
const cloud=b=>S.cloud?.[b.id],myUid=b=>cloud(b)?.uid||'';
const shared=b=>Object.keys(cloud(b)?.people||{}).length>1;
const person=(b,u)=>!u||u===myUid(b)?'You':(cloud(b)?.people?.[u]?.n||'Someone').split(' ')[0];

const MORE=[['emi','🏛️','EMI and loans',/emi|loan|insurance|premium/i],['study','📚','Education',/school|college|course|book|fees|tuition/i],['family','👪','Family',/family|parents|kids/i]];
const OUT=[...CATS.slice(0,-1),...MORE,CATS.at(-1)];
const IN=[['salary','💼','Salary',/salary|pay|wage/i],['business','🧾','Business',/business|client|freelance/i],['interest','🏦','Interest',/interest|dividend/i],['refund','↩️','Refund',/refund|cashback/i],['gift','🎁','Gift',/gift/i],['income','➕','Other',null]];
const cat=k=>[...OUT,...IN].find(c=>c[0]===k)||ownCat(k)||CATS.at(-1);
const f=n=>fmt(n,M().cur),accs=(b=M())=>b.acc.filter(a=>!a.deleted),acc=(id,b=M())=>accs(b).find(a=>a.id===id),lim=k=>M().budgets[k]?.v||0;
/* Your own book counts your groups unless you untick them. In a book someone else shared, you tick them yourself. */
const auto=b=>b.auto&&(!cloud(b)||cloud(b).owner===myUid(b));
const counted=(b,g)=>!!meOf(g)&&(b.grp[g.id]?b.grp[g.id].on:auto(b));
const rate=(c,b=M())=>c===b.cur?1:b.rates[c]||0;
const conv=(v,c,b=M())=>Math.round(v/10**dec(c)*rate(c,b)*10**dec(b.cur));

/* --- every entry in one shape: spend, income, and what it did to each account --- */
function rec(b,g,e){   // my side of one group entry, in the group's currency
  const me=meOf(g),p=posting(e,g.cur),paid=p.paid[me]||0,owed=p.owed[me]||0;if(!paid&&!owed)return null;
  const l=b.link[e.id],pay=e.type==='payment';
  return {g:g.id,gn:g.name,cur:g.cur,t:pay?'settle':'split',date:e.date,cat:pay?'':e.cat,title:pay?`${mem(g,e.from)?.name||'?'} paid ${mem(g,e.to)?.name||'?'}`:e.desc,paid,owed,a:l?.a||'',lu:l?.u||0,v:Math.max(e.updated,l?.u||0)};
}
const shape=(b,r,o)=>{const pay=r.t==='settle',paid=conv(r.paid,r.cur,b),owed=conv(r.owed,r.cur,b),flow=pay?owed-paid:-paid;
  return {...o,date:r.date,kind:r.t,cat:r.cat,title:o.title||r.title,sub:r.gn,spend:pay?0:owed,income:0,paid,flow,acc:r.a,flows:r.a&&flow?{[r.a]:flow}:{},net:paid-owed,netKey:r.g+'~'+(o.by||''),cur:r.cur}};
function linked(b){
  const out=[],mine=myUid(b),local=new Set(),here=new Set(S.groups.map(g=>g.id));
  for(const g of S.groups){g.entries.forEach(e=>local.add(e.id));if(!counted(b,g)||!rate(g.cur,b))continue;
    for(const e of live(g)){const r=rec(b,g,e);if(r)out.push(shape(b,r,{id:e.id,gid:g.id,updated:e.updated,note:e.note,title:e.type==='payment'?`${nm(g,e.from,1)} paid ${nm(g,e.to)}`:'',by:mine}))}}
  for(const k in b.mir){const r=b.mir[k],[eid,u]=k.split('~');if(r.x||!rate(r.cur,b)||(u===mine&&(local.has(eid)||here.has(r.g))))continue;out.push(shape(b,r,{id:eid,far:true,updated:r.v,note:'',by:u}))}
  return out;
}
const own=b=>b.tx.filter(t=>!t.deleted).map(t=>({id:t.id,date:t.date,updated:t.updated,kind:t.type,cat:t.cat,title:t.desc||(t.type==='transfer'?'Transfer':cat(t.cat)[2]),sub:t.type==='transfer'?`${acc(t.acc,b)?.name||'?'} to ${acc(t.to,b)?.name||'?'}`:acc(t.acc,b)?.name||'',spend:t.type==='expense'?t.amount:0,income:t.type==='income'?t.amount:0,amount:t.amount,repeat:t.repeat,src:t.src,note:t.note,by:t.by||cloud(b)?.owner||'',
  flows:t.type==='transfer'?{[t.acc]:-t.amount,[t.to]:t.amount}:t.acc?{[t.acc]:t.type==='income'?t.amount:-t.amount}:{}}));
const all=(b=M())=>[...own(b),...linked(b)];
/* A balance is what was typed on a given day, plus everything dated from that day up to today */
const balance=(a,T=all())=>T.reduce((s,t)=>s+(t.date>=a.since&&t.date<=today()?t.flows[a.id]||0:0),a.open);
function setBalance(a,v){a.since=today();a.open=0;a.open=v-balance(a)}
const defOf=b=>acc(b.def,b)?b.def:accs(b)[0]?.id||'';
/* Give every shared payment one account, once, so changing the default later never rewrites history */
function stamp(){
  let n=0;for(const g of S.groups){const me=meOf(g),B=me?books().filter(b=>counted(b,g)):[],b=B.find(b=>accs(b).length);if(!b)continue;
    for(const e of g.entries){if(!(e.type==='payment'?e.from===me||e.to===me:e.payers[me]>0)||B.some(x=>x.link[e.id]||x.mir[e.id+'~'+myUid(x)]?.lu))continue;
      const base=e.id.split('_')[0],o=B.find(x=>x.link[base]);o?o.link[e.id]={a:o.link[base].a,u:1}:b.link[e.id]={a:defOf(b),u:1};n++}}
  return n>0;
}
/* What friends owe, per person and group */
function friends(T=all()){
  const n={};for(const t of T)if(t.netKey)n[t.netKey]=(n[t.netKey]||0)+t.net;
  let get=0,owe=0;for(const v of Object.values(n))v>0?get+=v:owe-=v;return {get,owe};
}
const spendBy=T=>{const o={};for(const t of T)if(t.spend){const k=cat(t.cat)[0];o[k]=(o[k]||0)+t.spend}return o};

/* --- backup file --- */
function restore(L){
  for(const n of L){const b=books().find(b=>b.id===n.id);
    if(b){newest(b.acc,n.acc);newest(b.tx,n.tx);for(const k of ['budgets','link','grp'])newestMap(b[k],n[k]);if(n.updated>b.updated)Object.assign(b,{name:n.name,cur:n.cur,updated:n.updated});if(n.ru>b.ru)Object.assign(b,{rates:n.rates,ru:n.ru,auto:n.auto})}
    else{S.books=books().filter(x=>!(empty(x)&&!cloud(x)&&x.auto));S.books.push(n)}}
  if(L[0]&&!books().some(b=>b.id===S.book))S.book=L[0].id;
}

/* --- Firebase: called by live.js --- */
function apply(id,meta,R,me){   // records -> phone
  const P=k=>R.filter(r=>r.k===k).map(r=>{try{return {...JSON.parse(r.d),id:r.id,updated:r.updated}}catch{return null}}).filter(Boolean),isMine=x=>x.id.endsWith('~'+me),bare=x=>x.id.split('~')[0];
  let b=books().find(b=>b.id===id);
  if(!b){b=blank({id,auto:false,updated:0,ru:0});
    if(meta.owner===me){const i=books().findIndex(x=>x.auto&&empty(x)&&!cloud(x));if(i>=0){if(S.book===S.books[i].id)S.book=id;S.books.splice(i,1)}}
    S.books.push(b)}
  if((meta.updated||0)>b.updated)Object.assign(b,{name:txt(meta.name,40)||'Money',cur:CURS.includes(meta.cur)?meta.cur:'INR',updated:meta.updated});
  newest(b.acc,P('a').map(tidyAcc).filter(Boolean));newest(b.tx,P('t').map(tidyTx).filter(Boolean));
  newestMap(b.budgets,Object.fromEntries(P('b').filter(x=>okKey(x.c)).map(x=>[x.c,{v:num(x.v),u:x.updated}])));
  newestMap(b.grp,Object.fromEntries(P('g').filter(x=>isMine(x)&&okId(bare(x))).map(x=>[bare(x),{on:!!x.on,u:x.updated}])));
  for(const r of P('r'))if(r.updated>b.ru)Object.assign(b,{rates:tidyRates(r.rates),auto:!!r.auto,ru:r.updated});
  b.mir={};
  for(const r of P('s')){
    const eid=bare(r),who=r.id.split('~')[1];if(!okId(eid)||!okId(who))continue;
    b.mir[r.id]={x:r.x||'',g:okId(r.g)?r.g:'',gn:txt(r.gn),cur:CURS.includes(r.cur)?r.cur:b.cur,t:r.t==='settle'?'settle':'split',date:okDate(r.date),cat:cleanCat(r.cat),title:txt(r.title,120),paid:num(r.paid),owed:num(r.owed),a:okId(r.a)?r.a:'',lu:num(r.lu),v:num(r.v),updated:r.updated};
    if(who===me&&!r.x&&num(r.lu)&&num(r.lu)>=(b.link[eid]?.u||0))b.link[eid]={a:b.mir[r.id].a,u:num(r.lu)};
  }
  runRepeats({entries:b.tx},today());return b;
}
function outgoing(b,seen,me){   // phone -> records that Firebase does not have yet
  const out=[],put=(k,id,updated,d)=>{if((seen.get(id)??-1)<updated)out.push({k,id,updated,d})};
  const strip=({updated,...d})=>d;
  b.acc.forEach(a=>put('a',a.id,a.updated,strip(a)));b.tx.forEach(t=>put('t',t.id,t.updated,strip(t)));
  for(const c in b.budgets)put('b','b_'+c,b.budgets[c].u,{c,v:b.budgets[c].v});
  for(const g in b.grp)put('g',g+'~'+me,b.grp[g].u,{on:b.grp[g].on});
  put('r','settings',b.ru,{rates:b.rates,auto:b.auto});
  /* Mirrors carry the version of the entry they came from, so a second phone with older data never overwrites them */
  const mirror=(k,m,d)=>{const updated=next(m?.updated);b.mir[k]={...d,updated};out.push({k:'s',id:k,updated,d})};
  for(const g of S.groups){const on=counted(b,g);
    for(const e of g.entries){
      const k=e.id+'~'+me,m=b.mir[k];
      if(!on){if(m&&!m.x)mirror(k,m,{x:'off',g:g.id,v:m.v});continue}
      const r=e.deleted?null:rec(b,g,e);
      if(!r){if(m&&!m.x&&e.updated>m.v)mirror(k,m,{x:'del',g:g.id,v:e.updated})}
      else if(!m||m.x==='off'||r.v>m.v)mirror(k,m,r);
    }}
  /* Groups that were deleted from this phone */
  for(const k in b.mir){const m=b.mir[k];if(!m.x&&k.endsWith('~'+me)&&b.grp[m.g]&&!b.grp[m.g].on&&!S.groups.some(g=>g.id===m.g))mirror(k,m,{x:'off',g:m.g,v:m.v})}
  return out;
}

/* --- screens --- */
/* A "month" can start on your salary day. A period is named after the month it starts in. */
const day1=()=>Math.min(28,Math.max(1,S.pref?.mday||1));
const per=d=>+d.slice(8)<day1()?shift(d.slice(0,7),-1):d.slice(0,7);
const from=k=>k+'-'+String(day1()).padStart(2,'0'),till=k=>{const [y,m]=k.split('-').map(Number);return iso(new Date(y,m,day1()-1))};
const nthDay=(k,d)=>Math.round((new Date(d+'T00:00Z')-new Date(from(k)+'T00:00Z'))/864e5);
let mon='',mq='';
const TABS=[['overview','Overview'],['entries','Entries'],['budgets','Budgets'],['accounts','Accounts']];
const monthName=(k,o)=>new Date(k+'-01T00:00').toLocaleDateString(undefined,o||{month:'long',year:'numeric'});
const shift=(k,n)=>{const [y,m]=k.split('-').map(Number);return iso(new Date(y,m-1+n,1)).slice(0,7)};
const track=(v,mx,over)=>`<div class="tr"><i style="width:${Math.min(100,mx?v/mx*100:0)}%${over?';background:var(--neg)':''}"></i></div>`;
function screen(tab='overview'){
  if(stamp())save();const bk=M();
  mon||=per(today());
  const T=all(),here=T.filter(t=>per(t.date)===mon),spent=here.reduce((a,t)=>a+t.spend,0),inc=here.reduce((a,t)=>a+t.income,0);
  $('#app').innerHTML=`<div class="row"><button class="grow" data-act="mBooks" style="text-align:left;min-height:44px;padding:0" aria-label="Money book: ${esc(bk.name)}. Change book"><h1 class="cut">${esc(bk.name)} <span class="mute" aria-hidden="true">▾</span></h1></button>${icon('share','mShare','Back up or share this book')}${icon('gear','settings','Settings','style="margin-right:-10px"')}</div>
  <section class="hero"><div class="row" style="margin:-8px -10px 4px"><button class="icon" data-act="mMonth" data-n="-1" aria-label="Previous month"><svg viewBox="0 0 24 24" aria-hidden="true">${I.back}</svg></button><b class="grow" style="text-align:center">${day1()>1?`${niceDate(from(mon))} – ${niceDate(till(mon))}`:monthName(mon)}</b><button class="icon" data-act="mMonth" data-n="1" aria-label="Next month"><svg viewBox="0 0 24 24" aria-hidden="true" style="transform:scaleX(-1)">${I.back}</svg></button></div>
  <div class="mute">Spent</div><div class="big num">${f(spent)}</div><div class="row" style="margin-top:8px"><div class="grow"><div class="mute">Income</div><b class="num">${f(inc)}</b></div><div class="grow"><div class="mute">${inc>=spent?'Left over':'Overspent'}</div><b class="num">${f(Math.abs(inc-spent))}</b></div></div><div class="mute" id="live">${liveSync?.text(bk)||''}</div></section>
  <div class="tabs">${TABS.map(([k,l])=>`<button data-act="mTab" data-k="${k}" aria-pressed="${tab===k}">${l}</button>`).join('')}</div><div id="tab"></div><button class="fab" data-act="mAdd">+ Add entry</button>`;
  ({overview,entries,budgets,accounts}[tab]||overview)(T,here,spent);
}
function missing(){const c=[...new Set(S.groups.filter(g=>counted(M(),g)&&!rate(g.cur)&&live(g).length).map(g=>g.cur))];return c.length?`<div class="card" style="margin-bottom:14px"><button class="item" data-act="mTab" data-k="accounts"><span class="grow">Groups in ${c.join(', ')} are not counted yet. Set an exchange rate.</span></button></div>`:''}
function overview(T,here,spent){
  const m=M(),fr=friends(T),bank=accs().reduce((a,x)=>a+balance(x,T),0),C=Object.entries(spendBy(here)).sort((a,b)=>b[1]-a[1]);
  const fromGroups=here.filter(t=>t.netKey).reduce((a,t)=>a+t.spend,0),line=(l,v,c='')=>`<div class="item" style="min-height:48px"><span class="grow">${l}</span><b class="num ${c}">${f(v)}</b></div>`;
  const mons=[5,4,3,2,1,0].map(n=>shift(mon,-n)).map(k=>[k,T.filter(t=>per(t.date)===k).reduce((a,t)=>a+t.spend,0)]),daily=k=>{const o=Array(nthDay(k,till(k))+1).fill(0);for(const t of T)if(t.spend&&per(t.date)===k)o[nthDay(k,t.date)]+=t.spend;return o};
  $('#tab').innerHTML=missing()+(sms?.card()||'')+`<h2 style="margin-top:0">What you have today</h2><div class="card">${accs().length?line('In your accounts',bank):`<button class="item" data-act="mAcc"><span class="ic">🏦</span><span class="grow"><b>Add your first account</b><br><span class="mute">Bank, cash or card, to see your balance here</span></span></button>`}${line('Friends owe you',fr.get,fr.get?'pos':'')}${line('You owe friends',fr.owe,fr.owe?'neg':'')}${accs().length?line('<b>Altogether</b>',bank+fr.get-fr.owe):''}</div>
  ${tools&&spent?`<h2>Through the month</h2>${tools.running(daily(mon),daily(shift(mon,-1)),m.cur,[monthName(mon,{month:'long'}),monthName(shift(mon,-1),{month:'long'})],mon===per(today())?nthDay(mon,today())+1:31)}`:''}
  <h2>Where it went</h2>${C.length?`<div class="card">${C.map(([k,v])=>{const b=lim(k);return `<div style="padding:11px 14px"><div class="row"><span class="grow">${cat(k)[1]} ${cat(k)[2]}</span><b class="num">${f(v)}</b></div>${track(v,b||C[0][1],b&&v>b)}${b?`<span class="mute">${v>b?f(v-b)+' over':f(b-v)+' left'} of ${f(b)}</span>`:''}</div>`}).join('')}</div>${fromGroups?`<p class="mute" style="margin:8px 2px">${f(fromGroups)} of this is ${shared(m)?"this book's":'your'} share of group expenses.</p>`:''}`:'<div class="card"><div class="item mute">No spending in this month.</div></div>'}
  ${shared(m)&&spent?`<h2>Who spent it</h2><div class="card">${Object.entries(here.reduce((o,t)=>{if(t.spend)o[t.by]=(o[t.by]||0)+t.spend;return o},{})).sort((a,b)=>b[1]-a[1]).map(([u,v])=>`<div style="padding:11px 14px"><div class="row"><span class="grow">${esc(person(m,u))}</span><b class="num">${f(v)}</b></div>${track(v,spent)}</div>`).join('')}</div>`:''}
  ${mons.filter(x=>x[1]).length>1&&tools?`<h2>Last six months</h2>${tools.columns(mons.map(([k,v])=>({l:monthName(k,{month:'short'}),f:monthName(k),v})),m.cur,'Spending by month')}`:''}`;
}
function entries(T,here){
  $('#tab').innerHTML=missing()+(sms?.card()||'')+(here.length?`<input type="search" id="mq" placeholder="Search entries" aria-label="Search entries" value="${esc(mq)}"><div id="mlist"></div><p class="row wrap" style="margin-top:16px;gap:8px">${prefs?'<button class="btn sm" data-act="pCal">Calendar</button>':''}<button class="btn sm" data-act="mCsv">Export this month as CSV</button> ${sms?.row()||''}</p>`:`<div class="empty"><h2>Nothing in this month</h2><p>Add income or spending here. Your share of group expenses appears by itself.</p>${sms?.row()||''}</div>`);
  if(here.length)rows();
}
function rows(){
  const t=mq.trim().toLowerCase(),L=all().filter(x=>per(x.date)===mon&&(!t||`${x.title} ${x.sub} ${x.cat?cat(x.cat)[2]:''} ${x.note}`.toLowerCase().includes(t))).sort((a,b)=>b.date.localeCompare(a.date)||b.updated-a.updated);let d='',h='';
  for(const x of L){
    if(x.date!==d){const day=L.filter(y=>y.date===x.date).reduce((a,y)=>a+y.spend,0);h+=(d?'</div>':'')+`<h2 class="row"><span class="grow">${niceDate(x.date)}</span><span class="mute num">${day?f(day):''}</span></h2><div class="card">`;d=x.date}
    const ic=x.kind==='transfer'?'🔄':x.kind==='settle'?'🤝':cat(x.cat)[1],from=acc(x.acc)?.name,far=shared(M())?`${person(M(),x.by)}: `:'';
    const sub=(x.src?'💬 ':'')+far+(x.netKey?`👥 ${x.sub}${x.kind==='split'?(x.paid?`, paid ${f(x.paid)}${from?' from '+from:''}`:', share'):from?`, ${x.flow>0?'into':'from'} ${from}`:''}`:x.sub);
    const amt=x.kind==='settle'?`<span class="mute">${x.flow>0?'+':'−'}${f(Math.abs(x.flow))}</span>`:x.income?`<b class="pos">+${f(x.income)}</b>`:x.kind==='transfer'?`<span class="mute">${f(x.amount)}</span>`:`<b>${f(x.spend)}</b>`;
    h+=`<button class="item" data-act="mOpen" data-id="${x.id}" ${x.gid?`data-g="${x.gid}"`:x.far?'data-far="1"':''}><span class="ic">${ic}</span><span class="grow"><b class="cut" style="display:block">${esc(x.title)}${x.repeat?' 🔁':''}</b><span class="mute cut" style="display:block">${esc(sub)}</span></span><span class="num r">${amt}</span></button>`;
  }
  $('#mlist').innerHTML=h?h+'</div>':'<div class="empty"><p>Nothing matches that search.</p></div>';
}
function budgets(T,here,spent){
  const m=M(),by=spendBy(here),tot=Object.keys(m.budgets).reduce((a,k)=>a+lim(k),0),used=Object.keys(m.budgets).filter(lim).reduce((a,k)=>a+(by[k]||0),0);
  const extra=[...new Set([...Object.keys(m.budgets).filter(lim),...Object.keys(by)])].map(cat).filter(c=>!OUT.includes(c)),L=[...new Map([...offer(OUT,S.cats?.out),...OUT.filter(c=>lim(c[0])||by[c[0]]),...extra].map(c=>[c[0],c])).values()].sort((a,b)=>(!!lim(b[0]))-(!!lim(a[0]))||(by[b[0]]||0)-(by[a[0]]||0));
  $('#tab').innerHTML=`<p class="mute" style="margin-bottom:12px">${tot?`${f(used)} used of ${f(tot)} across your budgets.`:'Set a monthly limit for any category. Your share of group expenses counts too.'}</p><div class="card">${L.map(([k,i,l])=>{const b=lim(k),v=by[k]||0;return `<button class="item" data-act="mBudget" data-k="${k}"><span class="ic">${i}</span><span class="grow"><span class="row"><b class="grow">${l}</b><span class="num ${b&&v>b?'neg':'mute'}">${b?(v>b?f(v-b)+' over':f(b-v)+' left'):v?f(v):'No limit'}</span></span>${b?track(v,b,v>b)+`<span class="mute">${f(v)} of ${f(b)}</span>`:''}</span></button>`}).join('')}</div>`;
}
function accounts(T){
  const m=M(),others=[...new Set(S.groups.map(g=>g.cur))].filter(c=>c!==m.cur);
  $('#tab').innerHTML=`<div class="card">${accs().map(a=>{const b=balance(a,T);return `<button class="item" data-act="mAcc" data-id="${a.id}"><span class="ic">${kind(a.kind)[1]}</span><span class="grow"><b class="cut" style="display:block">${esc(a.name)}</b><span class="mute">${kind(a.kind)[2]}${a.id===defOf(m)&&accs().length>1?', used by default':''}</span></span><b class="num ${b<0?'neg':''}">${b<0?'−':''}${f(Math.abs(b))}</b></button>`}).join('')||'<div class="item">No accounts yet.</div>'}</div><p style="margin:12px 0"><button class="btn sm" data-act="mAcc">+ Add account</button> ${sms?.row()||''}</p>
  <h2>Linked groups</h2><p class="mute" style="margin-bottom:8px">Your share counts as spending. What you paid comes out of your account.${shared(m)?' People in this book see the expenses of groups you tick.':''}</p><div class="card">${S.groups.map(g=>meOf(g)?`<label class="item"><input type="checkbox" data-mg="${g.id}" ${counted(m,g)?'checked':''}><span class="grow cut">${esc(g.emoji)} ${esc(g.name)}</span></label>`:`<div class="item"><span class="grow">${esc(g.emoji)} ${esc(g.name)}<br><span class="mute">Choose which one is you in group settings to link it</span></span></div>`).join('')||'<div class="item">No groups yet. Make one in Split.</div>'}</div>
  ${others.map(c=>`<label class="f" style="margin-top:14px"><span>1 ${c} in ${m.cur}</span><input inputmode="decimal" data-mr="${c}" value="${m.rates[c]||''}" placeholder="Exchange rate"></label>${tools?`<button class="btn sm" data-act="mRate" data-k="${c}" style="margin-top:-6px">Get today's rate</button>`:''}`).join('')}
  <label class="f" style="margin-top:14px"><span>Currency${accs().length||m.tx.length?' (fixed once you have accounts or entries)':''}</span><select id="mcur" ${accs().length||m.tx.length?'disabled':''}>${CURS.map(c=>`<option ${c===m.cur?'selected':''}>${c}</option>`).join('')}</select></label>
  <p class="mute" style="margin-bottom:10px">${cloud(m)?'Only people you invite to this book can open it. Friends in your groups never see it.':'This book is only on this phone. Friends in your groups never see it.'}</p><button class="btn sm" data-act="mShare">${cloud(m)?'Backup and people':window.HL_APP?'Back up':'Back up or share with family'}</button>`;
}

/* --- entry form --- */
let X=null;
const accOpts=(v,none='No account')=>(none?`<option value="">${none}</option>`:'')+accs().map(a=>`<option value="${a.id}" ${a.id===v?'selected':''}>${esc(a.name)}</option>`).join('');
const canSplit=()=>S.groups.filter(g=>counted(M(),g)&&g.cur===M().cur&&active(g).length>1);
function form(){
  const m=M(),L=X.type==='income'?offer(IN,S.cats?.in,X.cat):offer(OUT,S.cats?.out,X.cat),split=canSplit(),g=split.find(g=>g.id===X.gid);
  sheet(X.edit?'Edit entry':'Add entry',`<div class="tabs" style="margin-top:0">${[['expense','Spent'],['income','Received'],['transfer','Moved']].map(([k,l])=>`<button data-act="mType" data-k="${k}" aria-pressed="${X.type===k}">${l}</button>`).join('')}</div>
  ${prefs?.quick(X)||''}<div class="row amt" style="margin-bottom:14px;gap:8px"><input id="mamt" class="num" inputmode="decimal" data-x="amount" value="${esc(X.amount)}" placeholder="0" aria-label="Amount in ${m.cur}">${prefs?.calcKey('mamt')||''}</div><div id="pad"></div>
  ${tools&&X.type==='expense'&&!X.src?`<div class="row" style="margin:-4px 0 14px"><button class="btn sm" data-act="mScan">📷 Scan bill</button><span class="mute grow" id="scan" role="status">${esc(X.scan||'Reads the total from a photo')}</span></div>`:''}
  ${X.type==='transfer'?`<p class="mute" style="margin-bottom:12px">Between your own accounts, such as a cash withdrawal or a card bill payment. It is not spending.</p><div class="g2"><label class="f"><span>From</span><select data-x="acc">${accOpts(X.acc,'Choose')}</select></label><label class="f"><span>To</span><select data-x="to">${accOpts(X.to,'Choose')}</select></label></div>`:`
  <label class="f"><span>What was it for?</span><input data-x="desc" maxlength="80" value="${esc(X.desc)}" placeholder="${X.type==='income'?'December salary':'Vegetables'}"></label>
  <div class="chips" id="mcats">${L.map(c=>`<button class="chip" data-act="mCat" data-k="${c[0]}" aria-pressed="${X.cat===c[0]}">${c[1]} ${c[2]}</button>`).join('')}</div>`}
  <div class="g2">${X.type==='transfer'?'':accs().length?`<label class="f"><span>${X.type==='income'?'Into':'Paid from'}</span><select data-x="acc">${accOpts(X.acc)}</select></label>`:''}<label class="f"><span>Date</span><input type="date" data-x="date" value="${X.date}"></label></div>
  ${X.type==='expense'&&(!X.edit||X.src)&&split.length?`<label class="f"><span>Split with a group</span><select data-x="gid"><option value="">No, only mine</option>${split.map(s=>`<option value="${s.id}" ${s.id===X.gid?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>${g?`<div class="card" style="margin-bottom:14px"><div class="item"><span class="grow" id="mshare"></span><button class="btn sm" data-act="mSplitMore">Change</button></div></div>`:''}`:''}
  <div class="g2"><label class="f"><span>Repeat</span><select data-x="repeat">${[['','Never'],['week','Every week'],['month','Every month']].map(([k,l])=>`<option value="${k}" ${X.repeat===k?'selected':''}>${l}</option>`).join('')}</select></label><label class="f"><span>Note</span><input data-x="note" maxlength="500" value="${esc(X.note)}"></label></div>${X.src&&sms?.text(X.id)?`<h2>The message</h2><p class="mute" style="overflow-wrap:anywhere">${esc(sms.text(X.id))}</p>`:''}`,
  `<div class="row">${X.edit?'<button class="btn d" data-act="mDel">Delete</button>':''}<button class="btn p grow" data-act="mSave">Save</button></div>`);hint();showCat();
}
function shareEntry(){
  const g=S.groups.find(g=>g.id===X.gid),a=parse(X.amount,M().cur);
  return {id:X.id,type:'expense',desc:X.desc.trim()||cat(X.cat)[2],cat:CATS.some(c=>c[0]===X.cat)||ownCat(X.cat)?X.cat:'other',date:X.date||today(),cur:g.cur,rate:1,amount:a,payers:{[meOf(g)]:a},...(({mode,split})=>({mode,split}))(tools?.splitFor(g)||{mode:'equal',split:Object.fromEntries(active(g).map(m=>[m.id,1]))}),repeat:X.repeat,note:X.note.trim(),deleted:false};
}
function hint(){
  const el=$('#mshare');if(!el)return;const e=shareEntry(),g=S.groups.find(g=>g.id===X.gid),n=Object.keys(e.split).length;
  el.innerHTML=`${tools?.splitFor(g).saved?'Your saved split':'Split equally'} between ${n} people<br><span class="mute">${e.amount>0?`Your share is ${f(sharesOf(e).shares[meOf(g)]||0)}`:'Enter an amount to see your share'}</span>`;
}
function saveTx(){
  const m=M(),a=parse(X.amount,m.cur);if(!(a>0))return toast('Enter an amount');
  if(X.type==='transfer'&&(!acc(X.acc)||!acc(X.to)||X.acc===X.to))return toast(accs().length<2?'Add two accounts first, in the Accounts tab':'Choose two different accounts');
  if(X.gid&&X.type==='expense'){
    const g=S.groups.find(g=>g.id===X.gid),e=touch(mark(g,{...shareEntry(),id:X.src?uid():X.id}));if(X.src){const t=m.tx.find(t=>t.id===X.id);t.deleted=true;touch(t)}g.entries.push(e);setLink(e.id,m.id+'|'+X.acc,g);mon=per(e.date);
    close(()=>{runRepeats(g,today());save();render();toast(`Saved here and in ${g.name}`)});return;
  }
  const i=m.tx.findIndex(t=>t.id===X.id),t={id:X.id,type:X.type,amount:a,desc:X.desc.trim(),cat:X.type==='transfer'?'':X.cat,acc:X.acc,to:X.type==='transfer'?X.to:'',date:X.date||today(),repeat:X.repeat,note:X.note.trim(),by:m.tx[i]?m.tx[i].by:myUid(m),...(X.src?{src:X.src,last:X.last||'',ok:true}:{}),deleted:false,updated:m.tx[i]?.updated};
  touch(t);sms?.learn(t);i<0?m.tx.push(t):m.tx[i]=t;mon=per(t.date);
  close(()=>{repeats();save();render();toast('Saved')});
}
const repeats=()=>books().reduce((n,b)=>n+runRepeats({entries:b.tx},today()),0);
const pick=(v,L)=>(L.find(c=>c[3]?.test(v)&&!S.cats?.hide?.includes(c[0]))||L.at(-1))[0];

/* --- account and budget forms --- */
let A=null;
function accForm(id){
  const a=acc(id);A=a?{...a,was:str(a.kind==='card'?-balance(a):balance(a),M().cur)}:{id:uid(),name:'',kind:'bank',isNew:true,was:null};A.bal=A.was||'';drawAcc();
}
function drawAcc(){
  sheet(A.isNew?'Add account':'Edit account',`<div class="chips">${KINDS.map(k=>`<button class="chip" data-act="mKind" data-k="${k[0]}" aria-pressed="${A.kind===k[0]}">${k[1]} ${k[2]}</button>`).join('')}</div>
  <label class="f"><span>Name</span><input data-ac="name" maxlength="40" value="${esc(A.name)}" placeholder="${{bank:'SBI savings',cash:'Cash',wallet:'Paytm wallet',card:'HDFC card',invest:'Mutual funds'}[A.kind]}"></label>
  <label class="f"><span>${A.kind==='card'?'You owe on it now':'Balance now'} (${M().cur})</span><input class="num" inputmode="decimal" data-ac="bal" value="${esc(A.bal)}" placeholder="0"></label>
  <p class="mute">${A.isNew?'Entries dated before today will not change this balance.':'Change this to match your real balance. Entries dated before today will then stop affecting it.'}</p>
  ${!A.isNew&&accs().length>1&&defOf(M())!==A.id?'<p style="margin-top:14px"><button class="btn sm" data-act="mDef">Use by default</button></p>':''}`,
  `<div class="row">${A.isNew?'':'<button class="btn d" data-act="mAccDel">Delete</button>'}<button class="btn p grow" data-act="mAccSave">Save</button></div>`);
}
function saveAcc(){
  const m=M(),v=parse(A.bal||0,m.cur);if(!Number.isFinite(v))return toast('Enter the balance as a number');
  let a=acc(A.id);const flip=a&&(a.kind==='card')!==(A.kind==='card');if(!a){a={id:A.id,open:0,since:today()};m.acc.push(a)}
  a.name=A.name.trim()||kind(A.kind)[2];a.kind=A.kind;touch(a);stamp();
  if(A.isNew||flip||A.bal!==A.was)setBalance(a,a.kind==='card'?-v:v);
  close(()=>{save();render()});
}
const csvCell=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v)&&isNaN(v))v="'"+v;return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};

const csvOf=(a,z,name)=>{const u=v=>(v/10**dec(M().cur)).toFixed(dec(M().cur));dl(`${M().name} ${name}.csv`,'\ufeff'+[['Date','Type','Description','Category','Account or group','My spending','Income','Account change','Note'],...all().filter(t=>t.date>=a&&t.date<=z).sort((a,b)=>a.date.localeCompare(b.date)).map(t=>[t.date,{expense:'Spent',income:'Received',transfer:'Moved',split:'Group expense',settle:'Settlement'}[t.kind],t.title,t.cat?cat(t.cat)[2]:'',t.sub,u(t.spend),u(t.income),u(sum(t.flows)),t.note])].map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv')};
Object.assign(ACT,{
  money:()=>go('#/m'),mTab:d=>{mq='';history.replaceState(history.state,'','#/m/'+d.k);render()},
  mMonth:d=>{mon=shift(mon,+d.n);render()},
  mAdd:()=>{X={id:uid(),type:'expense',amount:'',desc:'',cat:'other',acc:defOf(M()),to:'',date:mon===per(today())?today():from(mon),repeat:'',note:'',gid:''};form()},
  mOpen:d=>{if(d.far)return toast('This came from a group on another phone. Change it there.');if(d.g){go('#/g/'+d.g);view(d.id);return}const t=M().tx.find(t=>t.id===d.id);X={...t,amount:str(t.amount,M().cur),edit:true,catSet:true,gid:''};form()},
  mScan:()=>{const x=X;tools.choose(()=>X===x&&!!$('#mamt'),r=>{x.amount=String(r.total||r.sum);if(!x.desc.trim()&&r.shop){x.desc=r.shop;if(!x.catSet)x.cat=(OUT.find(c=>c[3]?.test(r.shop))||OUT[0])[0]}if(r.date)x.date=r.date;x.scan='Check the total against the bill.';form()})},
  mRate:async d=>{const m=M();try{const r=await tools.rate(d.k,m.cur,today());m.rates[d.k]=r.rate;m.ru=next(m.ru);save();render();toast(`Market rate for ${niceDate(r.date)}`)}catch{toast('Could not get a rate. Type it instead.')}},
  mType:d=>{X.type=d.k;X.cat=d.k==='income'?'income':'other';X.catSet=false;if(X.desc&&d.k!=='transfer')X.cat=pick(X.desc,d.k==='income'?IN:OUT);form()},
  mCat:d=>{X.cat=d.k;X.catSet=true;paintCats()},mSave:saveTx,
  mSplitMore:()=>{const g=S.groups.find(g=>g.id===X.gid),e=shareEntry(),a=X.acc,src=X.src&&X.id;if(!(e.amount>0))return toast('Enter an amount');close(()=>{go('#/g/'+g.id);newExpense(e,true);D.acc=M().id+'|'+a;D.date=e.date;D.dirty=true;expenseForm()})},
  mDel:()=>{const id=X.id,set=v=>{const t=M().tx.find(t=>t.id===id);if(t){t.deleted=v;touch(t);save();render()}};close(()=>{set(true);toast('Deleted','Undo',()=>set(false))})},
  mAcc:d=>accForm(d.id),mKind:d=>{A.kind=d.k;drawAcc()},mAccSave:saveAcc,
  mDef:()=>{M().def=A.id;close(()=>{save();render();toast('Default account changed')})},
  mAccDel:()=>{const id=A.id,set=v=>{const a=M().acc.find(a=>a.id===id);if(a){a.deleted=v;touch(a);save();render()}};close(()=>{set(true);toast('Account deleted. Its entries are kept.','Undo',()=>set(false))})},
  mBooks:()=>sheet('Money books',`<div class="card">${books().map(b=>`<div class="item"><button class="grow" data-act="mPick" data-id="${b.id}" style="text-align:left;min-height:44px"><b>${esc(b.name)}</b>${b===M()?' (open)':''}<br><span class="mute">${shared(b)?'Shared with '+Object.keys(cloud(b).people).length+' people':cloud(b)?'Backed up':'Only on this phone'}</span></button><button class="btn sm" data-act="mBookEdit" data-id="${b.id}">Edit</button></div>`).join('')}</div><p class="mute" style="margin:12px 2px">Keep a separate book for family money, so your own accounts stay private.</p><button class="btn" data-act="mBookEdit">+ New book</button>`),
  mPick:d=>{S.book=d.id;close(()=>{save();render()})},
  mBookEdit:d=>{const b=books().find(b=>b.id===d.id);sheet(b?'Edit book':'New book',`<label class="f"><span>Name</span><input id="bn" maxlength="40" value="${esc(b?.name||'')}" placeholder="Family"></label>${b?'':`<label class="f"><span>Currency</span><select id="bc">${CURS.map(c=>`<option ${c===M().cur?'selected':''}>${c}</option>`).join('')}</select></label>`}${b&&books().length>1?cloud(b)?'<p class="mute">To delete this book, first stop its backup or leave it from the share button.</p>':`<button class="btn sm d" data-act="mBookDel" data-id="${b.id}">Delete book</button>`:''}`,`<button class="btn p w" data-act="mBookSave" data-id="${b?.id||''}">Save</button>`)},
  mBookSave:d=>{const n=$('#bn').value.trim();if(!n)return toast('Give the book a name');let b=books().find(b=>b.id===d.id);if(b){b.name=n;touch(b)}else{b=blank({name:n,cur:$('#bc').value,auto:false});S.books.push(b)}S.book=b.id;close(()=>{save();render()})},
  mBookDel:d=>{const i=books().findIndex(b=>b.id===d.id),b=S.books[i];close(()=>{S.books.splice(i,1);save();render();toast('Book deleted','Undo',()=>{S.books.splice(i,0,b);save();render()})})},
  mShare:()=>shareBook(),
  mBudget:d=>{const c=cat(d.k),b=lim(d.k);sheet(`${c[1]} ${c[2]}`,`<label class="f"><span>Monthly limit (${M().cur})</span><input id="mb" class="num" style="font-size:1.4rem;font-weight:700" inputmode="decimal" value="${b?str(b,M().cur):''}" placeholder="0"></label><p class="mute">Leave it empty for no limit.</p>`,`<button class="btn p w" data-act="mBudgetSave" data-k="${d.k}">Save</button>`)},
  mBudgetSave:d=>{const v=parse($('#mb').value||0,M().cur);if(!(v>=0))return toast('Enter a number');M().budgets[d.k]={v,u:next(M().budgets[d.k]?.u)};close(()=>{save();render()})},
  mCsv:()=>csvOf(from(mon),till(mon),mon)
});
const paintCats=()=>$$('#mcats .chip').forEach(c=>c.setAttribute('aria-pressed',c.dataset.k===X.cat));
const showCat=()=>{const c=$('#mcats [aria-pressed=true]');if(c)c.parentElement.scrollLeft=c.offsetLeft-c.parentElement.offsetLeft-40};
document.addEventListener('input',e=>{
  const t=e.target,d=t.dataset,v=t.value;
  if(t.id==='mq'){mq=v;rows()}
  else if(d.x){X[d.x]=v;if(d.x==='desc'&&!X.catSet){X.cat=pick(v,X.type==='income'?IN:OUT);paintCats();showCat()}if(d.x==='gid')form();else hint()}
  else if(d.ac)A[d.ac]=v;
});
document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(d.mg){M().grp[d.mg]={on:t.checked,u:next(M().grp[d.mg]?.u)};save();render()}
  if(d.mr){const v=Number(t.value);v>0&&Number.isFinite(v)?M().rates[d.mr]=v:delete M().rates[d.mr];M().ru=next(M().ru);save();render()}
  if(d.mlink){setLink(d.mlink,t.value,G());save();toast('Account updated')}
  if(t.id==='mcur'){M().cur=t.value;touch(M());save();render()}
});

/* --- account choice shown in the Split forms. The value is "book|account", because one payment leaves one account --- */
const bookOf=g=>books().filter(b=>counted(b,g));
function linkOf(id,g){
  const B=bookOf(g);if(id){const b=B.find(b=>b.link[id]?.a);if(b)return b.id+'|'+b.link[id].a;if(B.some(b=>b.link[id]))return ''}
  const b=(B.includes(M())&&accs().length?M():B.find(b=>accs(b).length));return b?b.id+'|'+defOf(b):'';
}
function setLink(id,v,g){
  if(v==null)return;const [bid,a]=v.split('|');
  for(const b of bookOf(g)){const x=b.id===bid?a||'':'';if(b.link[id]?.a!==x&&(b.link[id]||b.id===bid||!v))b.link[id]={a:x,u:next(b.link[id]?.u)}}
}
function field(attr,v,label,g){
  const B=bookOf(g).filter(b=>accs(b).length);if(!B.length)return '';
  const o=b=>accs(b).map(a=>`<option value="${b.id}|${a.id}" ${v===b.id+'|'+a.id?'selected':''}>${esc(a.name)}</option>`).join('');
  return `<label class="f"><span>${label}</span><select ${attr}><option value="">No account</option>${B.length>1?B.map(b=>`<optgroup label="${esc(b.name)}">${o(b)}</optgroup>`).join(''):o(B[0])}</select></label>`;
}
function shareBook(){
  const b=M();sheet('Back up and share',`${liveSync?.share(b)||`<p class="mute">${window.HL_APP?'Online backup and family sharing are not part of this test app.':'Live sync is not available on this site.'}</p>`}<h2>Save as a file</h2><p class="mute" style="margin-bottom:12px">A backup of all your groups and money books, kept by you.</p><button class="btn w" data-act="backup">Save backup</button>`);
}

money={
  OUT,IN,cat,per,csvOf,open:o=>{ACT.mAdd();Object.assign(X,o);form()},get draft(){return X},form,pick,thisMonth:()=>{const k=per(today()),h=all().filter(t=>per(t.date)===k),b=M();const by=spendBy(h);return {spent:h.reduce((a,t)=>a+t.spend,0),used:Object.keys(b.budgets).filter(lim).reduce((a,k)=>a+(by[k]||0),0),limit:Object.keys(b.budgets).reduce((a,k)=>a+lim(k),0),cur:b.cur,today:b.tx.some(t=>!t.deleted&&t.date===today()&&!t.src)}},showMonth:()=>{mon=''},render:screen,rows,read,restore,all,balance,friends,acc,apply,outgoing,shareBook,linkOf,setLink,field,
  book:M,find:id=>books().find(b=>b.id===id),list:books,select:id=>{S.book=id;save()},
  accounts:n=>accs(n).length,
  meta:b=>({type:'book',name:b.name,cur:b.cur,updated:b.updated}),
  start:()=>{books();stamp();if(repeats())save();if(route().money)render()},
  groupGone:(id,gone)=>{for(const b of books())if(gone?auto(b)||b.grp[id]?.on:b.grp[id])b.grp[id]={on:!gone,u:next(b.grp[id]?.u)}},
  about(g,e){
    const B=bookOf(g),me=meOf(g);if(!B.length)return '';const p=posting(e,g.cur),paid=p.paid[me]||0,owed=p.owed[me]||0;if(!paid&&!owed)return '';
    const pay=e.type==='payment';
    return `<h2>In your Money tab</h2><p class="mute" style="margin-bottom:10px">${pay?'Moves money in your account. It does not count as income or spending.':owed?`${fmt(owed,g.cur)} counts as spending in ${esc(B.map(b=>b.name).join(' and '))}.`:'None of this counts as your spending.'}</p>${pay||paid>0?field(`data-mlink="${e.id}"`,B.some(b=>b.link[e.id])?linkOf(e.id,g):'',pay&&e.to===me?'Received in':'Paid from',g):''}`;
  }
};
money.start();
})();
