/* Part 1: reading group expenses from a file. No page code here, so it can be tested alone.
   Splitwise lists, for each expense, what every person is up or down by. Who paid follows from that. */
function readShared(R){   // table rows -> {names, rows:[{date,desc,cat,cost,cur,nets|payer,pay}], totals:{cur:[...]}, bad}
  const out={names:[],rows:[],totals:{},bad:0},code=v=>/^[A-Z]{3}$/.test(v||'');
  for(let i=0;i<Math.min(R.length,20);i++){
    if(R[i].length<7||!R.slice(i+1,i+4).some(r=>tableDate(r[0])&&code(r[4])))continue;
    if(tableDate(R[i][0]))continue;
    let w=R[i].length;while(w>5&&!R[i][w-1])w--;out.names=R[i].slice(5,w);
    for(const r of R.slice(i+1)){
      const nets=out.names.map((_,k)=>tableNum(r[5+k]));
      if(/total balance/i.test(r[1])||(!r[3]&&nets.some(Boolean))){out.totals[code(r[4])?r[4]:'']=nets;continue}
      const date=tableDate(r[0]),cost=tableNum(r[3]);if(!date||!(cost>0)){if(r.filter(Boolean).length>2)out.bad++;continue}
      out.rows.push({date,desc:r[1],cat:r[2],cost,cur:code(r[4])?r[4]:'',nets,pay:/^payment$/i.test(r[2])});
    }
    return out;
  }
  for(let i=0;i<Math.min(R.length,20);i++){   // our own group export
    const H=R[i],bc=H.map((v,k)=>/ balance change$/.test(v)?k:-1).filter(k=>k>=0),ac=H.findIndex(v=>/^Amount \([A-Z]{3}\)$/.test(v));if(bc.length<2||ac<0)continue;
    out.names=bc.map(k=>H[k].replace(/ balance change$/,''));const cur=H[ac].slice(8,11);
    for(const r of R.slice(i+1)){const nets=bc.map(k=>tableNum(r[k])),date=tableDate(r[0]);if(!date){if(/^balance$/i.test(r[2]))out.totals[cur]=nets;continue}
      out.rows.push({date,desc:r[2],cat:r[3],cost:tableNum(r[ac]),cur,nets,pay:/^payment$/i.test(r[1])})}
    return out;
  }
  for(let i=0;i<Math.min(R.length,20);i++){   // a plain list: date, description, amount, paid by, split between
    const f=re=>R[i].findIndex(v=>re.test(v)),c={d:f(/^date/i),t:f(/desc|what|item|title|detail/i),a:f(/amount|cost|price/i),p:f(/paid ?by|^payer|who paid/i),w:f(/split|shared? (by|with|between)|^for$|between/i),u:f(/^currency/i),k:f(/^category/i)};
    if(c.d<0||c.a<0||c.p<0)continue;const N=new Map(),name=v=>{v=v.trim();const k=v.toLowerCase();if(v&&!N.has(k)){N.set(k,out.names.length);out.names.push(v)}return N.get(k)};
    for(const r of R.slice(i+1)){const date=tableDate(r[c.d]),cost=tableNum(r[c.a]);if(!date||!(cost>0)||!(r[c.p]||'').trim()){if(r.filter(Boolean).length>1)out.bad++;continue}
      out.rows.push({date,desc:c.t<0?'':r[c.t],cat:c.k<0?'':r[c.k],cost,cur:c.u>=0&&code(r[c.u])?r[c.u]:'',payer:name(r[c.p]),who:c.w<0?[]:(r[c.w]||'').split(/[;,/&]| and /i).filter(x=>x.trim()&&!/^(all|everyone)$/i.test(x.trim())).map(name),pay:false})}
    return out.names.length?out:null;
  }
  return null;
}
function sharedEntry(r,ids,cur){   // one row -> entry fields, or null. Amounts are whole paise and always add up.
  const u=10**dec(cur),C=Math.round(r.cost*u);
  if(r.payer!=null){const w=[...new Set(r.who.length?r.who:ids.map((_,i)=>i))].map(i=>ids[i]);return {type:'expense',amount:C,payers:{[ids[r.payer]]:C},mode:'equal',split:Object.fromEntries(w.map(k=>[k,1]))}}
  const n=r.nets.map(v=>Math.round(v*u)),up=ids.filter((_,i)=>n[i]>0),down=ids.filter((_,i)=>n[i]<0),of=k=>n[ids.indexOf(k)];if(!up.length||!down.length)return null;
  if(r.pay&&up.length===1&&down.length===1&&Math.abs(of(up[0])-C)<=1)return {type:'payment',amount:C,from:up[0],to:down[0]};
  const owed=Object.fromEntries(down.map(k=>[k,-of(k)])),rest=C-sum(owed);if(rest<0||Math.abs(sum(owed)-up.reduce((a,k)=>a+of(k),0))>Math.max(2,ids.length))return null;
  // Several payers: the file gives only what each is up by, so their own shares are taken as equal. Balances stay exact.
  const own=rest?allocate(rest,Object.fromEntries(up.map(k=>[k,1])),''):{},paid=Object.fromEntries(up.map(k=>[k,of(k)+(own[k]||0)]));paid[up[0]]+=C-sum(paid);
  if(paid[up[0]]<0)return null;for(const k in own)if(own[k])owed[k]=own[k];
  return {type:'expense',amount:C,payers:paid,mode:'exact',split:owed,several:up.length>1};
}

/* Part 2: friends, activity, comments, totals, whiteboard, search, import */
(()=>{
const {page,row,flip,block}=prefs,short=n=>n.split(' ')[0];
const when=t=>{const d=new Date(t);return (iso(d)===today()?'':niceDate(iso(d))+', ')+d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})};
const mine=g=>{const m=meOf(g);return m?transfers(g).filter(t=>t.from===m||t.to===m).map(t=>t.to===m?{id:t.from,amt:t.amt}:{id:t.to,amt:-t.amt}):[]};

/* --- friends: the same name in two groups is treated as one person --- */
function people(){
  const P=new Map();
  for(const g of S.groups){const me=meOf(g);if(!me)continue;const T=Object.fromEntries(mine(g).map(t=>[t.id,t.amt]));
    for(const m of active(g)){if(m.id===me)continue;const k=m.name.trim().toLowerCase(),p=P.get(k)||P.set(k,{k,name:m.name,sum:{},at:[],g,id:m.id}).get(k),a=T[m.id]||0;p.sum[g.cur]=(p.sum[g.cur]||0)+a;p.at.push({g,id:m.id,a,used:involved(g,m.id)});if(m.upi)p.upi=m.upi}}
  return [...P.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
let show='all';
const line=s=>Object.entries(s).filter(x=>x[1]).map(([c,v])=>`<span class="${v>0?'pos':'neg'}"><span style="font-size:.8rem">${v>0?'owes you':'you owe'}</span><br><b class="num">${fmt(Math.abs(v),c)}</b></span>`).join('<br>');
function friends(){
  const L=people().filter(p=>{const v=Object.values(p.sum);return show==='all'||(show==='in'?v.some(x=>x>0):show==='out'?v.some(x=>x<0):v.some(Boolean))});
  return `<label class="f"><span>Show</span><select id="sshow">${[['all','Everyone'],['open','Not settled'],['in','People who owe you'],['out','People you owe']].map(([k,l])=>`<option value="${k}" ${show===k?'selected':''}>${l}</option>`).join('')}</select></label>
  <div class="card">${L.map(p=>`<button class="item" data-act="sFriend" data-k="${esc(p.k)}">${av(p.g,p.id)}<span class="grow"><b class="cut" style="display:block">${esc(p.name)}</b><span class="mute">${p.at.length>1?`${p.at.length} groups`:esc(p.at[0].g.name)}</span></span><span class="r">${line(p.sum)||`<span class="mute">${p.at.some(x=>x.used)?'settled':'no expenses'}</span>`}</span></button>`).join('')||'<div class="item mute">Nobody here.</div>'}</div>
  ${S.groups.some(g=>!meOf(g))?'<p class="mute" style="margin-top:10px">Groups where you have not chosen which one is you are left out. Choose it in group settings.</p>':''}`;
}
function friend(k){
  const p=people().find(p=>p.k===k);if(!p)return;const owes=Object.entries(p.sum).filter(x=>x[1]>0);
  sheet(esc(p.name),`<div class="card">${p.at.map(x=>`<div class="item"><span class="ic">${esc(x.g.emoji)||'👥'}</span><button class="grow" data-act="sGo" data-id="${x.g.id}" style="text-align:left;min-height:44px;padding:0"><b class="cut" style="display:block">${esc(x.g.name)}</b><span class="${x.a>0?'pos':x.a<0?'neg':'mute'}">${x.a?`${x.a>0?'owes you':'you owe'} ${fmt(Math.abs(x.a),x.g.cur)}`:x.used?'settled':'no expenses'}</span></button>${x.a?`<button class="btn sm p" data-act="sSettle" data-g="${x.g.id}" data-id="${x.id}" data-a="${x.a}">Settle</button>`:''}</div>`).join('')}</div>${p.upi?`<p class="mute" style="margin-top:10px">UPI ID: ${esc(p.upi)}</p>`:''}`,
  owes.length?`<button class="btn w" data-act="sNudge" data-k="${esc(p.k)}">Send a reminder</button>`:'');
}

/* --- activity --- */
const AL=()=>({add:true,edit:true,talk:true,pay:true,...S.pref.al});
function events(){
  const L=[];
  for(const g of S.groups){const byId=new Map(g.entries.map(e=>[e.id,e]));
    for(const e of g.entries){const pay=e.type==='payment',made=e.made||(e.deleted?0:e.updated);
      if(made)L.push({at:made,who:e.by,g,e,v:pay?'paid':'added',k:pay?'pay':'add'});
      if(e.deleted||(e.ed!=null&&e.updated>made+1500))L.push({at:e.updated,who:e.ed,g,e,v:e.deleted?'deleted':'changed',k:'edit'})}
    for(const c of g.notes||[])if(!c.deleted&&byId.has(c.e))L.push({at:c.made||c.updated,who:c.by,g,e:byId.get(c.e),v:'said',k:'talk',text:c.text});
    if(g.board?.updated)L.push({at:g.board.updated,who:g.board.by,g,v:'board',k:'edit'});
  }
  return L.sort((a,b)=>b.at-a.at);
}
const other=x=>x.who&&x.who!==meOf(x.g);
const fresh=()=>{const a=AL(),t=S.seenAct||0;return events().filter(x=>x.at>t&&other(x)&&a[x.k]).length};
const label=(g,e)=>e.type==='payment'?`${nm(g,e.from,1)} paid ${nm(g,e.to)}`:e.desc;
function tell(x){const w=x.who?nm(x.g,x.who,1):'',t=x.e?`“${label(x.g,x.e)}”`:'';
  return x.v==='board'?`${w||'Someone'} changed the whiteboard`:x.v==='said'?`${w||'Someone'} commented on ${t}`:x.v==='paid'?(w?`${w} recorded ${t}`:t.slice(1,-1)):x.v==='added'?(w?`${w} added ${t}`:x.e.desc):w?`${w} ${x.v} ${t}`:`${t} was ${x.v}`}
let many=60,seenAt=0;
function activity(){
  const L=events();seenAt=S.seenAct||0;const a=AL();
  setTimeout(()=>{if(route().home==='activity'&&L[0]&&L[0].at>(S.seenAct||0)){S.seenAct=Math.max(Date.now(),L[0].at);save();const d=$('.dot');if(d)d.remove()}},1500);
  return `<div class="card">${L.slice(0,many).map(x=>{const me=meOf(x.g),e=x.e;let s='';
    if(e&&e.type!=='payment'&&me&&!e.deleted&&x.v!=='said'){const p=posting(e,x.g.cur),n=(p.paid[me]||0)-(p.owed[me]||0);s=n?`<span class="${n>0?'pos':'neg'}">${n>0?'You get back':'You owe'} ${fmt(Math.abs(n),x.g.cur)}</span><br>`:'<span class="mute">You are not involved</span><br>'}
    if(x.v==='said')s=`<span style="overflow-wrap:anywhere">${esc(x.text)}</span><br>`;if(e?.type==='payment')s=`<span class="num">${fmt(e.amount,x.g.cur)}</span><br>`;
    return `<button class="item" data-act="${e&&!e.deleted?'sOpen':'sGo'}" data-id="${x.g.id}" data-e="${e?.id||''}" style="align-items:flex-start"><span class="ic">${x.v==='board'?'📝':x.v==='said'?'💬':x.v==='deleted'?'🗑️':e.type==='payment'?'✅':catOf(e.cat)[1]}</span><span class="grow"><b style="overflow-wrap:anywhere">${esc(tell(x))}</b>${x.at>seenAt&&other(x)&&a[x.k]?' <span class="dot">new</span>':''}<br>${s}<span class="mute">${esc(x.g.name)}, ${when(x.at)}</span></span></button>`}).join('')||'<div class="item mute">Nothing has happened yet.</div>'}</div>${L.length>many?'<p style="margin-top:12px"><button class="btn sm" data-act="sMore">Show older</button></p>':''}`;
}

/* --- comments and history on one entry --- */
function talk(g,e){
  const C=(g.notes||[]).filter(c=>c.e===e.id&&!c.deleted).sort((a,b)=>a.made-b.made),me=meOf(g),h=[];
  if(e.by&&e.made)h.push(`Added by ${nm(g,e.by)}, ${when(e.made)}`);if(e.ed&&e.updated>(e.made||0)+1500)h.push(`Changed by ${nm(g,e.ed)}, ${when(e.updated)}`);
  return `${h.length?`<p class="mute" style="margin-top:14px">${h.map(esc).join('<br>')}</p>`:''}<h2>Comments</h2>${C.map(c=>`<div class="say"><div class="row"><b class="grow">${esc(c.by?nm(g,c.by,1):'Someone')}</b>${c.by===me||!c.by?`<button class="mute" data-act="sUnsay" data-id="${c.id}" data-e="${e.id}" style="padding:8px">Delete</button>`:''}</div>${esc(c.text)}<br><span class="mute">${when(c.made)}</span></div>`).join('')}
  <div class="row" style="gap:8px"><input id="say" class="grow" maxlength="500" placeholder="Write a comment" aria-label="Write a comment"><button class="btn sm" data-act="sSay" data-id="${e.id}">Post</button></div>`;
}

/* --- totals --- */
let span='month';
function totals(){
  const g=G(),me=meOf(g),t=today().slice(0,7),[y,m]=t.split('-').map(Number),last=iso(new Date(y,m-2,1)).slice(0,7),E=live(g).filter(e=>span==='all'||e.date.startsWith(span==='month'?t:last)),A=active(g),P={},O={};let all=0,out=0,inn=0;
  for(const e of E){if(e.type==='payment'){if(e.from===me)out+=e.amount;if(e.to===me)inn+=e.amount;continue}const p=posting(e,g.cur);all+=p.total;for(const k in p.paid)P[k]=(P[k]||0)+p.paid[k];for(const k in p.owed)O[k]=(O[k]||0)+p.owed[k]}
  const f=v=>fmt(v,g.cur),L=(l,v)=>`<div class="item" style="min-height:48px"><span class="grow">${l}</span><b class="num">${v<0?'−':''}${f(Math.abs(v))}</b></div>`;
  sheet('Totals',`<div class="tabs" style="margin-top:0">${[['month','This month'],['last','Last month'],['all','All time']].map(([k,l])=>`<button data-act="sSpan" data-k="${k}" aria-pressed="${span===k}">${l}</button>`).join('')}</div>
  <div class="card">${L('Group spending',all)}${me?L('You paid for',P[me]||0)+L('Your share',O[me]||0)+L('Payments you made',out)+L('Payments you received',inn)+L('Change in your balance',(P[me]||0)-(O[me]||0)+out-inn):''}</div>
  <h2>Everyone</h2><div class="card"><table style="margin:0 14px;width:calc(100% - 28px)"><tr><th>Name</th><th>Paid</th><th>Share</th></tr>${A.map(m=>`<tr><td>${esc(nm(g,m.id,1))}</td><td>${f(P[m.id]||0)}</td><td>${f(O[m.id]||0)}</td></tr>`).join('')}</table></div>`);
}

/* --- whiteboard: one shared note for the group --- */
let had0='';
function board(){
  const g=G(),b=g.board;had0=b?.updated||0;
  sheet('Whiteboard',`<p class="mute" style="margin-bottom:10px">A note everyone in the group can read and change. Handy for a shopping list, Wi-Fi name or meeting point. Do not put passwords here.</p><textarea id="wb" rows="10" maxlength="5000" aria-label="Whiteboard">${esc(b?.text||'')}</textarea>${b?.updated?`<p class="mute" style="margin-top:8px">Last changed${b.by?` by ${esc(nm(g,b.by))}`:''}, ${when(b.updated)}</p>`:''}`,'<button class="btn p w" data-act="sBoardSave">Save</button>');
}

/* --- search in every group --- */
function find(v=''){
  const t=v.trim().toLowerCase(),L=t?S.groups.flatMap(g=>live(g).filter(e=>`${label(g,e)} ${e.note} ${e.type==='payment'?'payment':catOf(e.cat)[2]} ${g.name} ${Object.keys(e.payers||{}).map(k=>mem(g,k)?.name)} ${e.amount/10**dec(e.cur||g.cur)}`.toLowerCase().includes(t)).map(e=>({g,e}))).sort((a,b)=>b.e.date.localeCompare(a.e.date)):[];
  const h=!t?'<p class="mute">Search names, descriptions, notes, categories or amounts in all your groups.</p>':L.length?`<div class="card">${L.slice(0,80).map(({g,e})=>`<button class="item" data-act="sOpen" data-id="${g.id}" data-e="${e.id}"><span class="ic">${e.type==='payment'?'✅':catOf(e.cat)[1]}</span><span class="grow"><b class="cut" style="display:block">${esc(label(g,e))}</b><span class="mute cut" style="display:block">${esc(g.name)}, ${niceDate(e.date)}</span></span><b class="num">${fmt(e.amount,e.cur||g.cur)}</b></button>`).join('')}</div>${L.length>80?`<p class="mute" style="margin-top:8px">Showing 80 of ${L.length}. Type more to narrow it.</p>`:''}`:'<p>Nothing matches that search.</p>';
  if($('#sq')){$('#sres').innerHTML=h;return}
  sheet('Search',`<input type="search" id="sq" placeholder="Tea, Meera, 42…" aria-label="Search all groups" style="margin-bottom:14px"><div id="sres">${h}</div>`);$('#sq').focus();
}

/* --- import from Splitwise --- */
let F2=null;
const WORDS=[['food',/dining|restaurant|liquor|food and drink|snack|chai|tea|coffee|lunch|dinner|breakfast/i],['groceries',/grocer/i],['fuel',/gas\/fuel|petrol|diesel/i],['travel',/taxi|bus|train|plane|parking|\bcar\b|bicycle|transport/i],['stay',/hotel/i],['rent',/\brent\b|mortgage/i],['bills',/electric|water|tv|phone|internet|trash|heat|cleaning|utilit|household|maintenance/i],['fun',/movie|games|music|sports|entertainment/i],['shopping',/cloth|electronics|furniture|gift|shopping/i],['health',/medical|health/i]];
const guess=r=>{const c=CATS.find(c=>c[2].toLowerCase()===(r.cat||'').toLowerCase());if(c&&c[0]!=='other')return c[0];for(const s of [/^general$|^other$/i.test(r.cat||'')?'':r.cat||'',r.desc||''])if(s){const w=WORDS.find(x=>x[1].test(s))?.[0]||CATS.find(x=>x[3]?.test(s))?.[0];if(w)return w}return 'other'};
function importPage(){
  if(!F2)return page('Import from Splitwise',`<ol style="padding-left:20px;margin-bottom:14px"><li style="margin-bottom:8px">In Splitwise, open the group.</li><li style="margin-bottom:8px">Slide the row of buttons under the balances and tap <b>Export</b>. Save the CSV file.</li><li>Choose that file here.</li></ol><label class="btn p w">Choose CSV file<input type="file" id="swf" accept=".csv,.txt,text/csv,text/plain,text/comma-separated-values" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0"></label><p class="mute" style="margin-top:14px">It also reads a group exported from this app, and your own list with columns for date, description, amount and paid by, split equally. The file stays on this phone.</p>`);
  const f=F2,old=S.groups.find(g=>g.id===f.gid),p=plan();
  const opt=(i)=>`<select data-sm="${i}" aria-label="${esc(f.names[i])}"><option value="">New person</option>${old.members.filter(m=>!m.deleted).map(m=>`<option value="${m.id}" ${f.map[i]===m.id?'selected':''}>${esc(m.name)}</option>`).join('')}</select>`;
  page('Check the import',`<label class="f"><span>Add to</span><select id="swg"><option value="">A new group</option>${S.groups.map(g=>`<option value="${g.id}" ${g.id===f.gid?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label>
  ${old?`<p class="set">Who is who</p><div class="card" style="margin-bottom:14px">${f.names.map((n,i)=>`<div class="item"><span class="grow cut">${esc(n)}</span><span style="width:52%">${opt(i)}</span></div>`).join('')}</div>`
  :`<label class="f"><span>Group name</span><input id="swn" maxlength="80" value="${esc(f.name)}"></label><label class="f"><span>Which one is you?</span><select id="swme"><option value="-1">None of them</option>${f.names.map((n,i)=>`<option value="${i}" ${f.me===i?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`}
  ${p.other.map(c=>`<label class="f"><span>1 ${c} in ${p.g.cur}</span><input inputmode="decimal" data-sr="${c}" value="${f.rates[c]||''}" placeholder="Exchange rate"></label>`).join('')}
  <div class="card">${[['Expenses',p.exp],['Payments',p.pay],...(p.had?[['Already in this group',p.had]]:[])].map(([l,v])=>`<div class="item" style="min-height:46px"><span class="grow">${l}</span><b class="num">${v}</b></div>`).join('')}</div>
  <h2>Balances from this file</h2>${p.check===true?'<p class="pos" style="margin-bottom:8px">✓ These match the totals in the file.</p>':p.check===false?'<p class="neg" style="margin-bottom:8px">These differ from the totals in the file. Compare with Splitwise before you rely on them.</p>':''}<div class="card">${p.g.members.filter(m=>p.used.has(m.id)).map(m=>{const v=p.bal[m.id]||0;return `<div class="item" style="min-height:46px"><span class="grow cut">${esc(m.name)}</span><b class="num ${v>0?'pos':v<0?'neg':'mute'}">${v?(v>0?'gets ':'owes ')+fmt(Math.abs(v),p.g.cur):'settled'}</b></div>`}).join('')}</div>
  ${p.zero||f.bad||p.fail?`<p class="mute" style="margin-top:10px">Left out: ${[p.zero&&`${p.zero} that changed nobody's balance`,(f.bad+p.fail)&&`${f.bad+p.fail} lines that could not be read`].filter(Boolean).join(', ')}.</p>`:''}${p.multi?`<p class="mute" style="margin-top:8px">${p.multi} had several payers. The file does not say what each one paid, so their own shares are taken as equal. The balances are still exact.</p>`:''}
  ${!old||meOf(old)?`<label class="row" style="margin-top:16px"><input type="checkbox" id="swm" ${f.money?'checked':''}><span class="grow">Count my share in Money<br><span class="mute">Account balances are not changed by imported entries</span></span></label>`:''}`,
  `<button class="btn p w" data-act="sImportGo" ${p.add.length&&!p.need&&!p.dup?'':'disabled'}>${p.dup?'Two names point to the same person':p.need?'Enter the exchange rate':p.add.length?`Add ${p.add.length} entries`:'Nothing new to add'}</button>`,'sImport');
}
function plan(){   // works out everything without changing any saved data
  const f=F2,old=S.groups.find(g=>g.id===f.gid),count={};for(const r of f.rows)count[r.cur]=(count[r.cur]||0)+1;
  const main=Object.entries(count).filter(x=>CURS.includes(x[0])).sort((a,b)=>b[1]-a[1])[0]?.[0]||S.pref.cur||'INR',cur=old?.cur||main,ids=f.names.map((n,i)=>old&&f.map[i]||f.ids[i]),fresh1=f.names.map((n,i)=>({id:f.ids[i],name:n.slice(0,40),upi:'',deleted:false})).filter((m,i)=>ids[i]===m.id);
  const g={id:'x',cur,simplify:true,members:[...(old?old.members:[]),...fresh1],entries:[]},p={g,add:[],exp:0,pay:0,had:0,zero:0,fail:0,multi:0,need:false,other:[],ids,fresh:fresh1,used:new Set(ids)},seen={},have=new Map((old?.entries||[]).map(e=>[e.id,e]));
  if(new Set(ids).size<ids.length)p.dup=true;
  for(const r of f.rows){
    const c=CURS.includes(r.cur)?r.cur:cur,x=sharedEntry(r,ids,c);if(!x){r.nets?.some(Boolean)?p.fail++:p.zero++;continue}
    if(c!==cur&&!p.other.includes(c))p.other.push(c);const rt=c===cur?1:+f.rates[c];if(!(rt>0)){p.need=true;continue}
    const key=[r.date,r.desc,r.cost,r.cur,(r.nets||[r.payer,...r.who]).join()].join('|');seen[key]=(seen[key]||0)+1;const s=key+seen[key],id='sw'+hash(s).toString(36)+hash('~'+s).toString(36),{several,...y}=x;
    if(y.type==='payment'&&c!==cur)Object.assign(y,{type:'expense',payers:{[y.from]:y.amount},mode:'exact',split:{[y.to]:y.amount}});
    const e={id,date:r.date,note:'',deleted:false,made:+new Date(r.date+'T12:00'),...y,...(y.type==='payment'?{}:{desc:(r.desc||'Expense').slice(0,80),cat:guess(r),cur:c,rate:rt,repeat:''})};
    g.entries.push(e);e.type==='payment'?p.pay++:p.exp++;if(several)p.multi++;const h=have.get(id);h&&!h.deleted?p.had++:p.add.push(e);
  }
  p.bal=balances(g);const T=f.totals[cur]||f.totals[''];
  if(T&&!p.other.length)p.check=T.every((v,i)=>Math.abs(Math.round(v*10**dec(cur))-(p.bal[ids[i]]||0))<=1);
  return p;
}
function importGo(){
  const f=F2,p=plan(),old=S.groups.find(g=>g.id===f.gid),keep=$('#swm')?$('#swm').checked:true;let g=old;
  if(!g){g={id:uid(),name:f.name.trim()||'Splitwise group',emoji:'👥',cur:p.g.cur,simplify:S.pref.simple!==false,members:[],entries:[],updated:0};touch(g);S.groups.unshift(g)}
  p.fresh.forEach(m=>g.members.push(touch({...m})));if(!old){S.me[g.id]=f.me>=0?p.ids[f.me]:'';if(f.me>=0&&!S.name)S.name=f.names[f.me];if(!keep)money.groupGone(g.id,true)}
  else if(!keep)money.groupGone(g.id,true);
  const done=[];for(const e of p.add){const h=g.entries.find(x=>x.id===e.id);h?touch(Object.assign(h,e)):g.entries.push(touch(e));done.push(e.id);money.setLink(e.id,'',g)}
  F2=null;close(()=>{save();go('#/g/'+g.id);toast(`${done.length} added`,'Undo',()=>{if(!old&&!S.cloud?.[g.id]){S.groups.splice(S.groups.findIndex(x=>x.id===g.id),1);delete S.me[g.id];save();go('#/')}else{const h=S.groups.find(x=>x.id===g.id);for(const e of h.entries)if(done.includes(e.id)){e.deleted=true;touch(e)}save();render()}})});
}
function take(f){
  f.text().then(async x=>{
    if(/^PK|^%PDF/.test(x)||x.includes('\u0000'))return toast('That is not a CSV file. Open it and save it as CSV first.');
    const r=readShared(readTable(x));if(!r||!r.rows.length)return toast('No group expenses found in that file');
    const nm0=f.name.replace(/\.\w+$/,'').replace(/[_-]?\d{4}[-_]\d\d[-_]\d\d.*$/,'').replace(/[_-]?export$/i,'').replace(/[-_]+/g,' ').trim(),me=(S.name||'').toLowerCase(),i=r.names.findIndex(n=>me&&(n.toLowerCase()===me||short(n).toLowerCase()===short(me)));
    F2={...r,name:nm0.charAt(0).toUpperCase()+nm0.slice(1),ids:r.names.map(()=>uid()),map:[],me:i,gid:'',rates:{},money:true};const same=S.groups.find(g=>g.name.toLowerCase()===nm0.toLowerCase());if(same)pickGroup(same.id);importPage();
    const p=plan();for(const c of p.other)tools?.rate(c,p.g.cur,today()).then(v=>{if(F2&&!F2.rates[c]){F2.rates[c]=v.rate;importPage()}}).catch(()=>{});
  }).catch(()=>toast('Could not read that file'));
}
function pickGroup(id){
  const f=F2,g=S.groups.find(g=>g.id===id);f.gid=id;f.map=[];if(!g)return;const L=g.members.filter(m=>!m.deleted),used=new Set();
  const by=t=>f.names.forEach((n,i)=>{if(f.map[i])return;const c=L.filter(m=>!used.has(m.id)&&t(m.name.toLowerCase(),n.toLowerCase()));if(c.length===1){f.map[i]=c[0].id;used.add(c[0].id)}});
  by((a,b)=>a===b);by((a,b)=>short(a)===short(b)&&f.names.filter(n=>short(n.toLowerCase())===short(b)).length===1);
}

const later=(id,fn)=>{const run=()=>{go('#/g/'+id);fn&&fn()};dlg.open?close(run):run()};
Object.assign(ACT,{
  sHome:d=>{many=60;history.replaceState(history.state,'',{groups:'#/',friends:'#/f',activity:'#/a'}[d.k]);render()},
  sFriend:d=>friend(d.k),sGo:d=>later(d.id),sOpen:d=>later(d.id,()=>view(d.e)),sMore:()=>{many+=100;render()},
  sSettle:d=>later(d.g,()=>{const me=meOf(G()),a=+d.a;a>0?settleForm(d.id,me,a):settleForm(me,d.id,-a)}),
  sSettleUp:()=>{const g=G(),t=mine(g)[0],me=meOf(g);t?t.amt>0?settleForm(t.id,me,t.amt):settleForm(me,t.id,-t.amt):settleForm()},
  sNudge:d=>{const p=people().find(p=>p.k===d.k),L=p.at.filter(x=>x.a>0);send({text:`Hi ${short(p.name)}, a small reminder: ${L.map(x=>`${fmt(x.a,x.g.cur)} for ${x.g.name}`).join(' and ')}.${S.upi?` My UPI ID is ${S.upi}.`:''} Thanks!`})},
  sTotals:()=>{span='month';totals()},sSpan:d=>{span=d.k;totals()},sBoard:board,
  sBoardSave:()=>{const g=G();let t=$('#wb').value.trimEnd();if((g.board?.updated||0)!==had0&&g.board?.text!==t){t=(t+'\n\n--- Added by someone else meanwhile ---\n'+g.board.text).slice(0,5000);toast('Someone changed it while you were writing. Both versions were kept.')}g.board=touch({...(g.board||{}),id:'board',text:t,by:meOf(g)||''});close(()=>{save();render()})},
  sSay:d=>{const g=G(),t=$('#say').value.trim();if(!t)return toast('Write something first');(g.notes??=[]).push(touch({id:uid(),e:d.id,by:meOf(g)||'',text:t.slice(0,500),made:Date.now(),deleted:false}));save();const y=$('.sb',dlg).scrollTop;view(d.id);$('.sb',dlg).scrollTop=y+200},
  sUnsay:d=>{const g=G(),c=g.notes.find(c=>c.id===d.id),set=v=>{c.deleted=v;touch(c);save();if(dlg.open)view(d.e)};set(true);toast('Comment deleted','Undo',()=>set(false))},
  sFind:()=>find(),sAdd:()=>{if(S.groups.length===1)return later(S.groups[0].id,()=>newExpense());sheet('Add expense to',`<div class="card">${S.groups.map(g=>`<button class="item" data-act="sAddTo" data-id="${g.id}"><span class="ic">${esc(g.emoji)||'👥'}</span><b class="grow cut">${esc(g.name)}</b></button>`).join('')}</div>`)},sAddTo:d=>later(d.id,()=>newExpense()),
  sImport:()=>{F2=null;importPage()},sImportGo:importGo,sImportHere:()=>{F2=null;importPage()},
  sDefs:()=>{const L=S.groups.filter(g=>S.defs?.[g.id]);page('Default splits',L.length?`<div class="card">${L.map(g=>{const d=S.defs[g.id],n=Object.keys(d.split).length;return `<div class="item"><span class="ic">${esc(g.emoji)||'👥'}</span><span class="grow"><b class="cut" style="display:block">${esc(g.name)}</b><span class="mute">${{equal:'Equally',percent:'Percent',shares:'Shares'}[d.mode]}, ${n} people</span></span><button class="btn sm d" data-act="sDefDel" data-id="${g.id}">Remove</button></div>`}).join('')}</div>`:'<p>None saved yet. When you add an expense, set the split you use most and tap Save as default split.</p>')},
  sDefDel:d=>{const x=S.defs[d.id];delete S.defs[d.id];save();ACT.sDefs();toast('Default split removed','Undo',()=>{S.defs[d.id]=x;save();if(dlg.open)ACT.sDefs()})},
  sAlerts:()=>{const a=AL();page('Activity alerts',`<p style="margin-bottom:12px">When other people in a live group do these things, the Activity tab shows a number and a short message appears while the app is open.</p><div class="card">${[['add','When an expense is added'],['edit','When something is changed or deleted'],['talk','When someone comments'],['pay','When a payment is recorded']].map(([k,l])=>flip({add:'🧾',edit:'✏️',talk:'💬',pay:'✅'}[k],l,'al_'+k,a[k])).join('')}</div><p class="mute" style="margin-top:12px">${window.HL_APP?'This test app has no live groups yet, so there is nothing to alert you about.':'There are no emails, and no notifications while the app is closed. Those need a server.'}</p>`)}
});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='sq')find(t.value);if(t.id==='swn')F2.name=t.value});
document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(t.id==='sshow'){show=t.value;render()}
  if(t.id==='swf'&&t.files[0])take(t.files[0]);
  if(t.id==='swg'){pickGroup(t.value);importPage()}
  if(t.id==='swme')F2.me=+t.value;
  if(t.id==='swm')F2.money=t.checked;
  if(d.sm!=null){F2.map[+d.sm]=t.value;importPage()}
  if(d.sr){F2.rates[d.sr]=Number(t.value)>0?Number(t.value):'';importPage()}
});
document.addEventListener('keydown',e=>{if(e.target.id==='say'&&e.key==='Enter'){e.preventDefault();$('[data-act=sSay]').click()}});

split={
  friends,activity,talk,
  homeTabs(){const n=route().home==='activity'?0:fresh();return `<div class="tabs">${[['groups','Groups'],['friends','Friends'],['activity','Activity']].map(([k,l])=>`<button data-act="sHome" data-k="${k}" aria-pressed="${route().home===k}">${l}${k==='activity'&&n?`<span class="dot">${n>99?'99+':n}</span>`:''}</button>`).join('')}</div>`},
  owing(g){const T=mine(g);return T.length?`<div style="margin-top:8px">${T.slice(0,3).map(t=>`<div>${esc(t.amt>0?`${mem(g,t.id).name} owes you`:`You owe ${mem(g,t.id).name}`)} <b class="num">${fmt(Math.abs(t.amt),g.cur)}</b></div>`).join('')}${T.length>3?`<div class="mute">and ${T.length-3} more in Balances</div>`:''}</div>`:''},
  tools:g=>`<div class="qr">${[['sSettleUp','Settle up'],['sTotals','Totals'],['sBoard','Whiteboard'],['csv','Export'],['sImportHere','Import']].map(([a,l])=>`<button class="btn" data-act="${a}">${l}</button>`).join('')}</div>`,
  snapshot:g=>new Map([...g.entries,...(g.notes||[])].map(x=>[x.id,x.updated])),
  arrived(g,had){   // from live.js, after other people's changes come in
    if(!had.size)return;const a=AL(),me=meOf(g),L=[];
    for(const e of g.entries){const u=had.get(e.id);if(u>=e.updated||e.id.includes('_'))continue;const who=u==null?e.by:e.ed;if(!who||who===me)continue;const k=e.type==='payment'&&u==null?'pay':u==null&&!e.deleted?'add':'edit';if(a[k])L.push(tell({g,e,who,v:e.deleted?'deleted':u==null?(k==='pay'?'paid':'added'):'changed'}))}
    for(const c of g.notes||[])if(!had.has(c.id)&&c.by&&c.by!==me&&!c.deleted&&a.talk){const e=g.entries.find(e=>e.id===c.e);if(e)L.push(tell({g,e,who:c.by,v:'said'}))}
    if(L.length&&!dlg.open)toast(L.length>1?`${L.length} changes in ${g.name}`:L[0]);
  }
};
render();
})();
