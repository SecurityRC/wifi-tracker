'use strict';
/* The app itself. net.js signs in, loads the floor plan, then calls startApp. */
window.startApp=DATA=>{

const NET=window.NET,claude=NET.claude,role=NET.user.role;
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const mem={};let lsOK=true;
const LS={get(k,d){try{const v=localStorage.getItem('wt.'+k);return v==null?(k in mem?mem[k]:d):JSON.parse(v)}catch{return k in mem?mem[k]:d}},set(k,v){mem[k]=v;try{localStorage.setItem('wt.'+k,JSON.stringify(v))}catch{lsOK=false}},del(k){delete mem[k];try{localStorage.removeItem('wt.'+k)}catch{}}};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const day=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const when=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const COLS=['places','readings','issues','photos','splash','tally'];
const LV=DATA.L||[];
const STAB={ok:'steady',some:'some instability',bad:'unstable'};
const NEEDS=[['tv','TV'],['laptop','Laptop'],['wifi','Wi-Fi'],['stream','Program stream']],NS={'':'Not needed',need:'Needed',ok:'Working',bad:'Problem'};
const RATE={good:'Good',fair:'Weak',poor:'Poor'},LANGS=['English','Spanish','French','Portuguese','German','Italian','Japanese','Korean','Chinese','Other'];
const STUCK=['No trouble','Finding the network','Sign-in page not opening','Page not in their language','Creating the account','Confirming the email','Connection dropping','Setting up an app'];
const SQ=[['account','Asks for an account?'],['email','Asks for an email?'],['phone','Asks for a phone number?'],['noemail','Can finish without opening email?'],['wa','WhatsApp message works?'],['wacall','WhatsApp call works?'],['ft','FaceTime works?'],['zoom','Zoom works?']];
const base=[...DATA.P.map(p=>({...p})),...DATA.R.map(([n,x,y])=>({id:'r'+n,rm:1,room:1,x,y,name:'Room '+n,s:String(n),busy:n>=600}))];

/* data: remote snapshots with this phone's unsent changes laid on top */
const remote={},S={};COLS.forEach(c=>{remote[c]={};S[c]={}});
let db=null,assets=null,dl=null,ro=false,dead=false,loaded=0,stale=false,busy=false,timer=0;
const box=()=>LS.get('box',[]);
function rebuild(){for(const c of COLS)S[c]={...remote[c]};for(const o of box()){const [c,id]=o.p.split('/');if(!S[c])continue;if(o.k==='del')delete S[c][id];else S[c][id]=o.k==='set'?o.d:{...S[c][id],...o.d,...(o.d.needs?{needs:{...S[c][id]?.needs,...o.d.needs}}:{})}}}
function put(p,d,k='set'){const b=box(),i=k==='set'?b.findIndex(o=>o.p===p&&o.k==='set'&&o.id!==flying):-1;const later=i>=0&&b.slice(i+1).some(o=>o.p===p);if(i>=0&&!later)b[i]={...b[i],d,bad:0};else b.push({id:uid(),p,d,k});LS.set('box',b);rebuild();draw();flush()}
let flying=null;
async function flush(){if(busy||!db||dead||ro)return;busy=true;clearTimeout(timer);let again=false;
 try{for(;;){const o=box().find(o=>!o.bad);if(!o)break;flying=o.id;
  try{const r=db.doc(o.p);if(o.k==='del')await lim(r.delete());else if(o.k==='set')await lim(r.set(o.d));else{const s=await lim(r.get());if(s.exists)await lim(r.update(o.d));else await lim(r.set(o.d))}
   LS.set('box',box().filter(x=>x.id!==o.id))}
  catch(e){const c=e&&e.code;if(c==='invalid_argument'||c==='transform_error'||c==='quota_exceeded'){if(o.k==='del'){LS.set('box',box().filter(x=>x.id!==o.id));setTimeout(()=>toast('Only the person who added it, or an admin, can delete that'),50)}else LS.set('box',box().map(x=>x.id===o.id?{...x,bad:c}:x))}else{if(c==='revoked'||c==='not_granted')dead=true;again=true;break}}
  finally{flying=null}status()}}
 finally{busy=false;if(again&&!dead)timer=setTimeout(flush,8000);rebuild();draw()}}
const lim=p=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r({code:'unavailable'}),15000))]);
function status(){const b=box(),bad=b.filter(o=>o.bad).length,s=$('sync');s.className=bad||dead||ro?'bad':b.length?'wait':'';
 s.textContent=ro?'View only':bad?bad+' not shared':b.length?b.length+NET.photos+' unsent':dead?'Disconnected':NET.photos?NET.photos+' unsent':!NET.online?'Offline':db?(loaded>=COLS.length?'All saved':'Loading'):'Connecting';
 let m='';if(ro)m='You can look but not save.';else if(bad)m=bad+' entries could not be shared. They are still on this phone. Tap the status button to try again, or use Copy report.';else if(dead)m='You need to sign in again. Entries stay on this phone.';else if(booted&&!db)m='';else if(!NET.online)m='No connection. Keep working; entries will send when it returns.';
 if(!lsOK&&(b.length||!db))m='This browser cannot keep unsent entries. Do not close this page until everything is saved.';
 $('msg').hidden=!m;$('msg').textContent=m}

/* ratings */
function rate(r){if(!r)return'';if(r.conn==='no')return'poor';const L=[];
 if(r.sig)L.push({none:2,weak:1,ok:0,strong:0}[r.sig]);
 if(r.dbm!=null)L.push(r.dbm<-75?2:r.dbm<-65?1:0);if(r.down!=null)L.push(r.down<1?2:r.down<5?1:0);if(r.up!=null)L.push(r.up<.5?2:r.up<2?1:0);
 if(r.text==='no'||r.video==='no')L.push(1);if(r.stab)L.push({ok:0,some:1,bad:1}[r.stab]??0);if(r.lost>=30)L.push(2);if(r.air==='bad')L.push(1);if(r.ping!=null)L.push(r.ping>500?2:r.ping>200?1:0);if(!L.length)return r.conn==='yes'?'good':'';return['good','fair','poor'][Math.max(...L)]}
let P=[],byId={},rd={},iss={};
function index(){P=[...[...base].sort((a,b)=>(a.n||999)-(b.n||999)),...Object.entries(S.places).filter(([,d])=>d.custom&&!d.gone).map(([id,d])=>({id,custom:1,room:1,x:d.x,y:d.y,name:d.name,s:'+'}))].map(p=>({...p,...pick(S.places[p.id])}));
 byId={};P.forEach(p=>byId[p.id]=p);rd={};for(const [id,r] of Object.entries(S.readings))(rd[r.place]=rd[r.place]||[]).push({id,...r});for(const k in rd)rd[k].sort((a,b)=>b.at-a.at);
 iss={};for(const [id,r] of Object.entries(S.issues))if(r.st!=='fixed')(iss[r.place]=iss[r.place]||[]).push({id,...r})}
const pick=d=>d?{label:d.label||'',who:d.who||'',note:d.note||'',needs:d.needs||{}}:{label:'',who:'',note:'',needs:{}};
// an iPhone cannot measure signal, so a weak signal found by an Android within a day still counts
const sigAt=p=>(rd[p.id]||[]).find(r=>r.dbm!=null);
const now=p=>{const r=(rd[p.id]||[])[0],c=rate(r),s=sigAt(p);if(!s||s===r||!c||r.at-s.at>864e5)return c;const K=['good','fair','poor'];return K[Math.max(K.indexOf(c),K.indexOf(rate({dbm:s.dbm})))]};
const RAD=window.WTRadio,IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),DEV=RAD?'Android app':IOS?'iPhone':/Android/.test(navigator.userAgent)?'Android browser':'Computer';
const radio=()=>{try{return JSON.parse(RAD.state())}catch{return{}}};
const band=m=>m>5925?'6 GHz':m>4900?'5 GHz':'2.4 GHz',chan=m=>m===2484?14:m>5925?(m-5950)/5:m>4900?(m-5000)/5:(m-2407)/5;
// how crowded the airwaves are, from the busy figure the access point announces, or else from the other equipment heard on the same channel
const airOf=s=>s.busy!=null?(s.busy>=75?'bad':s.busy>=50?'some':'ok'):s.over==null?undefined:s.over>=6&&s.top>-75?'bad':s.over>=3?'some':'ok';
const AIR={ok:'low interference',some:'some interference',bad:'high interference'};
const sigWord=d=>d>=-55?'strong':d>=-65?'good':d>=-75?'weak':'very weak';
const ready=p=>{const v=NEEDS.map(([k])=>p.needs[k]).filter(Boolean);return!v.length?'':v.includes('bad')?'poor':v.includes('need')?'fair':'good'};
const RD={poor:'Problem',fair:'Not ready',good:'Ready'};
const tag=(r,L=RATE,n='')=>r?`<span class="tag ${r}">${L[r]}</span>`:n?`<span class="tag none">${n}</span>`:'';
const title=p=>(p.n?p.n+'. ':'')+p.name;

/* map */
let mode=LS.get('mode','wifi'),w=0,tx=0,ty=0,adding=false;const V=$('view'),AR=DATA.AR;
function lay(){const W=V.clientWidth,H=V.clientHeight;if(!W||!H)return;const mn=Math.min(W,H/AR);w=Math.max(mn,Math.min(w,5200));const h=w*AR;tx=w<=W?(W-w)/2:Math.min(0,Math.max(W-w,tx));ty=h<=H?(H-h)/2:Math.min(0,Math.max(H-h,ty));$('layer').style.width=w+'px';$('layer').style.transform=`translate(${tx}px,${ty}px)`;$('layer').classList.toggle('far',w<1500);$('layer').classList.toggle('tiny',w<760)}
function zoom(f,cx=V.clientWidth/2,cy=V.clientHeight/2){const o=w;w=Math.max(Math.min(V.clientWidth,V.clientHeight/AR),Math.min(5200,w*f));const k=w/o;tx=cx-(cx-tx)*k;ty=cy-(cy-ty)*k;lay()}
let lvl=LV.length?Math.max(0,LV.findIndex(l=>l.name==='Street')):-1;
function level(i){if(LV[i]){lvl=i;const c=LV[i],v=`inset(${c.y}% ${100-c.x-c.w}% ${100-c.y-c.h}% ${c.x}%)`;$('layer').style.webkitClipPath=v;$('layer').style.clipPath=v}levels();const W=V.clientWidth,H=V.clientHeight,l=LV[i];if(!l||!W)return;lvl=i;const Q=P.filter(p=>p.n&&p.l===i&&p.x!=null),X=Q.map(p=>+p.x),Y=Q.map(p=>+p.y),b=Q.length>1?[Math.min(...X),Math.max(...X),Math.min(...Y),Math.max(...Y)]:[l.x,l.x+l.w,l.y,l.y+l.h];/* show every spot on this floor */w=Math.min(5200,(W-56)/Math.max(.05,(b[1]-b[0])/100),(H-64)/(AR*Math.max(.05,(b[3]-b[2])/100)));if(mode==='rooms')w=Math.max(w,1900);tx=W/2-w*(b[0]+b[1])/200;ty=H/2-w*AR*(b[2]+b[3])/200;lay();levels()}
function levels(){$('levels').hidden=!LV.length;$('levels').innerHTML=LV.map((l,i)=>`<button data-l="${i}" aria-pressed="${i===lvl}">${esc(l.name)}</button>`).join('')}
$('levels').onclick=e=>{const b=e.target.closest('[data-l]');if(b)level(+b.dataset.l)};
function home(){const W=V.clientWidth,H=V.clientHeight;if(!W)return;if(LV.length)return level(lvl);w=Math.max(W,H/AR)*1.02;if(mode==='rooms')w=Math.max(w,1900);tx=W/2-w*.6;ty=H/2-w*AR*.55;lay()}
const pts=new Map();let moved=0,pd=0,held=false;
V.addEventListener('pointerdown',e=>{if(e.target.closest('.zoom'))return;if(!pts.size)moved=0;pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===2){moved=99;pd=0}});
addEventListener('pointermove',e=>{const a=pts.get(e.pointerId);if(!a)return;const b=[e.clientX,e.clientY],r=V.getBoundingClientRect();
 if(pts.size===1){const dx=b[0]-a[0],dy=b[1]-a[1];moved+=Math.hypot(dx,dy);if(moved>7){tx+=dx;ty+=dy;lay()}}
 pts.set(e.pointerId,b);if(pts.size===2){const [p,q]=[...pts.values()],d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(pd)zoom(d/pd,(p[0]+q[0])/2-r.left,(p[1]+q[1])/2-r.top);pd=d}});
for(const t of['pointerup','pointercancel'])addEventListener(t,e=>{pts.delete(e.pointerId);pd=0});
V.addEventListener('wheel',e=>{e.preventDefault();const r=V.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0022),e.clientX-r.left,e.clientY-r.top)},{passive:false});
V.addEventListener('click',e=>{const z=e.target.closest('[data-z]');if(z)return zoom(+z.dataset.z);if(moved>7){return}
 const r=V.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top;
 if(adding){const x=(cx-tx)/w*100,y=(cy-ty)/(w*AR)*100;if(x<0||y<0||x>100||y>100)return;setAdd(false);return spot(+x.toFixed(2),+y.toFixed(2))}
 const b=e.target.closest('.pin');if(!b)return;if(b.classList.contains('rm')&&w<1500){const p=byId[b.dataset.p];w=1900;tx=V.clientWidth/2-w*p.x/100;ty=V.clientHeight/2-w*AR*p.y/100;return lay()}open(b.dataset.p)});
function setAdd(v){adding=v;$('add').textContent=v?'Cancel':'Add spot';$('tip').hidden=!v;$('tip').textContent='Tap the map where the new spot goes'}
$('add').onclick=()=>setAdd(!adding);
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;LS.set('mode',mode);drawMap();if(mode==='rooms'&&LV.length){const k=LV.findIndex(l=>l.name==='Street');if(k>=0&&k!==lvl)level(k)}if(mode==='rooms'&&w<1500){zoom(1900/w);const W=V.clientWidth,H=V.clientHeight,at=p=>[tx+w*p.x/100,ty+w*AR*p.y/100],L=P.filter(p=>p.room&&p.x!=null);if(L.length&&!L.some(p=>{const[x,y]=at(p);return x>30&&x<W-70&&y>30&&y<H-30})){const c=p=>{const[x,y]=at(p);return Math.hypot(x-W/2,y-H/2)},n=L.filter(p=>p.label)[0]||L.sort((a,b)=>c(a)-c(b))[0];const[x,y]=at(n);tx+=W/2-x;ty+=H/2-y;lay()}}else if(mode==='wifi')home()});
let pinHTML='';
function drawMap(){document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));const wf=mode==='wifi';
 const show=P.filter(p=>p.x!=null&&(wf?(p.n||p.custom||rd[p.id]):p.room));
 const h=show.map(p=>{const c=wf?now(p):ready(p),big=wf&&!p.rm;const t=big?(p.n||'+'):p.label||p.s||p.name.replace(/,.*/,'');return`<button class="pin ${c} ${big?'':'rm'} ${!big&&p.label?'named':''} ${iss[p.id]?'warn':''}" style="left:${+p.x}%;top:${+p.y}%" data-p="${esc(p.id)}" aria-label="${esc(title(p)+(p.label?', '+p.label:'')+', '+(c?(wf?RATE:RD)[c]:wf?'not tested':'nothing needed')+(iss[p.id]?', open problem':''))}">${esc(t)}</button>`}).join('');
 if(h!==pinHTML){const f=document.activeElement?.dataset?.p;$('pins').innerHTML=pinHTML=h;if(f)$('pins').querySelector(`[data-p="${CSS.escape(f)}"]`)?.focus({preventScroll:true})}
 const off=P.filter(p=>p.n&&p.x==null);$('halls').hidden=!off.length;$('halls').innerHTML=off.map(p=>{const c=wf?now(p):ready(p);return`<button data-p="${p.id}" aria-label="${esc(title(p)+', '+(c?(wf?RATE:RD)[c]:wf?'not tested':'nothing needed'))}"><i class="dot ${c}"></i>${esc(p.name.replace(' and ',', '))}${iss[p.id]?' !':''}</button>`}).join('');
 const L=wf?RATE:RD,all=P.filter(p=>wf?(p.n||p.custom||rd[p.id]):p.room),n={good:0,fair:0,poor:0,'':0};all.forEach(p=>n[wf?now(p):ready(p)]++);
 $('key').innerHTML=['good','fair','poor',''].map(k=>`<span><i class="dot ${k}"></i><b>${n[k]}</b>${k?L[k]:wf?'Not tested':'No needs set'}</span>`).join('')}
$('halls').onclick=e=>{const b=e.target.closest('[data-p]');if(b)open(b.dataset.p)};

/* lists */
function drawRooms(){const q=$('rq').value.trim().toLowerCase(),f=$('rf').value;const L=P.filter(p=>{if(q&&!(p.name+' '+p.label+' '+p.who+' '+p.note).toLowerCase().includes(q))return false;if(q||f==='all')return true;if(f==='need')return['fair','poor'].includes(ready(p));return p.label||p.note||rd[p.id]||ready(p)||p.custom||iss[p.id]});
 $('rl').innerHTML=L.map(p=>{const s=NEEDS.filter(([k])=>p.needs[k]).map(([k,n])=>n+': '+NS[p.needs[k]].toLowerCase());return`<button class="item" data-p="${esc(p.id)}"><span><b>${esc(p.label?p.label+', '+p.name:title(p))}</b><small>${esc([p.who,...s].filter(Boolean).join(' · ')||(p.busy?'Shaded on the venue map':'No details yet'))}</small></span>${tag(ready(p),RD)}${tag(now(p),{good:'Wi-Fi good',fair:'Wi-Fi weak',poor:'Wi-Fi poor'})}</button>`}).join('')||`<p class="pad mut">${q?'Nothing matches that search.':f==='need'?'Nothing is waiting on equipment.':'No rooms labeled yet. Choose Everything, or tap a room on the map.'}</p>`}
const IS={open:'Open',work:'Being fixed',fixed:'Fixed'};
function drawIssues(){const o={open:0,work:1,fixed:2},L=Object.entries(S.issues).map(([id,d])=>({id,...d})).sort((a,b)=>o[a.st]-o[b.st]||(b.urg?1:0)-(a.urg?1:0)||b.at-a.at);
 $('il').innerHTML=L.map(i=>`<button class="item" data-i="${esc(i.id)}"><span><b>${esc(i.title)}</b><small>${esc([byId[i.place]?.label||byId[i.place]?.name||'No location',i.who&&'With '+i.who,i.st==='fixed'?'Fixed '+when(i.done||i.at):when(i.at)].filter(Boolean).join(' · '))}</small></span><span class="tag ${i.st==='fixed'?'good':i.urg?'poor':'fair'}">${i.urg&&i.st!=='fixed'?'Urgent, ':''}${IS[i.st]||''}</span></button>`).join('')||'<p class="pad mut">No problems reported.</p>'}
function attention(){const A=[];for(const [id,i] of Object.entries(S.issues))if(i.st!=='fixed')A.push([i.urg?0:1,i.place,(i.urg?'Urgent: ':'')+i.title,byId[i.place]?.name||'No location',i.urg?'poor':'fair',IS[i.st],id]);
 for(const p of P){const c=now(p),n=p.label?p.label+', '+p.name:title(p);if(c==='poor')A.push([1,p.id,n,say(rd[p.id][0]),'poor','Poor Wi-Fi']);if(c==='fair')A.push([3,p.id,n,say(rd[p.id][0]),'fair','Weak Wi-Fi']);
  const r=ready(p);if(r==='poor'||r==='fair')A.push([r==='poor'?1:2,p.id,n,NEEDS.filter(([k])=>['bad','need'].includes(p.needs[k])).map(([k,t])=>t+': '+NS[p.needs[k]].toLowerCase()).join(' · '),r,RD[r]]);if(p.first&&!c)A.push([4,p.id,n,'Check first','none','Not tested'])}
 return A.sort((a,b)=>a[0]-b[0])}
const say=r=>[r.conn==='no'?'Could not connect':r.conn==='yes'?'Connected':'',r.sig?'Signal '+r.sig:'',r.dbm!=null?r.dbm+' dBm':'',r.down!=null?r.down+' down':'',r.up!=null?r.up+' up':'',r.ping!=null?r.ping+' ms delay':'',r.stab?STAB[r.stab]:'',r.air?AIR[r.air]:'',r.text==='no'?'message failed':r.text==='yes'?'message sent':'',r.video==='no'?'video failed':r.video==='yes'?'video worked':'',r.crowd?{empty:'empty',some:'some people',busy:'crowded'}[r.crowd]:''].filter(Boolean).join(' · ');
const latest=()=>Object.values(S.splash).sort((a,b)=>b.at-a.at)[0];
function drawReport(){const T=P.filter(p=>p.n),A=attention();$('rs').innerHTML=`<span><b>${T.filter(p=>rd[p.id]).length} of ${T.length}</b>points tested</span><span><b>${Object.keys(S.readings).length}</b>readings</span><span><b>${Object.values(S.issues).filter(i=>i.st!=='fixed').length}</b>open problems</span>`;
 $('ra').innerHTML=A.map(a=>`<button class="item" ${a[6]?`data-i="${esc(a[6])}"`:`data-p="${esc(a[1])}"`}><span><b>${esc(a[2])}</b><small>${esc(a[3])}</small></span><span class="tag ${a[4]}">${esc(a[5])}</span></button>`).join('')||'<p class="pad mut">Nothing needs attention.</p>'}
function tallies(){return Object.values(S.tally).flatMap(t=>(Array.isArray(t.e)?t.e:[]).map(([at,lang,k,ok])=>({at,lang,k,ok})))}
const count=(L,k)=>Object.entries(L.reduce((o,x)=>(o[x[k]]=(o[x[k]]||0)+1,o),{})).sort((a,b)=>b[1]-a[1]);
function drawHelp(){const L=tallies(),t=day(Date.now()),T=L.filter(x=>day(x.at)===t),ok=L.filter(x=>x.ok).length;$('hs').innerHTML=`<span><b>${T.length}</b>helped today</span><span><b>${L.length}</b>in total</span><span><b>${L.length?Math.round(ok/L.length*100)+'%':'–'}</b>connected</span>`;
 const bars=(h,C)=>{const m=C[0]?.[1]||1;return`<h3>${h}</h3>`+C.map(([n,c])=>`<div class="hb"><span>${esc(n)}</span><i style="width:${c/m*100}%"></i><b>${c}</b></div>`).join('')};$('hb').innerHTML=L.length?bars('Where they get stuck',count(L,'k'))+'<br>'+bars('Languages',count(L,'lang')):'';
 $('hu').hidden=!mine().e.length;const s=latest();$('spl').textContent=s?`Last check ${when(s.at)}${s.by?' by '+s.by:''}: ${s.langs?'languages offered are '+s.langs:'no languages listed'}.`:'Do this once on site. It tells us which languages need extra help.'}
let tab='home';
const TT={home:'Wi-Fi tracker',map:'Map',rooms:'Rooms',issues:'Problems',help:'Delegates',report:'Report'};
function drawHome(){const T=P.filter(p=>p.n),o=Object.values(S.issues).filter(i=>i.st!=='fixed').length,a=attention().filter(x=>x[0]<4).length,L=tallies().filter(x=>day(x.at)===day(Date.now())).length;
 $('h_test').textContent=T.length?T.filter(p=>rd[p.id]).length+' of '+T.length+' spots tested':'Pick where you are';$('h_help').textContent=L+' helped today';$('h_issues').textContent=o?o+' open':'None open';$('h_rooms').textContent=P.filter(p=>p.label).length+' labeled';$('h_report').textContent=a?a+(a===1?' thing':' things')+' to look at':'Nothing right now'}
function where(){cur={kind:'where'};const T=P.filter(p=>p.n||p.custom);sheet('Where are you?','Pick the closest spot',T.length?`<div class="list">${T.map((p,i)=>`${LV.length&&(!i||T[i-1].l!==p.l)?`<h3 style="padding:16px 4px 6px">${esc(LV[p.l]?.name||'Added spots')}</h3>`:''}<button class="item" data-spot="${esc(p.id)}"><span><b>${esc(p.label?p.label+', '+p.name:title(p))}</b></span>${tag(now(p))||'<span class="tag none">Not tested</span>'}</button>`).join('')}</div><button data-a="onmap">Show me the map</button>`:'<p>There is no floor plan yet. An admin can add one from the name button at the top.</p>')}
function draw(){index();status();drawMap();if(tab==='home')drawHome();if(tab==='rooms')drawRooms();if(tab==='issues')drawIssues();if(tab==='help')drawHelp();if(tab==='report')drawReport();if(cur&&$('dlg').open)live()}
function go(t){tab=role==='helper'?'help':TT[t]?t:'home';$('back').hidden=tab==='home';$('ht').textContent=TT[tab];document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!==tab);draw();if(tab==='map')w?lay():home()}
$('home').onclick=e=>{const b=e.target.closest('[data-tab]');if(b){if(b.dataset.tab==='rooms')$('rf').value='all';go(b.dataset.tab)}};$('back').onclick=()=>go('home');$('test').onclick=where;
if(DEV==='Android browser'){const b=$('home').querySelector('[data-install]').cloneNode(true);delete b.dataset.install;b.hidden=false;b.id='getapp';b.textContent='Get the Android app';b.onclick=()=>{cur={kind:'how'};sheet('Get the Android app','It does everything here and also reads signal strength',`<ol><li>Tap the button below and keep the file.</li><li>Open it. If Android asks, allow installs from your browser.</li><li>If Play Protect warns that it does not know the app, choose to install anyway only if you got this link from your crew lead.</li><li>Open <b>Wi-Fi tracker</b> and sign in with the same name and PIN.</li></ol><a class="go" id="apk" href="android/wifi-tracker.apk" download>Download the app</a>`)};$('home').querySelector('[data-install]').before(b)}
$('home').querySelector('[data-install]').onclick=()=>NET.install(h=>{cur={kind:'how'};sheet('Add to your Home Screen','',h)});
$('rq').oninput=$('rf').onchange=drawRooms;
document.querySelector('main').addEventListener('click',e=>{const b=e.target.closest('.item');if(!b)return;if(b.dataset.i)issue(b.dataset.i);else if(b.dataset.p)open(b.dataset.p)});

/* form helpers */
const chips=(n,L,v)=>`<div class="ch">${L.map(([k,t])=>`<label><input type="radio" name="${n}" value="${k}" ${v===k?'checked':''}><span>${t}</span></label>`).join('')}</div>`;
const fs=(t,h)=>`<fieldset><legend>${t}</legend>${h}</fieldset>`,YN=[['yes','Yes'],['no','No']];
const val=f=>Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,String(v).trim()]));
const num=s=>{if(!s)return null;const v=Number(String(s).replace(',','.').replace(/[−–]/g,'-'));return Number.isFinite(v)?v:NaN};
const sure=(b,fn)=>{if(b.dataset.s){fn()}else{b.dataset.s=1;const t=b.textContent;b.textContent='Tap again to delete';setTimeout(()=>{if(b.isConnected){delete b.dataset.s;b.textContent=t}},4000)}};
document.addEventListener('click',e=>{const i=e.target;if(i.type==='radio'&&i.closest('.ch')){if(i.dataset.on){i.checked=false;delete i.dataset.on;i.dispatchEvent(new Event('change',{bubbles:true}))}else{i.closest('.ch').querySelectorAll('input').forEach(x=>delete x.dataset.on);i.dataset.on=1}}});
const mark=f=>f.querySelectorAll('.ch input:checked').forEach(i=>i.dataset.on=1);
const D=$('dlg');let cur=null,run=null;
function sheet(t,s,h){$('dt').textContent=t;$('ds').textContent=s;$('body').innerHTML=h;D.scrollTop=0;if(!D.open)D.showModal();D.scrollTop=0}
$('dx').onclick=()=>D.close();D.addEventListener('close',()=>{if(D.open)return;cur=null;draw()});D.addEventListener('click',e=>{if(e.target===D){const r=D.getBoundingClientRect();if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right)D.close()}});

/* place sheet */
function open(id,part='wifi',edit){const p=byId[id];if(!p)return;run?.abort();run=null;cur={id,part,edit};
 const dr=edit?{...S.readings[edit]}:LS.get('dr.'+id,{}),v=k=>esc(dr[k]??'');
 sheet(p.label||title(p),[p.label?title(p):'',p.first?'Check first':'',p.busy?'Shaded on the venue map, may be another event':''].filter(Boolean).join(' · '),
 `<div class="seg" style="justify-self:start"><button data-part="wifi" aria-pressed="${part==='wifi'}">Wi-Fi reading</button><button data-part="room" aria-pressed="${part==='room'}">Room details</button></div>`+
 (part==='wifi'?`${edit?'':`<div class="quick" role="group" aria-label="Test this spot">${p.tip?`<p class="hint">${esc(p.tip)}</p>`:''}<button class="one" data-one>Test this spot</button><small>Stand still. It takes about 20 seconds and saves by itself.</small></div>${sigAt(p)?`<p class="mut">Last measured signal: ${sigAt(p).dbm} dBm, ${sigWord(sigAt(p).dbm)} (${esc(when(sigAt(p).at))})</p>`:''}`}<details id="more" ${edit||Object.keys(dr).some(k=>k!=='net'&&dr[k])?'open':''}><summary>${edit?'Edit reading':'Enter a result by hand'}</summary><form id="rf1">${fs('Did it connect?',chips('conn',YN,dr.conn))}${fs('Signal',chips('sig',[['none','None'],['weak','Weak'],['ok','OK'],['strong','Strong']],dr.sig))}
 <div class="g2"><label>Download, Mbps<input name="down" inputmode="decimal" autocomplete="off" value="${v('down')}"></label><label>Upload, Mbps<input name="up" inputmode="decimal" autocomplete="off" value="${v('up')}"></label></div>
 ${fs('Sent a message?',chips('text',YN,dr.text))}${fs('Video call worked?',chips('video',YN,dr.video))}${fs('How crowded?',chips('crowd',[['empty','Empty'],['some','Some people'],['busy','Crowded']],dr.crowd))}
 <div class="g2"><label>Network name<input name="net" maxlength="60" value="${esc(dr.net??LS.get('net','Complimentary Internet'))}"></label><label>dBm, if you have it<input name="dbm" autocomplete="off" placeholder="-65" value="${v('dbm')}"></label></div>
 <label>Notes<textarea name="note" maxlength="1500">${v('note')}</textarea></label><p class="err" id="e1" role="alert"></p><div class="row"><button class="go gr">${edit?'Save changes':'Save reading'}</button>${edit?'<button type="button" data-a="unedit">Cancel</button>':''}</div></form></details><div id="hist"></div>`
 :`<form id="pf"><label>Department or use<input name="label" maxlength="60" placeholder="First Aid, Lost and Found" value="${esc(p.label)}"></label><label>Contact<input name="who" maxlength="60" value="${esc(p.who)}"></label><div class="g2">${NEEDS.map(([k,t])=>`<label>${t}<select name="n_${k}">${Object.entries(NS).map(([a,b])=>`<option value="${a}" ${(p.needs[k]||'')===a?'selected':''}>${b}</option>`).join('')}</select></label>`).join('')}</div><label>Notes<textarea name="note" maxlength="1500">${esc(p.note)}</textarea></label><button class="go">Save details</button></form>${p.custom?'<button data-a="delspot">Delete this spot</button>':''}`)+
 `<div id="pis"></div><button data-a="issue">Report a problem here</button><div><h3>Photos</h3><div class="ph" id="ph"></div><p class="mut" id="pm" role="status"></p><label id="pl" hidden style="margin-top:8px">Add a photo<input type="file" id="pfile" accept="image/*"></label></div>`);
 const f=$('rf1');if(f){mark(f);if(!edit)f.addEventListener('input',()=>LS.set('dr.'+id,val(f)));if(!edit)f.addEventListener('change',()=>LS.set('dr.'+id,val(f)));f.onsubmit=e=>{e.preventDefault();saveR(f,id,edit)}}
 const g=$('pf');if(g){const was=val(g);g.onsubmit=e=>{e.preventDefault();const n=val(g),d={};for(const k of['label','who','note'])if(n[k]!==was[k])d[k]=n[k];for(const [k] of NEEDS)if(n['n_'+k]!==was['n_'+k])(d.needs=d.needs||{})[k]=n['n_'+k];if(Object.keys(d).length){put('places/'+id,{...d,at:Date.now(),by:LS.get('me',{}).by||''},'merge')}toast('Details saved');D.close()}}
 $('pfile').onchange=e=>photo(e.target,id);live()}
let histH='';
function live(){if(!cur||cur.kind)return;const id=cur.id,h=$('hist');
 if(h){const L=rd[id]||[];const n=L.length?`<h3>Readings here</h3>`+L.map(r=>`<div class="rd"><div class="row"><b class="gr">${esc(when(r.at))}</b>${tag(rate(r))}</div><span>${esc(say(r))}</span><small>${esc([r.by,r.ev,r.phone,r.net].filter(Boolean).join(' · '))}</small>${r.note?`<span>${esc(r.note)}</span>`:''}<div class="row"><button data-a="edit" data-id="${esc(r.id)}">Edit</button><button data-a="delr" data-id="${esc(r.id)}">Delete</button></div></div>`).join(''):'';if(h.dataset.h!==n){h.innerHTML=n;h.dataset.h=n}}
 const q=$('pis'),m=(iss[id]||[]).map(i=>`<button class="item" data-i="${esc(i.id)}"><span><b>${esc(i.title)}</b><small>${esc(when(i.at))}</small></span><span class="tag ${i.urg?'poor':'fair'}">${IS[i.st]}</span></button>`).join('');if(q&&q.dataset.h!==m){q.innerHTML=m;q.dataset.h=m}
 const F=Object.entries(S.photos).filter(([,d])=>d.place===id&&/^[\w-]+$/.test(d.asset||'')).sort((a,b)=>b[1].at-a[1].at).map(([i,d])=>`<figure><a data-big="${d.asset}" role="button" tabindex="0"><img data-as="${d.asset}" alt="Photo from ${esc(when(d.at))}"></a>${assets?`<button data-a="delp" data-id="${esc(i)}">Delete</button>`:''}</figure>`).join('');const z=$('ph');if(z&&z.dataset.h!==F){z.innerHTML=F;z.dataset.h=F}
 if(z)z.querySelectorAll('img[data-as]:not([src])').forEach(i=>NET.photo(i.dataset.as).then(u=>{if(u)i.src=u;else i.alt='This photo has not arrived yet'}))
 if($('pl')){$('pl').hidden=!assets||ro;if(!$('pm').dataset.b)$('pm').textContent=assets||F?'':''}}
function saveR(f,id,edit){const v=val(f),E=$('e1');const o={place:id};for(const k of['conn','sig','text','video','crowd','net','note'])if(v[k])o[k]=v[k];
 for(const [k,t,a,b] of[['down','Download',0,10000],['up','Upload',0,10000]]){const n=num(v[k]);if(n===null)continue;if(Number.isNaN(n)||n<a||n>b)return E.textContent=t+' should be a number, such as 12.5.';o[k]=n}
 let d=num(v.dbm);if(d!==null){if(d>0)d=-d;if(Number.isNaN(d)||d<-110||d>-10)return E.textContent='dBm is usually between -30 and -90.';o.dbm=d}
 if(o.conn==='no'&&(o.down>0||o.up>0||o.text==='yes'||o.video==='yes'))return E.textContent='You marked it as not connected but entered a result. Fix one of them.';
 if(!o.conn&&!o.sig&&o.down==null&&o.up==null&&o.dbm==null&&!o.text&&!o.video)return E.textContent='Record at least one result, such as whether it connected.';
 const me=LS.get('me',{}),old=edit&&S.readings[edit];Object.assign(o,old?{at:old.at,by:old.by||'',ev:old.ev||'',phone:old.phone||''}:{at:Date.now(),by:me.by||'',ev:me.ev||'',phone:me.ph||''});
 if(o.net)LS.set('net',o.net);put('readings/'+(edit||uid()),o);
 if(edit)return open(id);LS.del('dr.'+id);saved(o,id)}
function pre(id,t,h,b='Try again',a='back2',x=''){cur={kind:'pre',id};sheet(t,title(byId[id]),`${h}<button class="go" data-a="${a}" data-id="${esc(id)}">${b}</button>${x}`)}
let skip=false;const who=()=>{const m=LS.get('me',{});return{at:Date.now(),by:m.by||'',ev:m.ev||'',phone:m.ph||'',dev:DEV}};
function near(o,s){for(const k of['mhz','ssid','ap','near','over','top','busy','users','best','wide'])if(s[k]!=null)o[k]=s[k];const a=s.joined?airOf(s):undefined;if(a)o.air=a;return o}
async function auto(id){if(RAD){const s=radio();
  if(!s.perm&&!skip)return pre(id,'One permission first',`<p>To read signal strength, Android needs you to allow <b>precise location</b>. This app does not record where you are.</p>`,'Allow it','allow',`<button data-a="skip" data-id="${esc(id)}">Test without signal</button>`);
  if(s.perm&&!s.loc&&!skip)return pre(id,'Turn on Location',`<p>Android hides nearby Wi-Fi while Location is off.</p>`,'Open the setting','locset',`<button data-a="back2" data-id="${esc(id)}">It is on now</button><button data-a="skip" data-id="${esc(id)}">Test without signal</button>`);
  if(s.net!=='wifi'){if(s.perm)WTRadio.scan();return pre(id,s.joined?'This Wi-Fi is not giving you internet':'You are not on Wi-Fi',`<p>${s.joined?'You may still need to sign in to the network.':'Join the venue\'s Wi-Fi, then try again.'}</p>`,'Open Wi-Fi settings','wifiset',`<button data-a="back2" data-id="${esc(id)}">Try again</button><button data-a="dead" data-id="${esc(id)}">It will not work here, save that</button>`)}
 }else{const nc=navigator.connection;if(nc?.type==='cellular'){cur={kind:'pre'};return sheet('You are on mobile data',title(byId[id]),`<p>Turn on Airplane mode, turn Wi-Fi back on and join the network. Then try again.</p><button class="go" data-a="back2" data-id="${esc(id)}">Try again</button>`)}
 if(LS.get('ready','')!==day(Date.now())){cur={kind:'pre'};return sheet('Once today, before you start',title(byId[id]),`<ol><li>Turn on <b>Airplane mode</b>.</li><li>Turn <b>Wi-Fi</b> back on.</li><li>Join the venue's Wi-Fi and sign in to it.</li></ol><p>This keeps the test from using mobile data by mistake.</p><button class="go" data-a="ready" data-id="${esc(id)}">Done, start the test</button>`)}}
 run?.abort();const me=run=new AbortController();cur={kind:'run',id};sheet('Testing',title(byId[id]),`<p id="tl" role="status">Starting</p><p class="pin1" id="tn">&nbsp;</p><div class="meter"><i id="tb"></i></div><p class="mut">Stand still and keep this open.</p>`);
 const G=[],g0=()=>{const s=radio();if(s.dbm!=null)G.push(s.dbm);return s};let gt;if(RAD){if(radio().perm)WTRadio.scan();g0();gt=setInterval(g0,1000)}
 let lock;try{lock=await navigator.wakeLock?.request('screen')}catch{}
 let r;try{r=await speedTest(NET,{signal:me.signal,show:(t,p,n)=>{if(run!==me||!$('tl'))return;if($('tl').textContent!==t)$('tl').textContent=t;$('tb').style.width=Math.round(p*100)+'%';$('tn').textContent=n!=null?(n<10?n.toFixed(1):Math.round(n))+' Mbps':'\u00a0'}})}catch(e){r=e?.stop?null:{err:1}}
 clearInterval(gt);lock?.release?.().catch(()=>{});if(run!==me)return;run=null;if(!r)return;if(r.err){cur={kind:'pre'};return sheet('The test did not finish',title(byId[id]),`<p>Nothing was saved. Try it once more.</p><button class="go" data-a="back2" data-id="${esc(id)}">Try again</button>`)}
const o={place:id,...r,...who()};if(RAD){const s=g0();if(s.net!=='wifi'&&r.conn!=='no')return pre(id,'The phone left Wi-Fi during the test','<p>Nothing was saved, because part of it used mobile data. Join the Wi-Fi and try again.</p>');if(G.length){o.dbm=[...G].sort((a,b)=>a-b)[G.length>>1];o.low=Math.min(...G)}near(o,s)}
 put('readings/'+uid(),o);saved(o,id)}
D.addEventListener('close',()=>{run?.abort();run=null});document.addEventListener('visibilitychange',()=>{if(document.hidden&&run){run.abort();run=null;if(D.open){const id=cur?.id;cur={kind:'pre'};sheet('The test was interrupted','',`<p>Nothing was saved. Keep the app open while it runs.</p><button class="go" data-a="back2" data-id="${esc(id)}">Try again</button>`)}}});
const rows=L=>L.some(x=>x[1]||x[1]===0)?`<dl class="dl">${L.filter(x=>x[1]||x[1]===0).map(x=>`<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>`:'';
function result(o,c){const q={ok:'Steady',some:'Some trouble',bad:'A lot of trouble'}[o.stab],more=rows([['Delay when busy',o.load>o.ping*3&&o.load>200&&o.load+' ms'],['Stalled replies',o.lost!=null&&o.lost+'%'],['Lowest signal',o.low!=null&&o.low+' dBm'],['Channel',o.dbm!=null&&o.mhz&&chan(o.mhz)+', '+band(o.mhz)],['Channel busy',o.busy!=null&&o.busy+'%'],['Others on this channel',o.over],['Strongest of those',o.over>0&&o.top+' dBm'],['Devices on this access point',o.users],['Access points heard',o.near]]);
 return`<p class="res ${c}">${o.conn==='no'?'No working Wi-Fi':RATE[c]}</p>${o.conn==='no'?'<p>The phone could not get online here. If a network shows but needs payment or a sign-in, add a note.</p>':''}${rows([['Signal',o.dbm!=null&&o.dbm+' dBm, '+sigWord(o.dbm)],['Interference',o.air&&{ok:'Low',some:'Some',bad:'High'}[o.air]],['Download',o.down!=null&&o.down+' Mbps'],['Upload',o.up!=null&&o.up+' Mbps'],['Delay',o.ping!=null&&o.ping+' ms'],['Stability',q]])}${o.conn!=='no'&&!RAD?'<p class="mut">Signal and interference need the Android app.</p>':''}${more?`<details><summary>More detail</summary>${more}</details>`:''}`}
function saved(o,id){const me=LS.get('me',{}),T=P.filter(p=>p.n),at=T.findIndex(p=>p.id===id),L=[...T.slice(at+1),...T.slice(0,at+1)].filter(p=>!rd[p.id]),lv=byId[id].l,nx=L.find(p=>p.first&&p.l===lv)||L.find(p=>p.first)||L.find(p=>p.l===lv)||L[0];cur={id,kind:'done'};
 const c=rate(o);sheet('Reading saved',title(byId[id]),`${o.auto?result(o,c):`<p>${tag(c)} ${esc(say(o))}</p>`}${me.ev?'':'<p class="mut">Add the event under Report so it goes on each reading.</p>'}<div class="row">${nx?`<button class="go gr" data-a="next" data-id="${nx.id}">Next: ${esc(title(nx))}</button>`:'<b>Every numbered point is tested.</b>'}</div><div class="row">${c==='poor'||c==='fair'?'<button data-a="issue">Report a problem here</button>':''}<button data-a="back">Back to this place</button></div>`)}
async function photo(inp,id){const f=inp.files[0];if(!f||!assets)return;const m=$('pm');m.dataset.b=1;m.textContent='Uploading photo';inp.disabled=true;
 try{const u=URL.createObjectURL(f),im=new Image();await new Promise((r,j)=>{im.onload=r;im.onerror=()=>j({message:'This file is not a photo the browser can open.'});im.src=u});const k=Math.min(1,1280/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=im.naturalWidth*k;c.height=im.naturalHeight*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);let b,q=.78;do{b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));q-=.15}while(b.size>600000&&q>.2);const a=await assets.upload(b);put('photos/'+a.id,{place:id,asset:a.id,at:Date.now()});m.textContent=''}
 catch(e){m.textContent='The photo did not upload. '+(e?.message||'Try again when the connection is better.')}
 delete m.dataset.b;inp.disabled=false;inp.value=''}
$('body').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;if('one'in t.dataset)return auto(cur.id);if(t.dataset.a==='ready'){LS.set('ready',day(Date.now()));return auto(t.dataset.id)}if(t.dataset.spot)return open(t.dataset.spot);if(t.dataset.a==='onmap'){D.close();return go('map')}if(t.dataset.part)return open(cur.id,t.dataset.part);if(t.dataset.i)return issue(t.dataset.i);const id=cur?.id,k=t.dataset.id;
 switch(t.dataset.a){case'edit':return open(id,'wifi',k);case'unedit':case'back':return open(id);case'next':return open(k);case'back2':return auto(k);case'skip':skip=true;return auto(k);case'allow':{const s=radio();WTRadio.fix(LS.get('asked')&&!s.ask?'app':'allow');LS.set('asked',1);let n=0;const w=setInterval(()=>{if(cur?.kind!=='pre'||cur.id!==k||++n>240)return clearInterval(w);if(radio().perm){clearInterval(w);auto(k)}},500);return}case'locset':return WTRadio.fix('location');case'wifiset':return WTRadio.fix('wifi');case'dead':{const s=radio(),o=near({place:k,conn:'no',auto:1,...who()},s);if(s.joined&&s.dbm!=null)o.dbm=s.dbm;put('readings/'+uid(),o);return saved(o,k)}case'issue':return issue(null,id);
 case'delr':return sure(t,()=>{put('readings/'+k,null,'del');if(cur.edit===k)open(id)});case'delspot':return sure(t,()=>{put('places/'+id,{gone:true},'merge');D.close()});
 case'delp':return sure(t,()=>{const a=S.photos[k]?.asset;put('photos/'+k,null,'del');assets?.delete(a).catch(()=>{})});case'deli':return sure(t,()=>{put('issues/'+k,null,'del');D.close()})}});
function spot(x,y){cur={kind:'spot'};sheet('New spot','',`<form id="nf"><label>Name<input name="name" maxlength="60" required placeholder="Information desk"></label><button class="go">Add spot</button></form>`);$('nf').onsubmit=e=>{e.preventDefault();const n=val(e.target).name;if(!n)return;const id='c'+uid();put('places/'+id,{custom:true,x,y,name:n,at:Date.now(),by:LS.get('me',{}).by||''});open(id,'room')};$('nf').elements.name.focus()}
function issue(id,place){const i=id?S.issues[id]:LS.get('di',{place});if(!i)return;const pl=place||i.place||'';cur={kind:'issue',id:pl};
 sheet(id?'Problem':'Report a problem',id?'Reported '+when(i.at)+(i.by?' by '+i.by:''):'',`<form id="isf"><label>What is wrong?<input name="title" maxlength="120" value="${esc(i.title)}" placeholder="Laptop won't stay on Wi-Fi"></label><label>Where<select name="place"><option value="">Choose a place</option>${P.map(p=>`<option value="${esc(p.id)}" ${p.id===pl?'selected':''}>${esc(p.label?p.label+', '+p.name:title(p))}</option>`).join('')}</select></label><label>Who is on it<input name="who" maxlength="60" value="${esc(i.who)}"></label>${id?fs('Status',chips('st',Object.entries(IS),i.st)):''}${fs('Urgent?',chips('urg',YN,i.urg===true||i.urg==='yes'?'yes':i.urg===false||i.urg==='no'?'no':''))}<label>Details<textarea name="note" maxlength="1500">${esc(i.note)}</textarea></label><p class="err" id="e2" role="alert"></p><button class="go">${id?'Save changes':'Report problem'}</button></form>${id?`<button data-a="deli" data-id="${esc(id)}">Delete problem</button>`:''}`);
 const f=$('isf');mark(f);if(!id)f.oninput=f.onchange=()=>LS.set('di',val(f));f.onsubmit=e=>{e.preventDefault();const v=val(f);if(!v.title)return $('e2').textContent='Say what is wrong.';if(!v.place)return $('e2').textContent='Choose where it is.';const st=id?(v.st||i.st):'open',o={title:v.title,place:v.place,who:v.who||'',note:v.note||'',urg:v.urg==='yes',st};
  if(id){if(st==='fixed'&&i.st!=='fixed')o.done=Date.now();put('issues/'+id,o,'merge')}else{put('issues/'+uid(),{...o,at:Date.now(),by:LS.get('me',{}).by||''});LS.del('di')}toast(id?'Problem updated':'Problem reported');D.close()}}
$('newis').onclick=()=>issue(null);
let tt;function toast(m){const t=$('msg');clearTimeout(tt);t.hidden=false;t.textContent=m;tt=setTimeout(status,2200)}

/* delegates */
function mine(){const t=day(Date.now()),m=LS.get('mine',null);return m&&m.day===t?m:{day:t,id:t+'-'+uid(),e:[]}}
$('hl').innerHTML=LANGS.map(l=>`<label><input type="radio" name="hg" value="${l}"><span>${l}</span></label>`).join('');$('hk').innerHTML=STUCK.map(l=>`<label><input type="radio" name="hs" value="${l}"><span>${l}</span></label>`).join('');
$('hf').onchange=()=>{$('holab').hidden=new FormData($('hf')).get('hg')!=='Other'};
$('hf').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);let l=f.get('hg');const k=f.get('hs'),r=f.get('hr');if(l==='Other'){l=$('hother').value.trim();if(l)l=l[0].toUpperCase()+l.slice(1)}
 if(!l||!k||r==null)return $('he').textContent=!l?'Choose a language.':!k?'Choose where they got stuck, or No trouble.':'Choose a result.';$('he').textContent='';const m=mine();m.e.push([Date.now(),l,k,+r]);LS.set('mine',m);put('tally/'+m.id,{day:m.day,e:m.e});e.target.reset();e.target.querySelectorAll('[data-on]').forEach(i=>delete i.dataset.on);$('holab').hidden=true;toast('Logged: '+l+', '+(+r?'connected':'not yet'))};
$('hu').onclick=()=>{const m=mine();if(!m.e.length)return;m.e.pop();LS.set('mine',m);put('tally/'+m.id,{day:m.day,e:m.e});toast('Last entry removed')};
$('sq').innerHTML=SQ.map(([k,t])=>`<label>${t}<select id="s_${k}"><option value="">Not checked</option><option value="yes">Yes</option><option value="no">No</option></select></label>`).join('');
const SF=['net','langs',...SQ.map(q=>q[0]),'again','note'];{const d=LS.get('ds',{});SF.forEach(k=>{if(d[k])$('s_'+k).value=d[k]})}
const sval=()=>Object.fromEntries(SF.map(k=>[k,$('s_'+k).value.trim()]));$('sf').oninput=$('sf').onchange=()=>LS.set('ds',sval());
$('sf').onsubmit=e=>{e.preventDefault();const v=sval();if(!SF.some(k=>v[k]))return $('se').textContent='Fill in at least one answer.';$('se').textContent='';const m=LS.get('me',{});put('splash/'+uid(),{...v,at:Date.now(),by:m.by||'',ev:m.ev||''});LS.del('ds');SF.forEach(k=>$('s_'+k).value='');toast('Sign-in page check saved')};
{const m=LS.get('me',{});LS.set('me',{...m,by:NET.user.name});$('m_ev').value=m.ev||'';$('m_ph').value=m.ph||'';$('mf').oninput=()=>LS.set('me',{by:NET.user.name,ev:$('m_ev').value.trim(),ph:$('m_ph').value.trim()});$('mf').onsubmit=e=>e.preventDefault()}

/* report */
function text(){const L=['Convention Wi-Fi report, '+when(Date.now()),''];const T=P.filter(p=>p.n);L.push(`${T.filter(p=>rd[p.id]).length} of ${T.length} points tested, ${Object.keys(S.readings).length} readings.`,'','NEEDS ATTENTION');const A=attention();A.forEach(a=>L.push(`- ${a[5]}: ${a[2]} (${a[3]})`));if(!A.length)L.push('- Nothing');
 L.push('','LATEST READINGS');P.filter(p=>rd[p.id]).forEach(p=>{const r=rd[p.id][0];const sg=sigAt(p);L.push(`- ${title(p)}: ${RATE[now(p)]||'Recorded'}. ${say(r)}${sg&&sg!==r?` · signal ${sg.dbm} dBm by Android, ${when(sg.at)}`:''}${r.note?'. '+r.note:''} (${when(r.at)}${r.by?', '+r.by:''})`)});
 const R=P.filter(p=>p.label);if(R.length){L.push('','ROOMS');R.forEach(p=>L.push(`- ${p.name}: ${p.label}${p.who?', '+p.who:''}${NEEDS.filter(([k])=>p.needs[k]).map(([k,t])=>`; ${t} ${NS[p.needs[k]].toLowerCase()}`).join('')}${p.note?'. '+p.note:''}`))}
 const s=latest();if(s){L.push('','SIGN-IN PAGE ('+when(s.at)+')');if(s.net)L.push('- Network: '+s.net);if(s.langs)L.push('- Languages: '+s.langs);SQ.forEach(([k,t])=>s[k]&&L.push('- '+t+' '+s[k]));if(s.again)L.push('- Signs in again after: '+s.again);if(s.note)L.push('- '+s.note)}
 const H=tallies();if(H.length){L.push('','DELEGATES HELPED: '+H.length+', '+H.filter(x=>x.ok).length+' connected');count(H,'k').forEach(([a,b])=>L.push(`- ${a}: ${b}`));L.push('Languages: '+count(H,'lang').map(([a,b])=>a+' '+b).join(', '))}return L.join('\n')}
$('copy').onclick=async()=>{const t=text();if(RAD?.copy){RAD.copy(t);return toast('Report copied')}try{await navigator.clipboard.writeText(t);toast('Report copied')}catch{$('rt').hidden=false;$('rt').value=t;$('rt').focus();$('rt').select();toast('Select the text below and copy it')}};
const cell=v=>typeof v==='number'?v:'"'+String(v??'').replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';
function csv(){const H=['Time','Point','Place','Department','Rating','Connected','Signal','dBm','Lowest dBm','Band','Channel','Interference','Channel busy %','Others on channel','Strongest other dBm','Access points heard','Devices on access point','Access point','Down Mbps','Up Mbps','Delay ms','Delay change ms','Stalled %','Stability','Automatic','Message','Video','Crowd','Network','Tester','Event','Phone','Notes'];return'\ufeff'+[H.map(cell).join(','),...Object.values(S.readings).sort((a,b)=>a.at-b.at).map(r=>{const p=byId[r.place]||{};return[day(r.at)+' '+new Date(r.at).toTimeString().slice(0,5),p.n??'',p.name||S.places[r.place]?.name||r.place,p.label,RATE[rate(r)],r.conn,r.sig,r.dbm,r.low,r.mhz?band(r.mhz):'',r.mhz?chan(r.mhz):'',r.air?AIR[r.air].replace(' interference',''):'',r.busy,r.over,r.top,r.near,r.users,r.ap,r.down,r.up,r.ping,r.jit,r.lost,STAB[r.stab]||'',r.auto?'yes':'no',r.text,r.video,r.crowd,r.net||r.ssid,r.by,r.ev,r.phone||r.dev,r.note].map(cell).join(',')})].join('\r\n')}
$('csv').onclick=async()=>{try{await dl.save({filename:'wifi-readings-'+day(Date.now())+'.csv',data:csv()})}catch(e){toast('The download did not start. Use Copy report instead.')}};
$('sync').onclick=()=>{LS.set('box',box().map(o=>({...o,bad:0})));status();flush();NET.pull();NET.sendPhotos();toast(!NET.online?'Still offline':box().length?'Sending now':'Everything is saved')};

/* account and administrators */
const AE={denied:'You do not have permission to do that.',limit:'All 20 places are taken. Turn someone off first.',taken:'That name is already in use.',self:'You cannot change your own access.',invalid:'Use a name between 2 and 40 letters.',signin:'Please sign in again.'},ROLES={admin:'Admin',crew:'Crew',helper:'Helper'};
function account(){cur={kind:'me'};const n=box().length+NET.photos;sheet(NET.user.name,ROLES[role],(role==='admin'?`<button data-a="people">People and PINs</button><label>${DATA.img?'Replace':'Add'} the floor plan<input type="file" id="vf" accept=".json,application/json"></label><p class="err" id="ve" role="alert"></p><button data-a="backup">Download a backup</button>`:'')+(box().some(o=>o.bad)?`<button id="disc">Discard ${box().filter(o=>o.bad).length} refused entries</button>`:'')+`<p class="mut">Signing out removes everything stored on this phone.${n?' <b>'+n+' unsent entries will be lost.</b>':''}</p><button id="so">Sign out</button>`);
 if($('disc'))$('disc').onclick=e=>sure2(e.target,'Tap again to discard',()=>{LS.set('box',box().filter(o=>!o.bad));rebuild();D.close()});
 $('so').onclick=e=>n?sure2(e.target,'Tap again to lose '+n+' entries',NET.signOut):NET.signOut();
 if($('vf'))$('vf').onchange=async e=>{const f=e.target.files[0];if(!f)return;$('ve').textContent='Uploading';const x=await NET.setVenue(f);if(x)$('ve').textContent=x}}
const sure2=(b,t,fn)=>{if(b.dataset.s)return fn();const o=b.textContent;b.dataset.s=1;b.textContent=t;setTimeout(()=>{if(b.isConnected){delete b.dataset.s;b.textContent=o}},4000)};
$('me').onclick=account;$('me').textContent=NET.user.name;
async function people(d,x={}){cur={kind:'people'};let R;try{R=await NET.rpc('wt_people',{p_do:d,...x})}catch{R={err:'net'}}if(!D.open)return;
 if(R.err){const m=AE[R.err]||'No connection. Try again when you are online.';if(d==='list'){sheet('People and PINs','',`<p class="err">${m}</p>`)}else $('pe').textContent=m;return}
 const on=R.people.filter(p=>p.active).length;
 sheet('People and PINs',on+' of 20 active',(R.pin?`<div role="status"><p>PIN for <b>${esc(x.p_name||R.people.find(p=>p.id===x.p_id)?.name)}</b></p><p class="pin1" id="np">${esc(R.pin)}</p><p class="mut">Shown only once. Give it in person, not by group chat.</p></div>`:'')+
 `<form id="af"><h3>Add someone</h3><label>Name<input name="n" maxlength="40" autocomplete="off"></label>${fs('Access',chips('r',Object.entries(ROLES),'crew'))}<p class="err" id="pe" role="alert"></p><button class="go">Add and create PIN</button></form><div class="list">${R.people.map(p=>`<div class="rd"><div class="row"><b class="gr">${esc(p.name)}</b><span class="tag ${p.active?p.locked?'poor':'':'none'}">${p.active?p.locked?'Locked':'':'Off'}</span></div><small>${p.seen?'Last seen '+esc(when(p.seen)):'Never signed in'}</small>${p.id===NET.user.id?`<small>${ROLES[p.role]}, you</small>`:`<label>Access<select data-role="${esc(p.id)}">${Object.entries(ROLES).map(([k,t])=>`<option value="${k}" ${k===p.role?'selected':''}>${t}</option>`).join('')}</select></label><div class="row"><button data-pp="pin" data-id="${esc(p.id)}">New PIN</button><button data-pp="${p.active?'off':'on'}" data-id="${esc(p.id)}">${p.active?'Turn off':'Turn on'}</button></div>`}</div>`).join('')}</div>`);
 mark($('af'));$('af').onsubmit=e=>{e.preventDefault();const v=val(e.target);if(!v.n)return $('pe').textContent=AE.invalid;people('add',{p_name:v.n,p_role:v.r||'crew'})};
 $('body').querySelectorAll('select[data-role]').forEach(s=>s.onchange=()=>people('role',{p_id:s.dataset.role,p_role:s.value}));
 $('body').querySelectorAll('[data-pp]').forEach(b=>b.onclick=()=>b.dataset.pp==='on'?people('on',{p_id:b.dataset.id}):sure2(b,'Tap again',()=>people(b.dataset.pp,{p_id:b.dataset.id})))}
$('body').addEventListener('click',async e=>{const a=e.target.closest('[data-a]')?.dataset.a,g=e.target.closest('[data-big]');if(a==='people')people('list');if(a==='backup')dl?.save({filename:'wifi-tracker-backup-'+day(Date.now())+'.json',data:JSON.stringify({made:new Date().toISOString(),...remote},null,1)}).catch(()=>{});if(g){const u=await NET.photo(g.dataset.big);if(u){cur={kind:'photo',id:cur?.id};sheet('Photo','',`<img alt="Photo" style="width:100%" src="${u}"><button data-a="back">Back to this place</button>`)}}});
$('app').dataset.role=role;$('practice').hidden=!window.WT_CONFIG?.practice;if(DATA.img)$('plan').src=DATA.img;else if(role!=='helper'){$('tip').hidden=false;$('tip').textContent=role==='admin'?'Add the floor plan from your account button':'An admin needs to add the floor plan'}
NET.onstatus=()=>{status();if(NET.online)flush()};

/* start */
let booted=false;
async function boot(){const C=claude;if(!C?.use){booted=true;return draw()}
 const slow=setTimeout(()=>{stale=true;status()},10000);
 C.use('user').then(async u=>{if(!u)return;const c=await u.can('data.write');if(c===false){ro=true;draw()}}).catch(()=>{});
 C.use('assets').then(a=>{assets=a;draw()}).catch(()=>{});C.use('downloads').then(d=>{dl=d;$('csv').hidden=!d}).catch(()=>{});
 try{db=await C.use('db')}catch{}booted=true;if(!db){clearTimeout(slow);return draw()}
 const got=new Set();for(const c of COLS)db.collection(c).onSnapshot(s=>{const m={};s.docs.forEach(d=>m[d.id]=d.data());remote[c]=m;if(!s.metadata?.fromCache){got.add(c);loaded=got.size;if(loaded===COLS.length){clearTimeout(slow);stale=false}}rebuild();draw()},e=>{clearTimeout(slow);dead=true;draw()});
 draw();flush()}
addEventListener('online',flush);document.addEventListener('visibilitychange',()=>{if(!document.hidden)flush()});
new ResizeObserver(()=>{if(tab==='map')w?lay():home()}).observe(V);
const start=d=>{if(d?.box&&!box().length)LS.set('box',d.box);rebuild();go('home');if(d?.open&&byId[d.open])open(d.open,d.part);boot()};
start();
};
