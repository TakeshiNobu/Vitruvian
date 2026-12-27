// The game's three buttons beside the config tabs: link this config, rename configs, duplicate configs. Add code stands beside the first.

// no mods, but everything that belongs to the item and not to one build: polarities, evolutions, valence, parts
function blankConfig(b){
  const c=fresh(b.cat,b.item);c.slots=b.slots.map(s=>({kind:s.kind,id:null,rank:0,pol:s.pol}));
  for(const k of ['valence','evo','parts'])if(b[k])c[k]=structuredClone(b[k]);
  return c;
}

const CFGICON={
  share:'<circle cx="12" cy="12" r="10.4"/><path d="M10.6 13.4a2.9 2.9 0 0 0 4.1 0l2.2-2.2a2.9 2.9 0 0 0-4.1-4.1l-.9.9M13.4 10.6a2.9 2.9 0 0 0-4.1 0l-2.2 2.2a2.9 2.9 0 0 0 4.1 4.1l.9-.9"/>',
  add:'<path d="M12 2.5v12M7 9.8l5 5 5-5M3 15v6h18v-6"/>',
  rename:'<path d="M14 3H3v18h18V11"/><path d="M8.5 15.5l.9-3.8L18.6 2.5l2.9 2.9-9.2 9.2z" fill="currentColor"/>',
  copy:'<path d="M8.5 8.5H21V21H8.5z"/><path d="M15.5 5V3H3v12.5h2"/>'};
function configTools(){
  const tool=(k,label,fn)=>{const b=btn('',fn,'cfgtool');b.title=label;b.setAttribute('aria-label',label);
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+CFGICON[k]+'</svg>';return b};
  const s=el('span',null,'cfgtools');s.append(tool('share','Share this config as a code',shareConfig),tool('add','Add a share code',()=>addCode(role)),tool('rename','Rename configs',()=>renameConfigs()),tool('copy','Duplicate this config',duplicateConfig));return s;
}

// ---------- rename ----------
function renameConfigs(at=L.items[role].active){
  const e=L.items[role], d=el('form',null,'cfgnames'), inputs=e.configs.map((_,i)=>{
    const plainName=configName({},i), row=el('label',null,'cfgname'), t=el('input'), x=btn('\u2715',()=>{t.value='';typedIn.add($('act'));t.focus()});
    t.maxLength=30;t.value=e.names?.[i]||'';t.placeholder=plainName;t.autocomplete='off';t.spellcheck=false;t.setAttribute('aria-label','Name for '+plainName);
    x.type='button';x.title='Clear';x.setAttribute('aria-label','Clear the name of '+plainName);
    row.append(el('span',plainName),t,x);d.append(row);return t});
  const keep=()=>{e.names=inputs.map((t,i)=>{const v=t.value.trim();return v===configName({},i)?'':v});closeAct();renderConfigs()};
  const go=el('button');go.type='submit';go.hidden=true;d.append(go);d.onsubmit=ev=>{ev.preventDefault();keep()}; // Enter saves
  screen('Rename configs','',d,[btn('Cancel',closeAct),btn('Save names',keep,'primary')]);$('act').classList.add('snug');
  inputs[at].focus();inputs[at].select();
}

// ---------- duplicate ----------
// Prime, Umbra, Kuva and the like are versions of one item
const kinName=n=>rivenBase(plain(n));
const kin=(a,b)=>a.cat===b.cat&&kinName(a.item)===kinName(b.item)&&!clawsOf(a)===!clawsOf(b);
const modCount=c=>c.slots.filter(s=>s.id).length;
const inUse=c=>hasBuild(c)||!!c.helminth||!!c.notes?.trim();
// The build of `from` on another item: its mods, arcanes, manual bonuses, notes and Helminth ability.
// Polarities, evolutions, valence and parts belong to the item, so those stay as they are on `to`.
function buildOnto(from,to){
  const out=structuredClone(to), nth={}, lost=[], was=B;
  const goes=(b,m,kind)=>{B=b;try{return fits(m,kind)}finally{B=was}};
  for(const s of out.slots){
    const n=nth[s.kind]=(nth[s.kind]??-1)+1, src=from.slots.filter(x=>x.kind===s.kind)[n], m=src?.id&&find(src.id);
    const no=m&&goes(from,m,s.kind)&&!goes(to,m,s.kind);if(no)lost.push(m.name);
    s.id=no?null:src?.id||null;s.rank=s.id?src.rank:0;
  }
  for(const k in nth)for(const x of from.slots.filter(x=>x.kind===k).slice(nth[k]+1))if(x.id)lost.push(find(x.id)?.name||'a mod');
  for(const x of from.slots)if(!(x.kind in nth)&&x.id)lost.push(find(x.id)?.name||'a mod');
  out.custom=from.custom;out.notes=from.notes;out.attack=Math.min(from.attack||0,attacks(itemOf(to)).length-1);
  if(from.helminth)out.helminth={...from.helminth};else delete out.helminth;
  return {out,lost};
}
// every place this config can go: [{item, where, entry, save}], this item first, then its other versions
function copyPlaces(){
  const mine=L.items[role], out=[{item:B.item,entry:mine}];
  const usable=e=>Array.isArray(e?.configs)&&e.configs.length&&e.configs.every(okBuild)&&kin(e.configs[0],B);
  for(const [r,e] of Object.entries(L.items))if(e!==mine&&usable(e))out.push({item:e.configs[0].item,where:ROLES[r][0],entry:e});
  // a weapon's configs are not in a loadout, so its other versions come from your weapons
  if(isShared(B.cat)){const open=new Set(Object.entries(L.items).map(([r,e])=>setKey(r,e.configs[e.active].item)));
    for(const [k,e] of SETS)if(!open.has(k)&&usable(e))out.push({item:e.configs[0].item,where:/ on Necramech$/.test(k)?'on your Necramech':e.configs[0].item===B.item?'on your Archwing':'',entry:e,save:{set:k}})}
  const others=[];
  if(!isShared(B.cat))for(const b of saved)if(!b.shared&&b.name!==L.name&&b.items)for(const [r,e] of Object.entries(b.items))
    if(ROLES[r]&&usable(e))others.push({item:e.configs[0].item,where:'in "'+b.name+'"',entry:e,save:{name:b.name,role:r}});
  out.push(...others.sort((a,b)=>(a.item===B.item)-(b.item===B.item))); // stable: the other versions come first
  if(!isExaltedRole(role)&&!clawsOf(B))for(const x of pickable(B.cat))if(x.name!==B.item&&kin({cat:B.cat,item:x.name},B)&&!out.some(p=>p.item===x.name))out.push({item:x.name,make:true});
  return out;
}
function duplicateConfig(){
  const d=el('div',null,'cfgcopy'), e=L.items[role], from=B;
  d.append(el('p','Pick where to copy "'+configName(e,e.active)+'".','dim'));
  for(const p of copyPlaces()){
    const h=el('h3',p.item);if(p.where)h.append(el('small',p.where,'dim'));d.append(h);
    if(p.make){const b=btn(isShared(B.cat)?'Put it on '+p.item:'New loadout with '+p.item,()=>copyToNew(from,p.item),'cfgrow');d.append(b);continue}
    p.entry.configs.forEach((c,i)=>{
      const now=p.entry===e&&i===e.active, n=modCount(c), b=btn('',()=>copyTo(from,p,i),'cfgrow'+(now?' now':''));b.disabled=now;
      b.append(el('span',configName(p.entry,i)),el(now?'b':'small',now?'CURRENT':n?n+' equipped':inUse(c)?'In use':'Empty',now?'':'dim'));d.append(b)});
  }
  screen('Duplicate configs','',d,[btn('Cancel',closeAct)]);$('act').classList.add('snug');$('act').scrollTop=0;
}
async function copyTo(from,p,i){
  const old=p.entry.configs[i], name=configName(p.entry,i), where=p.item+', '+name+(p.where?' ('+p.where+')':'');
  if(inUse(old)&&!await ask({title:'Replace "'+name+'"?',text:'Everything on '+where+' ('+modCount(old)+' equipped) is replaced, including its manual bonuses and notes. You can undo it for a minute.'+(p.save?p.save.set?' It is saved right away, for every loadout with '+p.item+'.':' That loadout is saved right away.':''),buttons:[['Replace it','yes'],['Cancel',null]]}))return;
  // inside one item everything goes along; its name stays, like in the game
  const {out,lost}=p.entry===L.items[role]?{out:structuredClone(from),lost:[]}:buildOnto(from,old);
  if(old.uid)out.uid=old.uid;else delete out.uid; // loadouts that selected the replaced config stay on it
  const swap=async(a,b)=>{ // put b where a is, only while a is still there unchanged
    if(!p.save){
      const at=Object.values(L.items).includes(p.entry)?p.entry.configs.findIndex(c=>c===a):-1;
      if(at<0||plainCfg(a)!==was.get(a))return false;
      was.set(b,plainCfg(b));p.entry.configs[at]=b;
      if(!$('upgrade').hidden&&L.items[role]===p.entry&&p.entry.active===at)openUpgrade(role);else if(!$('arsenal').hidden)renderArsenal();else if(!$('upgrade').hidden)render();
      return true;
    }
    if(p.save.set){
      const e=structuredClone(SETS.get(p.save.set));if(!e?.configs[i]||plainCfg(e.configs[i])!==plainCfg(a))return false;
      e.configs[i]=b;await saveSet(setRole(p.save.set,role),e);await loadSaved();return true;
    }
    const file=structuredClone(saved.find(b=>b.name===p.save.name)), to=file?.items?.[p.save.role];
    if(p.save.name===L.name||!to||JSON.stringify(to.configs[i])!==JSON.stringify(a))return false;
    to.configs[i]=b;await post('/api/save',file);await loadSaved();return true;
  };
  const was=new Map([[old,plainCfg(old)]]);
  try{
    closeAct();
    if(!await swap(old,out)){say('That config changed in the meantime. Nothing was copied.');return}
    const t=toast('Copied to '+where+(lost.length?'. Does not fit there: '+lost.join(', '):''),'Undo',async()=>{
      try{say(await swap(out,old)?'Undone. '+where+' is as it was.':'That config has changed since, so it was left alone.')}catch(e){say('Could not undo it: '+e.message)}});
    setTimeout(()=>t.remove(),60000);
  }catch(e){say('Could not copy it: '+e.message)}
}
async function copyToNew(from,item){
  const {out,lost}=buildOnto(from,fresh(from.cat,item));
  try{
    if(isShared(from.cat)){
      await saveSet(role,{active:0,names:[],configs:[out,fresh(from.cat,item),fresh(from.cat,item)]});await loadSaved();closeAct();
      say('Saved. '+item+' has it in every loadout you equip it in.'+(lost.length?' Does not fit there: '+lost.join(', '):''));return}
    const j=await post('/api/add',{name:item,focus:'',items:{[role]:{active:0,names:[],configs:[out,fresh(from.cat,item),fresh(from.cat,item)]}}});
    await loadSaved();closeAct();say('Saved as a new loadout, "'+j.name+'". Pick it from Load saved.'+(lost.length?' Does not fit there: '+lost.join(', '):''));
  }catch(e){say('Could not copy it: '+e.message)}
}
