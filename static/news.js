// News page and pop-ups. Headlines arrive with the live feed; patch notes come from warframe.com.
let news=[], notes=null, notePick=null, notesBusy=false;
const stored=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch{return null}};
const newsAlerts=()=>stored('newsalerts')!=='off';
const day=iso=>new Date(/T/.test(iso)?iso:iso+'T12:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
const PATCH=/hot-?fix|\bupdate\b|patch notes/i;
const outLink=(url,text,cls)=>{const a=el('a',text,cls);a.href=url;a.target='_blank';a.rel='noreferrer noopener';return a};
const https=u=>typeof u==='string'&&u.startsWith('https://')?u:null;
const picture=u=>/^https?:\/\/([\w-]+\.)*warframe\.com\//.test(u||'')?u.replace(/^http:/,'https:'):null; // pictures load from warframe.com only

function openNews(){fetchLive();renderNews();loadNotes()}
$('newsalerts').checked=newsAlerts();
$('newsalerts').onchange=e=>{stored('newsalerts',e.target.checked?'on':'off');if(e.target.checked)fetchLive()};
$('newsrefresh').onclick=()=>{fetchLive(true);loadNotes(true)};

let loading=null;
const loadNotes=force=>loading||=fetchNotes(force).finally(()=>loading=null);
async function fetchNotes(force){
  notesBusy=true;renderNews();
  try{const r=await fetch('/api/notes?de='+(deFeed()?1:0)+(force?'&force=1':''));notes=await r.json();if(!r.ok)throw Error(notes.error)}
  catch(e){notes={notes:null,error:e.message}}
  notesBusy=false;renderNews();
  const first=list(notes.notes)[0];
  if(first&&!list(notes.notes).some(n=>n.id===notePick))openNote(first.id);
}
async function openNote(id){
  notePick=id;renderNews();
  const box=$('note');box.replaceChildren(none('Loading...'));
  try{
    const r=await fetch('/api/notes?id='+encodeURIComponent(id)),n=await r.json();
    if(notePick!==id)return; // another one was picked meanwhile
    if(!r.ok)throw Error(n.error);
    const body=el('div',null,'notebody');let ul=null;
    for(const [kind,text,depth] of list(n.blocks)){
      if(kind==='li'){if(!ul){ul=el('ul');body.append(ul)}const li=el('li',text);li.style.setProperty('--depth',depth-1);ul.append(li)}
      else{ul=null;body.append(el(kind==='h'?'h3':'p',text))}
    }
    const head=el('header');head.append(el('h2',n.title),el('span',n.date?day(n.date):'','dim'));
    if(https(n.link))head.append(outLink(n.link,'Open on warframe.com'));
    if(!body.firstChild)body.append(none('This post has no text to show. Open it on warframe.com to read it.'));
    box.replaceChildren(head,body);box.scrollTop=0;
  }catch(e){if(notePick===id)box.replaceChildren(none('Could not open these notes. '+e.message))}
}
function renderNews(){
  if($('news').hidden)return;
  const all=list(notes?.notes), nav=$('notelist');
  nav.replaceChildren(el('h3','Patch notes'),...all.map(n=>{const b=btn('',()=>openNote(n.id),'noterow'+(n.id===notePick?' on':''));
    if(n.id===notePick)b.setAttribute('aria-current','true');
    b.append(el('b',n.title));if(n.date)b.append(el('small',day(n.date)));return b}));
  if(!all.length){
    const why=notesBusy||!notes?'Loading patch notes...':!deFeed()?'Patch notes come from Digital Extremes. Turn their feed on in Settings, under Live info, to load them.':'Could not load the patch notes. '+(notes.error||'');
    nav.append(none(why));
    const p=none('You can read them on the official site: ');p.append(outLink('https://www.warframe.com/en/patch-notes/pc','Patch notes'));
    $('note').replaceChildren(p);
  }
  $('newsstamp').textContent=notesBusy?'Checking...':notes?.fetched?'Patch notes checked '+new Date(notes.fetched*1000).toLocaleString()+(notes.error?' (could not refresh)':''):'';
  $('headlines').replaceChildren(...(news.length?news.map(n=>{
    const url=https(n.link), card=url?outLink(url,null,'headline'):el('div',null,'headline'), img=picture(n.imageLink);
    if(img){const i=el('img');i.alt='';i.loading='lazy';i.referrerPolicy='no-referrer';i.onerror=()=>i.remove();i.src=img;card.append(i)}
    const t=el('div');t.append(el('b',n.message),el('small',day(n.date)));card.append(t);if(n.priority)card.classList.add('prio');return card})
    :[none(live?.data?'No headlines right now':live?.error?'Could not get headlines. '+live.error:'Loading headlines...')]));
}

// Called each time live info arrives.
function newsArrived(state){
  if(!state?.data||state.error)return;
  news=list(state.data.news).filter(n=>n&&n.message&&n.date&&!isNaN(Date.parse(n.date))&&(!n.endDate||Date.parse(n.endDate)>Date.now())).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  renderNews();
  let seen=null;try{seen=JSON.parse(stored('newsseen'))}catch{}
  // Known by title, because the backup source uses other ids and links. Old posts never pop up.
  const key=n=>n.message.trim().toLowerCase(), known=new Set(Array.isArray(seen)?seen:[]);
  const fresh=news.filter(n=>!known.has(key(n))&&(n.priority||PATCH.test(n.message))&&Date.now()-Date.parse(n.date)<2*864e5);
  if(news.length)stored('newsseen',JSON.stringify([...new Set([...news.map(key),...known])].slice(0,200)));
  const build=state.data.build, was=stored('gamebuild');
  if(build)stored('gamebuild',build);
  if(!newsAlerts()||!Array.isArray(seen))return; // the first run only takes note of what is already there
  for(const n of fresh.slice(0,3).reverse())toast(PATCH.test(n.message)?'Warframe update':'Priority news',n.message,()=>readNews(n));
  if(build&&was&&build!==was&&!fresh.some(n=>PATCH.test(n.message)))toast('New game build','Warframe is now on build '+build+'. Patch notes may follow.',()=>openPage('news'));
  if(fresh.length&&!$('news').hidden)loadNotes(true);
}
// A headline that points at patch notes opens them here; the list may not have them yet, so it is asked for first.
async function readNews(n){
  const id=/\/patch-notes\/pc\/([\d-]+)/.exec(n.link||'')?.[1];
  openPage('news');if(!id)return;
  await loadNotes(true);if(list(notes?.notes).some(x=>x.id===id)&&notePick!==id)openNote(id);
}
function toast(kind,text,go){
  const t=el('div',null,'toast'), b=btn('',()=>{t.remove();document.querySelectorAll('dialog[open]').forEach(d=>d.close());go()},'toastgo'), x=btn('✕',()=>t.remove(),'toastx');
  x.setAttribute('aria-label','Dismiss');b.append(el('small',kind),el('b',text));t.append(b,x);
  $('toasts').append(t);while($('toasts').children.length>4)$('toasts').firstChild.remove();
  return t;
}
