// The coach's "meta build": searches every mod for the highest score the calculator can reach, then plans the forma it needs.
// It is this app's own maths, not a community ranking, and the screen says so.
// Bonuses that need an unusual state (low health, invisibility, frozen enemies) are left out of the search.
const META_SKIP=['Final Act','Arcane Camisado','Arcane Crepuscular','Arcane Ice Storm','Arcane Sculptor','Arcane Impetus','Peaceful Provocation','Spellbound Harvest',"Warrior's Rest",'Anchored Glide','Controlled Slide',
  'Secondary Outburst']; // it spends combo built with a melee weapon
const META_COMBO=12, META_STATUSES=3;
const stripped=b=>({...b,slots:b.slots.map(s=>({...s,id:null,rank:0}))});
// run the calculator the way a build plays once it is going, then put the user's switches back
function atFull(fn){
  const c=$('cond'), combo=$('combo'), st=$('statuses'), was=[c.checked,combo.value,st.value];
  c.checked=true;combo.value=META_COMBO;st.value=META_STATUSES;
  try{return fn()}finally{[c.checked,combo.value,st.value]=was}
}

// ---------- what each goal is worth ----------
function metaGoals(model){
  if(model.kind==='frame')return [['all','All-round'],...model.kit.filter(x=>x.data).map(x=>['a'+x.n,x.name]),['tank','Survivability']];
  if(model.kind==='weapon')return [['status','Hits and status damage'],['hits','Hits only']];
  return [['tank','Survivability']];
}
const foeOf=goal=>goal.startsWith('foe:')?FOES.find(f=>'foe:'+f.id===goal):null; // the enemy matchup asks for the best mods against one enemy
function metaScorer(goal,model,b){
  if(model.kind==='pet')return model.score;
  const foe=foeOf(goal);if(foe){const auras=foeAuras();return x=>{const w=foeWeapon(x);return w?Math.log(Math.max(1,foeFight(w,foe,foeSet,auras,false).dps)):0}}
  if(model.kind==='weapon')return goal==='hits'?weaponScore:x=>Math.log(Math.max(1,statusDps(x).total));
  const kit=frameKit(stripped(b)), base=model.base, flat={STR:100,DUR:100,RNG:100,EFF:100};
  // many mod sets end at the same stats, so each set of stats is only scored once
  const seen=new Map(), once=fn=>x=>{const st=withOnly(frameStats(x)), k=[st.STR,st.DUR,st.RNG,st.EFF,st.ehp,st.energy,...[0,1,2,3].map(n=>st.only[n])].join();if(!seen.has(k))seen.set(k,fn(st));return seen.get(k)};
  if(goal==='all')return once(st=>frameStatScore(st,kit,base));
  if(goal==='tank')return once(st=>Math.log(Math.max(1,st.ehp))+.1*frameStatScore(st,kit,base));
  const was=new Map(kit.filter(x=>x.data).map(ab=>[ab,abilityAt(ab,flat)])), main=kit.find(x=>'a'+x.n===goal);
  const worth=(ab,st)=>{let sum=0,n=0;abilityAt(ab,st).forEach((r,i)=>{const w=was.get(ab)[i].v;if(!(w>0)||r.v===null||/energy cost/i.test(r.label))return;
    n++;sum+=Math.log(Math.max(r.v/w,.05))*(COSTLY.test(r.label)?-1:1)});return n?sum/n:0};
  return once(st=>{const rest=[...was.keys()].filter(ab=>ab!==main);
    const cost=Math.max(0,...abilityAt(main,st).filter(r=>/energy cost/i.test(r.label)).map(r=>r.v||0)), casts=cost?st.energy/cost:9;
    return worth(main,st)+.2*rest.reduce((n,ab)=>n+worth(ab,st),0)/Math.max(1,rest.length)+.12*Math.log(Math.max(1,st.ehp)/Math.max(1,base.ehp))-.15*Math.log(Math.max(200-st.EFF,25)/100)-.3*Math.max(0,3-casts)});
}
// Damage per second on one target from hits and from the status effects they cause, both raised by Viral.
// Uses the status numbers in status.js. Armor and enemy weaknesses are not part of it.
function statusDps(b){
  const c=results(b).calc;if(!c||!c.hit)return {hits:0,dots:0,total:0};
  const x=c.math, hits=x.sustained??x.burst, rate=x.shot?hits/x.shot:0; // shots a second, reloads included
  const crit=1+c.cc*(c.cm-1), procs=c.sc*x.ms*rate, pc=k=>(c.t[k]||0)/100;
  const each={};for(const k in c.dmg)each[k]=procs*c.dmg[k]/c.hit;
  for(const k of ['slash'])for(const f of followUps(b,k,c))if(f.on)each[k]=(each[k]||0)+(each[f.on]||0)*f.pct/100;
  let dots=0;
  for(const k in each){const S=STATUS[k];if(!S?.dot)continue;const name=cap1(k), ticks=Math.floor(S.dur*Math.max(0,1+pc('Status Duration'))+1e-9);
    dots+=each[k]*c.base*S.dot*c.scale*(S.elem?1+pc(S.elem):1)*(1+pc('Status Damage')+pc(name+' Status Damage'))*ticks*crit}
  const v=STATUS.viral, up=Math.min(v.max,(each.viral||0)*v.dur*Math.max(0,1+pc('Status Duration'))), viral=up<1?1+up:1.75+.25*up;
  return {hits:hits*viral,dots:dots*viral,total:(hits+dots)*viral,viral};
}

// ---------- forma ----------
const formaCost=p=>p==='umbra'?3:1; // Umbra Forma is far rarer, so the plan spends one only when it must
const canForma=(s,m)=>!!m.polarity&&(m.polarity!=='umbra'||(s.kind==='Mod'&&(B.cat==='Warframes'||B.cat==='Melee')));
const matched=(s,m)=>canForma(s,m)?m.polarity:s.pol;
// Stances add capacity and nothing the calculator can score, so take one whose polarity matches the slot, which doubles it.
function withStance(b){
  const i=b.slots.findIndex(s=>s.kind==='Stance');if(i<0||b.slots[i].id||locked(b.slots[i]))return b;
  const all=MODS.filter(m=>fits(m,'Stance')), m=all.find(m=>m.polarity===b.slots[i].pol)||all[0];
  return m?withSlot(b,i,m):b;
}
const roomFor=(forma=0)=>ownCapacity(forma,true)+builtIn(); // with a reactor or catalyst
// can these mods fit at all, with every slot polarized for the mod in it?
const canFit=b=>b.slots.reduce((n,s)=>{const m=find(s.id);return m&&s.kind!=='Arcane'?n+drain({...s,pol:matched(s,m)}):n},0)<=roomFor(5);
// The fewest forma that make a set of mods fit. Mods may change places, except those whose order decides the elements.
function planForma(b){
  const idx=b.slots.map((s,i)=>i).filter(i=>b.slots[i].kind==='Mod'), N=idx.length, mods=idx.map(i=>b.slots[i]);
  const ordered=isWep()?mods.map((s,k)=>s.id&&/Heat|Cold|Electricity|Toxin|Impact|Puncture|Slash|Tau/.test(maxText(find(s.id)))?k:-1).filter(k=>k>=0):[];
  const rows=(slot,s)=>{const m=find(s.id);if(!m)return [[0,0,slot.pol]];const at=pol=>drain({...slot,pol,id:s.id,rank:s.rank}), out=[[0,at(slot.pol),slot.pol]];
    if(canForma(slot,m)&&slot.pol!==m.polarity)out.push([formaCost(m.polarity),at(m.polarity),m.polarity]);return out};
  // state: which mods are placed and how much forma that took; value: the least drain, and how it got there
  let level=[new Map([[0,new Map([[0,{d:0}]])]])];
  for(let n=0;n<N;n++){const next=new Map(), slot=b.slots[idx[n]];
    for(const [mask,by] of level[n])for(let k=0;k<N;k++){if(mask>>k&1)continue;const o=ordered.indexOf(k);if(o>0&&!(mask>>ordered[o-1]&1))continue;
      for(const [w,cost,pol] of rows(slot,mods[k])){const to=mask|1<<k;let q=next.get(to);if(!q)next.set(to,q=new Map());
        for(const [used,x] of by){const d=x.d+cost, u=used+w;if(!(q.get(u)?.d<=d))q.set(u,{d,k,pol,from:x})}}}
    level.push(next)}
  const rest=b.slots.map((s,i)=>({s,i})).filter(x=>['Aura','Exilus','Stance'].includes(x.s.kind)&&x.s.id);
  let extra=[{w:0,d:0,pols:{}}];
  for(const {s,i} of rest)extra=extra.flatMap(e=>rows(s,s).map(([w,d,pol])=>({w:e.w+w,d:e.d+d,pols:{...e.pols,[i]:pol}})));
  let best=null;
  for(const [w,x] of level[N].get((1<<N)-1))for(const e of extra){const all=w+e.w;if(x.d+e.d>roomFor(all))continue;if(!best||all<best.all||(all===best.all&&x.d+e.d<best.d))best={all,d:x.d+e.d,x,e}}
  if(!best)return null;
  const slots=b.slots.map((s,i)=>i in best.e.pols?{...s,pol:best.e.pols[i]}:{...s});
  for(let n=N-1,x=best.x;n>=0;n--,x=x.from){const m=mods[x.k];slots[idx[n]]={...b.slots[idx[n]],id:m.id,rank:m.rank,pol:x.pol}}
  const changed=slots.map((s,i)=>({i,kind:s.kind,pol:s.pol})).filter(x=>x.pol!==b.slots[x.i].pol);
  return {b:{...b,slots},forma:changed.filter(x=>x.pol!=='umbra').length,umbra:changed.filter(x=>x.pol==='umbra').length,changed,left:roomFor(best.all)-best.d};
}

// ---------- the search ----------
// Against one enemy it keeps the switches as they are, so the result ranks in the matchup window just as it was scored
function metaBuild(b,model,goal){return (foeOf(goal)?fn=>fn():atFull)(()=>{
  const score=metaScorer(goal,model,b), pool={}, notes=[];
  let out=stripped(b);
  for(const kind of ['Aura','Exilus','Mod','Arcane'])pool[kind]=[...candidates(out,kind,false),...(kind==='Arcane'?ARC.filter(m=>fits(m,'Arcane')):[])].filter(m=>!META_SKIP.includes(m.name)&&(kind==='Arcane')===ARC.includes(m)&&!/^Exilus/.test(m.name));
  const open=out.slots.map((s,i)=>i).filter(i=>pool[out.slots[i].kind]&&!locked(out.slots[i]));
  const others=(x,i)=>new Set(x.slots.flatMap((s,n)=>n!==i&&s.id?[oneOf(find(s.id))]:[]));
  if(isMelee(b)&&!lockedStance()){const x=withStance(out);if(x!==out){out=x;notes.push('The stance is picked for the capacity it adds. Use any other that fits if you prefer its moves.')}}
  let now=score(out);
  const bestAt=i=>{const used=others(out,i);let best=null;
    for(const m of pool[out.slots[i].kind]){if(used.has(oneOf(m)))continue;const x=withSlot(out,i,m), v=score(x);if(v>now+1e-6&&(!best||v>best.v)&&canFit(x))best={v,x}}return best};
  // fill the slots with whatever helps most, then keep trading single mods and slot order until nothing improves
  for(const i of [...open].sort((x,y)=>(out.slots[y].kind==='Mod')-(out.slots[x].kind==='Mod'))){const f=bestAt(i);if(f){out=f.x;now=f.v}}
  for(let pass=0,moved=true;moved&&pass<12;pass++){moved=false;
    for(const i of open){const f=bestAt(i);if(f){out=f.x;now=f.v;moved=true}}
    if(isWep())for(const i of open)for(const j of open){if(j<=i||out.slots[i].kind!=='Mod'||out.slots[j].kind!=='Mod')continue;
      const x={...out,slots:[...out.slots]}, p=out.slots[i], q=out.slots[j];x.slots[i]={...p,id:q.id,rank:q.rank};x.slots[j]={...q,id:p.id,rank:p.rank};const v=score(x);if(v>now+1e-6){out=x;now=v;moved=true}}}
  // the calculator cannot see energy coming back, so a costly frame build gets Arcane Energize by rule
  const why=new Map();
  if(model.kind==='frame'){const st=frameStats(out), fix=ARC.find(m=>m.name==='Arcane Energize');
    if(fix&&st.energy&&st.EFF<130&&!out.slots.some(s=>ENERGY_IN.test(find(s.id)?.name||''))){
      const i=open.filter(i=>out.slots[i].kind==='Arcane').map(i=>[i,score(withSlot(out,i,null))]).sort((x,y)=>y[1]-x[1])[0]?.[0];
      if(i!==undefined){out=withSlot(out,i,fix);why.set(fix.uniqueName,'Picked by rule, not by the calculator: energy pickups refill what this build spends.')}}}
  if(model.utility)for(const m of model.utility){const i=out.slots.findIndex(s=>s.kind==='Mod'&&!s.id);if(i<0)break;const x=withSlot(out,i,m);
    if(!others(out,i).has(oneOf(m))&&canFit(x)){out=x;why.set(m.uniqueName,'Picked as a common utility mod.')}}
  const plan=planForma(out);if(!plan)return null;
  for(const s of plan.b.slots){const m=find(s.id);if(!m||why.has(m.uniqueName))continue;const i=plan.b.slots.indexOf(s);
    why.set(m.uniqueName,model.diff(withSlot(plan.b,i,null),plan.b).slice(0,3).join(', ')||statsAt(m,s.rank).join(' · '))}
  const gains=model.diff(stripped(b),plan.b);
  if(model.kind==='weapon'&&goal==='status'){const x=statusDps(plan.b), y=statusDps(stripped(b));gains.unshift('Hits and status damage '+(x.total/Math.max(1,y.total)).toFixed(1)+' times the unmodded weapon')}
  if(foeOf(goal)){const v=score(plan.b)-score(b);gains.splice(0,gains.length,v>.005?'About '+foeAhead(Math.exp(v),1)+' more damage to this enemy than the setup on screen, at the same settings':'The setup on screen already does as much to this enemy')}
  if(model.kind==='frame'){const aug=MODS.filter(m=>m.compatName?.trim()===plain(b.item)&&/ Augment/.test(maxText(m)));
    if(aug.length)notes.push('Ability augments cannot be scored, so none are in here: '+listText(aug.map(m=>m.name))+'. If your play style needs one, swap it in.')}
  return {...plan,why,gains,notes,shards:model.wf?bestShards(plan.b,score):[]};
})}

// ---------- the screen ----------
let metaGoal={}; // the last goal picked for each kind of item
function planText(p){
  const n=p.forma+p.umbra;if(!n)return 'No forma needed: your slots already fit it.';
  return 'Needs '+[p.forma?p.forma+' forma':'',p.umbra?p.umbra+' Umbra Forma':''].filter(Boolean).join(' and ')+' on top of the slots you have now.';
}
function slotName(b,i){const s=b.slots[i];return s.kind==='Mod'?'slot '+(b.slots.slice(0,i+1).filter(x=>x.kind==='Mod').length):s.kind}
function metaScreen(model,only){
  const foe=only&&foeOf(only), goals=foe?[[only,'against '+foe.name]]:metaGoals(model), goal=foe?only:goals.some(g=>g[0]===metaGoal[model.kind])?metaGoal[model.kind]:goals[0][0], e=L.items[role];
  const p=metaBuild(B,model,goal), box=el('div',null,'coachstart');
  if(goals.length>1){const row=el('div',null,'coachgoals');row.append(el('span','Build it for:'),...goals.map(([k,n])=>{const x=btn(n,()=>{metaGoal[model.kind]=k;metaScreen(model)},'cchip'+(k===goal?' on':''));x.setAttribute('aria-pressed',k===goal);return x}));box.append(row)}
  const used=p?p.b.slots.map((s,i)=>({s,i})).filter(x=>x.s.id):[];
  if(!used.length)box.append(el('p','The calculator found nothing to improve here.'));
  else{
    if(p.gains.length)box.append(el('p',p.gains.join(', ')));
    const f=el('div',null,'ccard is-info');f.append(el('b',planText(p)));
    if(p.changed.length)f.append(el('p',p.changed.map(x=>{const n=slotName(p.b,x.i);return n[0].toUpperCase()+n.slice(1)+' to '+polName(x.pol)}).join(', ')+'.'));
    f.append(el('p','Counts every mod at max rank and an Orokin '+isItemReactor()+' installed'+(used.some(x=>x.s.kind==='Exilus')?', plus an Exilus adapter':'')+(isWep()&&used.some(x=>x.s.kind==='Arcane')?' and an Arcane adapter':'')+'. '+p.left+' capacity left.'));box.append(f);
    for(const {s,i} of used){const m=find(s.id), row=el('div',null,'coachmod'), t=el('div'), pol=el('small',null,'coachpol'+(p.changed.some(x=>x.i===i)?' new':''));
      t.append(el('b',m.name),el('small',p.why.get(m.uniqueName)||'','dim'));if(s.kind!=='Arcane'&&s.pol)pol.append(polGlyph(s.pol));pol.append(el('span',p.changed.some(x=>x.i===i)?'forma':s.kind==='Mod'?'':s.kind));
      row.append(pic(m,'coachthumb'),t,pol);box.append(row)}
    if(p.shards.length)box.append(coachCard('info','Archon shards for this build',(frameShards().some(Boolean)?'The shards you have are already counted. Best use of the empty slots: ':'This frame has no shards yet. Best use of the five slots: ')+
      p.shards.map(x=>x.n+' '+x.x.c+' with '+shardBonus(x.x)).join(', ')+'.'));
    for(const n of p.notes)box.append(el('p',n,'dim'));
    const how=foe?'conditional bonuses '+($('cond').checked?'at max':'off. Tick "Conditional bonuses at max" first to let on-kill and similar mods compete'):model.kind==='frame'?'conditional bonuses at max':model.kind==='weapon'?'conditional bonuses at max'+(isMelee(B)?', '+META_COMBO+'x combo':'')+' and '+META_STATUSES+' status types on the target'+(RIVENS.some(m=>fits(m,'Mod'))?'. Rivens you have added are included':''):'';
    box.append(el('p','How it was picked: the calculator tried every mod in the game data'+(how?' with '+how:'')+'. '+
      (foe?'Scored by damage over '+foeSet.secs+' seconds against a level '+foeSet.level+' '+foe.unit+', with its armor, its weaknesses and status effects counted. Not counted: headshots, abilities, and mods whose effect the calculator cannot read.':model.kind==='weapon'?'Not counted: enemy armor and weaknesses, faction mods (swap a Bane or Expel mod in for a known enemy), and mods whose effect the calculator cannot read, such as Hunter Munitions.':model.kind==='frame'?'Not counted: augments, damage reduction from abilities'+(model.wf?', squad buffs, and arcanes that work by chance, such as Arcane Guardian.':' and squad buffs.'):'Not counted: companion attack and abilities.'),'dim'));
  }
  const add=btn('Put it in a new config',()=>{const c=structuredClone(p.b);c.notes='Meta build plan ('+goals.find(g=>g[0]===goal)[1]+'). '+planText(p)+(p.changed.length?' '+p.changed.map(x=>slotName(p.b,x.i)+': '+polName(x.pol)).join(', ')+'.':'');
    closeAct();e.names=e.names||[];e.configs.push(c);e.names[e.configs.length-1]=foe?foe.name:'Meta';e.active=e.configs.length-1;openUpgrade(role);say('Added as a new config. The planned forma is only in this config.'+(foe?'':' Tick "Conditional bonuses at max" to see its full numbers.'))});
  add.disabled=!used.length||e.configs.length>=20;
  screen((foe?'Best against '+foe.name+': ':'Meta build: ')+B.item,'The strongest build this app can calculate. It is not a community tier list.',box,[add,btn('Cancel',closeAct)]);
}
