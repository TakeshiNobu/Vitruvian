const $=id=>document.getElementById(id), H={'X-Planner':'1','Content-Type':'application/json'};
const CATS=['Warframes','Archwing','Necramechs','Primary','Secondary','Melee','Arch-Gun','Arch-Melee','SentinelWeapons','Sentinels','Pets'];
const POL=['','madurai','vazarin','naramon','zenurik','unairu','penjaga','umbra','universal'];
// the game calls the penjaga polarity Precept, and only companions and beast claws have it. Sentinel and hound weapons do not.
const isSuit=cat=>['Warframes','Archwing','Necramechs'].includes(cat); // has abilities, health and its own ability stats
const isPet=cat=>cat==='Sentinels'||cat==='Pets';
const polsFor=b=>POL.filter(p=>p!=='penjaga'||hasPrecept(b));
const polTitle=p=>p==='universal'?'Omni (universal)':p==='penjaga'?'Precept':p?p[0].toUpperCase()+p.slice(1):'None';
const fixPol=p=>p==='omni'?'universal':p; // the game data spells the universal polarity both ways
const el=(t,text,cls)=>{const e=document.createElement(t);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
let D, MODS=[], ARC=[], RIVENS=[], B, sel=0, saved=[];
// the game's text marks an element with a tag before its name; one mod has the tag and no name
const clean=s=>s.replace(/<DT_SLASH_COLOR>(?=\s+[a-z])/g,'Slash').replace(/<[^>]*>/g,'').replace(/\|[A-Z0-9_]+\|/g,'X').replace(/\\n/g,'\n').trim();
const family=n=>n.replace(/^(Primed|Amalgam|Galvanized|Flawed|Umbral|Archon|Sacrificial) /,'');
const isWep=()=>!isSuit(B.cat)&&!isPet(B.cat);
const item=()=>D[B.cat].find(x=>x.name===B.item);

// frame-bound weapons: which mod class each uses (names without Prime / Umbra)
const EXALTED={'Neutralizer':['Primary','Sniper'],'Artemis Bow':['Primary','Bow'],
  'Noctua':['Secondary'],'Balefire Charger':['Secondary'],'Glory':['Secondary'],'Regulators':['Secondary'],'Dex Pixia':['Secondary'],'Corecracker':['Secondary'],
  'Desert Wind':['Melee'],'Exalted Blade':['Melee'],'Shadow Claws':['Melee'],'Diwata':['Melee'],'Valkyr Talons':['Melee'],'Iron Staff':['Melee'],'Garuda Talons':['Melee'],
  'Shadow Clones':['Melee'],'Landslide Fists':['Melee'],'Shattered Lash':['Melee'],'Whipclaw':['Melee'],'Ironbride':['Arch-Melee'],'Arquebex':['Arch-Gun']};
// How a frame's Ability Strength reaches its weapon. Most multiply the weapon's own damage by it. These three add it to the base damage mods instead: strength x the first number, plus the second.
const STRENGTH_ADDS={Regulators:[1.5,0],Neutralizer:[1.25,-100],Corecracker:[1.25,-100]};
const NO_STRENGTH=['Garuda Talons']; // hers do not scale
const PSEUDO=['Shadow Clones','Landslide Fists','Shattered Lash','Whipclaw'];
const plain=n=>n.replace(/ (Prime|Umbra)\b/,'');
const exItem=(cat,name)=>D?.[cat]?.find(x=>x.name===name&&x.bound);
function slotKinds(cat,name){
  const x=cat!=='Pets'&&exItem(cat,name), kinds=baseKinds(cat);
  if(cat==='SentinelWeapons'&&clawsOf({cat,item:name}))return ['Stance',...kinds]; // called Posture on claws
  if(!x)return kinds;
  if(cat==='Arch-Gun')return kinds.filter(k=>k==='Mod'); // Arquebex takes no arcanes
  return kinds.filter(k=>!((k==='Stance'||k==='Exilus')&&PSEUDO.includes(plain(name))));
}
function baseKinds(cat){
  const eight=Array(8).fill('Mod');
  if(cat==='Warframes')return ['Aura','Exilus',...eight,'Arcane','Arcane'];
  if(cat==='Necramechs')return Array(12).fill('Mod');
  if(cat==='Sentinels'||cat==='Pets')return Array(10).fill('Mod');
  if(cat==='SentinelWeapons'||cat==='Arch-Melee'||cat==='Archwing')return eight;
  if(cat==='Arch-Gun')return [...eight,'Arcane','Arcane']; // one Primary and one Secondary arcane, no Exilus slot
  if(cat==='Melee')return ['Stance','Exilus',...eight,'Arcane'];
  return ['Exilus',...eight,'Arcane'];
}
// loadouts saved with an older slot layout keep their mods, kind by kind
function normalize(b){
  const pool={}; for(const s of b.slots)(pool[s.kind]=pool[s.kind]||[]).push(s);
  return {...b,slots:slotKinds(b.cat,b.item).map(kind=>pool[kind]?.shift()||{kind,id:null,rank:0,pol:''}).map(s=>({...s,pol:fixPol(s.pol)}))};
}
const isMelee=b=>/Melee/.test(b.cat)||cwIs(b,CWMELEE);
const VALENCE=['impact','heat','cold','electricity','toxin','magnetic','radiation'];
const adversary=name=>/\b(Kuva|Tenet|Coda) /.test(name||'');
const valenceText=v=>v?v.type[0].toUpperCase()+v.type.slice(1)+' +'+v.pct+'%':'not set';
function fresh(cat,name){
  const it=D[cat].find(x=>x.name===name), p=((it&&it.polarities)||[]).map(fixPol);
  return {cat,item:name,notes:'',custom:'',attack:name==='Arquebex'?1:0,slots:slotKinds(cat,name).map(kind=>({kind,id:null,rank:0,pol:kind==='Aura'?(it&&[].concat(it.aura||'')[0])||'':kind==='Stance'?(it&&it.stancePolarity)||'':kind==='Exilus'?(it&&it.exilusPolarity)||'':kind==='Mod'?p.shift()||'':''}))};
}
function prep(){
  const bound=new Set(D.Warframes.flatMap(w=>w.exalted||[]));
  for(const x of D.Pets)if(bound.has(x.uniqueName))x.bound=true;
  for(const x of D.Exalted||[]){const [cat,type]=EXALTED[plain(x.name)]||[];if(cat)D[cat].push({...x,bound:true,type:type||x.type})}

  suitPrep();petPrep();evoPrep();shotPrep();

  // drop duplicate "flawed"/internal copies of the same mod
  const rank=m=>/\/(Beginner|Intermediate)\//.test(m.uniqueName)?2:/\/Expert\//.test(m.uniqueName)?1:0, best={};
  // a stance has no numbers, only a rank that adds capacity: its description stands in for the stats
  for(const m of D.Mods)if(m.type==='Stance Mod'&&!m.levelStats)m.levelStats=Array.from({length:(m.fusionLimit??3)+1},()=>({stats:[m.description||'']}));
  for(const m of D.Mods){ if(!m.levelStats||m.unreleased||/Riven/.test(m.name)||/\/PvP|PvPMod/.test(m.uniqueName))continue;
    const k=m.name+'|'+m.compatName; if(!best[k]||rank(m)<rank(best[k]))best[k]=m; }
  MODS=Object.values(best).sort((a,b)=>a.name.localeCompare(b.name));
  ARC=D.Arcanes.filter(a=>a.levelStats&&!a.unreleased).sort((a,b)=>a.name.localeCompare(b.name));
}
// Which stances a melee weapon takes, by the game's own tags. Weapons newer than that data go by their class on the wiki, or by the weapon they are a version of.
const STANCE_NEW={'Dabormu':'TONFA_STANCE','Rain & Shine':'FIST_STANCE'};
function stanceTags(it){
  const known=D.stances||{}, base=it.name?.replace(/ (Prime|Wraith|Vandal)$/,'');
  return known[it.uniqueName]||(STANCE_NEW[it.name]?[STANCE_NEW[it.name]]:known[D.Melee.find(x=>x.name===base)?.uniqueName])||[];
}
function stanceFits(m,it){
  const want=stanceTags(it), has=D.stances?.[m.uniqueName]||[];
  return m.type==='Stance Mod'&&(!want.length||has.some(t=>want.includes(t))); // unknown weapon: show them all rather than none
}
function fits(m,kind){
  if(m.riven)return kind==='Mod'&&rivenFits(m);
  if(B.cat==='SentinelWeapons')return !!item()&&cwFits(m,item(),kind);
  if(isPet(B.cat))return !!item()&&petFits(m,item());
  const c=(m.compatName||'').trim(), it=item()||{}, base=(B.item||'').replace(/ (Prime|Umbra|Prisma|Wraith|Vandal)$/,'').replace(/^(Prisma|Kuva|Tenet|MK1-) ?/,'');
  if(kind==='Arcane'){const t=m.type||'';
    if(B.cat==='Arch-Gun')return t==='Secondary Arcane'||(t==='Primary Arcane'&&!/^Shotgun /.test(m.name));
    if(t==='Arcane')return true;
    if(B.cat==='Warframes')return t==='Warframe Arcane';
    if(B.cat==='Primary')return t==='Primary Arcane'&&(it.type==='Shotgun'||!/^Shotgun /.test(m.name))||t===(it.type||'')+' Arcane';
    return t.startsWith(B.cat==='Melee'?'Melee':'Secondary');}
  if(kind==='Aura')return c==='AURA';
  if(kind==='Stance')return stanceFits(m,it);
  if(c==='AURA'||m.type==='Stance Mod')return false;
  if(kind==='Exilus'&&!(m.isExilus||m.isUtility))return false;
  if(c===B.item||c===base)return true;
  if(B.cat==='Warframes')return c==='WARFRAME';
  if(B.cat==='Archwing')return c==='Archwing';
  if(B.cat==='Necramechs')return c==='Necramech';
  if(B.cat==='Primary'){const t=it.type;
    return c==='PRIMARY'||(t==='Shotgun'?c==='Shotgun':c==='Rifle'||c===t||(c==='Assault Rifle'&&t==='Rifle'));}
  if(B.cat==='Secondary')return c==='Pistol';
  if(B.cat==='Melee')return c==='Melee';
  if(B.cat==='Arch-Gun')return c==='Archgun';
  return B.cat==='Arch-Melee'&&c==='Archmelee';
}
// "Show all" lifts the weapon check, but a riven still only goes in a normal weapon slot
const takes=(m,kind)=>($('all').checked&&(!m.riven||(kind==='Mod'&&rivenKind())))||fits(m,kind);
// a weapon holds one copy of a mod, and one riven; some companion mods shut each other out
const same=(a,b)=>!!a&&!!b&&oneOf(a)===oneOf(b);
const find=id=>id&&(id.startsWith('riven:')?RIVENS.find(m=>m.uniqueName===id):MODS.find(m=>m.uniqueName===id)||ARC.find(m=>m.uniqueName===id)||D.Mods.find(m=>m.uniqueName===id)||D.Arcanes.find(m=>m.uniqueName===id));
const statsAt=(m,r)=>(m.levelStats?.[r]?.stats||[]).map(clean);

// A card rounds its numbers, but the game counts with the full ones: Archon Vitality at rank 8 says 82% and gives 81.82%.
// A bonus grows by the same step each rank, so where every rank of the card agrees with that, the full number is used.
const SIGNED=/[+-]\d+(?:\.\d+)?/g;
function fullStats(m,r){
  const now=statsAt(m,r), top=(m.levelStats?.length||0)-1;
  if(r>=top||r<0)return now;
  const all=m.levelStats.map((_,i)=>statsAt(m,i));
  return now.map((text,i)=>{
    const rows=all.map(x=>(x[i]||'').match(SIGNED)||[]), n=rows[top].length;if(rows.some(x=>x.length!==n))return text;
    let k=-1;return text.replace(SIGNED,was=>{k++;const max=+rows[top][k];
      if(+rows[0][k]===max)return was; // it does not grow
      const fits=rows.every((x,j)=>Math.abs(max*(j+1)/(top+1)-x[k])<=.5*10**-(x[k].split('.')[1]||'').length+1e-6);
      return fits?(was[0]==='+'?'+':'')+ +(max*(r+1)/(top+1)).toFixed(4):was})});
}

function drain(s){
  const m=find(s.id); if(!m||s.kind==='Arcane')return 0;
  const d=Math.abs(m.baseDrain||0)+s.rank, match=s.pol&&(s.pol===m.polarity||(s.pol==='universal'&&m.polarity!=='umbra'));
  if(s.kind==='Aura'||s.kind==='Stance') return -(match?d*2:s.pol?Math.round(d*0.75):d);
  return match?Math.ceil(d/2):s.pol?Math.round(d*1.25):d;
}

// ---------- melee combo (WARFRAME Wiki, Melee Combo) ----------
// 2x at 20 hits, then one more every 20, up to 12x. Two weapons differ. Mods that grow with combo stop at 12x even on Venka Prime.
const COMBO_RULE={'Venka Prime':{max:13,step:20},'Dex Nikana':{max:11,step:11}}, COMBO_START={'Synoid Heliocor':20,'Furax Wraith':20,'Fragor Prime':30};
const comboRule=b=>COMBO_RULE[b.item]||{max:12,step:20};
const comboFrom=(hits,{max,step})=>Math.min(max,1+Math.floor(hits/step+1e-9));
const GLADIATOR=/\/GladiatorSetMod$/;
// different Gladiator mods on this melee weapon and on the Warframe; the set does not work on companion weapons
function gladiators(b){
  if(b.bare||b.cat!=='Melee')return 0;
  return new Set([...b.slots,...(build('frame')?.slots||[])].map(s=>find(s.id)).filter(m=>GLADIATOR.test(m?.modSet||'')).map(m=>m.name)).size;
}
// Ready Steel on the Warframe gives its Initial Combo to the melee weapon
const auraCombo=()=>(build('frame')?.slots||[]).reduce((n,s)=>n+(s.kind==='Aura'&&find(s.id)?+(statsAt(find(s.id),s.rank).join(' ').match(/\+([\d.]+) Initial Combo/)?.[1]||0):0),0);
const outburst=b=>b.cat==='Secondary'&&b.slots.map(s=>[find(s.id),s.rank]).find(([m])=>m?.name==='Secondary Outburst');
const usesCombo=b=>(isMelee(b)&&b.cat!=='SentinelWeapons')||!!outburst(b); // companions have no combo counter of their own

// "+1.5% Reload Speed and +3% Multishot for 12s. Stacks up to 40x." and "+60% Critical Chance and Damage when Aiming" are two bonuses each
const splitPair=l=>{
  const two=l.trim().match(/^([+-][\d.]+% [A-Z][A-Za-z ]+?) and ([+-][\d.]+% [A-Z][A-Za-z ]+?)( for .*)?$/), same=l.trim().match(/^([+-][\d.]+%) Critical Chance and Damage(.*)$/);
  return two?[two[1]+(two[3]||''),two[2]+(two[3]||'')]:same?[same[1]+' Critical Chance'+same[2],same[1]+' Critical Damage'+same[2]]:[l]};
// some arcanes repeat a bonus: once inside the "On Kill" text and once by itself. It only counts once.
const onceEach=list=>list.map(x=>x.includes('\n')?x.split('\n').filter(l=>!list.includes(l)).join('\n'):x);
// Turn stat text into totals. Anything not understood is listed, never guessed.
function totals(build){
  const t={}, log=[], skipped=[], sources=[], add=(k,v)=>t[k]=(t[k]||0)+v;
  const cond=$('cond').checked, scaled=[], melee=isMelee(build), st=+$('statuses').value||0;
  const known=/^(Damage|Melee Damage|Multishot|Critical Chance|Critical Damage|Status Chance|Status Damage|Status Duration|Fire Rate|Attack Speed|Magazine Capacity|Reload Speed|Heat|Cold|Electricity|Toxin|Blast|Radiation|Gas|Magnetic|Viral|Corrosive|Impact|Puncture|Slash|Tau Damage|Health|Shield Capacity|Armor|Energy Max|Ability Strength|Ability Duration|Ability Range|Ability Efficiency|Sprint Speed|Flight Speed|Initial Combo|Combo Duration|Heavy Attack Efficiency|Combo Count Chance|Damage to (Grineer|Corpus|Infested|Orokin|Murmur|Sentient|Techrot|Scaldra))$/;
  // who gave what, so the status pop-ups can name each source
  const credit=(from,before)=>{for(const k in t){const v=t[k]-(before[k]||0);if(v)sources.push(k.endsWith(' flat')?{from,k:k.slice(0,-5),v,flat:true}:{from,k,v})}};
  const frame=isSuit(build.cat), gun=!frame&&!melee&&!isPet(build.cat), counter=usesCombo(build);
  const FRAMEONLY=/^(Health|Shield Capacity|Armor|Energy Max|Ability \w+|Sprint Speed|Flight Speed)$/, FOR=/ (?:on|for) (Primary|Secondary|Melee|Shotgun)(?: Weapon)?s?$/;
  const line=(text,src)=>{
    // "+100% Reload Speed ... on Secondary Weapon": it belongs to another item
    const meant=text.match(FOR)?.[1];
    if(meant&&/^On /.test(text)&&build.cat!==meant){skipped.push(src+': '+text.replace(/\n/g,' ')+', so it is not in these numbers');return}
    // one "Stacks up to" at the end is for every line above it
    const shared=/^On [^\n]*:\n/.test(text)&&text.match(/:(?=\n)/g).length===1&&text.match(/Stacks up to (\d+)x/g)?.length===1&&+text.match(/Stacks up to (\d+)x/)[1]||1;
    for(let raw of text.split('\n').flatMap(splitPair)){
      let l=raw.trim(); if(!l||/Arcane Revive/.test(l))continue;
      let mult=1, m;
      if(cond)l=l.replace(/ when Aiming/i,'');
      if(melee&&(m=l.match(/^On Status Effect: (\+[\d.]+) Range for [\d.]+s\. Stacks up to (\d+) times/))){if(cond)add('Reach',m[1]*m[2]);else skipped.push(src+': '+l);continue}
      if(melee&&(m=l.match(/^([+-][\d.]+)m? (?:Melee )?Range$/))){add('Reach',+m[1]);continue}
      if(melee&&(m=l.match(/^([+-][\d.]+)% (Slam Attack Damage|Melee Damage on Heavy Attack|Heavy Attack Wind Up Speed)$/))){add(m[2],+m[1]);continue}
      if((m=l.match(/^([+-][\d.]+) (Magazine Capacity|Final Status Chance)$/))){add(m[2]+' flat',+m[1]);continue}
      if(gun&&(m=l.match(/^([+-][\d.]+)% (?:Fire\/)?Charge Rate$/))){add(/Fire/.test(l)?'Fire Rate':'Charge Rate',+m[1]);continue}
      if(gun&&/Multishot cannot be modified/.test(l)){t.fixedShots=1;l=l.replace(/\. Multishot cannot be modified\.?/,'')}
      l=l.replace(/ \(x2 for Heavy Attacks\)$/,''); // the numbers here are for normal hits
      if((m=l.match(/^x([\d.]+) Damage to (\w+)$/))){add('Damage to '+m[2],(m[1]-1)*100);continue}
      // Blood Rush and Weeping Wounds: worked out at the end, once everything that sets the combo is known
      if((m=l.match(/^([+-][\d.]+)% (Critical Chance|Status Chance) (?:stacks with|per) Combo Multiplier/i))){scaled.push({k:m[2],v:+m[1],from:src});continue}
      l=l.replace(/(?:Additional )?Combo Count Chance$|Chance to Gain Combo Count$/i,'Combo Count Chance');
      if((m=l.match(/^(-[\d.]+)% Combo Duration$/))){add('Combo Duration %',+m[1]);continue} // a share of the weapon's own 5 seconds
      if((m=l.match(/^([+-][\d.]+)% (?:Melee |Direct )?Damage per Status Type/i))){add('Damage',m[1]*st*(/On Kill/.test(text)?(+(text.match(/up to (\d+)x/)||[,1])[1]):1));continue}
      if((m=l.match(/^Increase max stacks of (\w+) Status by \+(\d+)$/))){add(m[1]+' Stacks',+m[2]);continue}
      if(/:$/.test(l)){if(!cond){skipped.push(src+': '+text.replace(/\n/g,' '));return}continue}
      m=l.match(/^([+-][\d.]+)(?:%|s(?= Combo Duration))? (.+?)(?: for [\d.]+s\b(?:\. Stacks up to (\d+)(x|%))?.*|\. Stacks up to (\d+)x\.?| \(x2 for Bows\)|\.)?$/);
      if(!m||!known.test(m[2])){skipped.push(src+': '+l);continue}
      if(frame?!FRAMEONLY.test(m[2]):!isPet(build.cat)&&(FRAMEONLY.test(m[2])||(m[2]==='Combo Duration'&&!counter))){skipped.push(src+': '+l+(frame?', for your weapons':m[2]==='Combo Duration'?', for '+(/Scope/.test(src)?'the sniper scope combo':'your melee combo'):', for your Warframe'));continue}
      const most=m[3]||m[5]; // "Stacks up to 5x", or up to a total such as 480%
      if(most)mult=cond?(m[4]==='%'?most/Math.abs(m[1]):+most):1;else if(cond)mult=shared;
      let v=+m[1]*mult; if(/x2 for Bows/.test(l)&&D[build.cat].find(x=>x.name===build.item)?.type==='Bow')v*=2;
      add(m[2]==='Melee Damage'?'Damage':m[2]==='Attack Speed'?'Fire Rate':m[2],v);
    }
  };
  const elements=[], phys=[];
  // which physical types mods change, in order: only those join Tau. A riven's minus counts too, as long as some of the type is left
  const notePhys=before=>{for(const p of ['Impact','Puncture','Slash'])if((t[p]||0)!==(before[p]||0)&&!phys.includes(p))phys.push(p)};
  for(const s of build.slots){const m=find(s.id); if(!m)continue;
    if(m.unreleased){skipped.push(m.name+' was never released in the game, so it is not counted');continue}
    const posture=s.kind==='Stance'&&!!clawsOf(build);
    if(s.kind==='Stance'&&!posture){if(!build.bare)skipped.push(m.name+': adds capacity. The damage of its own combo moves is not counted');continue}
    const start={...t}, skipAt=skipped.length;
    // a Posture says how the companion behaves, then the bonus in its last sentence
    for(const text of posture?[statsAt(m,s.rank).join(' ').split('. ').pop().replace(/ (Impact|Puncture|Slash) Damage$/,' $1')]:onceEach(fullStats(m,s.rank))){
      const before={...t}; line(text,m.name); notePhys(before);
      for(const e of ['Heat','Cold','Electricity','Toxin'])if((t[e]||0)!==(before[e]||0))elements.push([e.toLowerCase(),(t[e]||0)-(before[e]||0)]);
    }
    for(let i=skipAt;i<skipped.length;i++)skipped[i]=skipped[i].replace(/\d+\.\d{3,}/g,v=>+(+v).toFixed(1)); // to read, the card's precision is enough
    abilitySource(build,m,s.rank,t,start,log,skipped,skipAt);credit(m.name,start);}
  for(const c of build.custom.split('\n')){const before={...t};line(c,'Manual');notePhys(before);credit('Manual bonus',before);
    if(isSuit(build.cat))for(const k of AB_KEYS){const d=(t[k]||0)-(before[k]||0);if(d)log.push({k,v:d,from:'Manual bonus'})}
    for(const e of ['Heat','Cold','Electricity','Toxin'])if((t[e]||0)!==(before[e]||0))elements.push([e.toLowerCase(),(t[e]||0)-(before[e]||0)]);}
  evoMods(build,t,skipped,sources,elements);
  abilityOther(build,t,log);
  let combo=1, scale=1;
  if(usesCombo(build)){
    const rule=comboRule(build), own=melee&&COMBO_START[build.item]||0;
    add('Initial Combo',own+(build.bare||build.cat!=='Melee'?0:auraCombo()));
    // initial combo is what the counter falls back to, so the multiplier never reads lower than that
    combo=Math.max(Math.min(rule.max,Math.max(1,+$('combo').value||1)),melee?comboFrom(t['Initial Combo']||0,rule):1);scale=Math.min(12,combo);
    const set=gladiators(build);if(set)scaled.push({k:'Critical Chance',v:set*10,from:'Gladiator set ('+set+')'});
    // it spends every combo multiplier for the full amount each, so it is not worked out like the mods above
    const burst=outburst(build);
    if(burst&&cond&&combo>=2){const v=+(statsAt(...burst).join(' ').match(/by ([\d.]+)% per Combo/)?.[1]||0)*combo;
      for(const k of ['Critical Chance','Critical Damage']){add(k,v);sources.push({from:'Secondary Outburst',k,v})}
      const at=skipped.findIndex(x=>x.startsWith('Secondary Outburst:'));if(at>=0)skipped.splice(at,1)}
    if(scaled.length&&combo<2)skipped.push('Nothing yet at 1x combo from '+[...new Set(scaled.map(x=>x.from))].join(' and ')+'. Raise Combo above to see what it adds');
    else for(const {k,v,from} of scaled){add(k,v*(scale-1));sources.push({from,k,v:v*(scale-1)})}
  }else for(const {from} of scaled)skipped.push(from+': companions have no combo counter');
  return {t,combo,log,skipped,elements,phys,sources};
}
const COMBO={'cold+heat':'blast','electricity+heat':'radiation','heat+toxin':'gas','cold+electricity':'magnetic','cold+toxin':'viral','electricity+toxin':'corrosive'};
function attacks(it){return it.attacks?.length?it.attacks:[{name:'Normal',damage:it.damage||{},crit_chance:(it.criticalChance||0)*100,crit_mult:it.criticalMultiplier||1,status_chance:(it.procChance||0)*100,speed:it.fireRate||1}]}

// The attack list rounds what the game's own export has in full (Hek's 10.714% status is listed as 10.7). Where the two agree, use the full number.
function exactly(a,it){
  const near=(v,full,by)=>v&&full&&Math.abs(v-full)<by?+full.toPrecision(6):v;
  return {...a,speed:near(a.speed,it.fireRate,.006),crit_chance:near(a.crit_chance,(it.criticalChance||0)*100,.06),crit_mult:near(a.crit_mult,it.criticalMultiplier,.051),status_chance:near(a.status_chance,(it.procChance||0)*100,.06)};
}
// Rank 30 gives most Warframes +100 health, +100 shields and +50 energy. These gain something else (WARFRAME Wiki, Module:Warframes/data): [health, shields, armor, energy]
const RANKS={'Bonewidow':[1000,200],'Voidrig':[1000,200],'Baruuk':[,,,100],'Baruuk Prime':[,,,100],'Chroma Prime':[,,,100],'Dante':[90,90,,70],'Garuda':[,,,100],'Garuda Prime':[,,,100],'Grendel':[200,0],'Grendel Prime':[200,0],'Hildryn':[,500],'Hildryn Prime':[,500],
  'Inaros':[200],'Inaros Prime':[200],'Koumei':[,,,100],'Kullervo':[200,,100],'Kullervo Prime':[200,,100],'Lavos':[200,,100],'Lavos Prime':[200,,100],'Narin':[,,,100],'Nezha':[,50],'Nezha Prime':[,50],'Nidus':[,,100],'Nidus Prime':[,,100],
  'Saryn Prime':[,,,100],'Valkyr':[,50],'Valkyr Prime':[,50],'Volt Prime':[,,,100],'Wisp':[,,,100],'Wisp Prime':[,,,100],'Xaku':[90,90,,70],'Xaku Prime':[90,90,,70],'Yareli':[,,,100],'Yareli Prime':[,,,100]};
const maxed=it=>{const g=RANKS[it.name]||(it.category==='Archwing'?[250,200]:[]), up=(v,n)=>v?v+n:0;return {hp:up(it.health,g[0]??100),sh:up(it.shield,g[1]??100),ar:up(it.armor,g[2]??0),en:up(it.power,g[3]??50)}};
// Coaction Drift raises auras for you twice over
const drift=b=>{const x=modText(b,'Coaction Drift');return x?(1+firstNum(x,/benefits \+([\d.]+)%/)/100)*(1+firstNum(x,/additional \+([\d.]+)%/)/100):1};
// auras on your Warframe that raise weapons. The game's Arsenal has not been seen to show them, so they wait for Conditional bonuses
function weaponAuras(b,t,skipped,sources){
  const frame=build('frame'), kind=D[b.cat].find(x=>x.name===b.item)?.type;if(!frame||b.bare||!['Primary','Secondary','Melee'].includes(b.cat))return;
  const wants={Melee:b.cat==='Melee',Pistol:b.cat==='Secondary',Shotgun:kind==='Shotgun',Rifle:b.cat==='Primary'&&kind!=='Shotgun','Sniper Rifle':/Sniper/.test(kind||'')};
  for(const s of frame.slots){const m=s.kind==='Aura'&&find(s.id);if(!m)continue;
    const text=statsAt(m,s.rank).join('\n'), got=[], dmg=text.match(/^Squad receives \+([\d.]+)% (Sniper Rifle|Rifle|Shotgun|Pistol|Melee) Damage$/m), up=drift(frame);
    if(dmg&&wants[dmg[2]])got.push(['Damage',dmg[1]*up]);
    if(b.cat==='Melee'){const wind=firstNum(text,/\+([\d.]+)% Heavy Attack Wind Up Speed/), long=firstNum(text,/and \+([\d.]+)s Melee Combo Duration/), less=firstNum(text,/You lose ([\d.]+)s Melee Combo Duration/);
      if(wind)got.push(['Heavy Attack Wind Up Speed',wind*up]);if(long)got.push(['Combo Duration',long*up]);if(less)got.push(['Combo Duration',-less])}
    for(const [k,v] of got)if($('cond').checked){t[k]=(t[k]||0)+v;sources.push({from:m.name,k,v})}
    else skipped.push(m.name+' (aura): '+(v>0?'+':'')+upTo(v,2)+(k==='Combo Duration'?'s ':'% ')+k.toLowerCase()+' (turn on Conditional bonuses to count it)')}
}
// what these do to a Warframe all the time, by the wiki. The name is the mod's, the rest is read from its own text
function alwaysOn(build,t,skipped,sources){
  const read=(name,re)=>{const x=firstNum(modText(build,name),re);if(x)unskip(skipped,name);return x}, add=(from,k,v)=>{t[k]=(t[k]||0)+v;sources.push({from,k,v})};
  let x, aura=false;
  if((x=read('Physique',/\+([\d.]+)% Maximum Health/))){add('Physique','Health',x*drift(build));aura=true}
  if((x=read('Stand United',/\+([\d.]+)% Armor/))){add('Stand United','Armor',x*drift(build));aura=true}
  if(aura)unskip(skipped,'Coaction Drift');
  if((x=read('Arcane Expertise',/([\d.]+)% of Ability Strength/)))add('Arcane Expertise','Shield Capacity',(t[AB_S]||0)*x/100); // only what Strength has above or below 100%
  return {shields:modText(build,'Arcane Persistence')?0:read('Catalyzing Shields',/x([\d.]+) Max Shield/)||1,
    perArmor:read('Arcane Battery',/([\d.]+) maximum Energy per Armor/), cap:firstNum(modText(build,'Arcane Battery'),/up to ([\d,]+) Energy/)||1000};
}
// A stance can change the slide attack: these hit for this many times a normal hit (WARFRAME Wiki, Module:Stances/data; Blind Justice also read off a screenshot of the game)
const SLIDE={'Blind Justice':1,'Four Riders':2};
// Nira's set: +150% slam damage for each different mod of the set
const slamSet=b=>b.bare?0:setCount('Nira',b,build('frame'))*1.5;
// the game shows 541.5 energy as 541
const panelInt=v=>Math.ceil(v-.5-1e-6);
// Shields take half damage on a Warframe or Necramech, so each point is worth two
const effectiveHealth=(hp,ar,sh)=>Math.round(hp*(1+ar/300)+sh*2);
function results(build){
  const it=D[build.cat].find(x=>x.name===build.item); if(!it)return null;
  const {t,combo,log,skipped,elements,phys,sources}=totals(build), flat=applyShards(build,t,elements,skipped,log,sources), p=k=>(t[k]||0)/100, r=[];
  if(build.cat==='Warframes'&&L.focus==='Unairu'&&!build.bare)flat.Armor=(flat.Armor||0)+200;
  if(isPet(build.cat))return petResults(build,it,t,skipped,sources);
  if(build.cat==='Archwing'||build.cat==='Necramechs')return suitResults(build,it,t,log,skipped);
  weaponAuras(build,t,skipped,sources);mechMods(build,t,sources,skipped);
  const link=petLinks(build,{t,elements,phys,sources,skipped,log}); // what the companion gives this item, and for its weapon what it gets
  if(build.cat==='Warframes'){
    const on=alwaysOn(build,t,skipped,sources), own=maxed(it), stat=(v,pct,extra)=>v*Math.max(0,1+p(pct))+(extra||0);
    const hp=stat(own.hp,'Health',flat.Health), sh=stat(own.sh,'Shield Capacity',own.sh&&flat.Shields)*on.shields, ar=stat(own.ar,'Armor',flat.Armor);
    const en=stat(own.en,'Energy Max',flat.Energy)+(on.perArmor?Math.min(on.cap,Math.floor(ar*on.perArmor)):0);
    r.push(['Effective health',effectiveHealth(hp,ar,sh),1],['Health',panelInt(hp)],['Shields',panelInt(sh)],['Armor',panelInt(ar)],['Energy',panelInt(en)]);
    if(it.sprintSpeed)r.push(['Sprint speed',+(it.sprintSpeed*(1+p('Sprint Speed'))).toFixed(2)]);
    abilityBellicose(build,t,log,r[1][1]);
    r.unshift(...AB_KEYS.map(k=>[k,Math.round(Math.min(k===AB_E?175:1e9,100+(t[k]||0)))+'%']));
    return {r,skipped,abilityLog:log,feeds:link.feeds,strength:Math.max(0,100+(t[AB_S]||0))};
  }
  const power=frameStrength(build), adds=power&&STRENGTH_ADDS[plain(it.name)];
  if(adds){const v=power*adds[0]+adds[1];t.Damage=(t.Damage||0)+v;sources.push({from:'Ability Strength '+upTo(power,2)+'%',k:'Damage',v})}
  const a=exactly(attackOf(build,it),it), evo=evoBase(build), pellets=a.ms||it.multishot||1; // evolution perks that change base stats
  const raw=petRaw(evoDamage(evo,Object.entries(a.damage||{}).filter(([k,v])=>v>0&&k!=='total')),link.physical);
  if(power&&!adds)for(const x of raw)x[1]*=power/100;
  const val=adversary(build.item)&&VALENCE.includes(build.valence?.type)?build.valence:null;
  if(val)raw.push([val.type,raw.reduce((s,[,v])=>s+ +v,0)*val.pct/100]); // the bonus counts as base damage
  const base=raw.reduce((s,[,v])=>s+ +v,0);
  const scale=Math.max(0,1+p('Damage')+evo.half*(base-evo.dmg)/(base||1))*evo.times*link.times, dmg={}, add=(k,v)=>dmg[k]=(dmg[k]||0)+v;
  const order=[];const push=(e,v)=>{e=link.element||e;const f=order.find(x=>x[0]===e);f?f[1]+=v:order.push([e,v])};
  for(const [e,v] of elements)push(e,base*v/100);
  for(const [k,v] of raw){const key=k==='fire'?'heat':k;
    if(['heat','cold','electricity','toxin'].includes(key)&&(a.apart!==key||link.element))push(key,+v);
    else add(key,+v*(['impact','puncture','slash'].includes(key)?Math.max(0,1+p(key[0].toUpperCase()+key.slice(1))):1));}
  for(let i=0;i<order.length;i+=2){const x=order[i],y=order[i+1];
    if(y)add(COMBO[[x[0],y[0]].sort().join('+')],x[1]+y[1]);else add(x[0],x[1]);}
  for(const k of ['Blast','Radiation','Gas','Magnetic','Viral','Corrosive'])if(t[k])add(k.toLowerCase(),base*p(k));
  for(const k in link.apart)add(k,base*link.apart[k]/100); // never combines
  // the game's own Arsenal leaves Phoenix Talons out, so it waits for "Conditional bonuses" like everything else the panel does not show
  const madurai=L.focus==='Madurai'&&!build.bare&&['Primary','Secondary','Melee'].includes(build.cat), talons=madurai&&$('cond').checked, talon={};
  const ips=['impact','puncture','slash'].filter(k=>dmg[k]>0).map(k=>[k,dmg[k]]), ipsTotal=ips.reduce((n,[,v])=>n+v,0);
  // Tau pairs with a physical MOD: Impact = Bind, Puncture = Marrow, Slash = Rend
  if(t['Tau Damage']){
    const tau=base*p('Tau Damage'), with_=phys.find(x=>dmg[x.toLowerCase()]>0);
    if(with_){const k=with_.toLowerCase();add({impact:'bind',puncture:'marrow',slash:'rend'}[k],dmg[k]+tau);delete dmg[k]}
    else add('tau',tau);
  }
  if(madurai&&!talons&&ips.length)skipped.push('Phoenix Talons: +30% physical damage. The game\'s Arsenal leaves it out (turn on Conditional bonuses to count it)');
  if(talons)for(const [k,v] of ips)add(k,talon[k]=base*.3*v/ipsTotal); // Phoenix Talons: added after physical mods, never joins Bind
  for(const k in dmg)dmg[k]*=scale*link.again;
  const hit=Object.values(dmg).reduce((s,v)=>s+v,0);
  const crit=evoCrit(evo,a,pellets,p), cc=crit.cc+link.cc, cm=crit.cm+link.cm, sc=crit.sc+link.sc+p('Final Status Chance flat'), ms=pellets+evo.ms+(a.step||pellets+evo.ms)*(t.fixedShots?0:p('Multishot')); // Phantasma and Phage: mods raise all beams but one
  const rate=Math.max(.05,(a.speed||it.fireRate||1)*(1+p('Fire Rate'))*evo.speed);
  // damage-only perks: a chance at far more damage when a hit does not crit, and extra projectiles that hit harder
  const extra=evo.extra+(base?evo.extraFlat/(base*scale*link.again):0), shot=hit*(ms+Math.max(0,ms-pellets)*extra)*(1+cc*(cm-1)+Math.max(0,1-cc)*evo.attrition), melee=isMelee(build);
  // a charged attack waits for its charge before every shot, and fire rate shortens that too
  const charge=(a.charge_time||0)/Math.max(.05,(1+p('Fire Rate')+p('Charge Rate'))*evo.speed);
  // a burst is several shots a trigger pull, a short delay apart. Fire rate shortens that delay too, but losing fire rate does not lengthen it (WARFRAME Wiki, Fire Rate)
  const [shotsEach,delay]=a.burst||[1,0], gap=(shotsEach-1)*delay/Math.max(1,(1+p('Fire Rate'))*evo.speed), pace=charge||a.burst?shotsEach/(charge+1/rate+gap):rate;
  const math={talon,shot,burst:shot*pace,pace,charge,gap,ms,pellets,raw,order,base,own:{cc:crit.cc0,cm:crit.cm0,sc:crit.sc0,rate:(a.speed||it.fireRate||1)*evo.speed,ms:pellets+evo.ms},attack:a,power:power&&!adds?power:0,form:!!a.form,extra,attrition:evo.attrition}; // never rounded
  r.push([melee?'Average DPS (hits only)':'Burst DPS',Math.round(math.burst),1]);
  if(a.form){if(a.charge)r.push(['Rounds per full charge',a.charge],['Damage per full charge',Math.round(shot*a.charge)])} // mods and reloading do not touch the form's own rounds
  else if(!melee&&it.magazineSize){Object.assign(math.own,{mag:it.magazineSize+evo.mag,rl:it.reloadTime||0});
    const mag=Math.max(1,Math.round((it.magazineSize+evo.mag)*(1+p('Magazine Capacity'))+(t['Magazine Capacity flat']||0))), rl=(it.reloadTime||0)/Math.max(.1,1+p('Reload Speed'));
    const shots=Math.max(1,Math.floor(mag/(a.ammo||1)+1e-9)); // beams use half an ammo a shot, some alternate fires use several
    Object.assign(math,{mag,rl,shots,sustained:shot*shots/(shots/pace+rl)});
    r.push(['Sustained DPS',Math.round(math.sustained),1],['Magazine',mag],['Reload',rl.toFixed(2)+'s']);}
  else if(plain(it.name)==='Regulators'){ // the game lists these two, but Peacemaker never runs dry, so there is no Sustained
    const mag=Math.max(1,Math.round(100*(1+p('Magazine Capacity')))), rl=it.reloadTime/Math.max(.1,1+p('Reload Speed'));
    Object.assign(math,{mag,rl});Object.assign(math.own,{mag:100,rl:it.reloadTime});r.push(['Magazine',mag],['Reload',rl.toFixed(2)+'s']);}
  r.push(['Average damage per '+(melee?'hit':'shot'),Math.round(shot)],['Critical chance',(cc*100).toFixed(1)+'%'],['Critical multiplier',cm.toFixed(2)+'x'],['Status chance',(sc*100).toFixed(1)+'%'],[melee?'Attack speed':'Fire rate',rate.toFixed(2)]);
  if(!melee)r.push(['Multishot',ms.toFixed(2)]);
  else if(build.cat!=='SentinelWeapons'){
    if(it.range)r.push(['Range',+Math.max(0,it.range+evoInfo(build,'range',a.form)+(t.Reach||0)).toFixed(2)+'m']);
    r.push(['Combo multiplier',combo+'x']);
    if(t['Initial Combo'])r.push(['Initial combo',Math.round(t['Initial Combo'])]);
    const own=it.comboDuration||5, last=Math.max(.1,own*(1+p('Combo Duration %'))+(t['Combo Duration']||0));
    r.push(['Combo duration',build.item==='Xoris'?'No limit':+last.toFixed(1)+'s']);
    if(t['Combo Count Chance'])r.push(['Combo count chance',signed(t['Combo Count Chance'])]);
    if(it.followThrough)r.push(['Follow through',Math.round(it.followThrough*100)+'%']);
    // Slide, slam and heavy attacks, as the game's Arsenal lists them: the export's own number for each, against the weapon's normal hit. The combo multiplies heavy attacks only.
    // A heavy bonus such as Killing Blow adds with damage mods. Base damage from a Genesis perk skips the heavy multiplier
    if((!build.attack||a.form)&&it.totalDamage&&base){
      const own=base-evo.dmg, over=k=>(it[k]||0)/it.totalDamage, heavy=over('heavyAttackDamage'), big=t['Melee Damage on Heavy Attack']||0;
      const bigger=scale?Math.max(0,scale+big/100*evo.times*link.times)/scale:1, each=n=>(n*own+evo.dmg)/base;
      const slide=it.slideAttack?(SLIDE[find(build.slots.find(s=>s.kind==='Stance')?.id)?.name]||over('slideAttack')):0;
      // Slams are one kind of damage, Impact or Blast, plus elements and Tau: only Impact mods raise the first. Condition Overload does nothing for them
      const co=sources.filter(x=>x.from==='Condition Overload').reduce((n,x)=>n+x.v,0)/100, plainScale=Math.max(0,scale-co*evo.times*link.times);
      const extra=[...elements.map(x=>x[1]/100),...['Blast','Radiation','Gas','Magnetic','Viral','Corrosive','Tau Damage'].map(p)].reduce((n,v)=>n+v,0)+(talons?.3:0);
      const slam=(n,impact,more)=>base*each(n)*Math.max(0,1+extra+(impact?p('Impact'):0))*(plainScale+more/100*evo.times*link.times)*link.again*(1+p('Slam Attack Damage')+slamSet(build));
      const m=math.melee={own:it.totalDamage};
      if(over('slamRadialDamage'))m.slam=slam(over('slamRadialDamage'),true,0);
      if(slide)m.slide=hit*each(slide);
      if(heavy>1||(heavy&&it.windUp))Object.assign(m,{heavy:hit*each(heavy)*bigger,times:heavy,bigger,big});
      if(m.heavy&&over('heavySlamRadialDamage'))m.heavySlam=slam(over('heavySlamRadialDamage'),false,big);
      for(const [k,v] of [['Slam attack',m.slam],['Slide attack',m.slide],['Heavy attack, no crit',m.heavy],['Heavy slam attack',m.heavySlam]])if(v)r.push([k,Math.round(v)]);
      if(m.heavy&&combo>1)r.push(['Heavy attack at '+combo+'x combo',Math.round(m.heavy*combo)]);
      if(m.heavy&&t['Heavy Attack Efficiency'])r.push(['Heavy attack efficiency',Math.round(Math.min(90,t['Heavy Attack Efficiency']))+'%']);
      if(m.heavy&&t['Heavy Attack Wind Up Speed'])r.push(['Heavy wind up speed',signed(t['Heavy Attack Wind Up Speed'])]);
    }
  }
  for(const k of ['Status Damage','Status Duration'])if(t[k])r.push([k[0]+k.slice(1).toLowerCase(),signed(t[k])]);
  for(const [k,v] of Object.entries(dmg))r.push([k+' per hit',+v.toFixed(1)]);
  r.push(['Total per hit',+hit.toFixed(1)]);
  if(!melee)r.push(['Total x multishot',+(hit*ms).toFixed(1)]); // what the game's Arsenal calls Total
  for(const f of ['Grineer','Corpus','Infested','Orokin','Murmur','Sentient','Techrot','Scaldra'])if(t['Damage to '+f])r.push(['Burst DPS vs '+f,Math.round(math.burst*(link.again+p('Damage to '+f))/link.again)]);
  return {r,skipped,feeds:link.feeds,calc:{t,sources,base,scale,dmg,hit,cc,sc,cm,rate,again:link.again,math}};
}


// ---------- screens ----------
const CDN='https://cdn.warframestat.us/img/';
function pic(x,cls){
  const urls=[x.wikiaThumbnail,x.imageName&&CDN+encodeURIComponent(x.imageName)].filter(Boolean);
  if(x.category!=='Mods'&&x.category!=='Arcanes')urls.reverse();
  if(x.art)urls.unshift(x.art);
  const i=el('img',null,cls); if(!urls.length)return el('span');
  i.alt='';i.loading='lazy';i.referrerPolicy='no-referrer';
  i.onerror=()=>urls.length?i.src=urls.shift():i.remove();i.src=urls.shift();return i;
}
const SYM={madurai:'Madurai V',vazarin:'Vazarin D',naramon:'Naramon \u2013',zenurik:'Zenurik =',unairu:'Unairu',penjaga:'Precept',umbra:'Umbra \u03a8',universal:'Omni'};
const polName=p=>SYM[p]||'no polarity';
const hasReactor=r=>isExaltedRole(r)||!!clawsOf(build(r))||L.items[r]?.reactor!==false;
// exalted melee weapons have their stance built in: the stance slot is locked and adds capacity
const lockedStance=()=>!!exItem(B.cat,B.item)&&B.cat==='Melee'&&!PSEUDO.includes(plain(B.item))&&plain(B.item)!=='Garuda Talons';
const kindName=k=>k==='Stance'&&clawsOf(B)?'Posture':k;
const locked=s=>s.kind==='Stance'&&lockedStance();
const builtIn=()=>lockedStance()?10:0;

const ROLES={frame:['Warframe',['Warframes']],primary:['Primary',['Primary']],secondary:['Secondary',['Secondary']],melee:['Melee',['Melee']],
  companion:['Companion',['Sentinels','Pets']],exalted1:['Exalted',['Primary','Secondary','Melee','Arch-Gun','Pets']],exalted2:['Exalted',['Primary','Secondary','Melee','Arch-Gun','Pets']],exalted3:['Exalted',['SentinelWeapons']],cweapon:['Companion weapon',['SentinelWeapons']],archgun:['Arch-gun',['Arch-Gun']],archmelee:['Arch-melee',['Arch-Melee']],
  archwing:['Archwing',['Archwing']],mech:['Necramech',['Necramechs']],mechgun:['Necramech arch-gun',['Arch-Gun']],mechex:['Exalted',['Arch-Gun','Arch-Melee']]};
const TABS={Warframe:['frame','primary','secondary','melee'],Companion:['companion','cweapon'],Archwing:['archwing','archgun','archmelee','mech','mechgun']};
let L={name:'My loadout',items:{}}, tab='Warframe', role='frame', swapRole=null, hover='frame', pins={};
// every screen is a browser history entry, so the mouse back / forward buttons work
let restoring=false;
const pageKey=s=>JSON.stringify(s,(k,v)=>['q','sort','n','y','back'].includes(k)?undefined:v);
function record(state){if(!restoring&&history.state&&pageKey(history.state)!==pageKey(state))history.pushState(state,'')}
const SCREENS=['arsenal','upgrade','incarnon','codex','live','news','chart'];
const show=id=>{for(const s of SCREENS)$(s).hidden=s!==id;
  if(id==='arsenal')record({s:'arsenal'});
  paintNav();
  const e=$(id);e.classList.remove('enter');void e.offsetWidth;e.classList.add('enter');clearTimeout(e.t);e.t=setTimeout(()=>e.classList.remove('enter'),1000)};
function restore(state){
  restoring=true;document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  if(state.s==='upgrade'&&build(state.role))openUpgrade(state.role);
  else if(state.s==='incarnon'&&evoData(build(state.role)))openEvo(state.role);
  else if(state.s==='codex')openCodex(state.cx);
  else if(['live','news','chart'].includes(state.s))openPage(state.s);
  else{show('arsenal');renderArsenal()}
  restoring=false;
}
addEventListener('popstate',e=>{if(!e.state)return;if(e.state.s==='guard')history.forward();else restore(e.state)});
const btn=(text,fn,cls)=>{const b=el('button',text,cls);b.onclick=e=>{e.stopPropagation();fn()};return b};
const configName=(e,i)=>e.names?.[i]||'Config '+(i<26?String.fromCharCode(65+i):i+1);
const build=r=>{const e=L.items[r];return e&&e.configs[e.active]};
const pickable=c=>D[c].filter(x=>x.type!=='Zaw Component'&&!/^Pet (Resource|Parts)$/.test(x.type)&&!x.bound).sort((a,b)=>a.name.localeCompare(b.name));
function equip(r,cat,name){
  shelve(r);const own=setEntry(r,cat,name);delete shelf[setKey(r,name)];delete pins[r];
  if(own){L.items[r]=own;return} // a weapon brings its configs along
  const c=fresh(cat,name); L.items[r]={active:0,names:[],configs:[c,structuredClone(c),structuredClone(c)]};
}
const TYPE={ // colour, glyph path after the game's own symbol, 1 when it is filled in
  impact:['#8fb3c9','M9.5 4.5 13 2.5 21.5 11 19.5 14.5 16 11 5.5 21.5 2.5 18.5 13 8z',1],puncture:['#c9c9a0','M5 2.5 19 21.5M5.6 16A8.6 4 -30 1 0 18.4 8A8.6 4 -30 1 0 5.6 16'],slash:['#e0605a','M4.5 2.5C3 12 10 20.5 21.5 21.5C13 18 8.5 12 8.5 4z',1],
  heat:['#ff8a3c','M12 3c1 5 7 7 6 12a6 6 0 0 1-12 0c0-3 2-4 3-7 2 2 3 3 3 5 1-3 1-6 0-10'],cold:['#7fd4ff','M12 2v20M3 7l18 10M21 7 3 17'],
  electricity:['#b98cff','M14.5 2 5 13.5h5.5l-2.5 8.5L19 9.5h-6z',1],toxin:['#6fd46f','M12 2.5a8.5 7.8 0 0 1 8.5 7.8c0 3-1.5 4.7-3.3 5.7v4.5h-2.7v-2.5h-1.5v2.5h-2v-2.5H9.5v2.5H6.8V16c-1.8-1-3.3-2.7-3.3-5.7A8.5 7.8 0 0 1 12 2.5zM8.6 8.8a2.2 2.4 0 1 0 .1 0zM15.3 8.8a2.2 2.4 0 1 0 .1 0z',1],
  blast:['#d9534f','M12 1L13.3 8.86L17.3 6.7L15.1 10.7L23 12L15.1 13.3L17.3 17.3L13.3 15.1L12 23L10.7 15.1L6.7 17.3L8.86 13.3L1 12L8.86 10.7L6.7 6.7L10.7 8.86z',1],radiation:['#e8d24a','M13.8 8.88L17.4 2.65A10.8 10.8 0 0 1 22.8 12L15.6 12A3.6 3.6 0 0 0 13.8 8.88zM13.8 15.1L17.4 21.4A10.8 10.8 0 0 1 6.6 21.4L10.2 15.1A3.6 3.6 0 0 0 13.8 15.1zM8.4 12L1.2 12A10.8 10.8 0 0 1 6.6 2.65L10.2 8.88A3.6 3.6 0 0 0 8.4 12zM12 10.2a1.8 1.8 0 1 0 .1 0z',1],
  gas:['#4fc7a5','M5 9a7 6.5 0 0 1 14 0v4l-3.5 6h-7L5 13zM8.8 8.5a1.5 1.5 0 1 0 .1 0M15.1 8.5a1.5 1.5 0 1 0 .1 0M12 13.5a2 2 0 1 0 .1 0'],magnetic:['#6f8cff','M21 4.5H11a7.5 7.5 0 0 0 0 15h10V15H11a3 3 0 0 1 0-6h10zM17 4.5V9M17 15v4.5'],
  viral:['#d46fc0','M6 13 13 6a3.5 3.5 0 0 1 5 5L11 18a3.5 3.5 0 0 1-5-5zM8.5 10.5 6.5 8.5M12 7 10 5M18.5 6 20.5 4M19 9.5l2.5.5M15.5 13.5l2 2M12.5 17l1.5 2.5M5.5 18.5l-2 2M5 14.5 2.5 14M11.5 12.5h.1'],corrosive:['#a8d043','M12 2C15 6 16.5 8 16.5 10.2a4.5 4.5 0 0 1-9 0C7.5 8 9 6 12 2zM2.5 9.5h3.5c0 9.5 12 9.5 12 0h3.5c0 16-19 16-19 0z',1],
  tau:['#ff6fa8','M12 8.5l2.5 3.5-2.5 3.5-2.5-3.5zM8 6.5a7 7 0 0 0 0 11M16 6.5a7 7 0 0 1 0 11M12 2v2.5M12 19.5V22M1.5 12h1.5M21 12h1.5M4 4l1.5 1.5M20 4l-1.5 1.5M4 20l1.5-1.5M20 20l-1.5-1.5'],bind:['#c9a3ff','M12 10Q8.24 4.94 15.9 2.45M13.7 11Q16.2 5.22 22.2 10.6M13.7 13Q20 12.3 18.3 20.1M12 14Q15.8 19.1 8.14 21.5M10.3 13Q7.76 18.8 1.8 13.4M10.3 11Q4 11.7 5.66 3.88'],
  marrow:['#ff9db5','M12 0.7L14 3.52L15.9 4.25L19.3 3.34L18.9 6.76L20 8.6L23.1 10L20.7 12.5L20.3 14.5L21.8 17.6L18.4 17.9L16.7 19.3L15.9 22.6L13.1 20.6L10.9 20.6L8.14 22.6L7.26 19.3L5.64 17.9L2.21 17.7L3.68 14.5L3.31 12.5L0.872 10L3.99 8.6L5.05 6.76L4.74 3.34L8.05 4.25L10 3.52zM12 5.4a6.6 6.6 0 1 0 .1 0zM12.5 7.6a4.4 4.4 0 1 1-4.9 5.6c1.8 1.1 4.2.5 4.7-1.3.4-1.6-.7-2.9-2.3-2.7.6-.9 1.5-1.5 2.5-1.6z',1],rend:['#ff5f7a','M12 2.5a9.5 9.5 0 1 0 .1 0M6.5 9c3-2.5 6 2 11-1.5M6 13.2c4-2.5 7 2 12-1.5M8.5 17c2.5-1.5 4.5 1 7.5-1'],void:['#9a8cff','M14 1.5C8.5 6 8.5 9 12.5 12.5C15.5 15.2 14.5 18 10.5 22.5C18 19.5 19 14.5 15 11C12.3 8.5 12.3 5.5 14 1.5zM9.5 7.5C5.5 11.5 6 16.5 9.5 19C8.8 16 9.2 14 11.2 12.2C9.8 10.8 9.3 9.5 9.5 7.5z',1]};
const PAIR={blast:['heat','cold'],radiation:['heat','electricity'],gas:['heat','toxin'],magnetic:['cold','electricity'],viral:['cold','toxin'],corrosive:['electricity','toxin'],bind:['impact','tau'],marrow:['puncture','tau'],rend:['slash','tau']};
function glyph(k){
  const [c,d,solid]=TYPE[k], s=el('span',null,'st');s.title=k;
  s.innerHTML='<svg viewBox="0 0 24 24" fill="'+(solid?c:'none')+'" stroke="'+c+'" stroke-width="'+(solid?.8:2)+'" fill-rule="evenodd" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';return s;
}
function statLabel(k){
  const td=el('td'), type=k.endsWith(' per hit')&&k.slice(0,-8);
  if(!TYPE[type]){td.textContent=AB_KEYS.includes(k)?AB_SHORT(k):k;return td}
  td.append(glyph(type),el('span',type[0].toUpperCase()+type.slice(1),'tname'));
  if(PAIR[type])td.append(' (',glyph(PAIR[type][0]),' + ',glyph(PAIR[type][1]),')');
  return td;
}
// what a stat reads with nothing equipped, so mods that lower it can show red and ones that raise it green
const bare=b=>({...b,bare:true,custom:'',helminth:null,slots:b.slots.map(s=>({...s,id:null}))});
function effect(k,v,base){
  const d=parseFloat(v)-parseFloat(base??0);
  return !d||Number.isNaN(d)?'':(d>0)!==(k==='Reload')?'buff':'nerf';
}
function statTable(b){
  const t=el('table'), now=b&&results(b); if(!now)return t;
  const base=$('upgrade').hidden?null:new Map(results(bare(b)).r);
  const old=pins[role]&&pins[role].item===b.item?results(pins[role]):null;
  if(gamePanel(b))return weaponTable(b,now,base,!$('upgrade').hidden&&old);
  for(const [k,v,big] of now.r){if(!base&&/^(Combo|Initial combo|Heavy attack)/.test(k))continue; // the Arsenal panel has no combo box, so it keeps to the short list
    if(k===AB_KEYS[0]){const h=el('tr'),th=el('th','Ability');th.colSpan=2;h.append(th);t.append(h)}
    const tr=el('tr'),td=el('td',v.toLocaleString(),big?'big':'');
    const prev=!$('upgrade').hidden&&old?.r.find(x=>x[0]===k)?.[1];
    if(typeof v==='number'&&typeof prev==='number'&&prev){const c=(v/prev-1)*100;td.append(el('div',(c>=0?'+':'')+c.toFixed(1)+'% vs pinned',c<0?'bad':'good'))}
    if(base){const c=effect(k,v,base.get(k));if(c)td.classList.add(c)}
    const lab=statLabel(k);if(k==='Armor'&&b.cat==='Warframes'&&L.focus==='Unairu'){const f=focusMark('Unairu');f.title='200 of this is Stone Skin, from the Unairu focus school';lab.append(' ',f)}
    tr.append(lab,td);modRow(tr,k,k);t.append(explain(tr,lab.firstChild.textContent,k))}
  return t;
}
// the frame's own weapons and companions appear under it, and follow it when you swap frames
const isExaltedRole=r=>r.startsWith('exalted')||r==='mechex';
function syncExalted(){
  syncMech();
  const b=build('frame'), ids=(b&&D.Warframes.find(x=>x.name===b.item)?.exalted)||[];
  const list=ids.flatMap(id=>['Primary','Secondary','Melee','Arch-Gun','Pets'].flatMap(c=>D[c].filter(x=>x.uniqueName===id).map(x=>[c,x.name])));
  // Venari and Laika bring a weapon of their own
  for(const [c,name] of [...list])if(c==='Pets'){const w=ownWeapon(D.Pets.find(x=>x.name===name));if(w)list[2]=['SentinelWeapons',w.name]}
  for(const [i,r] of ['exalted1','exalted2','exalted3'].entries()){
    const want=list[i], have=build(r);
    if(!want){shelve(r);delete L.items[r];delete pins[r];if(hover===r)hover='frame'}
    else if(!have||have.item!==want[1]||have.cat!==want[0])equip(r,want[0],want[1]);
  }
  TABS.Warframe=['frame','primary','secondary','melee',...['exalted1','exalted2','exalted3'].filter(r=>L.items[r])];
}
function renderArsenal(){
  syncExalted();
  paintName();
  $('tabs').replaceChildren(...Object.keys(TABS).map(t=>btn(t,()=>{tab=t;hover=TABS[t][0];renderArsenal()},t===tab?'on':'')));
  $('cards').replaceChildren(...TABS[tab].flatMap(r=>{
    const b=build(r), c=el('div',null,'card'+(r===hover?' on':''));
    c.tabIndex=0;
    if(b)c.append(pic(evoLook(b),'art'));
    c.append(el('small',ROLES[r][0]),el('b',b?b.item:'Empty'),el('small',b?configName(L.items[r],L.items[r].active)+' · '+b.slots.filter(s=>s.id).length+' equipped':'Choose Swap'));
    const m=el('div',null,'menu');if(!isExaltedRole(r))m.append(btn('SWAP',()=>openSwap(r)));
    if(b){m.append(btn('UPGRADE',()=>openUpgrade(r)));c.ondblclick=()=>openUpgrade(r)}
    c.append(m);
    c.onmouseenter=c.onfocusin=c.onclick=()=>{if(hover===r)return;hover=r;[...$('cards').children].forEach(x=>x.classList.toggle('on',x===c));preview()};
    return CARDHEAD[r]?[el('h3',CARDHEAD[r],'cardhead'),c]:[c]}));
  renderEvos();
  preview();
}
function preview(){
  const b=build(hover), P=$('preview'), S=$('model'); P.replaceChildren(); S.replaceChildren(); if(!b)return;
  role=hover;B=b;
  const it=item(), e=L.items[role];
  S.append(pic(evoLook(b),'model'));
  const about=el('p',clean(it.description||''),'dim');about.title=about.textContent;
  P.append(el('h2',b.item),about);
  if(role==='frame')P.append(el('span','Archon shards: '+frameShards().filter(Boolean).length+' / 5','chip'),shardRow());
  P.append(statTable(b));
  if(needParts(b))P.append(el('p','Pick its parts under Upgrade to see health, shields and armor.','dim'));
  if(statusRoles().length)P.append(statusSection());
}
// favourites: kept with the app's other settings, by game id so a name change does not lose them
let favs=new Set();try{const v=JSON.parse(localStorage.getItem('favourites'));if(Array.isArray(v))favs=new Set(v)}catch{}
function heart(x){
  const on=favs.has(x.uniqueName), b=btn('',()=>{
    favs[favs.has(x.uniqueName)?'delete':'add'](x.uniqueName);
    try{localStorage.setItem('favourites',JSON.stringify([...favs]))}catch{say('Could not save that favorite')}
    const top=$('swap').scrollTop;renderSwap();$('swap').scrollTop=top;
  },'heart'+(on?' on':''));
  b.title=on?'Remove from favorites':'Add to favorites';b.setAttribute('aria-label',b.title+': '+x.name);b.setAttribute('aria-pressed',on);
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5 15.6 2.5 12 2.5 8.4A5 5 0 0 1 12 6.2a5 5 0 0 1 9.5 2.2c0 3.6-2.5 7.2-9.5 12.1z"/></svg>';
  return b;
}
function openSwap(r){swapRole=r;$('swapq').value='';$('swaptitle').textContent='Swap '+ROLES[r][0].toLowerCase();renderSwap();$('swap').showModal();$('swapq').focus()}
function renderSwap(){
  const q=$('swapq').value.toLowerCase(), all=ROLES[swapRole][1].flatMap(c=>pickable(c).map(x=>[c,x])).filter(([c,x])=>x.name.toLowerCase().includes(q)&&swapFits(swapRole,c,x));
  all.sort(([,a],[,b])=>favs.has(b.uniqueName)-favs.has(a.uniqueName)); // stable, so each group stays in name order
  $('swapcount').textContent=all.length+' items';
  $('swapgrid').replaceChildren(...all.map(([c,x])=>{const d=btn(x.name,()=>{equip(swapRole,c,x.name);if(swapRole==='companion')followPet();if(swapRole==='mech')giveMechGun();hover=swapRole;$('swap').close();renderArsenal()},'tile');
    d.prepend(pic(x,'thumb'));d.append(el('small',(x.type||c)+(x.masteryReq?' · MR '+x.masteryReq:'')));
    const w=el('div',null,'tilewrap');w.append(d,heart(x));return w}));
}
function openUpgrade(r){
  role=r;record({s:'upgrade',role:r});B=build(r);sel=Math.max(0,B.slots.findIndex(s=>s.kind==='Mod'));
  $('search').value='';$('polf').value='';typePick='';show('upgrade');$('notes').value=B.notes;$('custom').value=B.custom;
  $('attack').replaceChildren(...(isWep()?attacks(item()):[]).map((a,i)=>new Option(a.name,i)));
  $('attack').value=B.attack||0;$('attackrow').hidden=!isWep();render();
}
function renderConfigs(){
  const e=L.items[role]; e.names=e.names||[];
  const redo=()=>openUpgrade(role);
  const add=btn('+',()=>{e.configs.push(blankConfig(B));e.names[e.configs.length-1]='';e.active=e.configs.length-1;redo();say('New empty config')});
  add.title='New empty config';add.setAttribute('aria-label','New empty config');add.disabled=e.configs.length>=20;
  const del=btn('Delete',()=>{if(!confirm('Delete "'+configName(e,e.active)+'"?'+(isShared(B.cat)?' Every loadout with '+B.item+' loses it once you save.':'')))return;e.configs.splice(e.active,1);e.names.splice(e.active,1);e.active=Math.max(0,e.active-1);redo()});
  del.disabled=e.configs.length<2;
  $('configs').replaceChildren(...e.configs.map((c,i)=>{const b=btn(configName(e,i),()=>{e.active=i;redo()},e.active===i?'on':'');b.ondblclick=()=>renameConfigs(i);return b}),add,del,configTools());
}
// --- drag and drop ---
let drag=null;
function canDrop(m,i){
  const s=B.slots[i], arc=ARC.includes(m);
  if(locked(s))return false;
  if(arc!==(s.kind==='Arcane'))return false;
  if(!takes(m,s.kind))return false;
  return !B.slots.some((x,n)=>n!==i&&n!==drag?.from&&same(find(x.id),m));
}
function drop(i){
  const d=drag, to=B.slots[i]; drag=null; if(!d)return;
  const m=find(d.id); if(!m||d.from===i)return;
  if(!canDrop(m,i)&&d.from===undefined){say(m.name+' does not fit that slot');return}
  if(d.from===undefined){to.id=m.uniqueName;to.rank=m.levelStats.length-1}
  else{const from=B.slots[d.from], other=find(to.id);
    const ok=(x,slot)=>ARC.includes(x)===(slot.kind==='Arcane')&&takes(x,slot.kind);
    if(!ok(m,to)||(other&&!ok(other,from))){say('Those cannot trade places');return}
    [from.id,to.id]=[to.id,from.id];[from.rank,to.rank]=[to.rank,from.rank];}
  sel=i;render();
}
function draggable(node,info){node.draggable=true;
  node.ondragstart=e=>{drag=info;hidePop();e.dataTransfer.setData('text/plain',info.id);e.dataTransfer.effectAllowed='move';setTimeout(()=>{if(drag)paintSlots(find(info.id))},0)};
  node.ondragend=()=>{drag=null;document.querySelectorAll('.slot').forEach(x=>x.classList.remove('over','match','clash','cant','open'))};}
// ---- game-style mod cards ----
const POLPATH={madurai:'M4 5l3 1 5 12 8-14',vazarin:'M8 5v14c13-1 13-13 0-14M4 12h4',naramon:'M4 11h16M4 11v4',zenurik:'M5 9h14M5 15h14',
  unairu:'M12 4a8 8 0 1 0 .1 0M7 12h10',penjaga:'M5 5.6 11 3v14.1l2.5 1.4-6 2.5-.3-14.3ZM14 9.7l4.9-1.6v4.5L14 14.5Z',umbra:'M12 3v18M5 6c0 11 14 11 14 0',universal:'M12 4a8 8 0 1 0 .1 0M12 11v2'};
const polMatch=(m,pol)=>!!pol&&(pol===m.polarity||(pol==='universal'&&m.polarity!=='umbra'));
function polGlyph(p){const e=el('span',null,'pg');e.title=polName(p);
  const solid=p==='penjaga'; // drawn as a filled shape, like the game's
  e.innerHTML='<svg viewBox="0 0 24 24" fill="'+(solid?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(solid?.5:2.6)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(POLPATH[p]||'')+'"/></svg>';return e}
function face(m,rank,cost,state){ // art fills the card, name on a plate, drain top right
  const f=el('div',null,'face '+(m.rarity||'')), art=pic(m,'art-fill');art.draggable=false;f.append(art);
  if(cost!==null){const d=el('span',null,'drain '+state);d.append(String(Math.abs(cost))+(cost<0?'+':''),polGlyph(m.polarity));f.append(d)}
  const plate=el('div',null,'plate');plate.append(el('b',m.name),el('small',m.unreleased?'Never released, not counted':statsAt(m,rank).join(' \u00b7 ')));
  const pips=el('i',null,'pips');for(let n=0;n<m.levelStats.length-1;n++)pips.append(el('u',null,n<rank?'on':''));
  f.append(plate,pips);return f;
}
let popTimer;
function hidePop(){clearTimeout(popTimer);$('pop').hidden=true}
function popOn(node,m,rank){
  node.onmouseenter=()=>{clearTimeout(popTimer);popTimer=setTimeout(()=>{if(drag||!node.isConnected)return;
    const p=$('pop'), img=pic(m,'popimg');img.loading='eager';
    p.className=m.rarity||'';p.replaceChildren(img,el('b',m.name),...statsAt(m,rank).map(t=>el('p',t)),...coachWhy(node),el('small','Rank '+rank+' / '+(m.levelStats.length-1),'dim'));p.hidden=false;
    const place=()=>{const r=node.getBoundingClientRect(), w=p.offsetWidth, h=p.offsetHeight;
      p.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';
      p.style.top=Math.max(8,Math.min(innerHeight-h-8,r.top+r.height/2-h/2))+'px'};
    place();img.onload=place},250)};
  node.onmouseleave=hidePop;
}
function lockedSlot(s,i){
  const d=el('div',null,'slot mslot full locked'), f=el('div',null,'face'), art=pic(item(),'art-fill'), tag=el('span','+10','drain match'), plate=el('div',null,'plate');
  d.dataset.i=i;d.style.gridArea=gridArea(s,i);art.draggable=false;
  plate.append(el('b',B.item),el('small','Built-in stance'));f.append(art,tag,plate);
  d.append(el('div',null,'polrow'),f,el('div',null,'ctl'));return d;
}
function hidePols(){$('polmenu')?.remove()}
// change one slot's polarity; every polarity added counts as a forma, putting the factory one back refunds one
function setSlotPol(i,p){
  const factory=fresh(B.cat,B.item).slots[i].pol, was=B.slots[i].pol, it=L.items[role];
  if(p===was)return;
  setPols({[i]:p});
  it.forma=Math.max(0,(it.forma||0)+(p&&p!==factory?1:was!==factory?-1:0));
  render();
}
function polButton(s,i,state){
  const b=el('button',null,'polbadge '+state);b.title='Slot polarity: '+polName(s.pol);b.setAttribute('aria-label',b.title);
  b.append(s.pol?polGlyph(s.pol):el('span','\u2013','pg'),el('span','\u25BE','caret'));
  b.onclick=e=>{e.stopPropagation();hidePop();const open=$('polmenu')?.dataset.i===String(i);hidePols();if(open)return;
    const m=el('div',null,'menu');m.id='polmenu';m.dataset.i=i;
    for(const p of POL.filter(p=>p===s.pol||polsFor(B).includes(p))){const o=btn('',()=>{hidePols();setSlotPol(i,p)},p===s.pol?'on':'');o.append(p?polGlyph(p):el('span','\u2013','pg'),el('span',polTitle(p)));m.append(o)}
    document.body.append(m);const r=b.getBoundingClientRect();
    m.style.left=Math.max(8,Math.min(innerWidth-m.offsetWidth-8,r.right-m.offsetWidth))+'px';
    m.style.top=Math.max(8,Math.min(innerHeight-m.offsetHeight-8,r.bottom+2))+'px';};
  return b;
}
addEventListener('click',e=>{if(!$('polmenu')?.contains(e.target))hidePols()});
addEventListener('keydown',e=>{if(e.key==='Escape')hidePols()});
function modSlot(s,i){
  if(locked(s))return lockedSlot(s,i);
  const m=find(s.id), d=el('div',null,'slot mslot'+(m?' full':'')+(i===sel?' sel':''));d.dataset.i=i;
  if(!sideExilus(s))d.style.gridArea=gridArea(s,i);
  d.onclick=()=>{sel=i;$('search').value='';$('type').value='';render();$('search').focus()};
  dropTarget(d,i);removable(d,s,i);
  const top=el('div',null,'polrow'), state=m&&s.pol?(polMatch(m,s.pol)?'match':'clash'):'';
  top.append(polButton(s,i,state));
  d.append(top);
  if(m){const f=face(m,s.rank,drain(s),state);draggable(f,{id:s.id,from:i});popOn(f,m,s.rank);
    const row=el('div',null,'ctl'), max=m.levelStats.length-1;
    row.append(btn('\u2212',()=>{s.rank=Math.max(0,s.rank-1);render()}),el('small',s.rank+'/'+max),btn('+',()=>{s.rank=Math.min(max,s.rank+1);render()}),btn('\u2715',()=>{s.id=null;sel=i;render()}),...(m.riven?[btn('Edit',()=>rivenEditor(m))]:[]));
    d.append(f,row);}
  else{const f=el('div',null,'face empty');f.append(el('b',s.id?'Missing from data':s.kind==='Mod'?'':kindName(s.kind)));if(s.pol){const c=el('span',null,'drain');c.append(polGlyph(s.pol));f.append(c)}d.append(f,el('div',null,'ctl'))}
  return d;
}
function removable(d,s,i){d.oncontextmenu=e=>{e.preventDefault();if(!s.id)return;s.id=null;sel=i;hidePop();render()}}
function dropTarget(d,i){
  d.ondragover=e=>{if(drag){e.preventDefault();d.classList.add('over')}};
  d.ondragleave=()=>d.classList.remove('over');
  d.ondrop=e=>{e.preventDefault();d.classList.remove('over');drop(i)};
}
// while dragging: green where the polarity matches, red where it clashes, faded where it cannot go
function paintSlots(m){
  for(const d of document.querySelectorAll('#slots .slot,#arcanes .slot')){
    const i=+d.dataset.i, s=B.slots[i];
    d.classList.add(!canDrop(m,i)?'cant':s.kind!=='Arcane'&&s.pol?(polMatch(m,s.pol)?'match':'clash'):'open');
  }
}
function card(s,i){
  if(s.kind!=='Arcane')return modSlot(s,i);
  const m=find(s.id), d=el('div',null,'slot '+(m?'full '+(m.rarity||''):'')+(i===sel?' sel':''));
  d.dataset.i=i;
  d.onclick=()=>{sel=i;$('search').value='';$('type').value='';render();$('search').focus()};
  const cost=m&&s.kind!=='Arcane'?drain(s):null;
  if(m){draggable(d,{id:s.id,from:i});popOn(d,m,s.rank)}
  dropTarget(d,i);removable(d,s,i);
  d.append(el('small',s.kind+(cost!==null?' · '+Math.abs(cost)+(cost<0?' gained':''):'')));
  if(m){const art=pic(m,'mimg');art.draggable=false;d.append(art,el('b',m.name),el('small',m.unreleased?'Never released, not counted':statsAt(m,s.rank).join(' · '),'stats'));
    const row=el('div',null,'ctl'), max=m.levelStats.length-1;
    row.append(btn('−',()=>{s.rank=Math.max(0,s.rank-1);render()}),el('small',s.rank+'/'+max),btn('+',()=>{s.rank=Math.min(max,s.rank+1);render()}),btn('✕',()=>{s.id=null;sel=i;render()}));
    d.append(row);}
  else d.append(el('b',s.id?'Missing from data':'Empty','dim'));
  if(s.kind!=='Arcane')d.append(el('small',polName(s.pol),'pol'));
  return d;
}
function place(m){
  const type=m.levelStats&&$('type').value;
  if(type&&!(B.slots[sel].kind===type||(type==='Mod'&&B.slots[sel].kind==='Exilus'&&fits(m,'Exilus')))){
    const empty=B.slots.findIndex(x=>x.kind===type&&!x.id);sel=empty>=0?empty:B.slots.findIndex(x=>x.kind===type)}
  const s=B.slots[sel];if(locked(s)){say('That stance is built in');return}s.id=m.uniqueName;s.rank=m.levelStats.length-1;
  const n=B.slots.findIndex((x,i)=>i>sel&&!x.id&&x.kind===s.kind);if(n>=0)sel=n;
  $('search').value='';hidePop();render();$('search').focus();
}
function renderList(){
  fillPolFilter();
  $('type').querySelector('[value=Stance]').textContent=kindName('Stance')+' mods';
  for(const o of $('type').options)o.disabled=!!o.value&&!B.slots.some(x=>x.kind===o.value);
  if($('type').selectedOptions[0]?.disabled)$('type').value='';
  const kind=$('type').value||B.slots[sel].kind, arc=kind==='Arcane', picking=pickWorks(kind), q=$('search').value.toLowerCase(), pf=$('polf').value, rare=$('rarity').value;
  const used=B.slots.filter((x,i)=>x.id&&!(i===sel&&x.kind===kind)).map(x=>find(x.id));
  const max=m=>m.levelStats.length-1; let list=(arc?ARC:[...RIVENS,...MODS]).filter(m=>takes(m,kind)&&!used.some(u=>same(u,m))&&(!pf||m.polarity===pf)&&(!rare||m.rarity===rare)&&coachFilter(m)&&(!picking||typeRank(m)>=0)&&(m.name+' '+statsAt(m,max(m)).join(' ')).toLowerCase().includes(q));
  const mode=$('sort').value;
  if(mode==='prime')list=list.filter(m=>/^Primed /.test(m.name)||m.isPrime);
  if(mode==='rank')list.sort((a,b)=>max(b)-max(a)||a.name.localeCompare(b.name));
  else if(mode==='drain')list.sort((a,b)=>Math.abs(b.baseDrain||0)+max(b)-Math.abs(a.baseDrain||0)-max(a));
  else list.sort((a,b)=>a.name.localeCompare(b.name));
  if(picking){const at=new Map(list.map(m=>[m,typeRank(m)]));list.sort((a,b)=>at.get(a)-at.get(b))} // the picked type first, then each part of it
  if(!arc)list.sort((a,b)=>!!b.riven-!!a.riven); // your rivens first, the rest as sorted
  $('rivens').hidden=!rivenKind();
  $('picktitle').textContent=(arc?'Arcanes':kind==='Mod'?'Mods':kindName(kind)+' mods')+' ('+list.length+')';
  $('list').replaceChildren(...list.map(m=>{const d=btn('',()=>place(m),'mod '+(m.rarity||''));
    const f=face(m,max(m),arc?null:(kind==='Aura'||kind==='Stance'?-1:1)*(Math.abs(m.baseDrain||0)+max(m)),'');
    draggable(d,{id:m.uniqueName});popOn(d,m,max(m));d.append(f);return d}));
  paintPick(picking,list.length);
}
function setValence(v){for(const c of L.items[role].configs)c.valence=v?{...v}:null;B=build(role)}
function renderValence(){
  const box=$('valence');box.hidden=!adversary(B.item);if(box.hidden)return renderParts(box);
  const type=el('select'), pct=el('input',null,'num');
  type.append(new Option('None',''),...VALENCE.map(v=>new Option(v[0].toUpperCase()+v.slice(1),v)));type.value=B.valence?.type||'';
  Object.assign(pct,{type:'number',min:25,max:60,step:0.1,value:B.valence?.pct??60});
  const set=()=>{const n=Math.min(60,Math.max(25,+pct.value||60));setValence(type.value?{type:type.value,pct:+n.toFixed(1)}:null);renderStats()};
  type.onchange=pct.onchange=set;
  box.replaceChildren(el('h3','Valence bonus'),type,' ',pct,' %');
}
function valenceScreen(){
  const have=B.valence;
  screen('Select Damage Type','Changes the element. Your percentage stays.',tiles(VALENCE.map(v=>[v[0].toUpperCase()+v.slice(1),have?.type===v?'Current':'',()=>{setValence({type:v,pct:have?.pct??60});closeAct()},glyph(v)])),[btn('Cancel',actions)]);
}
function renderStats(){
  const used=B.slots.reduce((n,s)=>n+Math.max(0,drain(s)),0), cap=ownCapacity()+builtIn()+B.slots.reduce((n,s)=>n+Math.max(0,-drain(s)),0);
  $('captext').textContent=(cap-used)+' / '+cap;$('capbar').style.width=Math.min(100,used/cap*100)+'%';$('cap').className=used>cap?'bad':'';
  const table=statTable(B);$('out').replaceChildren(table);
  if(isSuit(B.cat)){const tr=el('tr'),td=el('td'), res=results(B);td.colSpan=2;td.append(abilityBreakdown(res.abilityLog),...(B.cat==='Warframes'?[shardSummary()]:[]));tr.append(td);
    table.rows[res.r.findIndex(x=>x[0]===AB_KEYS[0])+AB_KEYS.length].after(tr)}
  if(adversary(B.item)&&!B.valence)$('out').prepend(el('p','Pick your valence bonus above so the damage is right.','bad'));
  if(needParts(B))$('out').prepend(el('p','Pick its parts above to see its health, shields and armor.','bad'));
  const melee=isMelee(B);$('combolab').hidden=!usesCombo(B)&&!tandem(B);$('combo').max=isMelee(B)?comboRule(B).max:13;
  // Condition Overload on melee; a few gun mods (Galvanized) count statuses too
  $('statuslab').hidden=!melee&&!evoCountsStatuses(B)&&!B.slots.some(s=>{const m=find(s.id);return m&&/per Status Type/i.test(statsAt(m,s.rank).join(' '))});
  const now=results(B);const odd=petMisfits();if(odd.length)$('out').prepend(el('p','The game does not let you put '+odd.join(', ')+' here.','bad'));$('out').append(...feedList(now));if(now.skipped.length){$('out').append(el('h3','Not counted'));now.skipped.forEach(x=>$('out').append(marked('p',x,'dim')))}
  paintPick(!!typePick&&!$('typechip').hidden,1);
  renderCoach();
}
function renderForma(){
  const e=L.items[role], b=btn('Forma: '+(e.forma||0),()=>{const v=prompt('How many forma on '+B.item+'?',e.forma||0);if(v!==null&&/^\d{1,3}$/.test(v.trim())){e.forma=+v;B.cat==='Necramechs'?render():renderForma()}},'chip');
  b.title='Goes up each time you add a polarity. Click to type the real number.';
  if(B.cat==='Necramechs'){b.textContent+=' \u00b7 rank '+mechRank(e.forma);b.title+=' Each forma raises a Necramech\'s top rank by 2, up to 40, for more capacity.'}$('formacount').replaceChildren(b);
}
function renderReactor(){
  if(isExaltedRole(role)||clawsOf(B)){$('formas').replaceChildren(el('span',B.cat==='Pets'?'Reactor built in':'Catalyst built in'+(builtIn()?', stance +10':''),'dim'));return}
  const rn=isItemReactor(), lab=el('label',null,'switch'), box=el('input');box.type='checkbox';box.checked=hasReactor(role);
  box.onchange=()=>{L.items[role].reactor=box.checked;render()};
  lab.append(icon('reactor','Orokin '+rn),el('span','Orokin '+rn),box,el('i'));$('formas').replaceChildren(lab);
}
// passives that reach the warframe or its weapons; values from the Warframe wiki, max rank
const FOCUS={
  Madurai:[['Phoenix Talons','+30% physical damage on weapons','counted with Conditional bonuses on'],['Power Transfer','+50% casting speed for 20s after transferring back']],
  Vazarin:[['Mending Unity','+25m affinity range'],['Mending Soul','First 4 revives are instant, later ones 100% faster']],
  Naramon:[['Power Spike','Melee combo drains 5 at a time instead of resetting'],['Affinity Spike','+45% melee affinity']],
  Unairu:[['Stone Skin','+200 armor',true]],
  Zenurik:[['Energy Pulse','Energy pickups give 50% more over 5s'],['Inner Might','One ability cast costs no energy, every 60s']]};
// the schools' own symbols, redrawn as lines so they stay sharp next to small text
const FOCUSPATH={Madurai:'M95 76C82 58 32 58 30 98c-1 26 22 40 44 40 36 0 24-40 44-62 14-15 52-14 52 22 0 40-48 50-64 24M95 76c-6 16-10 32-25 31-18-1-17-29 1-28 10 1 14 10 12 16M106 122c6-16 8-31 22-31 18 0 18 29 1 29-10 0-15-8-13-15',
Vazarin:'M41 84C58 36 112 32 142 65M51 102c28-44 100-38 108 13M56 97c42-10 82 26 38 62',
Naramon:'M99 168V122M38 56l61 62 62-62M38 91l61 42 62-42M70 50l29 30 29-30M99 48v1',
Unairu:'M100 48v102M100 48L46 125l54 25 54-25ZM75 58 32 105l21 2M125 58l43 47-21 2M75 58l6 12M125 58l-6 12',
Zenurik:'M41 70 16 100l25 30 23-30ZM159 70l-23 30 23 30 25-30ZM67 74h66M82 100h36M67 126h66'};
function focusMark(school,text){ // the symbol alone, or with "Madurai focus" beside it
  const e=el('span',null,'fmark');e.title=school+' focus school';
  e.innerHTML='<svg viewBox="10 28 180 148" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+FOCUSPATH[school]+'"/></svg>';
  if(text)e.append(school+' focus');else{e.setAttribute('role','img');e.setAttribute('aria-label',e.title)}return e}
// text that names a focus passive gets its school's mark right after the name, wherever the app says it
const FOCUSOF=Object.fromEntries(Object.entries(FOCUS).flatMap(([school,list])=>list.map(x=>[x[0],school])));
const FOCUSNAME=new RegExp('('+Object.keys(FOCUSOF).join('|')+')');
function marked(tag,text,cls){
  const e=el(tag,null,cls);
  for(const part of String(text).split(FOCUSNAME)){if(part)e.append(part);if(Object.hasOwn(FOCUSOF,part))e.append(' ',focusMark(FOCUSOF[part],1))}
  return e}
function renderFocus(){
  $('focus').hidden=TABS.Archwing.includes(role);if($('focus').hidden)return; // focus schools do nothing for these numbers
  const pickf=el('select'), list=el('div');
  pickf.append(new Option('None',''),...Object.keys(FOCUS).map(k=>new Option(k,k)));pickf.value=FOCUS[L.focus]?L.focus:'';
  pickf.onchange=()=>{L.focus=pickf.value;renderFocus();renderStats()};
  for(const [n,text,counted] of FOCUS[L.focus]||[]){const p=el('p');p.append(el('b',n),' '+text,el('small',counted===true?'counted in stats':counted||'not a stat, not counted',counted?'good':'dim'));list.append(p)}
  const h=el('h3','Focus school');if(FOCUS[L.focus])h.append(' ',focusMark(L.focus));
  $('focus').replaceChildren(h,pickf,list);
}
function render(){
  $('title').textContent='Upgrades / '+B.item;
  hidePop();hidePols();if(B.slots[sel]&&locked(B.slots[sel]))sel=B.slots.findIndex(x=>x.kind==='Mod');renderReactor();renderForma();renderAbilities();renderFocus();
  renderConfigs();
  $('upgrade').style.setProperty('--n',columns());$('slots').style.gridTemplateColumns='repeat('+columns()+',minmax(0,var(--cw,1fr)))';
  $('slots').replaceChildren(...B.slots.map((s,i)=>s.kind==='Arcane'||sideExilus(s)?null:card(s,i)).filter(Boolean));
  const side=[...B.slots.map((s,i)=>s.kind==='Arcane'?card(s,i):null),...B.slots.map((s,i)=>sideExilus(s)?card(s,i):null)].filter(Boolean);
  $('arcanes').replaceChildren(...side);$('arcanes').hidden=!side.length;
  document.querySelector('.up').classList.toggle('noside',!side.length);
  renderValence();renderEvoChip();renderStats();renderList();
}
const post=async(u,b)=>{const r=await fetch(u,{method:'POST',headers:H,body:JSON.stringify(b)}),j=await r.json();if(!r.ok)throw Error(j.error);return j};
const say=m=>{$('status').textContent=m;clearTimeout(say.t);say.t=setTimeout(()=>$('status').textContent='',5000)};
// newest game data, checked every time the app opens; only downloaded when there is something new
let pull=null;
const pullData=()=>{pull=post('/api/update',{});pull.catch(()=>{});return pull};
async function loadData(){
  const grab=async u=>(await fetch(u)).json();
  let [data,helm,stats,evos,shots]=await Promise.all(['/api/data','/abilities.json','/stats.json','/incarnon.json','/shots.json'].map(grab));
  while(!data.Warframes.length){say('Downloading game data, first run only...');
    try{await (pull||pullData())}catch(e){say('Could not download game data: '+e.message+'. Trying again shortly.');await new Promise(r=>setTimeout(r,10000));pull=null}
    data=await grab('/api/data')}
  D=data;HELM=helm;STATS=stats;EVOS=evos.weapons;SHOTS=shots; // swapped in together, so nothing is drawn from half-loaded data
  prep();$('ver').textContent='Data '+(D.version||'missing')}
async function refresh(){await loadData();if(typeof findReset==='function')findReset();if(typeof badge==='function')badge()}
async function loadSaved(){saved=await(await fetch('/api/builds')).json();await loadRivens();await loadSets();$('builds').replaceChildren(new Option('Load saved…',''),...savedOptions())}
// your own first; builds added from a share code sit in a group of their own
function savedOptions(){
  const all=saved.map((b,i)=>[b,new Option(b.name,i)]), mine=all.filter(([b])=>!b.shared).map(x=>x[1]), theirs=all.filter(([b])=>b.shared).map(x=>x[1]);
  if(!theirs.length)return mine;
  const group=(label,list)=>{const g=el('optgroup');g.label=label;g.append(...list);return g};
  return [...(mine.length?[group('My loadouts',mine)]:[]),group('Shared with me',theirs)];
}
const okBuild=b=>b&&CATS.includes(b.cat)&&Array.isArray(b.slots)&&typeof b.custom==='string'&&D[b.cat].some(x=>x.name===b.item);
function open_(data){
  let moved=false;
  if(data.items){ // full loadout
    const items=moveMech(data.items);moved=items!==data.items;
    const ok=Object.entries(items).filter(([r,e])=>ROLES[r]&&e?.configs?.length>=1&&e.configs.length<=200&&e.configs.every(okBuild)&&Number.isInteger(e.active)&&e.configs[e.active]);
    if(!ok.length)throw Error('nothing usable in that file');
    L={name:String(data.name||'Imported'),focus:String(data.focus||''),items:Object.fromEntries(structuredClone(ok)),...(data.shared===true?{shared:true}:{})};
    for(const e of Object.values(L.items)){e.configs=e.configs.map(normalize).map(settleCodes);e.names=(Array.isArray(e.names)?e.names:[]).map(n=>n?String(n).slice(0,30):'')}
  }else{ // single build saved by the first version
    if(!okBuild(data=mechBuild(data)))throw Error('not a build file');
    const r=Object.keys(ROLES).find(r=>!isExaltedRole(r)&&ROLES[r][1].includes(data.cat));
    L.items[r]={active:0,names:[],configs:[0,1,2].map(()=>normalize(structuredClone(data)))};L.name=data.name||L.name;hover=r;tab=Object.keys(TABS).find(t=>TABS[t].includes(r));
  }
  pins={};bench={};shelf={};giveClaws();show('arsenal');renderArsenal();
  if(moved)say('Your Necramech has its own place now: the Archwing tab');
}
// the loadout as it was when last saved or loaded, to know if anything changed since
let cleanCopy='';
const markClean=()=>{cleanCopy=JSON.stringify(L);paintName()};
const dirty=()=>JSON.stringify(L)!==cleanCopy;
const remember=name=>{try{name?localStorage.setItem('lastloadout',name):localStorage.removeItem('lastloadout')}catch{}};
const lastLoadout=()=>{try{return localStorage.getItem('lastloadout')}catch{return null}};
function paintName(){$('lname').replaceChildren(el('b',L.name),...(L.shared?[el('small','shared with me','sharedtag')]:[]),...(dirty()?[el('small','unsaved changes','dim')]:[]))}
const taken=(name,mine)=>name.toLowerCase()!==mine.toLowerCase()&&saved.find(b=>b.name.toLowerCase()===name.toLowerCase());
async function save(){
  const name=await ask({title:'Save loadout',label:'Loadout name',value:L.name,ok:'Save',
    hint:v=>{const t=saved.find(b=>b.name.toLowerCase()===v.toLowerCase());return t?'Replaces your saved "'+t.name+'". The previous copy is kept in builds/history.':L.shared?'Saves a copy of your own. The shared one stays as it is.':'Saves as a new loadout.'}});
  if(!name)return false;
  const was=L.name, shared=L.shared;
  if(shared&&name.toLowerCase()!==was.toLowerCase())delete L.shared;
  try{L.name=name;const j=await saveOpen();markClean();remember(j.name);say('Saved '+j.name);return true}catch(e){L.name=was;if(shared)L.shared=true;say(e.message);return false}
}
$('save').onclick=$('save2').onclick=save;
$('rename').onclick=async()=>{
  const old=L.name, name=await ask({title:'Rename loadout',label:'New name',value:old,ok:'Rename',hint:v=>taken(v,old)?'Another loadout already has that name.':''});
  if(!name||name===old)return;
  const same=name.toLowerCase()===old.toLowerCase(), had=saved.some(b=>b.name===old);
  if(!same&&saved.some(b=>b.name.toLowerCase()===name.toLowerCase())){say('Another loadout already has that name');return}
  try{
    if(had&&same)await post('/api/delete',{name:old}); // Windows treats both spellings as one file
    L.name=name;const j=await saveOpen();
    if(had&&!same&&j.name.toLowerCase()!==old.toLowerCase())await post('/api/delete',{name:old});
    await loadSaved();renderArsenal();markClean();remember(j.name);say('Renamed to '+j.name);
  }catch(e){L.name=old;renderArsenal();say(e.message)}
};
$('builds').onchange=()=>{const b=saved[$('builds').value];$('builds').value='';if(b)try{open_(b);markClean();remember(b.name)}catch(e){say(e.message)}};
$('del').onclick=async()=>{if(saved.some(b=>b.name===L.name)&&confirm('Delete saved loadout "'+L.name+'"? Your weapons keep their configs.')){await post('/api/delete',{name:L.name});if(lastLoadout()===L.name)remember(null);await loadSaved();say('Moved to builds/history')}else say('Nothing saved under that name')};
$('export').onclick=async()=>{
  const file=(L.name||'loadout').replace(/[\\/:*?"<>|]/g,'-')+'.json', text=JSON.stringify({...unlinked(L),rivens:rivensIn(L)},null,1);
  const done=where=>{const d=el('div');d.append(el('p',where),el('p','This is a backup copy of the loadout. Import loads it back.','dim'));screen('Loadout exported','',d,[btn('OK',closeAct)]);$('act').classList.add('snug')};
  if(window.showSaveFilePicker)try{ // Windows asks where to put it
    const h=await showSaveFilePicker({suggestedName:file,types:[{description:'Vitruvian loadout',accept:{'application/json':['.json']}}]});
    const w=await h.createWritable();await w.write(text);await w.close();done('Saved as "'+h.name+'" in the folder you picked');return;
  }catch(e){if(e.name==='AbortError')return} // closed without picking; anything else falls back to Downloads
  const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  done('Saved to your Downloads folder as "'+file+'"');
};
$('importb').onclick=()=>$('import').click();
$('import').onchange=async e=>{try{const data=unlinked(JSON.parse(await e.target.files[0].text()));open_(data);const n=await takeRivens(data.rivens);if(n)renderArsenal();say('Imported'+(n?' with '+n+(n>1?' rivens':' riven'):'')+'. Click Save to keep it.')}catch{say('That file is not a build.')}e.target.value=''};
$('update').onclick=async()=>{say('Checking…');try{const j=await post('/api/update',{});await refresh();renderArsenal();say(j.problems?.length?'Some sources failed: '+j.problems.join('; '):j.updated?'Updated':'Already current')}catch(e){say('Update failed: '+e.message)}};
$('swapq').oninput=renderSwap;$('swapx').onclick=()=>$('swap').close();
for(const id of ['custom','notes'])$(id).oninput=()=>{B[id]=$(id).value;renderStats()};
for(const id of ['cond','statuses','combo'])$(id).oninput=renderStats;
$('attack').oninput=()=>{B.attack=+$('attack').value;renderStats()};
$('type').onchange=$('rarity').onchange=$('search').oninput=$('all').onchange=$('sort').onchange=$('polf').onchange=()=>{renderList();$('list').scrollLeft=0};
$('list').addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){$('list').scrollLeft+=e.deltaY;e.preventDefault()}},{passive:false});
$('pin').onclick=()=>{pins[role]=structuredClone(B);say('Pinned. Change a mod to compare.');renderStats()};
$('clear').onclick=()=>{if(confirm('Remove all mods and arcanes from this config?')){B.slots.forEach(s=>s.id=null);render()}};
$('back').onclick=()=>history.back();
function fillPolFilter(){ // Precept is only on the list for companions
  const f=$('polf'), pols=polsFor(B).slice(1,-1), was=f.value;
  if(f.options.length===pols.length+1)return;
  f.replaceChildren(new Option('All polarities',''),...pols.map(p=>new Option(polTitle(p),p)));f.value=pols.includes(was)?was:'';
}
// ---------- archon shards (values from the Warframe wiki) ----------
// option: [label, regular, tauforged, key]
const SHARDS={
  Crimson:['#e0454f','ArchonShardAmar',[['Melee Critical Damage %',25,37.5,'melee-cd'],['Primary Status Chance %',25,37.5,'prim-sc'],['Secondary Critical Chance %',25,37.5,'sec-cc'],['Ability Strength %',10,15,'Ability Strength'],['Ability Duration %',10,15,'Ability Duration']]],
  Amber:['#e7b93d','ArchonShardNira',[['Max Energy filled on spawn %',30,45],['Health Orb effectiveness %',100,150],['Energy Orb effectiveness %',50,75],['Casting Speed %',25,37.5],['Parkour Velocity %',15,22.5]]],
  Azure:['#4a9be8','ArchonShardBoreal',[['Health',150,225,'f-Health'],['Shield Capacity',150,225,'f-Shields'],['Max Energy',50,75,'f-Energy'],['Armor',150,225,'f-Armor'],['Health regen per second',5,7.5]]],
  Topaz:['#ef8a2f','ArchonShardOrange',[['Health per Blast kill',1,2],['Shield regen per Blast kill',5,7.5],['Secondary Crit Chance % per Heat kill (cap 50/75)',1,1.5,'sec-heat'],['Ability Damage % vs Radiation',10,15]]],
  Violet:['#a46bea','ArchonShardViolet',[['Ability Damage % vs Electricity',10,15],['Primary Electricity Damage %',30,45,'prim-elec'],['Melee Critical Damage % (x2 over 500 energy)',25,37.5,'violet-cd'],['Energy/Health pickup conversion %',20,30]]],
  Emerald:['#3fc47a','ArchonShardGreen',[['Toxin status damage %',30,45,'tox-sd'],['Health per Toxin hit',2,3],['Ability Damage % vs Corrosion',10,15],['Max Corrosion stacks',2,3,'cor-max']]]};
const TAUIMG={ArchonShardAmar:'ArchonShardAmarMythicGlow',ArchonShardNira:'ArchonShardNiraMythicGlow',ArchonShardBoreal:'ArchonShardBorealMythicGlow',ArchonShardOrange:'ArchonShardOrangeMythicGlow',ArchonShardViolet:'ArchonShardVioletMythicGlow',ArchonShardGreen:'ArchonShardMythicGreenGlow'};
const frameShards=()=>(L.items.frame?.shards||[]).map(x=>x&&SHARDS[x.c]?.[2][x.o]?x:null);
const shardVal=x=>SHARDS[x.c][2][x.o][x.tau?2:1];
// "Ability Duration %" and 15 read as "Ability Duration" and "+15%"
const shardBonus=x=>SHARDS[x.c][2][x.o][0].replace(' %','');
const shardAmount=(x,n=1)=>'+'+shardVal(x)*n+(/ %/.test(SHARDS[x.c][2][x.o][0])?'%':'');
const shardKind=x=>(x.tau?'Tauforged ':'')+x.c+' shard';
const shardText=x=>shardKind(x)+': '+shardAmount(x)+' '+shardBonus(x);
// every shard picked on the arsenal screen, by the bonus it gives; the same shard twice is one line
function shardSummary(){
  const box=el('div',null,'abwhy'), groups=new Map();
  for(const x of frameShards().filter(Boolean)){const k=[x.c,x.o,!!x.tau].join();groups.set(k,[x,(groups.get(k)?.[1]||0)+1])}
  if(!groups.size)return box;
  box.append(el('h3','Archon shards'));
  for(const [x,n] of groups.values()){const key=SHARDS[x.c][2][x.o][3], row=el('div',null,'abrow2'), name=el('span',shardBonus(x));
    name.append(el('small',shardKind(x)+(n>1?' x'+n:'')+(!key?' · not in the totals':/^(Ability|f-)/.test(key)?'':' · counts on weapons'),'dim'));
    row.append(name,el('b',shardAmount(x,n),'buff'));box.append(row)}
  return box;
}
// Tauforged shards burn. The flames are worked out once and tinted once per color, as a strip of frames;
// after that CSS only slides the strip, so a burning shard costs next to nothing.
const FIRE={n:24,size:112,secs:1.4,heat:null,strips:{}};
function fireHeat(){
  const {n,size}=FIRE, out=new Float32Array(n*size*size), clamp=v=>Math.max(0,Math.min(1,v)), ease=t=>t*t*(3-2*t);
  // smooth noise that repeats every `wrap` steps along the shard, so the last frame leads back into the first
  const rnd=(a,b,k)=>{const h=Math.sin(a*127.1+b*311.7+k*74.7)*43758.5453;return h-Math.floor(h)};
  const noise=(a,b,wrap,k)=>{const i=Math.floor(a), j=Math.floor(b), x=ease(a-i), y=ease(b-j), m=q=>((q%wrap)+wrap)%wrap;
    const top=rnd(i,m(j),k)*(1-x)+rnd(i+1,m(j),k)*x, low=rnd(i,m(j+1),k)*(1-x)+rnd(i+1,m(j+1),k)*x;return top*(1-y)+low*y};
  for(let f=0,o=0;f<n;f++)for(let y=0;y<size;y++)for(let x=0;x<size;x++,o++){
    // up: 0 at the low right end, 1 at the top left tip, which is the way every shard leans
    const X=x/size-.5, Y=y/size-.5, up=.5-(X+Y)/1.36, side=(X-Y)*Math.SQRT1_2, t=f/n;if(up<0||up>1)continue;
    const s=Math.abs(side+(noise(side*4+9,up*3-t*2,2,1)-.5)*.2*up), wide=.36*Math.pow(clamp(up/.34),.5)*Math.pow(1-up,.42);if(s>=wide)continue;
    const lick=noise(side*17+30,up*4.5-t*6,6,2)*.6+noise(side*34+60,up*9-t*12,12,3)*.4;
    out[o]=clamp((1-s/wide)*1.25+lick*1.7-1.02-up*.25)*clamp(up*7)}
  return out;
}
function fireStrip(color){
  if(FIRE.strips[color])return FIRE.strips[color];
  const {n,size}=FIRE, heat=FIRE.heat??=fireHeat(), cv=el('canvas'), g=cv.getContext('2d'), rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  cv.width=n*size;cv.height=size;const im=g.createImageData(cv.width,size), px=im.data;
  for(let i=0;i<heat.length;i++){const h=heat[i];if(!h)continue;
    const f=Math.floor(i/size/size), at=i-f*size*size, o=(Math.floor(at/size)*cv.width+f*size+at%size)*4, white=Math.max(0,h-.55)*1.3;
    for(let c=0;c<3;c++){const v=Math.min(255,rgb[c]*(.6+h*.75));px[o+c]=v+(255-v)*white}
    px[o+3]=255*Math.min(1,h*1.7)}
  g.putImageData(im,0,0);return FIRE.strips[color]='url('+cv.toDataURL()+')';
}
function shardFire(color){
  const f=el('span',null,'fire'), s=el('i');s.style.backgroundImage=fireStrip(color);
  s.style.animationDelay=-(performance.now()/1000%FIRE.secs)+'s'; // a redraw of the screen carries on where the fire was
  f.append(s);return f;
}
function shardPic(x){
  const d=el('span',null,'gem'+(x?' lit'+(x.tau?' tau':''):''));
  if(!x)return d;
  const [color,base]=SHARDS[x.c], img=name=>{const i=el('img');i.alt='';i.referrerPolicy='no-referrer';i.onerror=()=>i.remove();i.src=CDN+name+'.png';return i};
  d.style.setProperty('--c',color);
  // the Tauforged picture is only the glow, so it goes over the shard itself
  if(x.tau)d.append(shardFire(color),img(base),img(TAUIMG[base]));else d.append(img(base));
  return d;
}
function shardRow(){
  const all=frameShards(), row=el('div',null,'shards');
  for(let n=0;n<5;n++){const x=all[n], b=btn('',()=>pickShard(n),'oct');b.title=x?shardText(x):'Empty shard slot';b.append(shardPic(x));row.append(b)}
  return row;
}
function setShard(n,x){const e=L.items.frame;e.shards=Array.from({length:5},(_,i)=>i===n?x:frameShards()[i]||null);closeAct()}
function pickShard(n){
  const cur=frameShards()[n];let tau=cur?.tau??false;
  const colors=()=>{const g=tiles(Object.keys(SHARDS).map(c=>[c,tau?'Tauforged':'Regular',()=>stats(c),shardPic({c,tau,o:0})]));
    const t=btn(tau?'Tauforged: ON':'Tauforged: OFF',()=>{tau=!tau;colors()},tau?'on':'');
    screen('Archon Shard '+(n+1),'Pick a color',g,[t,...(cur?[btn('Remove shard',()=>setShard(n,null))]:[]),btn('Cancel',closeAct)])};
  const stats=c=>{const g=el('div',null,'opts');SHARDS[c][2].forEach((o,i)=>g.append(btn('+'+(tau?o[2]:o[1])+'  '+o[0],()=>setShard(n,{c,o:i,tau}))));
    screen((tau?'Tauforged ':'')+c+' Shard','Pick its bonus',g,[btn('Back',colors),btn('Cancel',closeAct)])};
  colors();
}
// add the equipped frame's shards to a build's numbers
function applyShards(build,t,elements,skipped,log,sources){
  let from;const flat={}, cond=$('cond').checked, add=(k,v)=>{t[k]=(t[k]||0)+v;sources?.push({from,k,v})}, all=frameShards().filter(Boolean);
  const wf=build.cat==='Warframes', weapon=['Primary','Secondary','Melee'].includes(build.cat);
  if(build.bare||(!wf&&!weapon))return flat;
  for(const x of all){const [label,,,key]=SHARDS[x.c][2][x.o], v=shardVal(x);from=shardKind(x);
    if(weapon&&key==='tox-sd')add('Toxin Status Damage',v);
    if(weapon&&key==='cor-max')add('Corrosive Stacks',v);
    if(wf){
      if(key?.startsWith('Ability')){add(key,v);log?.push({k:key,v,from:label.replace(' %','')+' · '+shardKind(x)})}
      else if(key?.startsWith('f-'))flat[key.slice(2)]=(flat[key.slice(2)]||0)+v;
    }else if(build.cat==='Melee'){
      if(key==='melee-cd')add('Critical Damage',v);
      if(key==='violet-cd'){const e=+(results(L.items.frame.configs[L.items.frame.active]).r.find(r=>r[0]==='Energy')?.[1]||0);add('Critical Damage',e>500?v*2:v)}
    }else if(build.cat==='Primary'){
      if(key==='prim-sc')add('Status Chance',v);
      if(key==='prim-elec'){const pct=v+all.filter(y=>['Crimson','Azure','Violet'].includes(y.c)).length*(x.tau?15:10);add('Electricity',pct);elements.push(['electricity',pct])}
    }else{
      if(key==='sec-cc')add('Critical Chance',v);
      if(key==='sec-heat'){if(cond)add('Critical Chance',x.tau?75:50);else skipped.push(shardText(x))}
    }
  }
  return flat;
}

// ---------- actions ----------
const ART={"Omni Forma": "OmegaForma.png", "Orokin Catalyst": "ComponentCatalyst.png", "Orokin Reactor": "ComponentReactor.png", "Umbra Forma": "FormaUmbra.png"};
const ICON={ // drawn here, shown when a picture cannot load
  reactor:'<circle cx="32" cy="32" r="26"/><circle cx="32" cy="32" r="12"/><path d="M32 6v14M32 44v14M6 32h14M44 32h14"/>',
  forma:'<path d="M32 4 56 18v28L32 60 8 46V18Z"/><path d="M22 24l10 18 10-18"/>',
  swap:'<path d="M12 22h36l-10-10M52 42H16l10 10"/>'};
function icon(kind,item){
  const d=el('span',null,'icon');
  const fallback=()=>d.innerHTML='<svg viewBox="0 0 64 64" fill="none" stroke="#e0c27a" stroke-width="4" aria-hidden="true">'+ICON[kind]+'</svg>';
  if(!ART[item]){fallback();return d}
  const i=el('img');i.alt=item;i.referrerPolicy='no-referrer';i.onerror=fallback;i.src=CDN+encodeURIComponent(ART[item]);d.append(i);return d;
}
const FORMA={Forma:['madurai','vazarin','naramon','zenurik',''],'Umbra Forma':['umbra'],'Omni Forma':['universal']};
const isItemReactor=()=>isSuit(B.cat)||isPet(B.cat)?'Reactor':'Catalyst';
function setPols(pols){ // forma belongs to the item, so every config gets it
  for(const c of L.items[role].configs)c.slots.forEach((s,i)=>{if(i in pols)s.pol=pols[i]});
}
function screen(title,note,body,buttons){
  $('act').classList.remove('snug','shotwin');typedIn.delete($('act'));
  $('acttitle').textContent=title;$('actnote').textContent=note;$('actbody').replaceChildren(body);
  $('actbtns').replaceChildren(...buttons);if(!$('act').open)$('act').showModal();
}
const closeAct=()=>$('act').close();
function tiles(list){const g=el('div',null,'tiles');list.forEach(([name,sub,fn,pict])=>{const b=btn('',fn,'big-tile');if(pict)b.append(pict);b.append(el('b',name),el('small',sub));g.append(b)});return g}
function actions(){
    screen('Actions','',tiles([
    ['Polarization','Apply a forma to one slot',formaPick,icon('forma','Forma')],
    ['Swap Polarity','Trade the polarity of two slots',swapPol,icon('swap')],
    ...(adversary(B.item)?[['Valence Override',valenceText(B.valence),valenceScreen,glyph(B.valence?.type||'heat')]]:[])]),[btn('Exit',closeAct)]);
}
const formaPols=forma=>forma==='Forma'&&hasPrecept(B)?[...FORMA.Forma.slice(0,-1),'penjaga','']:FORMA[forma];
function formaPick(){
  const umbra=B.cat==='Warframes'||B.cat==='Melee';
  screen('Select Forma','',tiles(Object.keys(FORMA).filter(n=>n!=='Umbra Forma'||umbra).map(n=>[n,n==='Forma'?formaPols(n).filter(Boolean).map(polTitle).join(', '):n==='Umbra Forma'?'Umbra only. Not aura or exilus.':'Any polarity except Umbra',()=>polarize(n),icon('forma',n)])),[btn('Cancel',actions)]);
}
// frames and melee: two slots top centre. guns: exilus sits under the arcane. companions: five across.
const columns=()=>isPet(B.cat)?5:4;
const sideExilus=s=>s.kind==='Exilus'&&!['Warframes','Melee'].includes(B.cat);
function gridArea(s,i){
  const top=B.slots.some(x=>x.kind==='Aura'||x.kind==='Stance'), mods=B.slots.findIndex(x=>x.kind==='Mod'), n=i-mods, c=columns();
  if(s.kind==='Mod')return (top?2:1)+Math.floor(n/c)+'/'+(n%c+1);
  if(sideExilus(s))return '2/5';
  return s.kind==='Exilus'?'1/3':'1/2';
}
function slotGrid(pols,picked,onclick){
  const g=el('div',null,'polgrid');g.style.gridTemplateColumns='repeat('+(B.slots.some(sideExilus)?5:columns())+',1fr)';
  B.slots.forEach((s,i)=>{if(s.kind==='Arcane')return;const b=btn('',()=>onclick(i),'polslot'+(picked===i?' sel':''));
    b.style.gridArea=gridArea(s,i);b.append(el('small',kindName(s.kind)),el('b',polName(pols[i]??s.pol)),el('small',find(s.id)?.name||'Empty'));g.append(b)});
  return g;
}
function polarize(forma){
  let pick=null, n=0;
  const opts=i=>formaPols(forma).filter(p=>p!==B.slots[i].pol);
  const draw=()=>{const apply=btn('Apply',()=>{if(pick===null)return;setPols({[pick]:opts(pick)[n]});L.items[role].forma=(L.items[role].forma||0)+1;closeAct();say(forma+' applied')});apply.disabled=pick===null;
    screen('Polarize a mod slot','Click a slot. Click it again to cycle polarity. One slot per forma.',
      slotGrid(pick===null?{}:{[pick]:opts(pick)[n]},pick,i=>{
        if(forma==='Umbra Forma'&&['Aura','Exilus'].includes(B.slots[i].kind))return;
        if(!opts(i).length)return;n=i===pick?(n+1)%opts(i).length:0;pick=i;draw()}),[apply,btn('Cancel',formaPick)])};
  draw();
}
function swapPol(){
  let first=null;const draw=()=>screen('Swap Polarity',first===null?'Click the first slot.':'Now click the slot to swap with.',
    slotGrid({},first,i=>{if(first===null)first=i;else{if(i!==first)setPols({[first]:B.slots[i].pol,[i]:B.slots[first].pol});first=null}draw()}),[btn('Done',closeAct)]);
  draw();
}
$('actions').onclick=actions;
$('act').onclose=()=>$('upgrade').hidden?renderArsenal():render();
// start typing anywhere on the upgrade screen to search mods
addEventListener('keydown',e=>{
  if($('upgrade').hidden||$('act').open||e.ctrlKey||e.metaKey||e.altKey||e.key.length!==1||e.key===' ')return;
  if(!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))$('search').focus();
});
$('search').onkeydown=e=>{
  if(e.key==='Enter')$('list').firstElementChild?.click();
  if(e.key==='Escape'){e.stopPropagation();e.target.value='';e.target.blur();renderList()}
};
(async()=>{pullData();await loadData();await loadSaved();for(const [r,c,n] of [['frame','Warframes','Mirage Prime'],['primary','Primary','Phenmor'],['secondary','Secondary','Kuva Nukor'],['melee','Melee','Syam']])if(D[c].some(x=>x.name===n))equip(r,c,n);
  const last=saved.find(b=>b.name===lastLoadout());
  // the guard entry stops "back" on the first screen from leaving the app and losing unsaved work
  if(!history.state){history.replaceState({s:'guard'},'');history.pushState({s:'arsenal'},'')}else history.replaceState({s:'arsenal'},'');
  show('arsenal');renderArsenal();
  if(last)try{open_(last)}catch(e){say('Could not reopen "'+last.name+'": '+e.message)}
  markClean();afterStart()})();

// pause the ambient animations whenever this window isn't the one in use (e.g. while gaming)
addEventListener('blur',()=>document.documentElement.classList.add('idle'));
addEventListener('focus',()=>document.documentElement.classList.remove('idle'));
