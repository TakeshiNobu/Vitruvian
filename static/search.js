// One search box in the top bar, on every page. It looks through every codex entry and opens the one you pick.
// The list of names is fetched the first time the box is used and kept until the game data changes.
let findList=null, findRows=[], findAt=0, findTimer=0;
const FINDORDER=['Warframes','Weapons','Companions','Mods','Arcanes','Relics','Factions','Objects'];
const findPlain=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'\u2019.]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function findReset(){findList=null}
function findLoad(){
  return findList=findList||getJSON('/api/codex?cat=all').then(all=>all.map(x=>({x,name:findPlain(x.name),all:findPlain([x.name,x.sub,x.group,x.in].filter(Boolean).join(' ')),cat:FINDORDER.indexOf(x.in)})))
    .catch(e=>{findList=null;throw e});
}
// best first: the exact name, then names that start with it, then a word that does, then anywhere, then its type
function findRank(list,typed){
  const q=findPlain(typed), words=q.split(' ');if(q.length<2)return [];
  const score=r=>r.name===q?0:r.name.startsWith(q)?1:(' '+r.name).includes(' '+q)?2:r.name.includes(q)?3:words.every(w=>r.name.includes(w))?4:words.every(w=>(' '+r.all).includes(' '+w))?5:9;
  return list.map(r=>[score(r),r]).filter(r=>r[0]<9).sort(([a,x],[b,y])=>a-b||x.cat-y.cat||x.name.length-y.name.length||(x.name<y.name?-1:1)).map(r=>r[1].x);
}
function findClose(){clearTimeout(findTimer);$('findlist').hidden=true;$('find').setAttribute('aria-expanded',false);$('find').removeAttribute('aria-activedescendant')}
function findMark(i){
  findAt=i;[...$('findlist').querySelectorAll('.findrow')].forEach((b,n)=>{b.classList.toggle('on',n===i);b.setAttribute('aria-selected',n===i);if(n===i)b.scrollIntoView({block:'nearest'})});
  if(findRows.length)$('find').setAttribute('aria-activedescendant','find'+i);else $('find').removeAttribute('aria-activedescendant');
}
function findOpen(x){
  $('find').value='';findClose();$('find').blur();hidePop();hidePols();closeNotices();
  keepList();openCodex({view:'page',file:x.file,name:x.name});
}
async function findDraw(){
  const typed=$('find').value, box=$('findlist');if(findPlain(typed).length<2){findRows=[];findClose();return}
  let list;try{list=await findLoad()}catch(e){list=null}
  if($('find').value!==typed||document.activeElement!==$('find'))return; // typed on, or left, while it loaded
  const all=list?findRank(list,typed):[];findRows=all.slice(0,24);
  box.replaceChildren(...findRows.map((x,i)=>{const b=btn('',()=>findOpen(x),'findrow'), t=el('span',null,'findname');b.id='find'+i;b.tabIndex=-1;b.setAttribute('role','option');
    b.onmousemove=()=>{if(findAt!==i)findMark(i)};
    const art=el('span',null,'findart');art.append(cxPic(x,''));t.append(el('b',x.name),el('small',x.sub));b.append(art,t,el('span',x.in,'findcat'));return b}),
    ...(!list?[el('p','The codex could not be read. Open Settings and click "Update game data".','findnote')]:!all.length?[el('p','Nothing in the codex matches "'+typed.trim()+'".','findnote')]:
      all.length>findRows.length?[el('p',(all.length-findRows.length)+' more. Keep typing to narrow it down.','findnote')]:[]));
  box.hidden=false;box.scrollTop=0;$('find').setAttribute('aria-expanded',true);findMark(0);
}
$('find').onfocus=()=>{findLoad().catch(()=>{});findDraw()};
$('find').oninput=()=>{clearTimeout(findTimer);findTimer=setTimeout(findDraw,70)};
$('find').onblur=findClose;
$('findlist').onmousedown=e=>e.preventDefault(); // keeps the box in use while a result is clicked
$('find').onkeydown=async e=>{
  if((e.key==='ArrowDown'||e.key==='ArrowUp')&&findRows.length){e.preventDefault();findMark((findAt+(e.key==='ArrowDown'?1:-1)+findRows.length)%findRows.length)}
  else if(e.key==='Enter'){e.preventDefault();clearTimeout(findTimer);await findDraw();if(findRows[findAt])findOpen(findRows[findAt])} // Enter can beat the short typing delay
  else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(e.target.value){e.target.value='';findClose()}else e.target.blur()}
};
addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='k')return;
  e.preventDefault();if(!document.querySelector('dialog[open]')){$('find').focus();$('find').select()}
});
