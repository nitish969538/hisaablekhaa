/* Live sync. The copy on the phone is always complete; this file keeps it matched with Firestore.
   Every member and expense is its own small record, and the newest edit of each one wins. */
const L={ok:typeof firebaseConfig!=='undefined'&&!!(firebaseConfig.apiKey&&firebaseConfig.projectId),api:null,user:null,known:false,meta:{},items:{},seen:{},ready:{},stop:{},busy:{},failed:{},closing:new Set(),asked:new Set(),err:'',first:null};
S.cloud??={};
const key=()=>b64(crypto.getRandomValues(new Uint8Array(18)));
/* A space is a group or a money book. Both are stored the same way and use the same access rules. */
const here=()=>route().money?money?.book():G();
const isBook=s=>!s.entries;
const find=id=>S.groups.find(g=>g.id===id)||money?.find(id);
const reshare=()=>route().money?money.shareBook():shareSheet();
const isLive=g=>!!S.cloud[g.id];
const synced=g=>L.user&&S.cloud[g.id]?.uid===L.user.uid;
const shut=()=>new Promise(r=>close(r));
const limit=p=>Promise.race([p,new Promise((_,n)=>setTimeout(()=>n({code:'timeout'}),20000))]);
function why(e){
  const c=String(e?.code||'');
  return {'auth/unauthorized-domain':`Add ${location.hostname} to Authorized domains in Firebase`,'auth/operation-not-allowed':'Turn on Google sign-in in Firebase','auth/configuration-not-found':'Turn on Google sign-in in Firebase','auth/popup-blocked':'Allow pop-ups for this site, then try again','auth/network-request-failed':'No internet connection',timeout:'No answer from Firebase. Check your connection.','resource-exhausted':"Firebase's free daily limit is used up. Changes stay on this phone and sync later.",'permission-denied':'Firebase refused this. Check that firestore.rules is published.'}[c]||`Something went wrong (${c||'unknown error'})`;
}
const problem=e=>{const m=why(e);if(L.err!==m){L.err=m;toast(m)}repaint()};
function repaint(){if(document.activeElement?.id==='mq')return money.rows();if($('#q')&&document.activeElement===$('#q'))list(G());else{const y=scrollY;render();scrollTo(0,y)}}

/* --- connection --- */
async function start(){
  if(!L.ok)return;
  try{L.api=(await import('./live-sdk.js')).connect(firebaseConfig)}catch{L.err='Live sync could not load';return}
  L.api.onUser(u=>{
    if(L.known&&u?.uid===L.user?.uid)return;
    for(const k in L.stop)L.stop[k]();
    Object.assign(L,{user:u,known:true,meta:{},items:{},seen:{},ready:{},stop:{},busy:{},err:''});
    let done;L.first=new Promise(r=>done=r);
    if(u){L.stop.all=L.api.watchGroups(u.uid,s=>{onGroups(s);if(s.server)done()},problem);if(S.pending)joinNow()}
    repaint();
  });
}
function onGroups(s){
  const here=new Set();
  for(const d of s.docs){
    here.add(d.id);if(L.closing.has(d.id))continue;
    L.meta[d.id]=d;S.cloud[d.id]={uid:L.user.uid,owner:d.owner,invite:d.invite,people:d.people||{},book:d.type==='book'};
    if(L.stop[d.id])apply(d.id);
    else L.stop[d.id]=L.api.watchItems(d.id,x=>{L.items[d.id]=x.docs;L.busy[d.id]=x.pending;if(x.server)L.ready[d.id]=true;apply(d.id)},()=>{});
  }
  if(s.server)for(const id in S.cloud)if(S.cloud[id].uid===L.user.uid&&!here.has(id)&&!L.closing.has(id)){
    drop(id);const g=find(id);if(g)toast(`Live sync has ended for ${g.name}. Your copy stays on this phone.`);
  }
  save();if(s.server)repaint();
}
function drop(id){L.stop[id]?.();for(const k of ['stop','meta','items','seen','ready','busy'])delete L[k][id];delete S.cloud[id];save();repaint()}

/* remote -> phone */
function apply(id){
  const m=L.meta[id],R=L.items[id];if(!m||!R||!L.ready[id])return;
  L.seen[id]=new Map(R.map(r=>[r.id,r.updated]));
  if(m.type==='book'){
    if(!money)return;const was=JSON.stringify(money.find(id));const b=money.apply(id,m,R,L.user.uid);save();
    if(was!==JSON.stringify(b)&&route().money)repaint();else status();return;
  }
  const read=k=>R.filter(r=>r.k===k).map(r=>{try{return {...JSON.parse(r.d),id:r.id,updated:r.updated}}catch{return null}}).filter(Boolean);
  let remote;try{remote=clean({id,name:m.name,emoji:m.emoji,cur:m.cur,simplify:m.simplify,updated:m.updated,members:read('m'),entries:read('e'),notes:read('c'),board:read('w')[0]},true)}catch{return}
  let g=S.groups.find(g=>g.id===id);const before=JSON.stringify(g),had=g&&split?.snapshot(g);
  if(g)Object.assign(g,merge(g,remote));else if(remote.members.length){g=remote;S.groups.unshift(g)}else return;
  const mine=m.people?.[L.user.uid]?.m;
  if(mine&&mem(g,mine))S.me[id]=mine;else if(S.me[id])who(g);
  runRepeats(g,today());save();if(had)split.arrived(g,had);
  if(before!==JSON.stringify(g))repaint();else status();
  if(!S.me[id]&&!L.asked.has(id)&&!S.pending&&!dlg.open&&G()===g)claim(g);
}
/* phone -> remote */
function push(){
  for(const id in L.ready){
    const g=S.groups.find(g=>g.id===id),seen=L.seen[id],m=L.meta[id];if(!g||!seen||!m)continue;
    const put=(k,o)=>{
      if((seen.get(o.id)??-1)>=o.updated||L.failed[o.id]===o.updated)return;
      seen.set(o.id,o.updated);const {updated,...d}=o;
      // A refusal for one record normally means someone else's newer edit is already on its way here
      L.api.put(id,o.id,{k,updated,d:JSON.stringify(d)}).catch(e=>{L.failed[o.id]=updated;if(e?.code!=='permission-denied')problem(e)});
    };
    g.members.forEach(o=>put('m',o));g.entries.forEach(o=>put('e',o));(g.notes||[]).forEach(o=>put('c',o));if(g.board)put('w',g.board);
    if(g.updated>(m.updated||0)){m.updated=g.updated;L.api.update(id,{name:g.name,emoji:g.emoji,cur:g.cur,simplify:g.simplify,updated:g.updated}).catch(problem)}
  }
  for(const id in L.ready){
    const m=L.meta[id],b=m?.type==='book'&&money?.find(id),seen=L.seen[id];if(!b||!seen)continue;
    for(const r of money.outgoing(b,seen,L.user.uid)){
      if(L.failed[r.id]===r.updated)continue;seen.set(r.id,r.updated);
      L.api.put(id,r.id,{k:r.k,updated:r.updated,d:JSON.stringify(r.d)}).catch(e=>{L.failed[r.id]=r.updated;if(e?.code!=='permission-denied')problem(e)});
    }
    if(b.updated>(m.updated||0)){m.updated=b.updated;L.api.update(id,{name:b.name,cur:b.cur,updated:b.updated}).catch(problem)}
  }
}
function who(g){
  const p=L.meta[g.id]?.people?.[L.user?.uid];if(!p||p.m===(S.me[g.id]||''))return;
  p.m=S.me[g.id]||'';L.api.who(g.id,L.user.uid,p.m).catch(problem);
}

/* --- actions --- */
async function signIn(){
  if(!L.api){toast(L.err||'Still loading, try again in a moment');return false}
  if(L.user)return true;
  try{await L.api.signIn();for(let i=0;i<50&&!L.user;i++)await new Promise(r=>setTimeout(r,100));return !!L.user}
  catch(e){if(!/popup-closed|cancelled/.test(e?.code))toast(why(e));return false}
}
async function goLive(){
  const g=here();if(!await signIn())return;
  if(!navigator.onLine)return toast('Connect to the internet first');
  const u=L.user,invite=key();$$('.btn',dlg).forEach(b=>b.disabled=true);
  try{
    await limit(L.first);
    if(!synced(g))await limit(L.api.create(g.id,{...(isBook(g)?money.meta(g):{name:g.name,emoji:g.emoji,cur:g.cur,simplify:g.simplify,updated:g.updated}),owner:u.uid,uids:[u.uid],people:{[u.uid]:{n:u.name.slice(0,60),m:S.me[g.id]||'',key:invite}},invite}));
    for(let i=0;i<100&&!L.ready[g.id];i++)await new Promise(r=>setTimeout(r,100));
    if(here()?.id===g.id)reshare();
  }catch(e){toast(e?.code==='permission-denied'?'This may already be live under another account: ask that person for an invite. If not, publish firestore.rules in Firebase.':why(e));if(dlg.open)reshare()}
}
function joinSheetLive(){
  sheet(S.pending?.book?'Join a money book':'Join a group',L.user?'<p>Joining…</p>':S.pending?.book?'<p>You have been invited to track money together. You will see everything in this book and can add to it. Your own money book stays private. Sign in with Google so others know who you are.</p>':'<p>You have been invited to split expenses. Sign in with Google so the group knows who you are.</p>',L.user?'':'<button class="btn p w" data-act="liveSignIn">Sign in with Google</button>');
}
async function joinNow(){
  const p=S.pending,u=L.user;if(!p||!u||L.joining)return;L.joining=true;joinSheetLive();
  try{
    await limit(L.first);
    if(!S.cloud[p.id])await limit(L.api.join(p.id,u.uid,{n:u.name.slice(0,60),m:'',key:p.key}));
    for(let i=0;i<150&&!(L.ready[p.id]&&find(p.id));i++)await new Promise(r=>setTimeout(r,100));
    S.pending=null;save();await shut();
    const g=find(p.id);if(!g)return toast('Joined. It will appear in a moment.');
    if(isBook(g)){money.select(g.id);go('#/m');return}
    go('#/g/'+g.id);if(!S.me[g.id])claim(g);
  }catch(e){
    const bad=['permission-denied','not-found'].includes(e?.code);if(bad)S.pending=null;save();await shut();render();
    toast(bad?'This invite no longer works. Ask for a new one.':why(e));
  }finally{L.joining=false}
}
function claim(g){
  L.asked.add(g.id);const taken={};for(const [u,p] of Object.entries(S.cloud[g.id]?.people||{}))if(u!==L.user.uid&&p.m)taken[p.m]=p.n;
  sheet('Which one is you?',`<p class="mute" style="margin-bottom:12px">This shows your own balance in ${esc(g.name)}.</p><label class="f"><span>You are</span><select id="cl"><option value="+">Not listed, add me</option>${active(g).map(m=>`<option value="${m.id}" ${!taken[m.id]&&L.user.name.toLowerCase().startsWith(m.name.toLowerCase())?'selected':''}>${esc(m.name)}${taken[m.id]?` (${esc(taken[m.id])})`:''}</option>`).join('')}</select></label>`,`<button class="btn p w" data-act="claim" data-id="${g.id}">Continue</button>`);
}
function sure(title,text,label,fn){L.sure=fn;sheet(title,`<p>${text}</p>`,`<button class="btn d w" data-act="liveSure">${label}</button>`)}
Object.assign(ACT,{
  goLive,liveSignIn:async()=>{if(await signIn()&&!S.pending)await shut(),render()},
  liveSignOut:async()=>{await L.api.signOut();await shut();render();toast('Signed out. Your groups stay on this phone.')},
  invite:()=>{const g=here(),b=isBook(g);send({text:b?`Join ${g.name} to track money together`:`Join ${g.name} to split expenses`,url:`${location.origin}${location.pathname}#invite=${g.id}.${S.cloud[g.id].invite}${b?'.b':''}`})},
  claim:async d=>{
    const g=S.groups.find(g=>g.id===d.id),v=$('#cl').value;let id=v;
    if(v==='+'){let n=L.user.name.split(' ')[0].slice(0,38)||'Me';if(g.members.some(m=>m.name.toLowerCase()===n.toLowerCase()))n=L.user.name.slice(0,38);id=uid();g.members.push(touch({id,name:n,upi:'',deleted:false}))}
    S.me[g.id]=id;who(g);save();await shut();render();
  },
  liveSure:async()=>{const f=L.sure;L.sure=null;if(!f)return;$$('.btn',dlg).forEach(b=>b.disabled=true);try{await limit(f());await shut();render()}catch(e){await shut();render();toast(why(e))}},
  liveKick:d=>{const g=here(),p=S.cloud[g.id].people[d.k];sure('Remove access',`${esc(p.n)} will stop getting updates, and the old invite link stops working. What they added stays. They keep the copy already on their phone.`,'Remove access',()=>L.api.remove(g.id,d.k,key()))},
  liveLeave:()=>{const g=here();sure(isBook(g)?'Leave this book':'Leave live group','You will stop getting updates. A copy stays on this phone.','Leave',()=>L.api.leave(g.id,L.user.uid))},
  liveStop:()=>{const g=here();sure(isBook(g)?'Stop backup and sharing':'Stop live sync','This deletes it from Firebase. Everyone keeps the copy already on their phone, but the copies no longer match up by themselves.','Stop',async()=>{
    L.closing.add(g.id);const ids=(L.items[g.id]||[]).map(i=>i.id);L.stop[g.id]?.();
    try{await L.api.destroy(g.id,L.user.uid,ids);drop(g.id)}finally{L.closing.delete(g.id);delete L.stop[g.id]}})}
});

/* --- pieces shown by the main app --- */
function text(g){
  if(!isLive(g))return '';if(L.err)return esc(L.err);if(!navigator.onLine)return 'Offline. Changes sync when you are back.';
  if(L.known&&!synced(g))return 'Live sync paused. Sign in from Settings.';
  if(!L.ready[g.id])return 'Connecting…';if(L.busy[g.id])return 'Syncing…';
  const n=Object.keys(S.cloud[g.id].people).length;if(isBook(g))return n>1?`Shared with ${n} people`:'Backed up';return n>1?`Live with ${n} people`:'Live. Invite others from the share button.';
}
function status(){const e=$('#live');const s=here();if(e&&s)e.innerHTML=text(s)}
liveSync={
  push,who,text,isLive,
  share(g){
    if(!L.ok)return '<h2 style="margin-top:0">Live sync and backup</h2><p class="mute">Not set up on this site yet. The README explains how to connect Firebase.</p>';
    const bk=isBook(g);
    if(!isLive(g)&&bk)return `<h2 style="margin-top:0">Back up ${esc(g.name)}</h2><p style="margin-bottom:12px">Keeps this book in Firebase so you can open it on another phone. It stays private to you until you invite someone.</p><button class="btn p w" data-act="goLive">${L.user?'Turn on backup':'Sign in with Google and turn on'}</button><p class="mute" style="margin-top:8px">The person who runs this site's Firebase project can see what is stored there, including balances, income and expenses.</p>`;
    if(!isLive(g))return `<h2 style="margin-top:0">Live sync</h2><p style="margin-bottom:12px">Everyone who joins can add expenses, and they appear on all phones within seconds.</p><button class="btn p w" data-act="goLive">${L.user?'Turn on live sync':'Sign in with Google and turn on'}</button><p class="mute" style="margin-top:8px">The group, including UPI IDs, is stored in this site's Firebase project and is visible to people who join.</p>`;
    if(!synced(g))return `<h2 style="margin-top:0">Live sync</h2><p style="margin-bottom:12px">Paused. Sign in with the Google account you used for this group.</p>${L.user?'<button class="btn w" data-act="liveSignOut">Switch account</button>':'<button class="btn p w" data-act="liveSignIn">Sign in with Google</button>'}`;
    const c=S.cloud[g.id],own=c.owner===L.user.uid;
    return `<p style="margin-bottom:12px">${bk?`${esc(g.name)} is backed up. Family members you invite see everything in it, and can add, change or delete entries. Anyone with the link can join.`:'This group is live. Anyone with the invite link can join and add expenses.'}</p>${bk&&g.auto&&own&&Object.keys(c.people).length<2?'<p class="mute" style="margin-bottom:12px">To keep your own accounts private, make a separate Family book first: tap the book name at the top of Money.</p>':''}<button class="btn p w" data-act="invite">${bk?'Invite family':'Send invite link'}</button>
    <h2>People with access</h2><div class="card">${Object.entries(c.people).map(([u,p])=>`<div class="item"><span class="grow"><b>${esc(p.n)}</b>${u===L.user.uid?' (you)':''}<br><span class="mute">${u===c.owner?'Owner. ':''}${bk?'Can see and edit':mem(g,p.m)?'In this group as '+esc(mem(g,p.m).name):'Has not picked a name yet'}</span></span>${own&&u!==L.user.uid?`<button class="btn sm d" data-act="liveKick" data-k="${esc(u)}">Remove</button>`:''}</div>`).join('')}</div>
    <p style="margin-top:12px"><button class="btn sm d" data-act="${own?'liveStop':'liveLeave'}">${own?bk?'Stop backup and sharing':'Stop live sync':bk?'Leave this book':'Leave live group'}</button></p>`;
  },
  settings:()=>!L.ok?'':`<h2>Live sync</h2>${L.user?`<div class="row"><span class="grow cut">${esc(L.user.name)}<br><span class="mute">${esc(L.user.email)}</span></span><button class="btn sm" data-act="liveSignOut">Sign out</button></div>`:'<button class="btn" data-act="liveSignIn">Sign in with Google</button>'}${L.err?`<p class="neg" style="margin-top:8px">${esc(L.err)}</p>`:''}`,
  home:()=>L.ok&&L.known&&!L.user?'<button class="btn" data-act="liveSignIn">Sign in to get my data back</button>':'',
  boot(){
    const m=location.hash.match(/^#invite=([\w-]{1,40})\.([\w-]+)(\.b)?$/);if(!m)return false;
    history.replaceState(null,'','#/');render();
    if(!L.ok){toast('Live sync is not set up on this site');return true}
    S.pending={id:m[1],key:m[2],book:!!m[3]};save();L.user?joinNow():joinSheetLive();return true;
  }
};
addEventListener('online',()=>{L.err='';repaint()});addEventListener('offline',repaint);
if(!liveSync.boot())render();
start();
