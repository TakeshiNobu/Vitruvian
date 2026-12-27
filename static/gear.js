// Weapon configs belong to the weapon: every loadout that uses it has the same ones, and remembers which one it has selected.
// The app keeps them in builds/weapons (src/gear.rs) and puts them into each saved loadout it hands to this page. An entry
// that came from there carries `rev`, the state it was read in, and an id on each config, so nothing newer is overwritten.
let SETCATS=new Set(), SETS=new Map(), shelf={}; // shelf: weapons edited and then taken off, still to be saved
const setKey=(r,item)=>r==='mechgun'?item+' on Necramech':item; // a Necramech's gun has configs of its own
const isShared=cat=>SETCATS.has(cat);
const usableEntry=e=>Array.isArray(e?.configs)&&e.configs.length>0&&e.configs.every(okBuild);
const plainCfg=c=>JSON.stringify({...c,uid:undefined});
const core=e=>JSON.stringify([e.configs.map(plainCfg),e.configs.map((_,i)=>e.names?.[i]||''),e.forma||0,e.reactor!==false]);
const readEntry=e=>{const c=structuredClone(e);c.configs=c.configs.map(normalize).map(settleCodes);c.names=c.configs.map((_,i)=>String(c.names?.[i]||'').slice(0,30));return c};

async function loadSets(){
  const j=await(await fetch('/api/gear')).json(), was=SETS;
  SETCATS=new Set(j.cats);SETS=new Map(j.sets.map((e,i)=>[j.keys[i],e]).filter(([,e])=>usableEntry(e)).map(([k,e])=>[k,readEntry(e)]));
  if(j.problem)notify('gear',{title:'Weapon builds could not be written',text:j.problem+'. Your saved builds are as they were. Check that the builds folder can be written to.'});
  catchUp(was);
}
// the weapon's configs, as an entry for this slot; null when it has none yet
function setEntry(r,cat,item){
  if(!isShared(cat))return null;
  const k=setKey(r,item), e=shelf[k]?.entry||SETS.get(k);if(!e)return null;
  const c=structuredClone(e);for(const x of c.configs)x.cat=cat;
  if(!shelf[k])c.active=Math.max(0,c.configs.findIndex(hasBuild)); // the first one with something in it
  return c;
}
// Before a weapon leaves its slot: keep what was changed on it, so Save still saves it and equipping it again brings it back
function shelve(r){
  const e=L.items[r], b=build(r);if(!b||!isShared(b.cat)||(L.shared&&!e.rev))return;
  const k=setKey(r,b.item), set=SETS.get(k);
  if(set?core(e)!==core(set):e.configs.some(hasBuild))shelf[k]={role:r,entry:e};
}
// Entries of the open loadout that nobody changed follow their weapon's newest configs; `force` after saving, when they are the newest.
function catchUp(was,force){
  const clean=!dirty();let moved=false;
  for(const [r,e] of Object.entries(L.items)){
    const b=build(r);if(!b||!isShared(b.cat)||(!e.rev&&!force))continue;
    const k=setKey(r,b.item), set=SETS.get(k), old=was.get(k);if(!set||set.rev===e.rev)continue;
    if(core(e)===core(set)){e.rev=set.rev;set.configs.forEach((c,i)=>e.configs[i].uid=c.uid);continue} // same content: the open config stays the same object
    if(!force&&(!old||core(e)!==core(old)))continue; // changed here: saving adds these to the newer ones
    const at=force?saved.find(b=>b.name===L.name)?.items?.[r]?.active:set.configs.findIndex(c=>c.uid===b.uid);
    const next=structuredClone(set);for(const c of next.configs)c.cat=b.cat;
    next.active=set.configs[at]?at:Math.min(e.active,set.configs.length-1);L.items[r]=next;moved=true;
  }
  if(moved){if(!$('upgrade').hidden)openUpgrade(role);else B=build(role)||B}
  if(clean)cleanCopy=JSON.stringify(L);
}
// Save the open loadout, and with it its weapons for every loadout
async function saveOpen(){
  const worn=new Set(Object.keys(L.items).map(r=>setKey(r,build(r)?.item)));
  const also=Object.entries(shelf).filter(([k])=>!worn.has(k)).map(([,x])=>x);
  const j=await post('/api/save',{...L,also});L.name=j.name;shelf={};
  const was=SETS;await loadSaved();if(!L.shared)catchUp(was,true);
  return j;
}
// One weapon that is not in the open loadout. `mine`: the entry came from setEntry, so it already has what was on the shelf
async function saveSet(r,entry,mine){await post('/api/gear',{role:r,entry});if(mine)delete shelf[setKey(r,entry.configs[0].item)]}
const setRole=(k,r)=>/ on Necramech$/.test(k)?'mechgun':r==='mechgun'?'archgun':r;
// a file that leaves or enters the app says nothing about the sets on this computer
function unlinked(l){
  const c=structuredClone(l);delete c.gear;
  for(const e of Object.values(c.items||{}))if(e&&typeof e==='object'){delete e.rev;for(const x of Array.isArray(e.configs)?e.configs:[])if(x)delete x.uid}
  return c;
}
