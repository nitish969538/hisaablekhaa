/* Part 1: reading typed lines and bank CSV files. No page code here, so it can be tested alone. */
function readLine(text,o){   // "paid 450 for petrol yesterday from SBI" -> entry. o:{today,accounts:[{id,name}]}
  let t=' '+String(text).replace(/\s+/g,' ').trim()+' ',day=o.today;const back=n=>{const d=new Date(o.today+'T12:00Z');d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10)},cut=re=>{const m=t.match(re);if(m)t=t.replace(m[0],' ');return m};
  if(cut(/\s(day before yesterday|parso)\s/i))day=back(2);else if(cut(/\s(yesterday)\s/i))day=back(1);else if(cut(/\s(today|aaj)\s/i))day=back(0);
  const W=['sun','mon','tue','wed','thu','fri','sat'];let m=cut(/\son (sun|mon|tue|wed|thu|fri|sat)[a-z]*\s/i);if(m){const n=(new Date(o.today+'T12:00Z').getUTCDay()-W.indexOf(m[1].toLowerCase())+7)%7;day=back(n||7)}
  m=cut(/\s(?:on )?(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\s/);if(m){const y=m[3]?(+m[3]<100?2000+ +m[3]:+m[3]):+o.today.slice(0,4),d=new Date(Date.UTC(y,m[2]-1,+m[1]));if(d.getUTCDate()===+m[1]){let s=d.toISOString().slice(0,10);if(s>o.today&&!m[3])s=(y-1)+s.slice(4);day=s}}
  let acc='';for(const a of [...o.accounts].sort((a,b)=>b.name.length-a.name.length)){const e=a.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),x=cut(new RegExp('\\s(?:from|into|in|by|via|with|using|to) (?:my )?'+e+'\\s','i'));if(x){acc=a.id;break}}
  const inc=!!t.match(/\s(received|got|earned|credited|salary|income|refund|mila|mile)\s/i)&&!t.match(/\s(paid|spent|gave|bought)\s/i);
  m=t.match(/(?:rs\.?|₹|inr)\s*([\d,]+(?:\.\d+)?)\s*(k|lakh|lac)?(?=\s)/i)||[...t.matchAll(/\s([\d,]+(?:\.\d+)?)\s*(k|lakh|lac|rs|rupees)?(?=\s)/gi)].sort((a,b)=>(!!b[2]-!!a[2])||b[1].replace(/,/g,'')-a[1].replace(/,/g,''))[0];if(!m)return null;
  const u=(m[2]||'').toLowerCase(),amount=+m[1].replace(/,/g,'')*(u==='k'?1e3:/^la/.test(u)?1e5:1);if(!(amount>0))return null;t=t.replace(m[0],' ');
  const desc=t.replace(/\s(i|paid|spent|gave|bought|received|got|earned|credited|rs|rupees|for|on|at|of|from|ka|ki|ke|liye|mila|mile)(?=\s)/gi,' ').replace(/\s(i|paid|spent|for|on|at|of|a|from)(?=\s)/gi,' ').replace(/\s+/g,' ').trim();
  return {type:inc?'income':'expense',amount:Math.round(amount*100)/100,date:day,acc,desc:(desc.charAt(0).toUpperCase()+desc.slice(1)).slice(0,80)};
}
function readTable(text){   // CSV, semicolon or tab separated, with quotes
  const s=String(text).replace(/^\ufeff/,''),head=s.split('\n').slice(0,30).join('\n'),sep=[',',';','\t'].map(c=>[head.split(c).length,c]).sort((a,b)=>b[0]-a[0])[0][1],R=[];let row=[],c='',q=false;
  for(let i=0;i<s.length;i++){const x=s[i];if(q){if(x==='"'){if(s[i+1]==='"'){c+='"';i++}else q=false}else c+=x}else if(x==='"'&&!c.trim())q=true,c='';else if(x===sep){row.push(c.trim());c=''}else if(x==='\n'){row.push(c.replace(/\r$/,'').trim());R.push(row);row=[];c=''}else c+=x}
  if(c||row.length){row.push(c.trim());R.push(row)}return R.filter(r=>r.some(Boolean));
}
const tableDate=v=>{const M='janfebmaraprmayjunjulaugsepoctnovdec',s=String(v).trim();let y,m,d,x;if(x=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))[,y,m,d]=x;else if(x=s.match(/^(\d{1,2})[-\/. ](\d{1,2})[-\/. ](\d{2,4})/)){[,d,m,y]=x;if(+m>12)[d,m]=[m,d]}else if(x=s.match(/^(\d{1,2})[-\/. ]?([a-z]{3})[a-z]*[-\/., ]*(\d{2,4})/i)){[,d,m,y]=x;m=M.indexOf(m.toLowerCase())/3+1}else return '';y=+y<100?2000+ +y:+y;const u=new Date(Date.UTC(y,m-1,d));return isNaN(u)||u.getUTCDate()!==+d||u.getUTCMonth()!==m-1?'':u.toISOString().slice(0,10)};
const tableNum=v=>{const s=String(v??'').replace(/[₹$€£,\s]|rs\.?|inr/gi,''),m=s.match(/^\(?([-+]?\d*\.?\d+)\)?(cr|dr)?\.?$/i);return m?(s[0]==='('?-1:1)*+m[1]*(/dr/i.test(m[2]||'')?-1:1):0};
function findColumns(R){
  const is={date:/^(txn |transaction |tran |value )?date|^dt\b/i,desc:/narration|description|particular|details|remark|merchant|payee|^title|what/i,out:/debit|withdraw|paid out|my spending|^dr\b|spent/i,in:/credit|deposit|paid in|^income|^cr\b|received/i,amt:/^(transaction |txn )?amount|^amt|^value$/i,type:/^(type|dr ?\/ ?cr|cr ?\/ ?dr|transaction type)$/i,cat:/^category/i};
  for(let i=0;i<Math.min(R.length,40);i++){const c={};R[i].forEach((v,j)=>{for(const k in is)if(!(k in c)&&is[k].test(v)&&!(k!=='type'&&is.type.test(v))){c[k]=j;break}});if('date' in c&&('amt' in c||'out' in c||'in' in c))return {row:i,...c}}
  return null;
}
function readBank(R,c){   // rows + chosen columns -> {rows:[{date,desc,amount,type,cat}], bad}
  const rows=[];let bad=0;const has=k=>c[k]!=null&&c[k]!==''&&c[k]>=0;
  for(const r of R.slice(c.row+1)){
    const date=tableDate(r[c.date]);if(!date){if(r.filter(Boolean).length>2)bad++;continue}
    const ty=has('type')?r[c.type]:'';if(/group expense|settlement|moved/i.test(ty))continue;   // our own export: these live in the groups
    let v=0;if(has('out')||has('in'))v=(has('in')?Math.abs(tableNum(r[c.in])):0)-(has('out')?Math.abs(tableNum(r[c.out])):0);
    if(!v&&has('amt')){v=tableNum(r[c.amt]);if(/^(dr|debit|d|withdrawal|expense|spent)/i.test(ty))v=-Math.abs(v);if(/^(cr|credit|c|deposit|income|received)/i.test(ty))v=Math.abs(v)}
    if(!v){bad++;continue}rows.push({date,desc:has('desc')?String(r[c.desc]||'').slice(0,80):'',amount:Math.round(Math.abs(v)*100)/100,type:v<0?'expense':'income',cat:has('cat')?r[c.cat]:''});
  }
  return {rows,bad};
}

/* Part 2: the screens */
(()=>{
const app=window.Android&&Android.features?window.Android:null,VER='0.4';
S.pref??={};S.cats??={};S.num??={};
const pf=S.pref,put=(k,v)=>{S.pref[k]=v;save()};
const backBtn=to=>`<button class="icon" data-act="${to}" aria-label="Back" style="display:inline-grid;vertical-align:middle;margin-left:-14px"><svg viewBox="0 0 24 24" aria-hidden="true">${I.back}</svg></button>`;
const page=(title,body,foot='',to='settings')=>{sheet(backBtn(to)+title,body,foot);$('.sb',dlg).scrollTop=0};
const row=(ic,l,act,val='')=>`<button class="item" data-act="${act}"><span class="ic">${ic}</span><span class="grow">${l}</span>${val?`<span class="val cut">${val}</span>`:''}<span class="mute" aria-hidden="true">›</span></button>`;
const flip=(ic,l,key,on,sub='')=>`<label class="item"><span class="ic">${ic}</span><span class="grow">${l}${sub?`<br><span class="mute">${sub}</span>`:''}</span><input type="checkbox" data-pf="${key}" ${on?'checked':''}></label>`;
const block=(t,rows)=>`<p class="set">${t}</p><div class="card">${rows.filter(Boolean).join('')}</div>`;
const sel=(id,opts,now)=>`<select data-ps="${id}">${opts.map(([k,l])=>`<option value="${k}" ${String(now)===String(k)?'selected':''}>${l}</option>`).join('')}</select>`;
const only='<p class="mute">This one needs the Android app.</p>';
const ICONS=[['0','Indigo','#232c6e'],['1','Green','#0b6b4f'],['2','Maroon','#7a1f3d'],['3','Black','#15171f']],SIZES=[['.9','Small'],['1','Normal'],['1.15','Large'],['1.3','Largest']];
const st=()=>{try{return app?JSON.parse(app.state()):{}}catch{return {}}};

let tabOf='';
settings=function(){
  const n=st(),rec=recurring().length,on=tabOf||=route().money?'money':'split',R1=row('🔁','Repeating entries','pRepeat',rec?String(rec):'');
  sheet('Settings',`<div class="tabs" style="margin-top:0">${[['split','Split'],['money','Money']].map(([k,l])=>`<button data-act="pTab" data-k="${k}" aria-pressed="${on===k}">${l}</button>`).join('')}</div>
  ${on==='split'?`${block('Groups and friends',[row('📥','Import from Splitwise','sImport'),row('📤','Export a group','pExport'),row('➗','Default splits','sDefs',String(Object.keys(S.defs||{}).filter(k=>S.groups.some(g=>g.id===k)).length||'')),R1,flip('🪢','Simplify debts in new groups','simple',pf.simple!==false,'Fewer payments to settle up'),row('🤝','Who can see my groups','pShare')])}
  ${block('Activity',[row('🔔','Activity alerts','sAlerts')])}`
  :`${block('Bookkeeping',[row('🏦','Accounts','pAccounts',String(money.accounts()||'')),row('📒','My money books','mBooks',String(money.list().length)),row('🎯','Budget','pBudget'),row('🤝','Who can see my books','pShare')])}
  ${block('Quick entry',[row('💬','Entries from bank messages','smsSetup'),R1,row('📥','Import transactions','pImport'),row('⏰','Daily reminder','pRemind',n.remind?n.time:''),row('✨','Smart entry','pSmart',pf.quick===false?'Off':'On'),row('🖼️','Home screen widget','pWidget'),app?flip('🔔','Notification shortcut','bar',n.bar,'Add an entry from the notification area'):row('🔔','Notification shortcut','pOnlyApp')])}
  ${block('Month and calendar',[row('📆','Month starts on','pMonth','Day '+(pf.mday||1)),row('🗓️','Calendar','pCal')])}`}
  <h2 style="margin-top:28px">For both</h2>
  ${block('Profile',[row('🙂','My profile','pProfile',esc(S.name))])}${liveSync?.settings()||''}
  ${block('Adding entries',[row('🏷️','Categories','pCats'),row('💱','Default currency','pCur',pf.cur||'INR'),flip('🧮','Calculator','calc',pf.calc!==false,'A small keypad for adding up amounts'),flip('❟','Thousands separator','group',S.num.group!==false),row('🔢','Number format','pNum',fmt(123456750,pf.cur||'INR')),flip('🎵','Sound when saved','sound',pf.sound)])}
  ${block('Display',[row('🌓','Appearance','pTheme',{light:'Light',dark:'Dark'}[S.theme]||'Match phone'),app?row('🎨','App icon','pIcon',ICONS[n.icon||0][1]):'',row('🔠','Text size','pSize',(SIZES.find(x=>+x[0]===(pf.size||1))||SIZES[1])[1]),row('🌐','Language','pLang',pf.lang==='hi'?'हिन्दी':'English')])}
  ${block('Data and security',[row('☁️','Automatic backup','pAuto',S.auto?.last?niceDate(S.auto.last):''),row('💾','Backup and restore','pBackup'),on==='money'?row('📤','Export data','pExport'):'',row('🔒','App lock','pLock',S.lock?'On':'Off'),row('🔗','Links for other apps','pApi'),row('🗑️','Delete all data','pWipe')])}
  ${block('Help',[row('❓','Help','pHelp'),row('✉️','Send feedback','pFeedback'),row('ℹ️','About','pAbout'),row('🛡️','Privacy policy','pPrivacy'),row('📄','Terms of use','pTerms')])}`);
};

/* --- profile, sharing, categories --- */
const recurring=()=>[...money.book().tx.filter(t=>t.repeat&&!t.deleted).map(t=>({id:t.id,t:t.desc||money.cat(t.cat)[2],a:t.amount,c:money.book().cur,r:t.repeat,d:t.date,ic:money.cat(t.cat)[1],s:''})),...S.groups.flatMap(g=>live(g).filter(e=>e.repeat).map(e=>({id:e.id,g:g.id,t:e.desc,a:e.amount,c:e.cur,r:e.repeat,d:e.date,ic:catOf(e.cat)[1],s:g.name})))];
const nextOf=x=>{for(let n=1;n<1200;n++){const d=nth(x.d,x.r,n);if(d>today())return d}return ''};
let kindOf='out';
const base=()=>kindOf==='out'?money.OUT:money.IN;
function cats(){
  const mine=(S.cats[kindOf]||[]).map(ownCat).filter(Boolean);
  page('Categories',`<div class="tabs" style="margin-top:0">${[['out','Spending'],['in','Income']].map(([k,l])=>`<button data-act="pCatKind" data-k="${k}" aria-pressed="${kindOf===k}">${l}</button>`).join('')}</div>
  ${mine.length?`<p class="set">Yours</p><div class="card">${mine.map(c=>`<button class="item" data-act="pCatEdit" data-k="${c[0]}"><span class="ic">${c[1]}</span><span class="grow cut">${c[2]}</span><span class="mute">Edit</span></button>`).join('')}</div>`:''}
  <p style="margin:12px 0"><button class="btn" data-act="pCatEdit">+ New category</button></p>
  <p class="set">Built in</p><p class="mute" style="margin:0 2px 8px">Untick any you do not use. Old entries keep their category.</p><div class="card">${base().map((c,i,a)=>`<label class="item"><span class="ic">${c[1]}</span><span class="grow">${c[2]}</span><input type="checkbox" data-hide="${c[0]}" ${S.cats.hide?.includes(c[0])?'':'checked'} ${i===a.length-1?'disabled':''}></label>`).join('')}</div>`);
}
const PICK=['🍼','🐶','✈️','🏋️','💇','👕','📱','🎂','🪔','🙏','🏥','🚿','🔧','🪴','📈','☕','🚬','🎮','🧹','👶','🚌','🅿️','🎓','💻'];
let C=null;
function catEdit(k){const c=ownCat(k);C={old:c?.[0]||'',ic:c?.[1]||PICK[0],l:c?.[2]||''};catDraw()}
const catDraw=()=>page(C.old?'Edit category':'New category',`<label class="f"><span>Name</span><input id="cn" maxlength="20" value="${esc(C.l)}" placeholder="Gym"></label><span class="lab">Icon</span><div class="row wrap" style="gap:6px">${[...new Set([C.ic,...PICK])].map(e=>`<button class="chip" data-act="pCatIcon" data-k="${esc(e)}" aria-pressed="${C.ic===e}">${esc(e)}</button>`).join('')}</div>`,`<div class="row">${C.old?'<button class="btn d" data-act="pCatDel">Delete</button>':''}<button class="btn p grow" data-act="pCatSave">Save</button></div>`,'pCats');
function catSave(){
  const l=$('#cn').value.trim(),k=cleanCat('c_'+C.ic+l);if(!l||!ownCat(k))return toast('Give the category a name');
  const L=S.cats[kindOf]??=[];if(k!==C.old&&L.includes(k)||base().some(c=>c[2].toLowerCase()===l.toLowerCase()))return toast('You already have that category');
  if(C.old&&k!==C.old){L[L.indexOf(C.old)]=k;for(const b of money.list()){for(const t of b.tx)if(t.cat===C.old){t.cat=k;touch(t)}const x=b.budgets[C.old];if(x?.v){b.budgets[k]={v:x.v,u:Date.now()};b.budgets[C.old]={v:0,u:Math.max(Date.now(),x.u+1)}}}for(const g of S.groups)for(const e of g.entries)if(e.cat===C.old){e.cat=k;touch(e)}}
  else if(!C.old)L.push(k);
  save();render();cats();
}

/* --- quick entry, calculator, calendar --- */
const quickOn=()=>S.pref.quick!==false;
function useLine(){
  const el=$('#ql'),r=el&&readLine(el.value,{today:today(),accounts:money.book().acc.filter(a=>!a.deleted)});if(!r)return toast('Type an amount and what it was for, such as chai 20');
  const X=money.draft;if(X.type==='transfer')X.type=r.type;const inc=r.type==='income';Object.assign(X,{type:r.type,amount:String(r.amount),date:r.date,desc:r.desc,quick:''});if(r.acc)X.acc=r.acc;
  X.cat=S.sms?.cat?.[r.desc.toLowerCase()]||money.pick(r.desc+(inc?' '+el.value:''),inc?money.IN:money.OUT);X.catSet=X.cat!=='other'&&X.cat!=='income';money.form();
}
const KEYS=['7','8','9','÷','4','5','6','×','1','2','3','−','0','.','⌫','+'];
function pad(id){
  const p=$('#pad'),i=$('#'+id);if(p.innerHTML){p.innerHTML='';i.inputMode='decimal';return}
  i.inputMode='none';i.blur();p.innerHTML=`<div class="pad">${KEYS.map(k=>`<button data-act="pKey" data-id="${id}" data-k="${k}" class="${/\d|\./.test(k)?'':'o'}" ${k==='⌫'?'aria-label="Delete last"':''}>${k}</button>`).join('')}<button data-act="pKey" data-id="${id}" data-k="C" class="o" style="grid-column:span 2">Clear</button><button data-act="pKey" data-id="${id}" data-k="=" class="o" style="grid-column:span 2">=</button></div>`;
}
function key(d){
  const i=$('#'+d.id);if(!i)return;let v=i.value;if(d.k==='C')v='';else if(d.k==='⌫')v=v.slice(0,-1);else if(d.k==='='){const x=calc(v);if(Number.isFinite(x))v=String(Math.round(x*100)/100);else return toast('That sum is not complete')}else if(/[÷×−+]/.test(d.k)&&/[÷×−+]$/.test(v))v=v.slice(0,-1)+d.k;else v+=d.k;
  i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));
}
let cm='',cd='';
function cal(){
  cm||=today().slice(0,7);cd=cd.startsWith(cm)?cd:cm===today().slice(0,7)?today():'';const [y,m]=cm.split('-').map(Number),n=new Date(y,m,0).getDate(),w=S.pref.wday??1,first=(new Date(y,m-1,1).getDay()-w+7)%7,T=money.all().filter(t=>t.date.startsWith(cm)),by={};for(const t of T)by[t.date]=(by[t.date]||0)+t.spend;const cur=money.book().cur;
  const names=Array.from({length:7},(_,i)=>new Date(2023,0,1+(i+w)%7).toLocaleDateString(undefined,{weekday:'short'})),D=T.filter(t=>t.date===cd);
  sheet('Calendar',`<div class="row" style="margin-bottom:8px"><button class="icon" data-act="pCalGo" data-n="-1" aria-label="Previous month"><svg viewBox="0 0 24 24" aria-hidden="true">${I.back}</svg></button><b class="grow" style="text-align:center">${new Date(y,m-1,1).toLocaleDateString(undefined,{month:'long',year:'numeric'})}</b><button class="icon" data-act="pCalGo" data-n="1" aria-label="Next month"><svg viewBox="0 0 24 24" aria-hidden="true" style="transform:scaleX(-1)">${I.back}</svg></button></div>
  <div class="cal">${names.map(x=>`<span class="h">${x}</span>`).join('')}${'<span class="z"></span>'.repeat(first)}${Array.from({length:n},(_,i)=>{const d=cm+'-'+String(i+1).padStart(2,'0');return `<button data-act="pCalDay" data-k="${d}" aria-pressed="${d===cd}">${i+1}<small>${by[d]?short(by[d],cur):'&nbsp;'}</small></button>`}).join('')}</div>
  ${cd?`<h2 class="row"><span class="grow">${niceDate(cd)}</span><button class="btn sm" data-act="pCalAdd">+ Add entry</button></h2><div class="card">${D.map(t=>`<button class="item" data-act="pCalOpen" data-id="${t.id}" ${t.gid?`data-g="${t.gid}"`:t.far?'data-far="1"':''}><span class="grow cut">${esc(t.title)}</span><b class="num ${t.income?'pos':''}">${t.income?'+':''}${fmt(t.income||t.spend||t.amount||Math.abs(t.flow||0),cur)}</b></button>`).join('')||'<div class="item mute">Nothing on this day.</div>'}</div>`:''}
  <label class="f" style="margin-top:16px"><span>Week starts on</span>${sel('wday',[[1,'Monday'],[0,'Sunday'],[6,'Saturday']],w)}</label>`);
}
const short=(v,c)=>{const x=v/10**dec(c);return x>=1e5?+(x/1e5).toFixed(1)+'L':x>=1e4?Math.round(x/1e3)+'K':String(Math.round(x))};

/* --- import and export --- */
let R=null,col=null,fileName='';
const COLS=[['date','Date'],['desc','Description'],['out','Money out'],['in','Money in'],['amt','Amount (one column)'],['type','Debit or credit']];
function importPage(){
  if(!R)return page('Import transactions',`<p style="margin-bottom:12px">Bring in a statement from your bank, or entries from another app, as a CSV file. Most banks offer CSV or Excel under statement download. For an Excel file, open it and save it as CSV first.</p><p class="mute" style="margin-bottom:16px">The file is read on this phone and is not uploaded.</p><label class="btn p w">Choose CSV file<input type="file" id="csvf" accept=".csv,.txt,text/csv,text/plain,text/comma-separated-values" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0"></label>`);
  const {rows,bad}=readBank(R,col),b=money.book(),wide=R[col.row];
  page('Check the import',`<p class="mute" style="margin-bottom:12px">${esc(fileName)}</p><div class="g2">${COLS.map(([k,l])=>`<label class="f"><span>${l}</span><select data-ci="${k}"><option value="-1">None</option>${wide.map((v,i)=>`<option value="${i}" ${col[k]===i?'selected':''}>${esc(v||'Column '+(i+1))}</option>`).join('')}</select></label>`).join('')}</div>
  ${b.acc.some(a=>!a.deleted)?`<label class="f"><span>These belong to</span><select id="impa"><option value="">No account</option>${b.acc.filter(a=>!a.deleted).map(a=>`<option value="${a.id}" ${col.acc===a.id?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label>`:''}
  <h2>First few</h2><div class="card">${rows.slice(0,5).map(r=>`<div class="item"><span class="grow"><b class="cut" style="display:block">${esc(r.desc||'No description')}</b><span class="mute">${niceDate(r.date)}</span></span><b class="num ${r.type==='income'?'pos':''}">${r.type==='income'?'+':'−'}${fmt(Math.round(r.amount*10**dec(b.cur)),b.cur)}</b></div>`).join('')||'<div class="item">No entries found. Check the columns above.</div>'}</div>${bad?`<p class="mute" style="margin-top:8px">${bad} lines without a date or amount will be left out.</p>`:''}`,
  `<button class="btn p w" data-act="pImportGo" ${rows.length?'':'disabled'}>Add ${rows.length} entries to ${esc(b.name)}</button>`,'pImport');
}
function importGo(){
  const b=money.book(),{rows}=readBank(R,col),a=$('#impa')?.value||'',seen={},have={},done=[];let same=0;
  for(const t of b.tx)if(!t.deleted){const k=[t.date,t.type,t.amount].join();have[k]=(have[k]||0)+1}
  for(const r of rows){
    const amt=Math.round(r.amount*10**dec(b.cur)),k=[r.date,r.type,amt].join(),s=k+r.desc;seen[s]=(seen[s]||0)+1;const id='imp'+hash(s+seen[s]).toString(36)+hash(seen[s]+s).toString(36);
    if(have[k]>0){have[k]--;same++;continue}
    const L=r.type==='income'?money.IN:money.OUT,cat=L.find(c=>c[2].toLowerCase()===r.cat.toLowerCase())?.[0]||S.sms?.cat?.[r.desc.toLowerCase()]||money.pick(r.desc,L),old=b.tx.find(t=>t.id===id),t=touch({...(old||{}),id,type:r.type,amount:amt,desc:r.desc,cat,acc:a,to:'',date:r.date,repeat:'',note:'',by:'',deleted:false});
    old?Object.assign(old,t):b.tx.push(t);done.push(id);
  }
  R=null;close(()=>{save();go('#/m/entries');toast(`${done.length} added${same?`, ${same} already there`:''}`,done.length?'Undo':'',done.length?()=>{for(const t of money.book().tx)if(done.includes(t.id)){t.deleted=true;touch(t)}save();render()}:undefined)});
}
const wipeSheet=()=>page('Delete all data',`<p style="margin-bottom:12px">This removes every group, money book, setting and saved message from this phone. It cannot be undone.</p><p class="mute" style="margin-bottom:14px">Live groups and backed-up books stay in Firebase for everyone who uses them. Backup files you saved also stay.</p><p style="margin-bottom:16px"><button class="btn" data-act="backup">Save backup first</button></p><label class="f"><span>Type DELETE to confirm</span><input id="wipe" autocomplete="off" autocapitalize="characters"></label>`,'<button class="btn d w" data-act="pWipeGo">Delete everything</button>');

/* --- app lock: hides the app from people holding the phone. It does not encrypt the data. --- */
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
async function digest(pin,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:200000},k,256))}
let wrong=0,hold=0,left=0,lk=null;
function lockNow(){
  if(!S.lock||lk)return;document.documentElement.classList.add('locked');lk=document.createElement('dialog');lk.id='lock';lk.setAttribute('aria-label','App locked');
  lk.innerHTML=`<img src="icon.png" width="72" height="72" alt="" style="border-radius:18px"><h1>HisaabLekhaa</h1><label class="f"><span>Enter your PIN</span><input id="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></label><p class="neg" id="pmsg" role="alert" style="min-height:1.4em"></p><button class="btn p" id="pgo">Unlock</button>${app?'<button class="btn" id="pdev">Use phone lock</button>':''}`;
  lk.addEventListener('cancel',e=>e.preventDefault());document.body.append(lk);lk.showModal();
  const tryPin=async()=>{const i=$('#pin',lk);if(Date.now()<hold){$('#pmsg',lk).textContent=`Too many tries. Wait ${Math.ceil((hold-Date.now())/1000)} seconds.`;return}if(await digest(i.value,S.lock.salt)===S.lock.hash)return unlock();i.value='';wrong++;if(wrong%5===0)hold=Date.now()+3e4;$('#pmsg',lk).textContent='That PIN is not right';i.focus()};
  $('#pgo',lk).onclick=tryPin;$('#pin',lk).onkeydown=e=>{if(e.key==='Enter')tryPin()};$('#pin',lk).oninput=e=>{if(e.target.value.length===S.lock.len)tryPin()};if(app)$('#pdev',lk).onclick=()=>app.phoneLock();$('#pin',lk).focus();
}
function unlock(){wrong=0;lk?.remove();lk=null;document.documentElement.classList.remove('locked')}
window.phoneUnlocked=()=>{left=Date.now()+8000;unlock()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)left=Date.now();else{if(S.lock&&Date.now()-left>(S.lock.wait??60)*1000)lockNow();autoBackup()}});

/* --- automatic backup: one file a day into a folder you choose --- */
const backupText=()=>JSON.stringify({...S,cloud:undefined,pending:undefined,fx:undefined,sms:undefined,lock:undefined,auto:undefined});
function autoBackup(force){
  if(!app||!S.auto?.on||(!force&&S.auto.last===today()))return;
  if(!S.groups.length&&!money.list().some(b=>b.tx.length||b.acc.length))return force&&toast('Nothing to back up yet');
  if(app.autoSave(`HisaabLekhaa auto ${today()}.json`,backupText())){S.auto.last=today();S.auto.bad=false;save();if(force)toast('Backed up')}else{if(!S.auto.bad||force)toast('Automatic backup could not write to its folder. Choose it again.');S.auto.bad=true;save()}
}
window.folderPicked=(ok,name)=>{if(!ok)return;S.auto={on:true,name,last:''};save();autoBackup(true);ACT.pAuto()};
window.nativeDone=(what,ok)=>{if(what==='notify'&&!ok)toast('Allow notifications for this app in phone settings');if(dlg.open)(what==='notify'&&/Daily reminder/.test($('#dt').textContent)?ACT.pRemind:settings)()};

/* --- links: hisaablekhaa://add?amount=240&desc=Tea or #add?amount=240&desc=Tea --- */
window.openLink=q=>{
  const p=new URLSearchParams(q),t=['income','expense'].includes(p.get('type'))?p.get('type'):'expense',L=t==='income'?money.IN:money.OUT,b=money.book(),want=(p.get('cat')||'').toLowerCase(),d=tableDate(p.get('date')||''),a=b.acc.find(a=>!a.deleted&&a.name.toLowerCase()===(p.get('account')||'').toLowerCase()),n=Number(p.get('amount')),desc=(p.get('desc')||'').slice(0,80);
  const o={type:t,amount:n>0&&n<1e10?String(n):'',desc,cat:[...L,...(S.cats[t==='income'?'in':'out']||[]).map(ownCat).filter(Boolean)].find(c=>c[0]===want||c[2].toLowerCase()===want)?.[0]||(desc?money.pick(desc,L):L.at(-1)[0]),catSet:!!want};if(a)o.acc=a.id;if(d)o.date=d;
  const run=()=>{go('#/m');money.open(o)};dlg.open?close(run):run();
};
const hashLink=()=>{const m=location.hash.match(/^#add\??(.*)$/);if(!m)return false;history.replaceState(null,'','#/m');openLink(m[1]);return true};
addEventListener('hashchange',hashLink);

/* --- words --- */
const doc=h=>`<div class="doc">${h}</div>`;
const HELP=doc(`<h2>Split a bill</h2><p>In Split, make a group and add who is in it. Tap Add expense, type the amount, choose who paid and how to split it. Balances shows who should pay whom.</p>
<h2>Move from Splitwise</h2><p>In Splitwise, open the group and tap Export to save a CSV file. Here, use Settings, Split, Import from Splitwise. Balances are checked against the file before anything is added.</p>
<h2>Track your own money</h2><p>In Money, add your accounts with today's balance. Then add what you spend and receive. Your share of group bills is counted by itself.</p>
<h2>Why is my spending less than what I paid?</h2><p>When you pay for others, only your share is spending. The rest is money your friends owe you.</p>
<h2>A friend paid me back. Where do I add it?</h2><p>In the group, open Balances and tap Settle. It goes into your account but is not income.</p>
<h2>My balance is wrong</h2><p>Open Money, Accounts, tap the account and type the real balance. The app continues from there.</p>
<h2>I changed phones</h2><p>On the old phone use Settings, Backup and restore, Save backup. Send yourself the file and import it on the new phone.</p>
<h2>I forgot my PIN</h2><p>On Android, tap Use phone lock. In a browser there is no way back in except clearing the site's data, so keep a backup.</p>`);
const PRIV=doc(`<p class="mute">Last changed 30 December 2026</p><h2>What stays on your phone</h2><p>Groups, expenses, accounts, budgets, bill photos and bank messages are stored and read on your phone. There are no ads and no tracking.</p>
<h2>What can leave your phone</h2><ul><li>If you turn on live sync or online backup, that group or money book is stored in the Firebase project of whoever runs this copy of the app. People you invite can see it, and so can the person who runs that project.</li><li>If you ask for an exchange rate, the app requests the day's rates from a public service. Your amounts are not sent.</li><li>Files, links and summaries go only where you send them.</li></ul>
<h2>Bank messages</h2><p>Reading messages is off until you allow it, and only in the edition that supports it. OTPs, offers and messages from people are ignored. Message text is never uploaded or put in a backup.</p>
<h2>Removing your data</h2><p>Settings, Delete all data clears this phone. To remove online data, stop live sync or backup for that group or book first.</p>`);
const TERMS=doc(`<p class="mute">Last changed 30 December 2026</p><p>HisaabLekhaa helps you keep records. It does not move money, hold money or give financial advice.</p><ul><li>Check amounts read from bills, messages, files and exchange rates before you rely on them.</li><li>Open UPI app only hands the details to your UPI app. Check the name and amount there before paying.</li><li>Keep your own backups. The app is provided as it is, and lost data may not be recoverable.</li><li>Add other people's details only if they are happy for you to.</li><li>Use the app lawfully, and do not try to open groups or books you were not invited to.</li></ul>`);

const share=t=>navigator.share?send({text:t}):copy(t);
Object.assign(ACT,{
  settings:(d,el)=>{if(el&&!dlg.open)tabOf='';settings()},pTab:d=>{tabOf=d.k;settings();$('.sb',dlg).scrollTop=0},
  pOnlyApp:()=>page('Notification shortcut',only),
  pProfile:()=>page('My profile',`<label class="f"><span>Your name</span><input id="pn" maxlength="40" value="${esc(S.name||'')}"></label><label class="f"><span>UPI ID</span><input id="pu" value="${esc(S.upi||'')}" placeholder="name@bank" autocapitalize="off" autocomplete="off"></label>${S.groups.some(g=>meOf(g))?'<label class="row"><input type="checkbox" id="pall" checked><span class="grow">Also change it in my groups</span></label>':''}<p class="mute" style="margin-top:14px">Used for new groups. Your UPI ID lets friends pay you from the app.</p>`,'<button class="btn p w" data-act="pProfileSave">Save</button>'),
  pProfileSave:()=>{const n=$('#pn').value.trim(),u=$('#pu').value.trim();if(!n)return toast('Type your name');if(u&&!/^[\w.-]{2,}@[\w.-]{2,}$/.test(u))return toast('A UPI ID looks like name@bank');
    let skip=0;if($('#pall')?.checked)for(const g of S.groups){const m=mem(g,meOf(g));if(!m||m.name===n&&(m.upi||'')===u)continue;if(g.members.some(x=>x!==m&&!x.deleted&&x.name.toLowerCase()===n.toLowerCase())){skip++;continue}touch(Object.assign(m,{name:n,upi:u}))}
    S.name=n;S.upi=u;save();render();settings();toast(skip?`Saved. ${skip} group already has someone called ${n}.`:'Saved')},
  pShare:()=>page('Data sharing',`<p class="mute" style="margin-bottom:12px">${window.HL_APP?'This test app keeps everything on this phone. You can send a copy of a group as a file.':'Who can see what. Nothing is shared until you turn it on.'}</p>${block('Money books',money.list().map(b=>`<button class="item" data-act="pShareBook" data-id="${b.id}"><span class="ic">📒</span><span class="grow cut">${esc(b.name)}</span><span class="val">${shareState(b)}</span></button>`))}${S.groups.length?block('Groups',S.groups.map(g=>`<button class="item" data-act="pShareGroup" data-id="${g.id}"><span class="ic">${esc(g.emoji)||'👥'}</span><span class="grow cut">${esc(g.name)}</span><span class="val">${shareState(g)}</span></button>`)):''}`),
  pShareBook:d=>close(()=>{money.select(d.id);go('#/m');money.shareBook()}),pShareGroup:d=>close(()=>{go('#/g/'+d.id);ACT.share()}),
  pCats:cats,pCatKind:d=>{kindOf=d.k;cats()},pCatEdit:d=>catEdit(d.k),pCatIcon:d=>{C.l=$('#cn').value;C.ic=d.k;catDraw()},pCatSave:catSave,
  pCatDel:()=>{const k=C.old,at=S.cats[kindOf].indexOf(k),L=S.cats[kindOf];L.splice(at,1);save();render();cats();toast('Removed. Old entries keep it.','Undo',()=>{L.splice(at,0,k);save();if(dlg.open)cats()})},
  pAccounts:()=>close(()=>go('#/m/accounts')),pBudget:()=>close(()=>go('#/m/budgets')),
  pRepeat:()=>{const L=recurring();page('Repeating entries',L.length?`<div class="card">${L.map(x=>`<div class="item"><span class="ic">${x.ic}</span><span class="grow"><b class="cut" style="display:block">${esc(x.t)}</b><span class="mute">${fmt(x.a,x.c)} ${x.r==='week'?'every week':'every month'}${x.s?', '+esc(x.s):''}<br>Next on ${niceDate(nextOf(x))}</span></span><button class="btn sm d" data-act="pStop" data-id="${x.id}" data-g="${x.g||''}">Stop</button></div>`).join('')}</div><p class="mute" style="margin-top:10px">Stopping keeps the entries already made.</p>`:'<p>Nothing repeats yet. When you add an entry or a group expense, choose Repeat to have rent, salary or a subscription added by itself.</p>')},
  pStop:d=>{const g=d.g&&S.groups.find(g=>g.id===d.g),e=(g?g.entries:money.book().tx).find(x=>x.id===d.id),was=e.repeat,set=v=>{e.repeat=v;touch(e);save();render();if(dlg.open)ACT.pRepeat()};set('');toast('Stopped','Undo',()=>set(was))},
  pImport:()=>{R=null;importPage()},pImportGo:importGo,
  pRemind:()=>{const n=st();page('Daily reminder',app?`<p style="margin-bottom:14px">A notification each day so spending does not get forgotten. It stays quiet on days you have already added something.</p><label class="f"><span>Time</span><input type="time" id="rt" value="${n.time||'21:00'}"></label><p class="mute">Android may show it a few minutes late to save battery.</p>`:only,app?`<div class="row">${n.remind?'<button class="btn d" data-act="pRemindOff">Turn off</button>':''}<button class="btn p grow" data-act="pRemindOn">${n.remind?'Save':'Turn on'}</button></div>`:'')},
  pRemindOn:()=>{const [h,m]=($('#rt').value||'21:00').split(':').map(Number);app.remind(true,h,m);toast('Reminder is on')},pRemindOff:()=>{app.remind(false,0,0);toast('Reminder is off');setTimeout(ACT.pRemind,150)},
  pSmart:()=>{const n=Object.keys(S.sms?.cat||{}).length;page('Smart entry',`<p style="margin-bottom:12px">Type or say a whole entry in one line, and the app fills in the amount, date, account and category. Try:</p><div class="card" style="margin-bottom:14px">${['chai 20','petrol 450 yesterday','received 5000 from Meera','groceries 1.2k on monday'].map(x=>`<div class="item">${x}</div>`).join('')}</div><p class="mute" style="margin-bottom:14px">To speak, tap the microphone on your keyboard. This follows fixed rules on your phone. It is not an AI service, so it is free, private and works offline.</p><div class="card">${flip('✨','Show it when adding an entry','quick',quickOn())}</div>${n?`<p class="set">What it has learned</p><p class="mute" style="margin-bottom:8px">Categories you chose for ${n} names from bank messages are used again.</p><button class="btn sm d" data-act="pForget">Forget them</button>`:''}`)},
  pForget:()=>{S.sms.cat={};save();ACT.pSmart();toast('Done')},pLine:useLine,
  pWidget:()=>page('Home screen widget',app?`<p style="margin-bottom:14px">Shows what you have spent this month, with a button to add an entry.</p><p class="mute" style="margin-bottom:16px">If nothing happens, press and hold an empty part of your home screen, choose Widgets, then HisaabLekhaa. Amounts are hidden while the app lock is on.</p>`:only,app?'<button class="btn p w" data-act="pWidgetAdd">Add to home screen</button>':''),
  pWidgetAdd:()=>{app.addWidget()},
  pCur:()=>page('Default currency',`<label class="f"><span>For new groups and money books</span>${sel('cur',CURS.map(c=>[c,c]),S.pref.cur||'INR')}</label><p class="mute">Groups and books you already have keep their currency.</p>`),
  pMonth:()=>page('Month starts on',`<label class="f"><span>Day of the month</span>${sel('mday',Array.from({length:28},(_,i)=>[i+1,i+1]),S.pref.mday||1)}</label><p class="mute">If your salary comes on the 25th, choose 25. Totals, budgets and charts in Money will then run from the 25th to the 24th.</p>`),
  pCal:()=>{cm='';cd='';cal()},pCalGo:d=>{const [y,m]=cm.split('-').map(Number);cm=iso(new Date(y,m-1+ +d.n,1)).slice(0,7);cal()},pCalDay:d=>{cd=d.k;cal()},
  pCalAdd:()=>{const d=cd;close(()=>{go('#/m');money.open({date:d})})},pCalOpen:d=>close(()=>{go('#/m/entries');ACT.mOpen(d)}),
  pPad:d=>pad(d.id),pKey:key,
  pNum:()=>page('Number format',`<label class="f"><span>Grouping</span>${sel('style',[['auto','Automatic'],['in','Indian: 12,34,567'],['intl','International: 1,234,567']],S.num.style||'auto')}</label><label class="f"><span>Paise and cents</span>${sel('dec',[['auto','Only when needed'],['2','Always show'],['0','Hide']],S.num.dec||'auto')}</label><p style="font-size:1.4rem;font-weight:700" class="num">${fmt(123456750,S.pref.cur||'INR')}</p><p class="mute">Hiding paise rounds what you see. Exact amounts are still kept.</p>`),
  pTheme:()=>page('Appearance',`<label class="f"><span>Theme</span>${sel('theme',[['','Match phone'],['light','Light'],['dark','Dark']],S.theme||'')}</label>`),
  pIcon:()=>{const n=st().icon||0;page('App icon',`<div class="card">${ICONS.map(([k,l,c])=>`<button class="item" data-act="pIconSet" data-k="${k}"><span style="width:44px;height:44px;border-radius:12px;background:${c};display:grid;place-content:center;gap:4px" aria-hidden="true"><i style="width:26px;height:6px;border-radius:3px;background:#f6b02c"></i><span class="row" style="gap:3px"><i style="width:11.5px;height:6px;border-radius:3px;background:#fff"></i><i style="width:11.5px;height:6px;border-radius:3px;background:#fff"></i></span></span><span class="grow">${l}</span>${+k===n?'<b class="pos">In use</b>':''}</button>`).join('')}</div><p class="mute" style="margin-top:10px">Your phone may take a few seconds, and may remove the old icon from your home screen. Drag the new one from the app list.</p>`)},
  pIconSet:d=>{app.icon(+d.k);ACT.pIcon();toast('Icon changed')},
  pSize:()=>page('Text size',`<div class="card">${SIZES.map(([k,l])=>`<button class="item" data-act="pSizeSet" data-k="${k}" style="font-size:${16*k}px"><span class="grow">${l}</span>${+k===(S.pref.size||1)?'<b class="pos">In use</b>':''}</button>`).join('')}</div>`),
  pSizeSet:d=>{put('size',+d.k);document.documentElement.style.fontSize=d.k*100+'%';ACT.pSize()},
  pLang:()=>page('Language',`<div class="card">${[['en','English'],['hi','हिन्दी']].map(([k,l])=>`<button class="item" data-act="pLangSet" data-k="${k}"><span class="grow" lang="${k}">${l}</span>${k===(S.pref.lang||'en')?'<b class="pos">In use</b>':''}</button>`).join('')}</div><p class="mute" style="margin-top:10px">Names and notes you typed stay as they are. Help and policy pages are in English.</p>`),
  pLangSet:d=>{put('lang',d.k);history.replaceState(null,'','#/');location.reload()},
  pAuto:()=>page('Automatic backup',app?`<p style="margin-bottom:12px">Once a day, when you open the app, it saves a full backup into a folder you choose and keeps the last seven.</p><p class="mute" style="margin-bottom:14px">The files stay if you uninstall the app. They are not encrypted, so choose a private folder. Copy one elsewhere now and then in case the phone is lost.</p>${S.auto?.on?`<div class="card"><div class="item"><span class="grow">Folder</span><span class="val cut">${esc(S.auto.name||'Chosen')}</span></div><div class="item"><span class="grow">Last backup</span><span class="val">${S.auto.last?niceDate(S.auto.last):'Not yet'}</span></div></div><p class="row wrap" style="margin-top:14px"><button class="btn sm" data-act="pAutoNow">Back up now</button><button class="btn sm" data-act="pAutoPick">Change folder</button></p>`:''}`:`<p style="margin-bottom:12px">A website cannot save files by itself. ${liveSync?'Turn on live sync for a group, or backup for a money book, and it is kept online as you go.':''}</p><p>You can also save a backup file yourself.</p>`,app?S.auto?.on?'<button class="btn d w" data-act="pAutoOff">Turn off</button>':'<button class="btn p w" data-act="pAutoPick">Choose folder and turn on</button>':'<button class="btn w" data-act="pBackup">Backup and restore</button>'),
  pAutoPick:()=>app.pickFolder(),pAutoNow:()=>{autoBackup(true);ACT.pAuto()},pAutoOff:()=>{S.auto.on=false;save();ACT.pAuto()},
  pBackup:()=>page('Backup and restore',`<p class="mute" style="margin-bottom:14px">${window.HL_APP?'Everything is saved in this app on this phone. Uninstalling the app erases it, so save a backup first.':'Groups are saved in this browser. Clearing browser data erases any that are not live, so save a backup now and then.'}</p><button class="btn p w" data-act="backup">Save backup</button><label class="btn w" style="margin-top:10px">Import file<input type="file" id="imp" accept=".json,application/json" style="position:absolute;opacity:0;width:1px;height:1px;min-height:0;padding:0"></label><p class="mute" style="margin-top:14px">Importing adds to what you have. It never replaces newer entries. The file is not encrypted, and bank message texts and your PIN are left out.</p>`),
  backup:()=>dl(`HisaabLekhaa backup ${today()}.json`,backupText(),'application/json'),
  pExport:()=>page('Export data',`<p class="mute" style="margin-bottom:14px">CSV files open in Excel and Google Sheets.</p><label class="f"><span>What</span><select id="ex"><option value="">${esc(money.book().name)} (Money)</option>${S.groups.map(g=>`<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label><div id="exd"><div class="g2"><label class="f"><span>From</span><input type="date" id="exa" value="${today().slice(0,4)}-01-01"></label><label class="f"><span>To</span><input type="date" id="exz" value="${today()}"></label></div></div>`,'<button class="btn p w" data-act="pExportGo">Export</button>'),
  pExportGo:()=>{const g=S.groups.find(g=>g.id===$('#ex').value);if(g)return csv(g);const a=$('#exa').value,z=$('#exz').value;if(!a||!z||a>z)return toast('Check the dates');money.csvOf(a,z,`${a} to ${z}`)},
  pLock:()=>page('App lock',S.lock?`<p style="margin-bottom:14px">On. The app asks for your PIN when it opens.</p><label class="f"><span>Lock again after leaving for</span>${sel('wait',[[0,'Straight away'],[60,'1 minute'],[300,'5 minutes']],S.lock.wait??60)}</label>`:`<p style="margin-bottom:12px">Ask for a PIN when the app opens.</p><label class="f"><span>New PIN, 4 to 6 digits</span><input id="p1" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></label><label class="f"><span>Type it again</span><input id="p2" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></label><p class="mute">${app?'If you forget it, you can use your phone lock instead.':'If you forget it, the only way back in is to clear this site’s data, so save a backup first.'} The lock hides the app from people using your phone. It does not encrypt your data or backups.</p>`,S.lock?'<button class="btn d w" data-act="pLockOff">Turn off</button>':'<button class="btn p w" data-act="pLockOn">Turn on</button>'),
  pLockOn:async()=>{const a=$('#p1').value,b=$('#p2').value;if(!/^\d{4,6}$/.test(a))return toast('Use 4 to 6 digits');if(a!==b)return toast('The two PINs are different');if(app&&!st().secure)toast('Set a screen lock on your phone too, or a forgotten PIN cannot be recovered');const salt=uid()+uid();S.lock={salt,hash:await digest(a,salt),len:a.length,wait:60};app?.secret(true);save();ACT.pLock();toast('App lock is on')},
  pLockOff:()=>{delete S.lock;app?.secret(false);save();ACT.pLock();toast('App lock is off')},
  pApi:()=>{const b=app?'hisaablekhaa://add':location.origin+location.pathname+'#add',x=b+'?amount=240&desc=Tea&cat=food';page('Links for other apps',`<p style="margin-bottom:12px">Shortcuts, automation apps and NFC tags can open HisaabLekhaa with an entry filled in. You still tap Save, so nothing is added behind your back.</p><div class="card" style="margin-bottom:12px"><div class="item" style="overflow-wrap:anywhere">${esc(x)}</div></div><p class="row wrap" style="margin-bottom:16px"><button class="btn sm" data-act="pApiCopy" data-k="${esc(x)}">Copy</button><button class="btn sm" data-act="pApiTry">Try it</button></p><p class="set">You can add</p><div class="card">${[['amount','240'],['desc','Tea'],['type','expense or income'],['cat','food, or your own category name'],['account','SBI'],['date','2026-12-30']].map(([k,v])=>`<div class="item"><b class="grow">${k}</b><span class="mute">${v}</span></div>`).join('')}</div>`)},
  pApiCopy:d=>copy(d.k),pApiTry:()=>openLink('amount=240&desc=Tea&cat=food'),
  pWipe:wipeSheet,pWipeGo:()=>{if($('#wipe').value.trim().toUpperCase()!=='DELETE')return toast('Type DELETE first');app?.wipe();save=()=>{};localStorage.removeItem(KEY);history.replaceState(null,'','#/');location.reload()},
  pHelp:()=>page('Help',HELP),pPrivacy:()=>page('Privacy policy',PRIV),pTerms:()=>page('Terms of use',TERMS),
  pFeedback:()=>page('Send feedback',`<label class="f"><span>What went wrong, or what would you like?</span><textarea id="fb" rows="6"></textarea></label><p class="mute">This opens your sharing menu so you can choose who gets it. Only your words, the app version and your phone type are included.</p>`,'<button class="btn p w" data-act="pFeedbackGo">Send</button>'),
  pFeedbackGo:()=>{const t=$('#fb').value.trim();if(!t)return toast('Write something first');share(`HisaabLekhaa feedback\n${t}\n\nVersion ${VER}, ${app?'Android '+st().android:'web'}`)},
  pAbout:()=>page('About',doc(`<h2>HisaabLekhaa ${VER}</h2><p>Split bills with friends and manage your own or family money.</p><h2>Made with</h2><ul><li>Tesseract.js 7 and its English data, for reading bills (Apache 2.0)</li><li>currency-api by Fawaz Ahmed, for exchange rates</li>${window.HL_APP?'':'<li>Firebase JavaScript SDK by Google (Apache 2.0)</li>'}</ul>`))
});
const shareState=x=>{const c=S.cloud?.[x.id];return !c?'Only on this phone':Object.keys(c.people||{}).length>1?`${Object.keys(c.people).length} people`:'Backed up'};

document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset,v=t.value;
  if(d.pf){
    if(d.pf==='group'){S.num.group=NUM.group=t.checked;save();render();settings()}
    else if(d.pf==='bar'){app.bar(t.checked)}
    else if(d.pf.startsWith('al_')){(S.pref.al??={})[d.pf.slice(3)]=t.checked;save();render()}
    else{put(d.pf,t.checked);if(d.pf==='sound'&&t.checked)ding()}
  }
  if(d.hide){const L=S.cats.hide??=[];t.checked?L.splice(L.indexOf(d.hide),1):L.push(d.hide);save();render()}
  if(d.ps){
    if(d.ps==='theme'){S.theme=v;theme();save()}
    else if(d.ps==='style'||d.ps==='dec'){S.num[d.ps]=NUM[d.ps]=v;save();render();ACT.pNum()}
    else if(d.ps==='wait'){S.lock.wait=+v;save()}
    else if(d.ps==='wday'){put('wday',+v);cal()}
    else if(d.ps==='mday'){put('mday',+v);money.showMonth();render()}
    else{put(d.ps,v);const b=money.book();if(d.ps==='cur'&&!b.tx.length&&!b.acc.length&&!S.cloud?.[b.id]){b.cur=v;touch(b);save();render()}}
  }
  if(d.ci){col[d.ci]=+v;importPage()}
  if(t.id==='impa')col.acc=v;
  if(t.id==='ex')$('#exd').hidden=!!v;
  if(t.id==='csvf'&&t.files[0]){const f=t.files[0];f.text().then(x=>{if(/^PK|^%PDF|^\ud0cf/.test(x)||x.includes('\u0000'))return toast('That is not a CSV file. Open it and save it as CSV first.');const r=readTable(x),c=findColumns(r);if(!r.length)return toast('That file is empty');R=r;fileName=f.name;col=c||{row:0,date:0};importPage();if(!c)toast('Choose the columns')}).catch(()=>toast('Could not read that file'))}
});
document.addEventListener('keydown',e=>{if(e.target.id==='ql'&&e.key==='Enter'){e.preventDefault();useLine()}});

/* a soft tick when something is saved */
let au;function ding(){try{au??=new AudioContext();const o=au.createOscillator(),g=au.createGain(),t=au.currentTime;o.type='sine';o.frequency.setValueAtTime(660,t);o.frequency.setValueAtTime(880,t+.07);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.12,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(g).connect(au.destination);o.start(t);o.stop(t+.24)}catch{}}
const toast0=toast;toast=(m,l,f)=>{if(document.documentElement.classList.contains('locked'))return;if(S.pref.sound&&/^(Saved|Payment recorded|Matched)/.test(m))ding();toast0(m,l,f)};

let wt;
prefs={
  page,row,flip,block,
  calcKey:id=>S.pref.calc===false?'':`<button class="icon" data-act="pPad" data-id="${id}" aria-label="Calculator" style="background:var(--soft);height:62px;font-size:1.3rem">🧮</button>`,
  quick:X=>quickOn()&&!X.edit?`<div class="row" style="gap:8px;margin-bottom:14px"><input id="ql" class="grow" maxlength="120" placeholder="Quick: chai 20 yesterday" aria-label="Type the whole entry in one line" enterkeyhint="go"><button class="btn sm" data-act="pLine">Fill</button></div>`:'',
  raise(){if(lk?.open){lk.close();lk.showModal()}},
  /* keep the widget and reminder up to date */
  saved(){if(!app)return;clearTimeout(wt);wt=setTimeout(()=>{const m=money.thisMonth();app.widget(S.lock?'':fmt(m.spent,m.cur),S.lock?'':m.limit?`${fmt(Math.abs(m.limit-m.used),m.cur)} ${m.used>m.limit?'over budget':'left in budgets'}`:'',m.today?today():'')},400)}
};
if(S.lock)lockNow();
if(!hashLink()&&route().money)render();
const l0=app?.link?.();if(l0!=null&&l0!=='')openLink(l0);
prefs.saved();setTimeout(autoBackup,2500);
})();
