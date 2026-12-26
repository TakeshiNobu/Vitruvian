// The frame around every page: top tabs, notices, app updates, interface size and the Arsenal rings.

// ---------- tabs ----------
// add a page by giving it a row in PAGES (pages.js) and an id in SCREENS (app.js)
const currentPage=()=>{const s=SCREENS.find(s=>!$(s).hidden);return s==='upgrade'||s==='incarnon'?'arsenal':s};
const HOUSE='M8 32 32 10 56 32M15 27v27h34V27M27 54V38h10v16';
function paintNav(){
  const cur=currentPage();
  $('navtabs').replaceChildren(...PAGES.map(([id,name,d])=>{
    const b=btn('',()=>go(id),id===cur?'on':''), i=el('span',null,'ni');
    i.innerHTML='<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(id==='arsenal'?HOUSE:d)+'"/></svg>';
    b.append(i,el('span',id==='arsenal'?'Home':name,'nt'));if(id===cur)b.setAttribute('aria-current','page');
    b.title=id==='arsenal'?'Home: the Arsenal':name;
    if(id==='codex'&&cxNew){b.append(el('i',null,'dot'));b.title=cxNew+' entries with new information'}
    return b}));
}

// ---------- a click outside a window closes it ----------
// The press and the release must both land outside, so selecting text and letting go past the edge is not a click outside.
// A window with something half done stays, and says how to leave it: typing or a riven's polarity, or a slot picked but not applied.
const typedIn=new Set();
const outsideOf=e=>{const d=e.target;if(d?.tagName!=='DIALOG'||!d.open)return null;const r=d.getBoundingClientRect();
  return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom?d:null};
let pressedOut=null;
addEventListener('pointerdown',e=>{pressedOut=e.button?null:outsideOf(e)},true);
addEventListener('click',e=>{
  const d=pressedOut;pressedOut=null;if(!d||outsideOf(e)!==d)return;
  if(!typedIn.has(d)&&!d.querySelector('.polslot.sel')){d.close();return}
  const note=d===$('ask')?$('askhint'):$('actnote');note.textContent='Not finished yet. Use the buttons below, or press Esc to drop it.';
});
for(const d of [$('act'),$('ask')]){
  d.addEventListener('input',e=>{if(e.target.type!=='search')typedIn.add(d)});
  d.addEventListener('click',e=>{if(e.target.closest?.('.rivpols button'))typedIn.add(d)},true);
  d.addEventListener('close',()=>typedIn.delete(d));
}

// ---------- small question window ----------
// resolves to the typed text (or the chosen button's value), or null when closed without choosing
function ask({title,text='',label,value='',ok='OK',hint,buttons}){
  const d=$('ask'), input=$('askinput'), typed=label!==undefined;
  $('asktitle').textContent=title;$('asktext').textContent=text;$('asktext').hidden=!text;
  input.hidden=!typed;input.value=value;if(typed)input.setAttribute('aria-label',label);
  return new Promise(done=>{
    let answer=null;
    const close=v=>{answer=v;d.close()};
    const yes=el('button',typed?ok:'','primary');yes.type='submit';
    const cancel=btn('Cancel',()=>close(null));cancel.type='button';
    $('askbtns').replaceChildren(...(typed?[cancel,yes]:buttons.map(([name,v],i)=>{const b=btn(name,()=>close(v),i?'':'primary');b.type='button';return b})));
    const look=()=>{const v=input.value.trim();yes.disabled=!v;$('askhint').textContent=v&&hint?hint(v):''};
    input.oninput=look;look();
    d.querySelector('form').onsubmit=e=>{e.preventDefault();const v=input.value.trim();if(typed&&v)close(v)};
    d.onclose=()=>done(answer);
    d.showModal();if(typed)input.select();
  });
}

// ---------- notices, top right ----------
const NOTICES=new Map();
function notify(id,notice){notice?NOTICES.set(id,notice):NOTICES.delete(id);paintNotices()} // {title,text,action,fn}
function closeNotices(){$('notices').hidden=true;$('bell').setAttribute('aria-expanded','false')}
function paintNotices(){
  const all=[...NOTICES], bell=$('bell');bell.hidden=!all.length;if(!all.length)closeNotices();
  bell.replaceChildren(el('i',null,'dot'),all.length===1?all[0][1].title:all.length+' updates');
  $('notices').replaceChildren(...all.map(([id,n])=>{const r=el('div',null,'notice');
    r.append(el('b',n.title),el('p',n.text,'dim'));
    const row=el('div',null,'nbtns');if(n.action){const b=btn(n.action,()=>{closeNotices();n.fn()},'primary');b.disabled=!!n.busy;row.append(b)}
    if(!n.busy)row.append(btn('Dismiss',()=>notify(id,null)));r.append(row);return r}));
}
$('bell').onclick=()=>{const p=$('notices');p.hidden=!p.hidden;$('bell').setAttribute('aria-expanded',!p.hidden)};
addEventListener('pointerdown',e=>{if(!$('notices').hidden&&!e.target.closest('#navright'))closeNotices()});

// ---------- the Windows side ----------
// window.ipc only exists inside the app; in a test browser these do nothing
const tell=m=>window.ipc?.postMessage(m);

// ---------- app updates ----------
let appNext=null, appNotes='', appReady=null; // version on offer and its patch notes; version installed and waiting for a restart
function paintApp(msg,busy){
  $('appmsg').textContent=msg;$('appupdate').disabled=!!busy;
  $('appwhat').hidden=!appNext;$('appwhat').textContent="What's new in "+appNext;
  $('appupdate').textContent=appReady?'Restart now':appNext?'Install '+appNext:'Check for app update';
}
let appAsked=0;
// live: found while the app was already open, so it also pops up; asking again about the same version stays quiet
async function checkApp(live){
  appAsked=Date.now();const {latest:v,notes:text}=await post('/api/appcheck',{});
  if(live&&(!v||v===appNext||appReady||$('appupdate').disabled))return;
  appNext=v;appNotes=text||'';
  if(live)toast('Vitruvian update','Version '+v+' is out',()=>{$('notices').hidden=false;$('bell').setAttribute('aria-expanded',true)}).classList.add('ours');
  if(appNext)notify('app',{title:'Version '+appNext+' is out',text:'A newer Vitruvian is ready to install. Your builds are not touched.',action:'Install',fn:installApp});
  paintApp(appNext?'Version '+appNext+' is available.':'You have the newest version.')}
async function installApp(){
  const v=appNext;if(!v)return;
  paintApp('Downloading '+v+'...',true);notify('app',{title:'Installing '+v,text:'Downloading and checking the new version...',busy:true});
  try{appReady=(await post('/api/appupdate',{})).installed;appNext=null}
  catch(e){paintApp(e.message);notify('app',{title:'Update did not install',text:e.message,action:'Try again',fn:installApp});return}
  paintApp('Version '+appReady+' is installed. Restart to use it.');
  notify('app',{title:'Restart to finish',text:'Version '+appReady+' is installed and starts with the next launch.',action:'Restart',fn:offerRestart});
  offerRestart();
}
async function offerRestart(){
  if(document.querySelector('dialog[open]:not(#settings)'))return; // never on top of something you are doing; the notice stays
  const unsaved=dirty();
  const pick=await ask({title:'Version '+appReady+' is installed',
    text:'Vitruvian needs to close and open again to use it.'+(unsaved?' Your current loadout has unsaved changes.':''),
    buttons:[...(unsaved?[['Save, then restart','save'],['Restart without saving','now']]:[['Restart now','now']]),['Later',null]]});
  if(!pick||(pick==='save'&&!await save()))return;
  tell('restart');
}
$('appupdate').onclick=async()=>{
  if(appReady)return offerRestart();
  if(appNext)return installApp();
  paintApp('Checking...',true);try{await checkApp()}catch(e){paintApp(e.message)}
};

// ---------- fresh data and app checks: when the app opens, then on a timer ----------
async function takeData(){
  const j=await pull;if(!j.updated&&D.version===j.version)return;
  await refresh();await badge();
  if(!$('arsenal').hidden&&!document.querySelector('dialog[open]')){const c=dirty();renderArsenal();if(!c)markClean()}
  notify('data',{title:'Game data updated',text:'Now on '+j.version+'.'+(cxNew?' '+cxNew+' codex entries have new information.':''),action:'Open codex',fn:()=>go('codex')});
}
function afterStart(){
  takeData().catch(e=>say('Could not check for new game data: '+e.message));
  checkApp().catch(()=>{}); // offline or GitHub busy: Settings shows the reason when asked
}
setInterval(()=>{if(document.hidden)return;pullData();takeData().catch(()=>{})},4*3600*1000);
// GitHub cannot call the app, so the app asks: one tiny request every 5 minutes, none while minimised.
// Without a login GitHub allows 60 an hour for the whole house; this uses 12 per open app.
const APPWAIT=5*60*1000, askApp=()=>{if(!document.hidden&&!appReady&&Date.now()-appAsked>=APPWAIT-1000)checkApp(true).catch(()=>{})};
setInterval(askApp,APPWAIT);
addEventListener('visibilitychange',askApp);

// ---------- interface size ----------
const uiSize=()=>{try{return localStorage.getItem('uisize')||'1'}catch{return '1'}};
$('uisize').value=uiSize();tell('zoom:'+uiSize());
$('uisize').onchange=e=>{try{localStorage.setItem('uisize',e.target.value)}catch{}tell('zoom:'+e.target.value)};

// ---------- the astrolabe behind the frame ----------
// each ring is its own layer, so turning it is only a transform and costs next to nothing
(()=>{
  const at=(r,deg)=>{const a=deg*Math.PI/180;return (r*Math.cos(a)).toFixed(2)+' '+(r*Math.sin(a)).toFixed(2)};
  const tick=(r1,r2,deg)=>'M'+at(r1,deg)+'L'+at(r2,deg), arc=(r,a,b)=>'M'+at(r,a)+'A'+r+' '+r+' 0 '+(b-a>180?1:0)+' 1 '+at(r,b);
  const every=(n,f)=>Array.from({length:n},(_,i)=>f(i*360/n,i)).join('');
  const gem=(r,deg,s)=>'<path transform="rotate('+deg+') translate('+r+' 0)" d="M'+-s+' 0 0 '+-s*.62+' '+s+' 0 0 '+s*.62+'Z"/>';
  const ring=(cls,body)=>'<svg class="ring '+cls+'" viewBox="-250 -250 500 500" fill="none">'+body+'</svg>';
  $('rings').innerHTML=
    ring('r-dial','<circle r="244" class="g faint"/><circle r="222" class="g faint"/><path class="g" d="'+every(120,(d,i)=>i%10?tick(i%5?238:233,244,d):'')+'"/><path class="g strong" d="'+every(12,d=>tick(224,244,d))+'"/><g class="gf">'+every(4,d=>gem(233,d+15,9))+'</g>')+
    ring('r-band','<path class="v wide" d="'+every(6,d=>arc(205,d+4,d+38))+'"/><path class="g" d="'+every(6,d=>arc(205,d+44,d+56))+'"/><g class="vf">'+every(6,d=>gem(205,d+50,5))+'</g>')+
    ring('r-inner','<path class="v" d="'+every(6,d=>arc(197,d+10,d+32))+'"/>')+
    ring('r-lattice',every(8,d=>'<circle cx="'+at(88,d).replace(' ','" cy="')+'" r="88" class="g ghost"/>')+'<circle r="176" class="g faint"/><path class="g" d="'+every(8,d=>tick(168,176,d))+'"/>')+
    '<span class="ring r-comet"></span>'+
    ring('r-moon','<g class="vf">'+gem(186,0,8)+'</g><circle cx="-186" r="4" class="g strong"/>');
  const on=()=>{try{return localStorage.getItem('rings')!=='off'}catch{return true}};
  const set=()=>$('rings').classList.toggle('still',!on());
  $('ringson').checked=on();set();
  const moves=()=>{try{return localStorage.getItem('motion')!=='off'}catch{return true}};
  const calm=()=>{document.documentElement.classList.toggle('calm',!moves());$('ringson').disabled=!moves()};
  $('motionon').checked=moves();calm();
  $('motionon').onchange=e=>{try{localStorage.setItem('motion',e.target.checked?'on':'off')}catch{}calm()};
  $('ringson').onchange=e=>{try{localStorage.setItem('rings',e.target.checked?'on':'off')}catch{}set()};
})();

// ---------- codex section art ----------
// real item pictures, from the same place as every other picture in the app
const CXART={warframes:['MesaPrime.png','ExcaliburUmbra.png','RhinoPrime.png'],weapons:['SomaPrime.png','LexPrime.png','NikanaPrime.png'],
  relics:['RelicLithD.png','RelicAxiD.png','RelicNeoA.png'],arcanes:['ArcaneProjectionAB.png','ArcaneProjectionBI.png','ArcaneProjectionAC.png'],companions:['KavatBreedSmeeta.png','CarrierPrime.png'],
  mods:['CorruptedPowerForEfficiencyMod.jpg','RifleDamageAmountMod.jpg','AbilityDurationMod.jpg'],
  factions:['BallSpawnerMoa.png','Stalker.png','BallSpawnerCorruptedHeavyGunner.png'],objects:['Kuva.png','OroFusexF.png','GenericComponent.png']};
function codexArt(id){
  const box=el('span',null,'cxscene cx-'+id);
  for(const f of CXART[id]||[])box.append(pic({imageName:f}));
  return box;
}
paintNav();
