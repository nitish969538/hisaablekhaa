/* Bill scanning, daily exchange rates and charts */
(()=>{
/* ---------- Scan a bill. The photo is read on this phone and is never uploaded. ---------- */
let busy=false;
const at=f=>new URL(f,document.baseURI).href;
const script=src=>new Promise((y,n)=>{const s=document.createElement('script');s.src=src;s.onload=y;s.onerror=()=>{s.remove();n(Error('load'))};document.head.append(s)});
async function clearUp(file){   // even out shadows, turn grey, and bring to a readable size
  const img=await createImageBitmap(file,{imageOrientation:'from-image'}),k=Math.min(2200/Math.max(img.width,img.height),Math.max(1,1100/img.width)),w=Math.round(img.width*k),h=Math.round(img.height*k);
  const mk=(a,b)=>{const c=document.createElement('canvas');c.width=a;c.height=b;return [c,c.getContext('2d',{willReadFrequently:true})]};
  const [c,x]=mk(w,h);x.fillStyle='#fff';x.fillRect(0,0,w,h);x.imageSmoothingQuality='high';x.drawImage(img,0,0,w,h);
  const [s,sx]=mk(Math.max(1,w>>5),Math.max(1,h>>5));sx.imageSmoothingQuality='high';sx.drawImage(c,0,0,s.width,s.height);const [b,bx]=mk(w,h);bx.drawImage(s,0,0,w,h);
  const p=x.getImageData(0,0,w,h),q=bx.getImageData(0,0,w,h).data,d=p.data;let mean=0;
  for(let i=0;i<d.length;i+=4){d[i]=.3*d[i]+.59*d[i+1]+.11*d[i+2];mean+=d[i]}
  const dark=mean/(d.length/4)<110;
  for(let i=0;i<d.length;i+=4){let v=d[i],g=.3*q[i]+.59*q[i+1]+.11*q[i+2];if(dark){v=255-v;g=255-g}v=Math.max(0,Math.min(255,(v/Math.max(g,40)-.35)*390));d[i]=d[i+1]=d[i+2]=v}
  x.putImageData(p,0,0);return c;
}
async function scan(file,say){
  say('Opening the photo');const pic=await clearUp(file);
  if(!window.Tesseract){say('Getting the bill reader, about 7 MB the first time');await script(at('ocr-main.js'))}
  const w=await Tesseract.createWorker('eng',1,{workerPath:at('ocr-worker.js'),corePath:at('ocr-core.js'),langPath:at('.').replace(/\/$/,''),workerBlobURL:false,logger:m=>{if(m.status==='recognizing text')say(`Reading the bill, ${Math.round(m.progress*100)}%`)},errorHandler:()=>{}});
  try{await w.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});const r=await w.recognize(pic);return readBill(r.data.text,today())}finally{w.terminate()}
}
function choose(form,done){
  if(busy)return toast('Still reading the last bill');
  const i=document.createElement('input');i.type='file';i.accept='image/*';
  i.onchange=async()=>{
    const file=i.files[0];if(!file)return;busy=true;const say=t=>{const e=$('#scan');if(e&&form())e.textContent=t};
    $$('[data-act=scan],[data-act=mScan]').forEach(b=>b.disabled=true);
    try{const r=await scan(file,say);if(!form())return;if(!r.total&&!r.items.length){say('Could not find any prices. Try a flat, close, well-lit photo, or type the amount.');return}done(r)}
    catch(e){console.warn(e);say(navigator.onLine?'Could not read this photo. Try another one.':'Connect to the internet for the first scan. After that it works offline.')}
    finally{busy=false;$$('[data-act=scan],[data-act=mScan]').forEach(b=>b.disabled=false)}
  };
  i.click();
}
const plain=v=>v?String(v):'';
const note=(r,c)=>r.items.length&&!r.ok?`Items come to ${fmt(parse(r.sum,c),c)} but the bill total looks like ${fmt(parse(r.total,c),c)}. Correct the prices below.`:r.items.length?'Check each item against the bill, then tap who had what.':'Found the total only. Check it against the bill.';
function scanExpense(){
  const d=D;choose(()=>D===d,r=>{
    const c=d.cur,on=Object.fromEntries(active(G()).map(m=>[m.id,true]));
    if(r.items.length){d.mode='items';d.items=r.items.map(i=>({name:i.name,amount:plain(i.amount),who:{...on}}));d.tax=plain(r.tax);d.disc=plain(r.disc)}
    else{if(d.mode==='items')d.mode='equal';d.amount=plain(r.total)}
    if(!d.desc.trim()&&r.shop){d.desc=r.shop;if(!d.catSet)d.cat=(CATS.find(x=>x[3]?.test(r.shop))||CATS[0])[0]}
    if(r.date)d.date=r.date;d.dirty=true;d.scan=note(r,c);expenseForm();if(d.cur!==G().cur&&!d.rateSet)autoRate();
  });
}

/* ---------- Exchange rates: one published rate per day, for the day of the expense ---------- */
const mem1={};
async function get(date,c){
  const f=`v1/currencies/${c}.min.json`;let err;
  for(const u of [`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/${f}`,`https://${date}.currency-api.pages.dev/${f}`])
    try{const r=await fetch(u,{signal:AbortSignal.timeout(8000)});if(r.ok)return await r.json()}catch(e){err=e}
  throw err||Error('none');
}
async function rate(from,to,date){
  const k=from+date;S.fx??={};
  if(!mem1[k]&&!S.fx[k]){
    const j=await get(date,from.toLowerCase()).catch(()=>get('latest',from.toLowerCase())),x=j[from.toLowerCase()]||{},v={};
    for(const c of CURS){const n=x[c.toLowerCase()];if(Number.isFinite(n)&&n>0)v[c]=n}
    mem1[k]={date:/^\d{4}-\d\d-\d\d$/.test(j.date)?j.date:date,v};
    if(mem1[k].date===date){S.fx[k]=mem1[k];const old=Object.keys(S.fx);if(old.length>30)delete S.fx[old[0]];save()}
  }
  const r=mem1[k]||S.fx[k];if(!r.v[to])throw Error('none');return {rate:+r.v[to].toPrecision(6),date:r.date};
}
async function autoRate(){
  const d=D,g=G(),from=d.cur,date=d.date||today(),same=()=>D===d&&d.cur===from&&(d.date||today())===date,say=t=>{const e=$('#fx');if(e&&same())e.textContent=t};
  if(from===g.cur)return;say('Getting the rate…');
  try{const r=await rate(from,g.cur,date>today()?today():date);if(!same()||d.rateSet)return;d.rate=String(r.rate);const i=$('[data-d=rate]');if(i)i.value=d.rate;say(`Market rate for ${niceDate(r.date)}. Change it if your bank or card charged a different rate.`);preview()}
  catch{say('Could not get a rate. Type it here.')}
}
function alsoIn(g){   // approximate second currency on the Balances tab
  const c=S.also?.[g.id];if(!c||c===g.cur)return;
  rate(g.cur,c,today()).then(r=>{if(G()!==g)return;$$('[data-cv]').forEach(e=>e.textContent=` (about ${fmt(Math.round(+e.dataset.cv/10**dec(g.cur)*r.rate*10**dec(c)),c)})`);const n=$('#cvn');if(n)n.textContent=`At the market rate for ${niceDate(r.date)}. Debts are still kept in ${g.cur}.`}).catch(()=>{const n=$('#cvn');if(n)n.textContent='Could not get a rate right now.'});
}

/* ---------- Saved splits: one per group, on this phone ---------- */
const DEF=['equal','percent','shares'];
function useDefault(g,d){
  const s=S.defs?.[g.id];if(!s||!DEF.includes(s.mode))return;const A=active(g).map(m=>m.id),pick=Object.fromEntries(A.filter(k=>k in s.split).map(k=>[k,String(s.split[k])]));
  if(!Object.keys(pick).length)return;d.mode=s.mode;d.fromDef=true;if(s.mode==='equal')d.on=each(pick,()=>true);else d[s.mode]=s.mode==='shares'?{...Object.fromEntries(A.map(k=>[k,'0'])),...pick}:pick;
}
function splitFor(g){   // {mode, split} for a quick entry from Money
  const s=S.defs?.[g.id],A=active(g),e={mode:'equal',split:Object.fromEntries(A.map(m=>[m.id,1]))};if(!s)return e;
  const t={mode:s.mode,split:Object.fromEntries(A.filter(m=>m.id in s.split).map(m=>[m.id,+s.split[m.id]]))};return sharesOf({...t,id:'x',amount:100000,cur:g.cur}).err?e:{...t,saved:true};
}
const defBar=()=>!DEF.includes(D.mode)?'':D.fromDef?`<div class="row" style="margin:-4px 0 16px"><span class="mute grow">Using your saved split for this group.</span><button class="btn sm" data-act="clearDef">Remove</button></div>`:`<p style="margin:-4px 0 16px"><button class="btn sm" data-act="saveDef">Save as default split</button></p>`;

/* ---------- Charts. The touched bar or day is read out above the chart; every value is also in the table. ---------- */
const short=(m,c)=>{const v=m/10**dec(c);if(c==='INR'){for(const [n,s] of [[1e7,'Cr'],[1e5,'L'],[1e3,'K']])if(v>=n)return +(v/n).toFixed(1)+s;return String(Math.round(v))}return new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(v)};
const nice=v=>{const p=10**Math.floor(Math.log10(v||1));return [1,2,2.5,5,10].map(n=>n*p).find(n=>n>=v)};
const W=340,H=150,Lf=36,Bt=128,Tp=8,y=(v,mx)=>Bt-(Bt-Tp)*v/mx;
const grid=(mx,c)=>[0,.5,1].map(k=>`<line x1="${Lf}" x2="${W}" y1="${y(mx*k,mx)}" y2="${y(mx*k,mx)}" class="${k?'gl':'bl'}"/>${k?`<text x="${Lf-5}" y="${y(mx*k,mx)+4}" text-anchor="end">${short(mx*k,c)}</text>`:''}`).join('');
const frame=(svg,first,label,head,rows)=>`<div class="card chart"><div class="rd" aria-live="polite">${first}</div><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${label}">${svg}</svg><details><summary>Show as table</summary><table><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</table></details></div>`;
const hit=(x,w,tip,extra='')=>`<rect class="hit" x="${x}" y="0" width="${w}" height="${H}" tabindex="0" role="img" aria-label="${tip.replace(/<[^>]+>/g,' ')}" data-tip="${esc(tip)}" ${extra}/>`;
function columns(data,c,label){   // [{l:short label, f:full label, v}]
  const mx=nice(Math.max(...data.map(d=>d.v),1)),band=(W-Lf)/data.length,w=Math.min(24,Math.max(2,band-2)),every=Math.ceil(data.length/7),top=data.reduce((a,d)=>d.v>a.v?d:a),tip=d=>`<b class="num">${fmt(d.v,c)}</b> <span class="mute">${d.f}</span>`;
  return frame(grid(mx,c)+data.map((d,i)=>{const x=Lf+band*i+(band-w)/2,t=y(d.v,mx),h=Bt-t,r=Math.min(4,h,w/2);return (d.v?`<path class="col${d===top?' sel':''}" d="M${x} ${Bt}V${t+r}Q${x} ${t} ${x+r} ${t}H${x+w-r}Q${x+w} ${t} ${x+w} ${t+r}V${Bt}Z"/>`:'<path class="col"/>')+(i%every===0?`<text x="${x+w/2}" y="${H-6}" text-anchor="middle">${d.l}</text>`:'')}).join('')+data.map((d,i)=>hit(Lf+band*i,band,tip(d),`data-col="${i}"`)).join(''),
    tip(top)+' <span class="mute">(highest)</span>',label,['When','Spent'],data.map(d=>[d.f,fmt(d.v,c)]));
}
function running(now,prev,c,names,upto){   // two running totals, day by day
  const n=Math.max(now.length,prev.length),add=a=>{let s=0;return a.map(v=>s+=v)},a=add(now).slice(0,upto),b=add(prev),mx=nice(Math.max(...a,...b,1)),X=i=>Lf+4+(W-Lf-10)*i/(n-1),path=p=>p.map((v,i)=>`${i?'L':'M'}${X(i).toFixed(1)} ${y(v,mx).toFixed(1)}`).join('');
  const tip=i=>`<b class="num">${a[i]!=null?fmt(a[i],c):'–'}</b> <span class="mute">by day ${i+1}</span>${b.some(Boolean)?` <span class="mute num">(${names[1]}: ${fmt(b[Math.min(i,b.length-1)],c)})</span>`:''}`,has=b.some(Boolean);
  return (has?`<div class="leg"><span><i style="background:var(--c1)"></i>${names[0]}</span><span><i style="background:var(--mute)"></i>${names[1]}</span></div>`:'')+frame(grid(mx,c)+(has?`<path class="ln pv" d="${path(b)}"/>`:'')+`<path class="ln" d="${path(a)}"/>`+(a.length?`<circle class="dot" cx="${X(a.length-1)}" cy="${y(a.at(-1),mx)}" r="4"/>`:'')+`<line class="xh" y1="${Tp}" y2="${Bt}" visibility="hidden"/>`+[1,8,15,22,29].filter(d=>d<=n).map(d=>`<text x="${X(d-1)}" y="${H-6}" text-anchor="middle">${d}</text>`).join('')+Array.from({length:n},(_,i)=>hit(X(i)-(W-Lf)/n/2,(W-Lf)/n,tip(i),`data-x="${X(i)}"`)).join(''),
    tip(Math.max(0,a.length-1)),'Running total of spending by day',has?['Day',...names]:['Day',names[0]],Array.from({length:n},(_,i)=>[i+1,a[i]!=null?fmt(a[i],c):'',...(has?[fmt(b[Math.min(i,b.length-1)],c)]:[])]));
}
function touchChart(e){
  const t=e.target.closest?.('.hit');if(!t)return;const box=t.closest('.chart');$('.rd',box).innerHTML=t.dataset.tip;
  if(t.dataset.col){$$('.col',box).forEach((c,i)=>c.classList.toggle('sel',i===+t.dataset.col))}
  const x=$('.xh',box);if(x&&t.dataset.x){x.setAttribute('x1',t.dataset.x);x.setAttribute('x2',t.dataset.x);x.setAttribute('visibility','visible')}
}
document.addEventListener('pointermove',touchChart);document.addEventListener('pointerdown',touchChart);document.addEventListener('focusin',touchChart);
/* Share of the whole, above a list that already names each part. Five colours, the rest in grey. */
const slot=i=>i<5?`var(--c${i+1})`:'var(--mute)';
const parts=v=>v.length>1?`<div class="bar lg" style="background:none;margin:0 2px 10px" aria-hidden="true">${v.slice(0,5).map((x,i)=>`<i style="flex:${x};background:${slot(i)}"></i>`).join('')}${v.length>5?`<i style="flex:${v.slice(5).reduce((a,b)=>a+b,0)};background:var(--mute)"></i>`:''}</div>`:'';
function overTime(byDay,c){   // days for a trip, months for anything longer
  const K=Object.keys(byDay).sort();if(!K.length)return '';const a=K[0],z=K.at(-1),span=Math.round((new Date(z)-new Date(a))/864e5)+1;if(span<2)return '';
  const out=[];if(span<=31)for(let n=0;n<span;n++){const [Y,m,d]=a.split('-').map(Number),k=iso(new Date(Y,m-1,d+n));out.push({l:String(+k.slice(8)),f:niceDate(k),v:byDay[k]||0})}
  else{const M={};for(const k of K)M[k.slice(0,7)]=(M[k.slice(0,7)]||0)+byDay[k];const [Y,m]=z.split('-').map(Number);for(let n=11;n>=0;n--){const d=new Date(Y,m-1-n,1),k=iso(d).slice(0,7);if(k>=a.slice(0,7))out.push({l:d.toLocaleDateString(undefined,{month:'short'}),f:d.toLocaleDateString(undefined,{month:'long',year:'numeric'}),v:M[k]||0})}}
  return `<h2>${span<=31?'By day':'By month'}</h2>`+columns(out,c,'Spending over time');
}

Object.assign(ACT,{
  scan:scanExpense,getRate:()=>{D.rateSet=false;autoRate()},
  saveDef:()=>{const v=D.mode==='equal'?Object.fromEntries(Object.keys(D.on).filter(k=>D.on[k]).map(k=>[k,1])):Object.fromEntries(Object.entries(D[D.mode]).filter(([k,x])=>+x>0).map(([k,x])=>[k,+x])),g=G();
    if(sharesOf({mode:D.mode,split:v,amount:100000,id:'x',cur:g.cur}).err)return toast('Finish the split first');(S.defs??={})[g.id]={mode:D.mode,split:v};D.fromDef=true;save();expenseForm();toast('Saved. New expenses in this group start with this split.')},
  clearDef:()=>{delete S.defs[G().id];D.fromDef=false;save();expenseForm();toast('Default split removed')}
});
document.addEventListener('change',e=>{if(e.target.id==='also'){(S.also??={})[G().id]=e.target.value;save();render()}});
tools={choose,rate,autoRate,alsoIn,useDefault,splitFor,defBar,columns,running,parts,slot,overTime};
})();
