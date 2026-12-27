// Share codes: a whole loadout as one line of text, and the way back.
// VITRU1-<base64 of zlib-deflated JSON>. The 1 is the format: raise it when older apps could no longer read a new code.
// zlib carries a checksum, so a clipped or mistyped code is refused instead of half read. The JSON, defaults left out:
//   {n:name, i:role when only that one config is shared, f:focus, s:[[shard color,bonus,tauforged]|0], r:[riven], g:[{r:role,c:category,i:item,a:active config,o:forma,x:1 without reactor,b:[config]}]}
//   config {n:name, k:slot kinds, p:slot polarities, l:ranks (base 36), m:[mods], t:attack, v:[valence,%], e:[genesis on, perk of tier 2, 3, 4, 5], h:parts, u:manual bonuses, w:[ability slot, helminth ability]}
//   a mod is '' when empty, a number for a riven in r, the FNV-1a hash of its uniqueName in base 36, or the whole uniqueName (starts with /)
// Codes come from other people: everything is checked against the game data and copied field by field. Notes are never sent.
const CODEVER=1, CODEMAX=20000, CODEROOM=300000, DISCORDMAX=2000;
const CODEKIND={A:'Aura',X:'Exilus',M:'Mod',R:'Arcane',S:'Stance'}, KINDCODE=Object.fromEntries(Object.entries(CODEKIND).map(([k,v])=>[v,k]));
const CODEPOL=['','madurai','vazarin','naramon','zenurik','unairu','penjaga','umbra','universal']; // the order is part of the format

function modHash(id){let h=0x811c9dc5;for(let i=0;i<id.length;i++){h^=id.charCodeAt(i);h=Math.imul(h,0x01000193)}return (h>>>0).toString(36)}
let hashed=null;
function byHash(h){
  if(hashed?.of!==D){hashed={of:D,ids:new Map()};for(const m of [...D.Mods,...D.Arcanes]){const k=modHash(m.uniqueName), was=hashed.ids.get(k);hashed.ids.set(k,was===undefined||was===m.uniqueName?m.uniqueName:null)}}
  return hashed.ids.get(h)||null; // null too when two mods share a hash: those travel by their whole name
}

// ---------- text and back ----------
async function through(stream,bytes,max){
  const w=stream.writable.getWriter(), r=stream.readable.getReader(), parts=[];let size=0;
  w.write(bytes).catch(()=>{});w.close().catch(()=>{}); // a broken code fails on the reading side below
  for(;;){const {done,value}=await r.read();if(done)break;size+=value.length;if(size>max){r.cancel().catch(()=>{});throw Error('too big')}parts.push(value)}
  const out=new Uint8Array(size);let at=0;for(const p of parts){out.set(p,at);at+=p.length}return out;
}
async function packCode(x){
  const b=await through(new CompressionStream('deflate'),new TextEncoder().encode(JSON.stringify(x)),CODEROOM);
  return 'VITRU'+CODEVER+'-'+btoa(Array.from(b,c=>String.fromCharCode(c)).join('')).replace(/=+$/,'');
}
async function unpackCode(text){
  text=String(text);if(text.length>CODEMAX)throw Error('That is too long to be a share code.');
  let seen=false;
  // as pasted first, then without the line breaks and marks a chat may have put inside it
  for(const t of [text,text.replace(/[\s`\u200b-\u200d\u2060\ufeff]/g,'')]){
    const m=/VITRU(\d+)-([A-Za-z0-9+/]+)/.exec(t);if(!m)continue;
    if(+m[1]>CODEVER)throw Error('That code is from a newer Vitruvian. Update the app from Settings, then try again.');
    seen=true;
    try{const x=JSON.parse(new TextDecoder().decode(await through(new DecompressionStream('deflate'),Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0)),CODEROOM)));if(x&&typeof x==='object')return x}catch{}
  }
  throw Error(seen?'That code is damaged or part of it is missing. Ask for it again and copy all of it.':'That is not a Vitruvian share code. They start with VITRU1-');
}

// ---------- loadout to code ----------
const hasBuild=c=>c.slots.some(s=>s.id)||!!c.custom.trim();
function shareData(l,activeOnly){
  const rivens=[], x={n:l.name,g:[]};
  if(l.focus)x.f=l.focus;
  const sh=(l.items.frame?.shards||[]).slice(0,5).map(s=>s?[s.c,s.o,s.tau?1:0]:0);if(sh.some(Boolean))x.s=sh;
  for(const [r,e] of Object.entries(l.items)){
    const keep=e.configs.map((c,i)=>i).filter(i=>i===e.active||(!activeOnly&&hasBuild(e.configs[i]))), c0=e.configs[e.active], g={r,c:c0.cat,i:c0.item};
    if(keep.indexOf(e.active))g.a=keep.indexOf(e.active);
    if(e.forma)g.o=e.forma;if(e.reactor===false)g.x=1;
    g.b=keep.map(i=>{const c=e.configs[i], o={k:'',p:'',l:'',m:[]};
      for(const s of c.slots){const m=find(s.id);o.k+=KINDCODE[s.kind];o.p+=Math.max(0,CODEPOL.indexOf(s.pol||''));o.l+=Math.max(0,Math.min(35,s.rank|0)).toString(36);
        if(!s.id)o.m.push('');
        else if(m?.riven){let n=rivens.indexOf(m.riven);if(n<0)n=rivens.push(m.riven)-1;o.m.push(n)}
        else if(s.id.startsWith('riven:'))o.m.push(''); // a riven deleted since
        else if(s.id.startsWith('code:'))o.m.push(s.id.slice(5));
        else{const h=modHash(s.id);o.m.push(byHash(h)===s.id?h:s.id)}}
      if(configName(e,i)!=='Config '+(i<26?String.fromCharCode(65+keep.indexOf(i)):keep.indexOf(i)+1))o.n=configName(e,i);
      if(c.attack)o.t=c.attack;if(c.valence)o.v=[c.valence.type,c.valence.pct];
      if(c.evo)o.e=[c.evo.on?1:0,...[2,3,4,5].map(t=>c.evo[t]||'')];
      if(c.parts?.some(Boolean))o.h=c.parts;if(c.custom.trim())o.u=c.custom;
      if(c.helminth)o.w=[c.helminth.slot,c.helminth.id];
      return o});
    x.g.push(g);
  }
  if(l.only)x.i=l.only;
  if(rivens.length)x.r=rivens.map(({id,shared,...rest})=>rest);
  return x;
}

// ---------- code to loadout ----------
const whole=(v,lo,hi,no)=>Number.isInteger(v)&&v>=lo&&v<=hi?v:no;
const words=(v,n)=>typeof v==='string'?v.replace(/[\u0000-\u0009\u000b-\u001f]/g,'').slice(0,n):'';
// {data, rivens, lost}: a loadout in the saved shape (rivens still numbered), and in words what this computer's data does not have
function readShared(x){
  const lost=[], data={name:words(x.n,60).trim()||'Shared loadout',focus:Object.hasOwn(FOCUS,x.f)?x.f:'',items:{}};
  const rivens=(Array.isArray(x.r)?x.r:[]).slice(0,40).map((r,i)=>readRiven({...r,id:'shared'+i}));
  for(const g of (Array.isArray(x.g)?x.g:[]).slice(0,20)){
    const [r,cat]=mechPlace(g?.r,g?.c,g?.i);
    if(!Object.hasOwn(ROLES,r)||!ROLES[r][1].includes(cat)||data.items[r]||!Array.isArray(g.b))continue;
    const it=D[cat].find(o=>o.name===g.i);if(!it){lost.push(words(g.i,60)||'An item');continue}
    const configs=g.b.slice(0,20).map(c=>readConfig(c&&typeof c==='object'?c:{},cat,it,rivens,lost));if(!configs.length)continue;
    const e=data.items[r]={active:whole(g.a,0,configs.length-1,0),names:g.b.slice(0,20).map(c=>words(c?.n,30)),configs};
    if(whole(g.o,1,999,0))e.forma=g.o;if(g.x)e.reactor=false;
    if(r==='frame'&&Array.isArray(x.s))e.shards=Array.from({length:5},(_,i)=>{const s=x.s[i];
      return Array.isArray(s)&&Object.hasOwn(SHARDS,s[0])&&whole(s[1],0,SHARDS[s[0]][2].length-1,-1)>=0?{c:s[0],o:s[1],tau:!!s[2]}:null});
  }
  if(!Object.keys(data.items).length)throw Error(lost.length?'Your game data does not have '+lost.join(', ')+'. Use "Update game data" in Settings, then try again.':'There is no gear in that code.');
  const only=Object.hasOwn(data.items,x.i)&&data.items[x.i].configs.length===1?x.i:null;
  return {data,rivens,only,lost:[...new Set(lost)]};
}
function readConfig(c,cat,it,rivens,lost){
  const out={cat,item:it.name,notes:'',custom:words(c.u,2000),attack:whole(c.t,0,Math.max(0,(it.attacks?.length||1)-1),0)};
  const k=words(c.k,20), p=words(c.p,20), l=words(c.l,20), mods=Array.isArray(c.m)?c.m:[];
  const slots=[...k].filter(x=>Object.hasOwn(CODEKIND,x)).map((x,i)=>{
    const s={kind:CODEKIND[x],id:null,rank:0,pol:CODEPOL[+p[i]]||''}, v=mods[i], rank=parseInt(l[i]||'0',36)||0;
    if(Number.isInteger(v)){if(rivens[v]&&s.kind==='Mod'){s.id='riven:shared'+v;s.rank=Math.min(rank,RIVEN_TOP)}return s}
    if(typeof v!=='string'||!v)return s;
    const id=v[0]==='/'?v:byHash(v), m=id&&(D.Mods.find(o=>o.uniqueName===id)||D.Arcanes.find(o=>o.uniqueName===id));
    if(!m){lost.push('a mod on '+it.name);if(/^[0-9a-z]{1,7}$/.test(v)){s.id='code:'+v;s.rank=rank}} // shows as missing, and comes back by itself once the data has it
    else if(m.levelStats?.length&&D.Arcanes.includes(m)===(s.kind==='Arcane')){s.id=m.uniqueName;s.rank=Math.min(rank,m.levelStats.length-1)}
    return s});
  Object.assign(out,normalize({cat,item:it.name,slots}));
  if(Array.isArray(c.v)&&VALENCE.includes(c.v[0])&&c.v[1]>=25&&c.v[1]<=60)out.valence={type:c.v[0],pct:+c.v[1]};
  if(Array.isArray(c.e)){out.evo={on:!!c.e[0]};[2,3,4,5].forEach((t,i)=>{const p=words(c.e[i+1],60);if(p)out.evo[t]=p})}
  if(cat==='Warframes'&&Array.isArray(c.w)&&whole(c.w[0],0,(it.abilities?.length||0)-1,-1)>=0&&helminthEntry(c.w[1]))out.helminth={slot:c.w[0],id:c.w[1]};
  if(Array.isArray(c.h))out.parts=[words(c.h[0],40),words(c.h[1],40)];
  return out;
}
// a mod that was too new for the data when the code was added
function settleCodes(b){for(const s of b.slots)if(typeof s.id==='string'&&s.id.startsWith('code:')){const m=find(byHash(s.id.slice(5)));if(m?.levelStats?.length){s.id=m.uniqueName;s.rank=Math.min(s.rank,m.levelStats.length-1)}}return b}

// ---------- the two windows ----------
async function copyText(text,box){
  try{await navigator.clipboard.writeText(text);return true}catch{}
  box.focus();box.select();try{return document.execCommand('copy')}catch{return false}
}
function sharedList(data,only){
  const g=el('div',null,'sharelist');
  for(const [r,e] of Object.entries(data.items)){if(only&&r!==only)continue;
    const c=e.configs[e.active], n=k=>c.slots.filter(s=>s.id&&(s.kind==='Arcane')===k).length, d=el('div',null,'shareitem'), t=el('div');
    const count=(v,w)=>v?[v+' '+w+(v>1?'s':'')]:[];
    t.append(el('small',ROLES[r][0],'dim'),el('b',c.item),el('small',[...count(n(false),'mod'),...count(n(true),'arcane'),...count(e.configs.length>1?e.configs.length:0,'config'),...count((e.shards||[]).filter(Boolean).length,'shard')].join(' \u00b7 ')||'No mods','dim'));
    d.append(pic(D[c.cat].find(x=>x.name===c.item)),t);g.append(d)}
  return g;
}
const codeBox=label=>{const t=el('textarea',null,'codebox');t.setAttribute('aria-label',label);t.spellcheck=false;t.autocomplete='off';return t};
// One config as a small loadout. Something that belongs to a Warframe, Necramech or companion brings it along, without mods: it cannot exist alone.
const ownerRole=(r,b)=>r==='mechex'?'mech':isExaltedRole(r)?'frame':clawsOf(b)?'companion':null;
function oneConfig(r){
  const e=L.items[r], c=e.configs[e.active], named=e.names?.[e.active]||'', o=ownerRole(r,c), owner=o&&build(o), items={};
  if(owner)items[o]={active:0,names:[],configs:[{...fresh(owner.cat,owner.item),...(owner.parts?{parts:owner.parts}:{})}]};
  items[r]={...e,active:0,names:[named],configs:[c]};
  return {name:c.item+(named?' - '+named:''),items,only:r};
}
function shareConfig(){
  if(!hasBuild(B)&&!B.helminth){say('This config is empty. Put some mods in it first.');return}
  shareCode(oneConfig(role));
}
async function shareCode(l){
  if(!Object.keys(l.items).length){say('Pick some gear first, then share it.');return}
  let x, code, short=false;
  try{
    code=await packCode(x=shareData(l));
    if(code.length>DISCORDMAX&&x.g.some(g=>g.b.length>1)){code=await packCode(x=shareData(l,true));short=true}
  }catch(e){say('Could not make a code: '+e.message);return}
  const box=codeBox('Share code'), d=el('div'), msg=el('p',null,'copied'), data=readShared(x).data;
  box.readOnly=true;box.value=code;box.onclick=()=>box.select();msg.setAttribute('role','status');
  const tell=ok=>{msg.textContent=ok?'Copied. Paste it to a friend, and they click Add code in their Arsenal.':'Windows did not allow the copy. Click the code and press Ctrl+C.'};
  d.append(msg,box,sharedList(data,l.only));
  if(short)d.append(el('p','This loadout has a lot of configs. Only the one selected on each item is in the code, so it fits in a Discord message.'));
  if(code.length>DISCORDMAX)d.append(el('p','At '+code.length+' characters it is too long for one Discord message. Send it as a text file.','bad'));
  d.append(el('p',!l.only?'Mods, polarities, shards and rivens are included. Your notes are not.':'Only this config is in the code: its mods, polarities'+(l.only==='frame'?', Helminth ability, Archon shards':'')+' and rivens. Your notes and the rest of your loadout are not.','dim'));
  screen('Share "'+l.name+'"','',d,[btn('Copy again',async()=>tell(await copyText(code,box))),btn('Done',closeAct,'primary')]);
  $('act').classList.add('snug');tell(await copyText(code,box));box.scrollTop=0;
}
const chosen=e=>e.configs[e.active];
const UNSAVED=' What you have open has unsaved changes: Add and open replaces it.';
// at: the item whose mod screen it was opened from. A build for that item goes there first, also out of a whole loadout.
function addCode(at){
  const box=codeBox('Paste a share code'), d=el('div'), out=el('div'), msg=el('p',null,'dim');let got=null, turn=0;
  box.placeholder='Paste a code here. It starts with VITRU1-';msg.setAttribute('role','status');
  const add=btn('Add',()=>keep(false)), open=btn('Add and open',()=>keep(true),'primary'), into=btn('',()=>addConfig());
  let spot=null, pick=null; // where in the open loadout one shared config can go, and which item of the code it comes from
  const ready=on=>{add.disabled=open.disabled=into.disabled=!on;if(!on)spot=null;into.hidden=!spot;
    if(spot)into.textContent='Add to my '+build(spot).item;into.classList.toggle('primary',!!spot);open.classList.toggle('primary',!spot);
    add.textContent=on&&(got?.only||spot)?'Add as a new loadout':'Add';open.hidden=!!spot};
  const look=async()=>{
    const me=++turn;got=null;ready(false);out.replaceChildren();msg.className='dim';msg.textContent='';
    if(!box.value.trim())return;
    let r;try{r=readShared(await unpackCode(box.value))}catch(e){if(me===turn){msg.className='bad';msg.textContent=e.message}return}
    if(me!==turn)return; // something else was pasted meanwhile
    got=r;pick=r.only||(at&&Object.keys(r.data.items).filter(k=>kin(chosen(r.data.items[k]),build(at))).sort((a,b)=>(b===at)-(a===at))[0])||null;spot=pick&&configSpot(chosen(r.data.items[pick]),at||pick);ready(true);const n=r.rivens.filter(Boolean).length;
    out.append(el('h3',r.data.name),sharedList(r.data,r.only));
    if(n)out.append(el('p','Comes with '+n+(n>1?' rivens':' riven')+', added to your riven list.'));
    if(r.data.items&&Object.values(r.data.items).some(e=>e.configs.some(c=>c.custom)))out.append(el('p','It has manual bonuses typed in by the sender, which change the numbers shown.'));
    if(r.lost.length)out.append(el('p','Not in your game data: '+r.lost.join(', ')+'.','bad'));
    const here=at&&build(at).item;
    if(pick&&!r.only){
      msg.textContent=(spot?'Add to my '+build(spot).item+' takes only the '+chosen(r.data.items[pick]).item+' config selected in this loadout, as a new config. Nothing else of yours is changed. ':'Your '+here+' already has 20 configs. ')+(spot?'Add as a new loadout saves':'Add saves')+' all of it under "Shared with me".'+(!spot&&dirty()?UNSAVED:'');
      return}
    if(r.only){
      const b=r.data.items[r.only].configs[0], owner=Object.keys(r.data.items).find(k=>k!==r.only), full=!spot&&Object.keys(L.items).find(k=>kin(build(k),b));
      msg.textContent=(here&&!kin(b,build(at))?'This code is for '+b.item+', not '+here+'. ':'')+(spot?'Add to my '+build(spot).item+' puts it in a new config in the open loadout, with the polarities it was built on. Your other configs'+(spot==='frame'?', your Archon shards':'')+' and other gear are not changed. As a new loadout, it':
        'This is one config. '+(full?'Your '+build(full).item+' already has 20 configs, so it':'The open loadout has no '+b.item+', so it'))+
        ' is saved under "Shared with me"'+(owner?', together with '+r.data.items[owner].configs[0].item+' without mods':'')+'.'+(!spot&&dirty()?UNSAVED:'');
      return}
    msg.textContent=(here?'This is a whole loadout with no '+here+' in it. ':'')+'Saved as a new loadout under "Shared with me". Yours are not changed.'+(dirty()?UNSAVED:'');
  };
  const settle=async(data,rivens)=>{const ids=await keepRivens(data,rivens);
    for(const e of Object.values(data.items))for(const c of e.configs)for(const s of c.slots)if(s.id?.startsWith('riven:shared'))s.id=ids.get(s.id)||null};
  const addConfig=async()=>{
    if(!got||!spot)return;const {rivens}=got, only=pick, r=spot, e=L.items[r], data={items:{[only]:got.data.items[only]}};got=null;ready(false);
    try{
      await settle(data,rivens);
      const from=data.items[only], c=chosen(from), to=build(r);let put=c, lost=[];
      if(c.item!==to.item)({out:put,lost}=buildOnto(c,fresh(to.cat,to.item))),put.slots.forEach((s,i)=>{if(c.slots[i]?.kind===s.kind)s.pol=c.slots[i].pol});
      for(const k of ['valence','evo','parts'])if(!(k in put)&&to[k])put[k]=structuredClone(to[k]); // these belong to the item
      e.names=e.names||[];e.configs.push(put);e.names[e.configs.length-1]=from.names[from.active]||'Shared';e.active=e.configs.length-1;
      closeAct();openUpgrade(r);say('Added as a new config. Click Save to keep it.'+(lost.length?' Does not fit: '+lost.join(', '):''));
    }catch(e){msg.className='bad';msg.textContent='Could not add it: '+e.message}
  };
  const keep=async show=>{
    if(!got)return;const {data,rivens}=got;got=null;ready(false);
    try{
      await settle(data,rivens);
      const j=await post('/api/add',{...data,shared:true});await loadSaved();closeAct();
      if(show){open_(saved.find(b=>b.name===j.name));markClean();remember(j.name)}
      say('Added '+j.name+(show?'':'. Pick it from Load saved'));
    }catch(e){msg.className='bad';msg.textContent='Could not add it: '+e.message}
  };
  box.oninput=look;ready(false);d.append(box,out,msg);
  screen('Add a shared build','',d,[btn('Cancel',closeAct),add,open,into]);$('act').classList.add('snug');box.focus();
}
// the same item in the open loadout, or another version of it, with room for one more config
function configSpot(c,r){
  const ok=k=>L.items[k]&&L.items[k].configs.length<20&&kin(build(k),c), all=[r,...Object.keys(L.items).filter(k=>k!==r)].filter(ok);
  return all.find(k=>build(k).item===c.item)||all[0]||null;
}
// a riven you already have is used as it is; any other gets an id of its own, so it can never stand in for one of yours
async function keepRivens(data,rivens){
  const ids=new Map(), used=new Set(slotIds(data)), card=({id,shared,...r})=>JSON.stringify(r);
  for(const [i,r] of rivens.entries()){
    if(!r||!used.has('riven:shared'+i))continue;
    const have=RIVENS.find(m=>card(m.riven)===card(r))||await storeRiven({...r,id:rivenId(),shared:true});
    ids.set('riven:shared'+i,have.uniqueName);
  }
  return ids;
}
$('share').onclick=()=>shareCode(L);$('addcode').onclick=()=>addCode();
