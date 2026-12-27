// Archwings and Necramechs: their numbers, the weapons that belong to them, and older saves that kept a Necramech in the Warframe slot.
// Rules and rank gains are from the WARFRAME Wiki (Archwing, Archgun, Necramech, Ironbride, Guard Mode, Module:Warframes/data).
const MECHWEAPON={Arquebex:'Arch-Gun',Ironbride:'Arch-Melee'}; // Voidrig's and Bonewidow's own
const CARDHEAD={archwing:'Archwing',mech:'Necramech'}; // headings between the cards on the Archwing tab
function suitPrep(){
  D.Necramechs=D.Warframes.filter(x=>x.type==='Necramech');D.Warframes=D.Warframes.filter(x=>x.type!=='Necramech');
  D.Archwing=D.Archwing||[];
}
// the mech brings its own exalted weapon, as frames do
function syncMech(){
  const b=build('mech'), ids=itemOf(b)?.exalted||[], name=Object.keys(MECHWEAPON).find(n=>D[MECHWEAPON[n]].some(x=>x.name===n&&ids.includes(x.uniqueName)));
  if(!name){shelve('mechex');delete L.items.mechex;delete pins.mechex;if(hover==='mechex')hover='mech'}
  else if(build('mechex')?.item!==name)equip('mechex',MECHWEAPON[name],name);
  TABS.Archwing=['archwing','archgun','archmelee','mech','mechgun',...(name?['mechex']:[])];
}
// in the game a Necramech comes with a Mausolon
function giveMechGun(){if(!L.items.mechgun&&D['Arch-Gun'].some(x=>x.name==='Mausolon'))equip('mechgun','Arch-Gun','Mausolon')}

// ---------- older loadouts and share codes ----------
// where an item belongs now: [role, category]
function mechPlace(r,cat,item){
  if(r==='frame'&&cat==='Warframes'&&D.Necramechs.some(x=>x.name===item))return ['mech','Necramechs'];
  if(/^exalted\d$/.test(r)&&Object.hasOwn(MECHWEAPON,item))return ['mechex',MECHWEAPON[item]];
  if(/^exalted\d$/.test(r)&&cat==='Arch-Gun')return ['mechgun',cat];
  return [r,cat];
}
function moveMech(items){
  const out={};let moved=false;
  for(const [r,e] of Object.entries(items)){
    const c=e?.configs?.[0], [role,cat]=c?mechPlace(r,c.cat,c.item):[r];
    if(role===r){out[r]=e;continue}
    moved=true;const {shards,...rest}=e; // a Necramech has no shard slots
    out[role]={...rest,configs:e.configs.map(x=>({...x,cat}))};
  }
  return moved?out:items;
}
const mechBuild=b=>b?.cat==='Warframes'&&D.Necramechs.some(x=>x.name===b.item)?{...b,cat:'Necramechs'}:b;

// ---------- capacity ----------
// Necramechs go past rank 30: two ranks for each forma, up to rank 40
const mechRank=forma=>30+2*Math.min(5,forma||0);
function ownCapacity(more=0,reactor=hasReactor(role)){
  const rank=B.cat==='Necramechs'?mechRank((L.items[role].forma||0)+more):30;return reactor?rank*2:rank;
}

// ---------- numbers ----------
// In the order the game's Arsenal lists them. Nothing from the Warframe or its focus school is in here.
function suitResults(b,it,t,log,skipped){
  const p=k=>Math.max(0,1+(t[k]||0)/100), own=maxed(it), wing=b.cat==='Archwing', feeds=[];
  const hp=own.hp*p('Health'), sh=own.sh*p('Shield Capacity'), ar=own.ar*p('Armor');
  const r=[['Health',panelInt(hp)],['Shields',panelInt(sh)],['Armor',panelInt(ar)],['Energy',panelInt(own.en*p('Energy Max'))]];
  if(it.sprintSpeed)r.push([wing?'Flight speed':'Sprint speed',+(it.sprintSpeed*p(wing?'Flight Speed':'Sprint Speed')).toFixed(2)]);
  r.push(...AB_KEYS.map(k=>[k,Math.round(Math.min(k===AB_E?175:1e9,100+(t[k]||0)))+'%']),['Effective health',effectiveHealth(hp,ar,sh),1]);
  if(!b.bare&&!wing)for(const [name] of MECHMELEE)if(modText(b,name)){unskip(skipped,name);
    if(b.item==='Bonewidow')feeds.push([name,'counted on Ironbride']);else skipped.push(name+': only Ironbride, Bonewidow\'s sword, is known to use it')}
  if(!b.bare&&wing&&build('frame')?.slots.some(s=>s.kind==='Aura'&&s.id))skipped.push('Your Warframe\'s aura also works in Archwing missions, but it is not in these numbers');
  return {r,skipped,abilityLog:log,feeds,strength:Math.max(0,100+(t[AB_S]||0))};
}
// melee mods on Bonewidow that reach Ironbride: [mod, what it raises, how the mod says it]
const MECHMELEE=[['Necramech Pressure Point','Damage',/\+([\d.]+)% Melee Damage/],['Necramech Fury','Fire Rate',/\+([\d.]+)% Melee Attack Speed/],['Necramech Reach','Reach',/\+([\d.]+) Melee Range/]];
function mechMods(b,t,sources,skipped){
  if(b.item!=='Ironbride'||b.bare)return;
  for(const [name,k,re] of MECHMELEE){const v=firstNum(modText(build('mech'),name),re);if(v){t[k]=(t[k]||0)+v;sources.push({from:name,k,v})}}
  skipped.push('Base damage of 1,500 is the wiki\'s number for Ironbride. The game\'s data lists 470 and its Arsenal may show something else');
}
