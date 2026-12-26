// The Settings window: one tab per subject, with Vitruvian's own patch notes in one of them.
const SETTABS=[...document.querySelectorAll('#settings section')];
let setTab='set-updates';
function openSettings(tab){
  showSet(tab||setTab);renderVersion();
  if(!$('settings').open)$('settings').showModal();
}
function showSet(id,focus){
  setTab=id;
  for(const s of SETTABS){
    const on=s.id===id,t=$('tab-'+s.id);s.hidden=!on;
    t.classList.toggle('on',on);t.setAttribute('aria-selected',on);t.tabIndex=on?0:-1;if(on&&focus)t.focus();
  }
  document.querySelector('.setbody').scrollTop=0;
  if(id==='set-notes')openVersions();
}
$('settabs').replaceChildren(...SETTABS.map(s=>{
  const t=btn(s.dataset.tab,()=>showSet(s.id));t.id='tab-'+s.id;t.setAttribute('role','tab');t.setAttribute('aria-controls',s.id);
  s.setAttribute('role','tabpanel');s.setAttribute('aria-labelledby',t.id);return t}));
$('settabs').onkeydown=e=>{
  const step={ArrowRight:1,ArrowLeft:-1}[e.key];if(!step)return;
  e.preventDefault();showSet(SETTABS[(SETTABS.findIndex(s=>s.id===setTab)+step+SETTABS.length)%SETTABS.length].id,true);
};
$('setx').onclick=()=>$('settings').close();
$('settings').onclick=e=>{if(e.target===$('settings'))$('settings').close()}; // click outside

async function renderVersion(){
  const j=await(await fetch('/api/about')).json();
  $('appver').replaceChildren('Version '+j.app,el('small','Beta','beta'));$('ver').textContent=j.data?'Version '+j.data:'Not downloaded yet';
  $('checked').textContent=j.checked?'Last checked '+new Date(j.checked*1000).toLocaleString():'';
}
$('update').addEventListener('click',()=>setTimeout(renderVersion,4000));

// ---------- Vitruvian's own patch notes ----------
// They ship inside the app. An update on offer adds its own, read from the GitHub release the update check already asks for.
let versions=null, verPick=null;
$('appwhat').onclick=()=>{verPick=appNext;showSet('set-notes')};
async function openVersions(){
  try{if(!versions){const r=await fetch('/api/patchnotes');if(!r.ok)throw Error('the app gave no answer');versions=await r.json()}}
  catch(e){$('vernote').replaceChildren(none('Could not open the patch notes: '+e.message));return}
  const all=appNext?[{version:appNext,text:appNotes||'This version has no patch notes.',offer:true},...versions]:versions;
  if(!all.some(n=>n.version===verPick))verPick=versions[0]?.version;
  $('verlist').replaceChildren(...all.map(n=>{
    const on=n.version===verPick, b=btn('',()=>{verPick=n.version;openVersions()},'noterow'+(on?' on':''));
    if(on)b.setAttribute('aria-current','true');
    b.append(el('b',n.version),el('small',verState(n)));return b}));
  const n=all.find(n=>n.version===verPick);if(!n)return;
  const head=el('header');head.append(el('h2','Version '+n.version),el('span',verState(n),'dim'));
  $('vernote').replaceChildren(head,notesBody(n.text));$('vernote').scrollTop=0;
}
const verState=n=>n.offer?'Not installed yet':[n.date&&day(n.date),n===versions[0]&&'installed'].filter(Boolean).join(', ');
// the little Markdown our notes use: "- " lists, **bold**, and a line that is only bold as a heading
function notesBody(text){
  const body=el('div',null,'notebody');let ul=null;
  const rich=(e,s)=>{s.split(/\*\*(.+?)\*\*/).forEach((t,i)=>{if(t)e.append(i%2?el('b',t):t)});return e};
  for(const line of text.split(/\r?\n/)){
    const s=line.trim();if(!s)continue;
    const li=/^[-*] +(.*)/.exec(s), h=/^\*\*([^*]+)\*\*$|^#+ +(.*)/.exec(s);
    if(li){if(!ul){ul=el('ul');body.append(ul)}ul.append(rich(el('li'),li[1]))}
    else{ul=null;body.append(h?el('h3',h[1]||h[2]):rich(el('p'),s))}
  }
  return body;
}
