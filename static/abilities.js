// Ability stats: where every bonus comes from, the hover popup, and Helminth swaps.
const AB_KEYS=['Ability Duration','Ability Efficiency','Ability Range','Ability Strength'];
const AB_SHORT=k=>k.replace('Ability ','');
const AB_LINE=/Ability (Strength|Duration|Range|Efficiency)/;
const AB_S='Ability Strength', AB_D='Ability Duration', AB_R='Ability Range', AB_E='Ability Efficiency';
let HELM={energy:{},helminth:[]};
// Mods and arcanes the plain "+30% Ability Strength" reader cannot get right. Values are read from the mod's own text at its rank.
const num1=(text,re)=>+(text.match(re)?.[1]||0);
const stacks=text=>+(text.match(/(?:Stacks up to|stacking up to) (\d+)x/i)?.[1]||1);
const AB_MODS={
  'Growing Power':x=>[[AB_S,num1(x,/Strength by ([\d.]+)%/),'weapon status effect']],
  'Power Donation':x=>[[AB_S,-num1(x,/lose ([\d.]+)%/)]],
  'Archon Intensify':x=>[[AB_S,num1(x,/^\+([\d.]+)% Ability Strength$/m)],[AB_S,num1(x,/grants \+([\d.]+)% Ability Strength/),'after restoring health']],
  'Final Act':x=>[[AB_S,num1(x,/\+([\d.]+)% Ability Strength/),'on low health']],
  'Energy Conversion':x=>[[AB_S,num1(x,/([\d.]+)% more Ability Strength/),'next cast after an energy orb']],
  'Anchored Glide':x=>[[AB_S,num1(x,/Strength by ([\d.]+)%/)]],
  'Controlled Slide':x=>[[AB_S,num1(x,/Strength by ([\d.]+)%/)]],
  "Warrior's Rest":x=>[[AB_S,num1(x,/\+([\d.]+)%/)]],
  'Peaceful Provocation':x=>[[AB_S,num1(x,/into ([\d.]+)% extra Ability Strength/),'Provoke active']],
  'Spellbound Harvest':x=>[[AB_R,num1(x,/\+([\d.]+)% Ability Range/),'next cast after Spellbind']],
  'Precision Intensify':x=>[[AB_S,num1(x,/\+([\d.]+)% Ability Strength/),null,4]],
  'Arcane Camisado':x=>[[AB_S,num1(x,/up to ([\d.]+)%/),'summon attacks, max']],
  'Arcane Concentration':x=>[[AB_D,num1(x,/\+([\d.]+)% Ability Duration/),'after an ability cast']],
  'Arcane Crepuscular':x=>[[AB_S,num1(x,/\+([\d.]+)% Ability Strength/),'while invisible']],
  'Arcane Ice Storm':x=>[[AB_S,num1(x,/\+([\d.]+)% Ability Strength/)*stacks(x),'frozen enemies, max stacks'],[AB_D,num1(x,/\+([\d.]+)% Ability Duration/)*stacks(x),'frozen enemies, max stacks']],
  'Arcane Impetus':x=>[[AB_S,num1(x,/\+([\d.]+)% Ability Strength/),'one status from abilities'],[AB_E,num1(x,/\+([\d.]+)% Ability Efficiency/),'one status from abilities']],
  'Arcane Power Ramp':x=>[[AB_S,num1(x,/\+([\d.]+)% Ability Strength/)*stacks(x),'alternating casts, max stacks']],
  'Arcane Sculptor':x=>[[AB_E,num1(x,/have ([\d.]+)% Ability Efficiency/),'after creating an object',0,true]],
  'Molt Augmented':x=>[[AB_S,+(num1(x,/\+([\d.]+)% Ability Strength/)*stacks(x)).toFixed(1),'kills, max stacks']],
  'Molt Efficiency':x=>[[AB_D,num1(x,/maximum of ([\d.]+)%/),'shields up, fully charged']],
  'Molt Vigor':x=>[[AB_S,num1(x,/([\d.]+)% Ability Strength/),'next cast after an Operator ability']],
  'Arcane Bellicose':()=>[] // depends on max health, worked out after health is known
};
// one bonus: added to the totals unless it is conditional and switched off, or only reaches one ability
function abAdd(t,log,k,v,from,when,only,set){
  if(!v)return;
  const off=!!when&&!$('cond').checked;
  log.push({k,v,from,when,only,off,set});
  if(!off&&!only)t[k]=set?v-100:(t[k]||0)+v; // "set" replaces the value, e.g. 175% efficiency
}
// called for each equipped mod, after its plain lines were read
function abilitySource(build,m,rank,t,start,log,skipped,skipAt){
  const set=/\/(Umbra|Sacrifice)SetMod$/.test(m.modSet||'')&&m.modSet;
  if(set){
    const n=new Set(build.slots.map(s=>find(s.id)).filter(x=>x?.modSet===set).map(x=>x.name)).size, extra=n>=2?m.modSetValues?.[n-2]||0:0;
    if(extra)for(const k in t){const d=t[k]-(start[k]||0);if(d>0)t[k]+=d*extra}
  }
  if(!isSuit(build.cat))return;
  const table=AB_MODS[m.name];
  if(table){
    for(const k of AB_KEYS)t[k]=start[k]||0;
    for(let i=skipped.length-1;i>=skipAt;i--)if(AB_LINE.test(skipped[i]))skipped.splice(i,1);
    for(const [k,v,when,only,isSet] of table(statsAt(m,rank).join('\n')))abAdd(t,log,k,v,m.name,when,only,isSet);
  }else for(const k of AB_KEYS){const d=(t[k]||0)-(start[k]||0);if(d)log.push({k,v:d,from:m.name+(set&&d>0?' (set bonus included)':'')})}
}
// bonuses that are not mods on the frame: Helminth Empower, and Pax Bolt on the secondary
function abilityOther(build,t,log){
  if(build.cat!=='Warframes'||build.bare)return;
  if(/HelminthStrengthAbility$/.test(build.helminth?.id||''))abAdd(t,log,AB_S,50,'Empower (Helminth)','next cast, max rank');
  const e=L.items.secondary, sec=e&&e.configs[e.active];
  for(const s of sec?.slots||[]){const m=s.kind==='Arcane'&&find(s.id);if(m?.name!=='Pax Bolt')continue;
    const x=statsAt(m,s.rank).join('\n');
    abAdd(t,log,AB_S,num1(x,/\+([\d.]+)% Ability Strength/),'Pax Bolt (secondary)','after a headshot kill');
    abAdd(t,log,AB_E,num1(x,/\+([\d.]+)% Ability Efficiency/),'Pax Bolt (secondary)','after a headshot kill');}
}
function abilityBellicose(build,t,log,health){
  for(const s of build.slots){const m=find(s.id);if(m?.name!=='Arcane Bellicose')continue;
    const x=statsAt(m,s.rank).join('\n').match(/([\d.]+)% Ability Strength for every (\d+) Max Health up to (\d+)/);
    if(x)abAdd(t,log,AB_S,Math.min(+x[3],Math.floor(health/x[2])*x[1]),'Arcane Bellicose ('+health.toLocaleString()+' health)');}
}
const signed=v=>(v>0?'+':'')+(+v.toFixed(1))+'%';
function abilityBreakdown(log){
  const box=el('div',null,'abwhy');
  for(const k of AB_KEYS){const list=log.filter(x=>x.k===k);if(!list.length)continue;
    box.append(el('h4',AB_SHORT(k)));
    for(const x of list){const row=el('div',null,'abrow2'+(x.off||x.only?' off':''));
      row.append(el('span',x.from+(x.when?' · '+x.when:'')+(x.only?' · ability '+x.only+' only':'')),el('b',(x.set?'= '+x.v+'%':signed(x.v))+(x.off?' (off)':''),(x.set?x.v>=100:x.v>0)?'buff':'nerf'));box.append(row)}}
  if(!box.children.length)return el('span');
  box.prepend(el('h3','What is changing your abilities'));
  if(log.some(x=>x.off))box.append(el('p','Tick "Conditional bonuses at max" to count the ones marked off.','dim'));
  return box;
}

// ---------- the four abilities ----------
const gameAbility=id=>D.Warframes.flatMap(w=>w.abilities||[]).find(a=>a.uniqueName===id);
const helminthEntry=id=>HELM.helminth.find(x=>x.id===id);
function helminthAbility(x){
  const g=gameAbility(x.id);
  return {uniqueName:x.id,name:x.name,description:g?.description||x.desc,imageName:g?.imageName,from:x.from};
}
function abilityList(b,it){
  const list=[...it.abilities], h=b.helminth, x=h&&helminthEntry(h.id);
  if(x&&list[h.slot])list[h.slot]={...helminthAbility(x),replaced:list[h.slot].name};
  return list;
}
const abilityPic=a=>a.imageName?pic(a,'abimg'):el('span','\u25C7','abimg glyph');
const DAMAGE_BUFFS=['Roar','Eclipse',"Xata's Whisper"];
const DAMAGE_BUFF_SLOT={Brysko:'Blood Gambit',Chroma:'Vex Armor','Cyte-09':'Resupply',Mirage:'Eclipse',Octavia:'Amp',Oraxia:'Silken Stride',Rhino:'Roar',Temple:"Ripper's Wail",Uriel:'Demonium',Xaku:"Xata's Whisper"};
function abilityCard(a,n){
  const now=results(B), value=k=>parseInt(now.r.find(x=>x[0]===k)?.[1]||'100',10);
  const only=now.abilityLog.filter(x=>x.only===n+1&&x.k===AB_S).reduce((s,x)=>s+x.v,0);
  const stats={STR:value(AB_S)+only,DUR:value(AB_D),RNG:value(AB_R),EFF:Math.min(175,value(AB_E))};
  const frame=plain(B.item), augments=MODS.filter(m=>m.compatName?.trim()===frame&&statsAt(m,0).join(' ').includes(a.name+' Augment'));
  const equipped=augments.filter(m=>B.slots.some(s=>s.id===m.uniqueName)).map(m=>m.name);
  const armor=Number(now.r.find(x=>x[0]==='Armor')?.[1])||0;
  const panel=abilityPanel(a,stats,equipped,armor);
  const head=[el('b',a.name)];
  if(a.replaced)head.push(el('small','Helminth, in place of '+a.replaced,'good'));
  const about=el('p',clean(a.description||''));head.push(about);
  const foot=augments.map(m=>{const on=equipped.includes(m.name), text=statsAt(m,m.levelStats.length-1).join(' ').split(a.name+' Augment:')[1]||'';
    return el('p',m.name+(on?' (equipped): ':' (augment, not equipped): ')+clean(text),on?'good':'dim')});
  if(panel?.assumed.length)foot.push(el('small','Assumes: '+panel.assumed.join(', '),'dim'));
  if(B.cat==='Warframes')foot.push(el('small','Click to swap this ability with a Helminth one','dim'));
  if(!panel){
    const table=el('table'), base=HELM.energy[a.uniqueName]??helminthEntry(a.uniqueName)?.energy;
    if(base)table.append(statRow('Drain',{v:Math.max(base*.25,base*(2-stats.EFF/100))},base,''));
    return {tabs:[],draw:()=>[...head,table,...foot]};
  }
  return {tabs:panel.tabs,draw:i=>{
    if(!panel.tabs.length)return [...head,panel.body(0),...foot];
    if(panel.desc)about.textContent=panel.desc(i);
    const dots=el('div',null,'tabdots');panel.tabs.forEach((t,j)=>dots.append(el('i',null,j===i?'on':'')));dots.append(el('kbd','Tab'));
    return [...head,dots,el('h4',panel.tabs[i]),panel.body(i),...foot];
  }};
}
function abilityPop(node,a,n){
  node.onmouseenter=node.onfocus=()=>{clearTimeout(popTimer);popTimer=setTimeout(()=>{if(!node.isConnected||$('act').open)return;
    const p=$('pop'), card=abilityCard(a,n);p.className='abpop';abTab=0;
    const draw=()=>{p.replaceChildren(...card.draw(abTab));
      const r=node.getBoundingClientRect();
      p.style.left=Math.max(8,Math.min(innerWidth-p.offsetWidth-8,r.left))+'px';
      p.style.top=Math.max(8,Math.min(innerHeight-p.offsetHeight-8,r.bottom+8))+'px';};
    abOpen=card.tabs.length?{node,draw,count:card.tabs.length}:null;p.hidden=false;draw();},120)};
  node.onmouseleave=node.onblur=hidePop;
}
function renderAbilities(){
  const it=item(), box=$('abilities');box.hidden=!isSuit(B.cat)||!it.abilities?.length;if(box.hidden)return;
  const row=el('div',null,'abrow');
  abilityList(B,it).forEach((a,n)=>{const b=btn('',()=>B.cat==='Warframes'&&helminthScreen(n),'abil-ic'+(a.replaced?' helm':''));b.setAttribute('aria-label',a.name);
    b.append(abilityPic(a),el('span',String(n+1)));abilityPop(b,a,n);row.append(b)});
  const passive=el('p',it.passiveDescription?'Passive: '+clean(it.passiveDescription):'','abpass');passive.title=passive.textContent;
  box.replaceChildren(row,passive);
}
function helminthScreen(n){
  hidePop();
  const it=item(), own=plain(B.item), has=new Set(abilityList(B,it).map(a=>a.uniqueName));
  // Roar, Eclipse and Xata's Whisper can only replace one set ability on these frames.
  const slotName=it.abilities[n].name, only=DAMAGE_BUFF_SLOT[own.split(' ')[0]];
  const blocked=x=>DAMAGE_BUFFS.includes(x.name)&&only&&only.toLowerCase()!==slotName.toLowerCase();
  const q=el('input');q.type='search';q.placeholder='Search abilities...';
  const grid=el('div',null,'helmgrid'), wrap=el('div');
  const draw=()=>{const s=q.value.toLowerCase();
    grid.replaceChildren(...HELM.helminth.filter(x=>!has.has(x.id)&&plain(x.from)!==own&&!blocked(x)&&(x.name+' '+x.from).toLowerCase().includes(s)).map(x=>{
      const a=helminthAbility(x), b=btn('',()=>{B.helminth={slot:n,id:x.id};closeAct()},'helm-tile');
      b.title=clean(a.description||'');b.append(abilityPic(a),el('b',x.name),el('small',x.from));return b}))};
  q.oninput=draw;draw();wrap.append(q,grid);
  const was=B.helminth&&B.helminth.slot===n;
  screen('Helminth: replace '+abilityList(B,it)[n].name,'A frame can hold one Helminth ability per config'+(only&&only.toLowerCase()!==slotName.toLowerCase()?'. Roar, Eclipse and Xata\'s Whisper can only replace '+only+' on this frame.':''),wrap,
    [...(B.helminth?[btn(was?'Restore '+it.abilities[n].name:'Remove Helminth ability',()=>{delete B.helminth;closeAct()})]:[]),btn('Cancel',closeAct)]);
  q.focus();
}
