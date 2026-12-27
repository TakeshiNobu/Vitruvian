// Companions: which mods they and their weapons take, beast claws, hound and MOA parts, and what passes between a companion and the rest of the loadout.
// Claw and part numbers and the stacking rules are from the WARFRAME Wiki (see src/LICENSE-wiki-ability-data.txt).

// ---------- kinds of companion ----------
const PETCLASS={ // the mod classes each kind takes, besides the ones named after the companion itself
  sentinel:['COMPANION','ROBOTIC','Sentinel'],moa:['COMPANION','ROBOTIC','Moa'],hound:['COMPANION','ROBOTIC','Hound'],
  kubrow:['COMPANION','BEAST','Kubrow'],helminth:['COMPANION','BEAST','Kubrow'],predasite:['COMPANION','BEAST','Kubrow','PREDASITE'],
  kavat:['COMPANION','BEAST','Kavat'],vulpaphyla:['COMPANION','BEAST','Kavat','VULPAPHYLA']};
const PETID=[['sentinel',/\/Sentinels\//],['moa',/\/MoaPets\//],['hound',/\/ZanukaPets\/|\/BryskoHound/],['helminth',/\/ChargerKubrow/],['predasite',/PredatorKubrow/],['vulpaphyla',/InfestedCatbrow/],['kavat',/Catbrow|\/Khora/],['kubrow',/Kubrow/]];
const petKind=it=>PETID.find(([,test])=>test.test(it?.uniqueName||''))?.[0]||'';
const isBeast=it=>['kubrow','helminth','predasite','kavat','vulpaphyla'].includes(petKind(it));
// what the game refuses on top of the class
const PETNOT={sentinel:/^(Link |Loyal Companion|(Primed )?Pack Leader|Medi-Pet Kit)/,helminth:/^Mecha /,Venari:/Retriever$|^Duplex Bond/,Laika:/^(Duplex Bond|Diversified Denial)/};
function petFits(m,it){
  const kind=petKind(it), own=it.name.replace(/ Prime$|^Prisma /,''), c=m.compatName;
  if(PETNOT[kind]?.test(m.name)||PETNOT[own]?.test(m.name))return false;
  return c===own||(PETCLASS[kind]||[...new Set(Object.values(PETCLASS).flat())]).includes(c); // a kind this app does not know yet: show them all rather than none
}

// ---------- companion weapons ----------
const cwIs=(b,test)=>b?.cat==='SentinelWeapons'&&test.test(D.SentinelWeapons.find(x=>x.name===b.item)?.uniqueName||'');
const CWMELEE=/Melee|Glaive|\/BeastWeapons\/|\/BryskoHound/, CWHOUND=/\/ZanukaPets\/|\/BryskoHound/;
const clawsOf=b=>b?.cat==='SentinelWeapons'&&D.SentinelWeapons.find(x=>x.name===b.item)?.claws||null;
const hasPrecept=b=>isPet(b.cat)||!!clawsOf(b); // Posture mods and their slot use the companion polarity
const cwGroup=it=>it.claws?'beast':CWHOUND.test(it.uniqueName)?'hound':'robotic';
const cwClass=it=>CWMELEE.test(it.uniqueName)?'Melee':/Shotgun/.test(it.uniqueName)?'Shotgun':/Pistol/.test(it.uniqueName)?'Pistol':'Rifle';
const LAIKA_WEAPON='/Lotus/Powersuits/Brysko/Hound/BryskoHoundWeapon';
function cwFits(m,it,kind){
  const c=m.compatName;if(m.type==='Stance Mod')return false;
  if(it.claws)return kind==='Stance'?m.type==='Posture Mod':m.type!=='Posture Mod'&&(c==='Claws'||it.claws.takes.includes(c));
  if(kind==='Stance'||m.type==='Posture Mod')return false;
  // the game's own rule: the weapon belongs to the mod's class, has a tag it needs, and none that it refuses
  const all=D.fits?.weapons||{}, w=all[it.uniqueName]||(it.uniqueName===LAIKA_WEAPON?Object.entries(all).find(([id])=>/\/ZanukaPets\//.test(id))?.[1]:null), rule=D.fits?.mods?.[m.uniqueName];
  if(w&&rule)return w.up.includes(rule[0])&&(!rule[1].length||rule[1].some(t=>w.tags.includes(t)))&&!rule[2].some(t=>w.tags.includes(t));
  // mods newer than that data, or no data yet: by the class on the card
  const cls=cwClass(it);return c===cls||(c==='PRIMARY'&&(cls==='Rifle'||cls==='Shotgun'));
}

// mods the game does not let you equip together, beyond a mod and its Primed version
const ONEOF=[['Enhanced Vitality','Link Vitality'],['Calculated Redirection','Link Redirection'],['Metal Fiber','Link Fiber'],
  ['Brute Conditioning','Disabling Conditioning','Precision Conditioning'],['Burning Claws','Chilling Claws','Sepsis Claws','Shocking Claws'],
  ['Loyal Retriever','Prosperous Retriever','Resourceful Retriever'],['Aerial Prospectus','Focused Prospectus','Synergized Prospectus'],
  ['Diversified Denial','Evasive Denial','Reflex Denial'],['Equilibrium Audit','Null Audit','Repo Audit']];
const ONEKEY=new Map(ONEOF.flatMap(g=>g.map(n=>[n,g[0]])));
// one copy of a mod per item, one mod of a group above, and one riven
// an arch-gun takes one Primary and one Secondary arcane, so two of a kind count as the same
const oneOf=m=>m?.riven?'riven':B?.cat==='Arch-Gun'&&/^(Primary|Secondary) Arcane$/.test(m?.type||'')?m.type:ONEKEY.get(m?.name)||family(m?.name||'');

// ---------- beast claws ----------
// [pet, damage, critical chance, critical multiplier, status chance]. Each beast has its own and cannot swap them. All attack once a second.
const CLAWS=[['Adarza Kavat',{puncture:45,slash:45},30,2.5,5],['Smeeta Kavat',{slash:80},20,2,7.5],['Vasca Kavat',{slash:110},15,2,25],
  ['Chesa Kubrow',{impact:275},15,1.5,15],['Huras Kubrow',{slash:350},20,3.5,5],['Raksa Kubrow',{puncture:250},7.5,2.5,20],['Sahasa Kubrow',{impact:300},10,3,5],['Sunika Kubrow',{slash:550},7.5,3.5,7.5],
  ['Helminth Charger',{slash:200,toxin:50},7.5,2.5,25],['Medjay Predasite',{slash:175,viral:175},10,3,20],['Pharaoh Predasite',{puncture:162,gas:162},7.5,2.5,25],['Vizier Predasite',{impact:150,corrosive:150},5,3,30],
  ['Crescent Vulpaphyla',{puncture:50,electricity:50},22.5,2,17.5],['Panzer Vulpaphyla',{slash:45,toxin:45},25,2,12.5],['Sly Vulpaphyla',{impact:40,magnetic:40},20,2,20],
  ['Venari',{slash:40},20,2,20],['Venari Prime',{slash:55},20,2,20]];
const CLAWTAKES={kubrow:['Kubrow Claws'],predasite:['Kubrow Claws'],helminth:['Helminth Claws'],kavat:['Kavat Claws'],vulpaphyla:['Kavat Claws']};
const clawName=pet=>pet.replace(/ (Kavat|Kubrow|Predasite|Vulpaphyla|Charger)$/,'')+' Claws';
// the game data has no claws, and no weapon for Laika, so they are added to the companion weapons here
function petPrep(){
  const add=(pet,x)=>D.SentinelWeapons.push({productCategory:'SentinelWeapons',category:'SentinelWeapons',imageName:pet.imageName,wikiaThumbnail:pet.wikiaThumbnail,bound:pet.bound,polarities:[],...x});
  const hit=(damage,crit_chance,crit_mult,status_chance,more)=>[{name:'Normal',damage,crit_chance,crit_mult,status_chance,speed:1,...more}];
  for(const [name,damage,cc,cm,sc] of CLAWS){const pet=D.Pets.find(x=>x.name===name);if(!pet)continue;
    add(pet,{name:clawName(name),uniqueName:'/Lotus/Types/Friendly/Pets/BeastWeapons/'+clawName(name).replace(/ Claws$|\s/g,'')+({predasite:'Predasite',vulpaphyla:'Vulpaphyla'}[petKind(pet)]||'')+'PetWeapon',
      type:'Beast claws',description:'The natural weapon of '+name+'. It takes Claws mods and a Posture mod, and stays with this companion.',stancePolarity:'penjaga',claws:{pet:name,takes:CLAWTAKES[petKind(pet)]},
      attacks:hit(damage,cc,cm,sc,name==='Helminth Charger'?{apart:'toxin'}:{})})}
  const laika=D.Pets.find(x=>x.name==='Laika');
  if(laika)add(laika,{name:'Stena-Zix',uniqueName:LAIKA_WEAPON,type:'Hound weapon',description:'Laika\'s own weapon. It takes melee mods.',polarities:['naramon','universal'],attacks:hit({impact:75,puncture:75,slash:225},30,3,25)});
}
// the weapon that comes with a beast, or with Khora's and Brysko's own companion
const ownWeapon=it=>D.SentinelWeapons.find(x=>x.claws?.pet===it?.name||(it?.name==='Laika'&&x.uniqueName===LAIKA_WEAPON));

// ---------- a companion and its weapon ----------
const itemOf=b=>b&&D[b.cat]?.find(x=>x.name===b.item);
function canCarry(pet,w){
  if(!pet||!w)return true;
  const own=ownWeapon(pet);return own?w===own:!w.claws&&!w.bound&&(cwGroup(w)==='hound')===(petKind(pet)==='hound');
}
const tandem=b=>cwIs(b,/./)&&petsOut().some(x=>x.w?.item===b.item&&modText(x.pet,'Tandem Bond'));
let bench={}; // weapons put aside while another kind of companion is out, so going back brings them back with their mods
function followPet(){
  const pet=itemOf(build('companion')), e=L.items.cweapon, w=itemOf(build('cweapon'));if(!pet||(w&&canCarry(pet,w)))return;
  const key=x=>isBeast(x)?x.name:petKind(x)==='hound'?'hound':'robotic';
  shelve('cweapon');
  if(e){bench[w.claws?w.claws.pet:cwGroup(w)]=e;delete L.items.cweapon;delete pins.cweapon}
  const own=ownWeapon(pet);
  if(bench[key(pet)]){const e=bench[key(pet)], w=e.configs[e.active], k=setKey('cweapon',w.item);L.items.cweapon=setEntry('cweapon',w.cat,w.item)||e;delete shelf[k];delete bench[key(pet)]}
  else if(own)equip('cweapon','SentinelWeapons',own.name);
}
// loadouts saved before claws were in the app: the beast gets them, nothing that was saved is touched
function giveClaws(){const pet=itemOf(build('companion')), own=pet&&ownWeapon(pet);if(own&&!L.items.cweapon)equip('cweapon','SentinelWeapons',own.name)}
const swapFits=(r,c,x)=>r!=='cweapon'||canCarry(itemOf(build('companion')),x)&&(!x.claws||!!build('companion'));

// ---------- hound and MOA parts ----------
// [health, shields, armor]. Hounds: the core is the base, the bracket a percentage. MOAs: 350 each, the core and gyro are percentages. Gilded, which these need before they take mods.
const PARTS={
  hound:[['Core',{Adlet:[350,450,350],Garmr:[350,350,450],Raiju:[450,350,350]}],['Bracket',{Cela:[20,30,-10],Urga:[30,-10,20],Zubb:[-10,20,30]}]],
  moa:[['Core',{Alcrom:[10,10,10],Drex:[10,15,5],Krisys:[10,5,15],Lehan:[15,0,15]}],['Gyro',{Aegron:[-5,5,10],Atheca:[20,-5,-5],Harpen:[5,10,-5],Hextra:[10,5,-5],Munit:[10,-5,5],Phazor:[-5,10,5],Trux:[5,-5,10],Tyli:[10,-10,10]}]]};
const partsOf=b=>b?.cat==='Pets'&&!itemOf(b)?.health&&PARTS[petKind(itemOf(b))]||null;
const partPick=(b,i)=>{const list=partsOf(b)?.[i][1], n=b?.parts?.[i];return list&&Object.hasOwn(list,n)?list[n]:null};
const needParts=b=>!!partsOf(b)&&!(partPick(b,0)&&partPick(b,1));
// base numbers and the percentages that add with mods; null when they are not known
function petBase(b,it){
  if(it.health)return {base:[it.health,it.shield||0,it.armor||0],pct:[0,0,0]};
  const x=partPick(b,0), y=partPick(b,1);if(!x||!y)return null;
  return petKind(it)==='hound'?{base:x,pct:y}:{base:[350,350,350],pct:x.map((v,i)=>v+y[i])};
}
function renderParts(box){
  const parts=partsOf(B);if(!parts)return;
  box.hidden=false;box.replaceChildren(el('h3','Parts, gilded'),...parts.map(([label,list],i)=>{
    const s=el('select');s.setAttribute('aria-label',label);s.append(new Option(label+'...',''),...Object.keys(list).map(n=>new Option(n+' '+label.toLowerCase(),n)));s.value=partPick(B,i)?B.parts[i]:'';
    // the parts belong to the companion, so every config gets them
    s.onchange=()=>{for(const c of L.items[role].configs)c.parts=[0,1].map(n=>n===i?s.value:c.parts?.[n]||'');renderStats()};return s}));
}

// ---------- what one item gives another ----------
const slotMods=b=>(b?.slots||[]).map(s=>({m:find(s.id),s})).filter(x=>x.m&&!x.m.unreleased);
const modText=(b,name)=>{const x=slotMods(b).find(x=>family(x.m.name)===name);return x?fullStats(x.m,x.s.rank).join(' '):''};
const firstNum=(text,re)=>+(text.match(re)?.[1]||0);
// different mods of one set across these items
const setCount=(set,...builds)=>new Set(builds.flatMap(b=>slotMods(b)).filter(x=>x.m.modSet?.endsWith('/'+set+'SetMod')).map(x=>x.m.name)).size;
// every companion out: the one you pick, and Khora's or Brysko's own
function petsOut(){
  const ex=['exalted1','exalted2','exalted3'].map(build).filter(Boolean), out=[];
  if(build('companion')){const w=build('cweapon');out.push({pet:build('companion'),w:w&&canCarry(itemOf(build('companion')),itemOf(w))?w:null})}
  const own=ex.find(b=>b.cat==='Pets');if(own)out.push({pet:own,w:ex.find(b=>b.cat==='SentinelWeapons')||null});
  return out;
}
// Worked out once and kept until something it depends on changes: the coach and meta build ask thousands of times.
// `alone` leaves out what companions give back, so nothing goes round in a circle.
let linkKey='', linkVals={};
function linked(name,work){
  const key=JSON.stringify([L.focus,$('cond').checked,$('combo').value,$('statuses').value,L.items.frame?.shards,Object.keys(ROLES).map(build)]);
  if(key!==linkKey){linkKey=key;linkVals={}}
  return name in linkVals?linkVals[name]:linkVals[name]=work();
}
const rowOf=(res,k)=>+(res?.r?.find(x=>x[0]===k)?.[1]||0);
const frameHas=k=>linked('frame '+k,()=>build('frame')?rowOf(results({...build('frame'),alone:true}),k):0);
// the frame's Ability Strength as its own weapon gets it, in percent; 0 for a weapon that takes none
const frameStrength=b=>MECHWEAPON[b.item]?linked('mech strength',()=>build('mech')?results(build('mech')).strength:100):exItem(b.cat,b.item)&&b.cat!=='SentinelWeapons'&&!NO_STRENGTH.includes(plain(b.item))?linked('strength',()=>build('frame')?results({...build('frame'),alone:true})?.strength??100:100):0;
// Hunter Synergy goes by the normal form even while an Incarnon Form is out; Mecha Overdrive follows the form
const primaryCalc=key=>linked('primary '+key,()=>{const b=build('primary');if(!b)return null;
  return results({...b,alone:true,attack:key==='cc'&&attackOf(b,itemOf(b)).form?0:b.attack})?.calc});
const petCrit=(i,w)=>linked('crit '+i,()=>results(w)?.calc?.cc||0);
const petShields=(i,pet)=>linked('shields '+i,()=>rowOf(results(pet),'Shields'));
const auraPower=()=>drift(build('frame'));
const pts=v=>+v.toFixed(1)+'%';

// Everything companions add to this item, and for a companion weapon everything the rest of the loadout adds to it.
// Adds to the totals where it stacks with mods, and returns what is worked out after them.
function petLinks(b,{t,elements,phys,sources,skipped,log}){
  const out={cc:0,cm:0,sc:0,times:1,again:1,apart:{},feeds:[]};if(b.bare||b.alone)return out;
  const cond=$('cond').checked, cw=b.cat==='SentinelWeapons', wf=b.cat==='Warframes', bound=!!exItem(b.cat,b.item), pets=petsOut();
  const add=(from,k,v,mod=true)=>{if(mod)t[k]=(t[k]||0)+v;sources.push({from,k,v,...(mod?{}:{flat:true})})};
  const say_=(from,text)=>out.feeds.push([from,text]);
  // a bonus that is not always on: counted with "Conditional bonuses at max", named otherwise
  const when=(from,text,fn)=>{if(cond){fn();say_(from,text)}else skipped.push(from+': '+text+' (turn on Conditional bonuses to count it)')};
  const seen=new Set(), once=n=>!seen.has(n)&&!!seen.add(n);
  if(isPet(b.cat))return out;
  if(wf&&pets.length){ // these are in the companion's numbers, not the frame's
    const has=n=>modText(b,n), auras=["Summoner's Wrath",'Shepherd'].filter(has);
    for(const n of [...auras,...(has('Arcane Rapport')?['Arcane Rapport']:[])]){unskip(skipped,n);say_(n,'counted on your companion'+(n==='Shepherd'?'':"'s weapon"))}
    if(auras.length&&has('Coaction Drift')){unskip(skipped,'Coaction Drift');say_('Coaction Drift','counted for '+auras.join(' and ')+' on your companion')}
  }
  pets.forEach(({pet,w},i)=>{
    let x;
    if(wf){
      if((x=firstNum(modText(pet,'Shield Charger'),/by ([\d.]+)%/))&&itemOf(b)?.shield&&once('sc'))when('Shield Charger','+'+x+'% max shields for 10s',()=>add('Shield Charger','Shield Capacity',x));
      const s=modText(pet,'Seismic Bond');
      if((x=firstNum(s,/Efficiency by ([\d.]+)%/)*firstNum(s,/Max ([\d.]+) stacks/i))&&once('sb'))when('Seismic Bond','up to +'+x+'% Ability Efficiency while a channeled ability is active',()=>{add('Seismic Bond',AB_E,x);log.push({k:AB_E,v:x,from:'Seismic Bond, at full stacks'})});
      return;
    }
    if((x=firstNum(modText(pet,"Cat's Eye"),/([\d.]+)% increased critical/))&&once('ce'))when("Cat's Eye",'+'+x+'% critical chance added after mods, for 10s',()=>{out.cc+=x/100;add("Cat's Eye",'Critical Chance',x,false)});
    if(!(bound&&!cw)&&(x=firstNum(modText(pet,'Anabolic Pollination'),/by \+?([\d.]+)%/))&&once('ap'))when('Anabolic Pollination','+'+x+'% Toxin for 15s, which does not combine',()=>{add('Anabolic Pollination','Toxin',x);out.apart.toxin=x});
    if(cw)return;
    if((x=firstNum(modText(pet,'Tenacious Bond'),/\+([\d.]+)x Final/))){
      const cc=w?petCrit(i,w):0;
      if(cc>=.5-1e-9){out.cm+=x;add('Tenacious Bond','Critical Damage',x,false);say_('Tenacious Bond','+'+x+'x critical multiplier, because '+w.item+' has '+pts(cc*100)+' critical chance')}
      else skipped.push('Tenacious Bond: needs 50% critical chance on '+(w?w.item+', which has '+pts(cc*100):'the companion\'s weapon'));
    }
    if(['Primary','Secondary'].includes(b.cat)&&(x=firstNum(modText(pet,'Reinforced Bond'),/increased ([\d.]+)%/))){
      const lim=firstNum(modText(pet,'Reinforced Bond'),/exceeds ([\d.,]+)/)||1200, sh=petShields(i,pet);
      if(sh>lim&&once('rb')){add('Reinforced Bond','Fire Rate',x);say_('Reinforced Bond','+'+x+'% fire rate, because '+pet.item+' has '+sh.toLocaleString()+' shields')}
      else if(sh<=lim)skipped.push('Reinforced Bond: needs more than '+lim.toLocaleString()+' max shields on '+pet.item+', which has '+sh.toLocaleString());
    }
  });
  if(b.cat==='Melee'&&!bound&&(b.slots.some(s=>find(s.id)?.name==='Strain Infection'))){
    const n=cystsOf(b), x=firstNum(modText(b,'Strain Infection'),/\+([\d.]+)% Critical/)*n;unskip(skipped,'Strain Infection');
    if(n)when('Strain Infection','+'+x+'% critical damage with '+n+' cysts on Helminth Charger',()=>add('Strain Infection','Critical Damage',x));else skipped.push('Strain Infection: needs Helminth Charger as your companion');
  }
  if(cw)weaponLinks(b,out,{t,elements,phys,skipped,add,say_,when,pets});
  return out;
}
const unskip=(list,name)=>{for(let i=list.length-1;i>=0;i--)if(list[i].startsWith(name+':'))list.splice(i,1)};
// Strain mods make Helminth Charger grow two cysts each
function cystsOf(b){
  const pet=build('companion');if(petKind(itemOf(pet))!=='helminth')return 0;
  const w=b.cat==='SentinelWeapons'?b:build('cweapon');
  return Math.min(8,2*setCount('Strain',build('frame'),b.cat==='Melee'?b:build('melee'),pet,w));
}
function weaponLinks(b,out,{t,elements,phys,skipped,add,say_,when,pets}){
  const it=itemOf(b), frame=build('frame'), pet=(it.bound?pets.find(p=>itemOf(p.pet)?.bound):pets.find(p=>!itemOf(p.pet)?.bound))?.pet, name=pet?.item||'the companion';
  if(pet&&!canCarry(itemOf(pet),it))skipped.push(name+' cannot carry this weapon, so nothing passes between them');
  let x;
  // from the primary: after mods, from its finished numbers
  for(const [mod,re,k,key] of [['Hunter Synergy',/\+([\d.]+)% Primary Weapon Critical/,'Critical Chance','cc'],['Mecha Overdrive',/\+([\d.]+)% Primary Weapon Status/,'Status Chance','sc']])if((x=firstNum(modText(b,mod),re))){
    unskip(skipped,mod);const p=primaryCalc(key);
    if(p){const v=x*p[key];out[key]+=v/100;add(mod,k,v,false);say_(mod,'+'+pts(v)+' '+k.toLowerCase()+', '+x+'% of the '+pts(p[key]*100)+' on '+build('primary').item)}
    else skipped.push(mod+': needs a primary weapon in this loadout');
  }
  const hunters=setCount('Hunter',frame,build('primary'),pet,b);
  if(hunters)when('Hunter set ('+hunters+')','+'+hunters*25+'% damage to enemies with a Slash status',()=>add('Hunter set ('+hunters+')','Damage',hunters*25));
  if((x=firstNum(modText(b,'Strain Fever'),/\+([\d.]+)% Damage per Cyst/))){const n=cystsOf(b);unskip(skipped,'Strain Fever');if(n)when('Strain Fever','+'+x*n+'% damage with '+n+' cysts',()=>add('Strain Fever','Damage',x*n));else skipped.push('Strain Fever: needs Helminth Charger as your companion')}
  if((x=firstNum(modText(frame,'Arcane Rapport'),/increased by ([\d.]+)%/)))when('Arcane Rapport','+'+x+'% damage for 5s after Blast damage from an ability',()=>add('Arcane Rapport','Damage',x));
  if((x=firstNum(modText(frame,"Summoner's Wrath"),/([\d.]+)% Companion/))){x*=auraPower();out.again=1+x/100;add("Summoner's Wrath",'Faction Damage',x,false);say_("Summoner's Wrath",'+'+pts(x)+' damage, and again on damage over time')}
  if((x=firstNum(modText(pet,'Fired Up'),/up to ([\d.]+)%/)))when('Fired Up','+'+x+'% Heat after enough hits',()=>{add('Fired Up','Heat',x);elements.push(['heat',x])});
  if((x=firstNum(modText(pet,'Tandem Bond'),/by ([\d.]+)% multiplied/))){const c=Math.max(1,+$('combo').value||1), v=x*c;when('Tandem Bond','x'+(1+v/100).toFixed(2)+' damage for 30s after a heavy attack at '+c+'x combo',()=>{out.times*=1+v/100;add('Tandem Bond','Melee Damage After Mods',v,false)})}
  if((x=firstNum(modText(pet,'Astral Bond'),/and ([\d.]+)% Void/))){when('Astral Bond','+'+x+'% Void after your Operator deals damage',()=>{add('Astral Bond','Void',x);out.apart.void=x});skipped.push('Astral Bond: how its +'+firstNum(modText(pet,'Astral Bond'),/grants ([\d.]+)% damage/)+'% damage stacks is not documented')}
  if(modText(pet,'Momentous Bond'))skipped.push('Momentous Bond: its element is random');
  if(modText(frame,'Theorem Infection'))skipped.push('Theorem Infection: it depends on time spent in the zone');
  // claws that turn one kind of damage into another
  const text=slotMods(b).map(m=>[m.m.name,statsAt(m.m,m.s.rank).join(' ')]);
  for(const [from,s] of text){
    const m=s.match(/Converts? all (base Physical|elemental) damage .*?to (\w+) damage/i);if(!m)continue;
    unskip(skipped,from);if(m[1]==='elemental')out.element=m[2].toLowerCase();else{out.physical=m[2].toLowerCase();phys.unshift(m[2])}
    say_(from,(m[1]==='elemental'?'Heat, Cold, Electricity and Toxin become ':'Impact, Puncture and Slash become ')+m[2]);
  }
  if(cwIs(b,CWHOUND)&&t['Fire Rate']){delete t['Fire Rate'];skipped.push('Attack speed: it does nothing on hound weapons')}
}
// base damage after a Conditioning mod
const petRaw=(raw,to)=>{if(!to)return raw;const is=x=>['impact','puncture','slash'].includes(x[0]), sum=raw.filter(is).reduce((s,[,v])=>s+ +v,0);return sum?[[to,sum],...raw.filter(x=>!is(x))]:raw};

// ---------- a companion's own numbers ----------
const LINKS=[['Link Vitality','Health',0],['Link Redirection','Shields',1],['Link Fiber','Armor',2]];
// what a companion mod does elsewhere, said on the companion's screen
const PETGIVES={'Tenacious Bond':'adds to the critical multiplier of your weapons when this companion\'s weapon has 50% critical chance','Reinforced Bond':'adds fire rate to your guns when this companion has more than 1,200 shields',
  "Cat's Eye":'adds critical chance to every weapon','Anabolic Pollination':'adds Toxin to your weapons and companions','Seismic Bond':'adds Ability Efficiency on your Warframe while channeling','Shield Charger':'adds max shields to your Warframe',
  'Fired Up':'adds Heat to this companion\'s weapon','Tandem Bond':'raises this companion\'s weapon damage after your heavy attacks','Astral Bond':'adds Void to this companion\'s weapon'};
function petResults(b,it,t,skipped,sources){
  const r=[], feeds=[], cond=$('cond').checked, own=petBase(b,it), p=k=>(t[k]||0)/100, live=!b.bare, frame=live&&build('frame'), summoned=/^(Venari|Laika)/.test(it.name);
  const mods=slotMods(b), text=n=>modText(b,n), other=[];
  for(let i=skipped.length-1;i>=0;i--)if(mods.some(x=>skipped[i].startsWith(x.m.name+': ')))skipped.splice(i,1);
  const hunters=live?setCount('Hunter',frame,build('primary'),b,summoned?null:build('cweapon')):0;
  let regen=0, recover=summoned?0:60;
  for(const {m,s} of mods){
    const line=statsAt(m,s.rank).join(' '), name=family(m.name), n=name==='Medi-Pet Kit'?firstNum(line,/-([\d.]+)s/):name==='Regen'?firstNum(line,/reduced by ([\d.]+)s/):name==='Sacrifice'?-firstNum(line,/\+([\d.]+)s Companion/):0;
    const heal=firstNum(line,/\+([\d.]+) Companion Health Regen/);regen+=heal;if(recover)recover-=n;
    if(PETGIVES[m.name])feeds.push([m.name,PETGIVES[m.name]]);
    else if(!heal&&!n&&!sources.some(x=>x.from===m.name)&&!/^Link |^Synth Fiber$/.test(m.name))other.push(m.name);
  }
  if(own){
    const v=own.base.map((n,i)=>n*Math.max(0,1+own.pct[i]/100+p(['Health','Shield Capacity','Armor'][i])));
    for(const [name,row,i] of LINKS){const x=live&&firstNum(text(name),/\+([\d.]+)%/);if(!x)continue;
      if(!frame){skipped.push(name+': needs a Warframe in this loadout');continue}
      const n=frameHas(row)*x/100;v[i]+=n;sources.push({from:name,k:row,v:n});feeds.push([name,'+'+Math.round(n).toLocaleString()+' '+row.toLowerCase()+', '+upTo(x,1)+'% of the '+frameHas(row).toLocaleString()+' on '+frame.item])}
    const syn=firstNum(text('Synth Fiber'),/by ([\d.]+)%/);
    if(syn){if(cond){v[2]*=1+syn/100;feeds.push(['Synth Fiber','x'+(1+syn/100)+' armor for 12s after a Health Orb'])}else skipped.push('Synth Fiber: +'+syn+'% armor after a Health Orb (turn on Conditional bonuses to count it)')}
    const herd=frame&&modText(frame,'Shepherd');
    if(herd){const a=auraPower(), h=firstNum(herd,/\+([\d.]+) Health/)*a, r_=firstNum(herd,/\+([\d.]+) Armor/)*a;v[0]+=h;v[2]+=r_;feeds.push(['Shepherd','+'+Math.round(h)+' health and +'+Math.round(r_)+' armor from your aura'])}
    r.push(['Effective health',panelInt(v[0]*(1+v[2]/300)+v[1]),1],['Health',panelInt(v[0])],['Shields',panelInt(v[1])],['Armor',panelInt(v[2])]);
    if(regen)r.push(['Health regen',regen+' / s']);
    if(recover)r.push(['Recovery time',Math.max(0,recover)+'s']);
  }else if(partsOf(b))skipped.push('Health, shields and armor depend on the parts it is built from. Pick them above');
  else skipped.push('Base health, shields and armor for this companion are not in the game data');
  if(hunters)feeds.push(['Hunter set ('+hunters+')','+'+hunters*25+'% weapon damage to enemies with a Slash status']);
  if(other.length)skipped.push('Abilities and utility, which have no line above: '+[...new Set(other)].join(', '));
  return {r,skipped,feeds};
}
// "Works with": what passes to and from this item, under its stats
// mods from older saves or "Show all" that the game would not let you put here
const petMisfits=()=>isPet(B.cat)||['SentinelWeapons','Archwing','Necramechs','Arch-Melee'].includes(B.cat)?B.slots.filter(s=>s.id&&find(s.id)&&!fits(find(s.id),s.kind)).map(s=>find(s.id).name):[];
function feedList(res){
  if(!res.feeds?.length)return [];
  const box=el('div',null,'abwhy');box.append(el('h3',isPet(B.cat)||B.cat==='SentinelWeapons'?'Passed around your loadout':'From your companion'));
  for(const [from,text] of res.feeds){const p=el('p',null,'dim');p.append(el('b',from),': '+text);box.append(p)}
  return [box];
}
