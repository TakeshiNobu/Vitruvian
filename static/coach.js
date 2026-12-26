// Modding coach: reads the build on the upgrade screen and explains it.
// Every number comes from the app's own calculator, the wiki ability formulas in stats.json, or a mod's own text.
// Where none of those cover something, the coach says so instead of guessing.
let coachOn=false, coachEasy=true, coachChip='', coachNow=null, coachTimer;
try{coachOn=localStorage.getItem('coach')==='on';coachEasy=localStorage.getItem('coacheasy')!=='off'}catch{}
const coachSave=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const pct=v=>Math.round(v)+'%', listText=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const STAT={STR:'Strength',DUR:'Duration',RNG:'Range',EFF:'Efficiency'};
const SHORT_KEY={STR:AB_S,DUR:AB_D,RNG:AB_R,EFF:AB_E};
const readStat=(res,k)=>parseFloat(String(res?.r.find(x=>x[0]===k)?.[1]??0).replace(/,/g,''))||0;
const maxText=m=>statsAt(m,m.levelStats.length-1).join('\n');
const withSlot=(b,i,m,rank)=>({...b,slots:b.slots.map((s,n)=>n===i?{...s,id:m?m.uniqueName:null,rank:m?rank??m.levelStats.length-1:0}:s)});

// ---------- warframes ----------
const rowName=s=>s.replace(/([a-z])([A-Z])/g,'$1 $2').trim();
const COSTLY=/cost|drain|decay|interval|shrink|hits required/i;
function frameStats(b){
  const res=results(b), out={res};
  for(const k in SHORT_KEY)out[k]=parseInt(res.r.find(x=>x[0]===SHORT_KEY[k])[1],10);
  out.ehp=readStat(res,'Effective health');out.energy=readStat(res,'Energy');
  // the table stops at 175%, but channelled abilities still use what is above it
  out.effRaw=100+totalOf(res.abilityLog,AB_E);
  return out;
}
// adds the Strength that only reaches one ability, such as Precision Intensify
const withOnly=st=>{st.only={};for(const x of st.res.abilityLog)if(x.only&&x.k===AB_S&&!x.off)st.only[x.only-1]=(st.only[x.only-1]||0)+x.v;return st};
const totalOf=(log,k)=>log.filter(x=>x.k===k&&!x.off&&!x.only).reduce((n,x)=>x.set?x.v-100:n+x.v,0);
function frameKit(b){
  const it=itemOf(b), equipped=b.slots.map(s=>find(s.id)?.name).filter(Boolean);
  const armor=readStat(results(b),'Armor');
  return abilityList(b,it).map((a,n)=>{const key=statKey(a.name), data=key&&STATS[key]?.o.length?STATS[key]:null;
    return {n,a,name:a.name,data,env:data?abilityInputs(data,a,equipped,armor).env:null}});
}
const abilityAt=(ab,st)=>runAbility(ab.data,{STR:st.STR+(st.only?.[ab.n]||0),DUR:st.DUR,RNG:st.RNG,EFF:Math.min(175,st.EFF)},ab.env);
// The smallest value of one stat at which a row stops growing, with the other stats left as they are.
function rowCaps(ab,st,stat){
  const rest=['STR','DUR','RNG'].filter(k=>k!==stat), memo=new Map(), at=x=>{if(!memo.has(x))memo.set(x,abilityAt(ab,{...st,only:null,[stat]:x}));return memo.get(x)};
  const top=at(1000), out=[], low=abilityAt(ab,{...st,only:null,[stat]:60});
  ab.data.o.forEach(([raw],i)=>{const label=rowName(raw);
    const end=top[i].v;if(COSTLY.test(label)||!end||at(700)[i].v!==end||!(at(20)[i].v<end))return;
    let lo=20,hi=700;while(hi-lo>1){const mid=(lo+hi)>>1;if(at(mid)[i].v>=end-1e-9)hi=mid;else lo=mid}
    
    // a cap that also moves with another stat is only right for the build as it stands
    const shared=rest.filter(k=>[60,160].some(x=>abilityAt(ab,{...st,only:null,[stat]:60,[k]:x})[i].v!==low[i].v));
    out.push({ab,stat,label,i,shared,cap:hi,end,suff:top[i].suff,fmt:top[i].fmt,now:abilityAt(ab,st)[i].v});
  });
  return out;
}
// true when a row only exists to work out the capped one, such as damage reduction per particle
const feedsRow=(u,c)=>{const o=c.ab.data.o, name=o[u.i][4];return !!name&&o[c.i][1].split(' ').includes(name)&&!o.some((x,i)=>i!==c.i&&x[1].split(' ').includes(name))};
// Which rows of the four abilities move when one stat goes up.
function rowsUsing(kit,st,stat){
  return kit.filter(x=>x.data).flatMap(ab=>{
    const runs=[50,100,140].map(x=>abilityAt(ab,{...st,only:null,[stat]:x}));
    return ab.data.o.map(([raw],i)=>runs.some(r=>r[i].v!==runs[0][i].v)&&runs.every(r=>r[i].v!==null)?{ab,label:rowName(raw),i}:null).filter(Boolean)});
}
const frameScore=(b,kit,base)=>frameStatScore(frameStats(b),kit,base);
function frameStatScore(st,kit,base){ // abilities first, then staying alive, then energy
  let sum=0,n=0;
  for(const ab of kit)if(ab.data){const now=abilityAt(ab,st), was=abilityAt(ab,{STR:100,DUR:100,RNG:100,EFF:100});
    now.forEach((r,i)=>{if(!(was[i].v>0)||r.v===null||/energy cost/i.test(r.label))return;
      n++;sum+=Math.log(Math.max(r.v/was[i].v,.05))*(COSTLY.test(r.label)?-1:1)})}
  return (n?sum/n:0)+.5*Math.log(Math.max(1,st.ehp)/Math.max(1,base.ehp))-.45*Math.log(Math.max(200-st.EFF,25)/100)+(base.energy?.15*Math.log(st.energy/base.energy):0);
}
const ENERGY_FIX={frame:['Streamline','Equilibrium','Flow'],Archwing:['System Reroute','Auxiliary Power','Kinetic Diversion'],Necramech:['Necramech Streamline','Necramech Flow','Necramech Rage']};
const ENERGY_IN=/^(Equilibrium|Rage|Hunter Adrenaline|Energy Siphon|Energy Nexus|Arcane Energize|Archon Flow|Kinetic Diversion|Necramech Rage)$/;
function coachFrame(b){
  const kit=frameKit(b), st=frameStats(b), base=frameStats(bare(b)), known=kit.filter(x=>x.data), missing=kit.filter(x=>!x.data);
  withOnly(st);
  const wf=b.cat==='Warframes', noun=wf?'frame':b.cat==='Archwing'?'Archwing':'Necramech';
  const m={kind:'frame',wf,noun,targets:[],syn:[],rules:[],uses:{},st,base,kit};
  const caps=['STR','DUR','RNG'].flatMap(s=>known.flatMap(ab=>rowCaps(ab,st,s))).filter(c=>c.cap>100||st[c.stat]<c.cap);
  m.caps=caps;
  for(const s of ['STR','DUR','RNG','EFF'])m.uses[s]=rowsUsing(kit,st,s);

  const lean=['STR','DUR','RNG'].filter(s=>st[s]>=130).sort((x,y)=>st[y]-st[x]).slice(0,2).map(s=>STAT[s]);
  if(st.EFF>=150&&lean.length<2)lean.push('Efficiency');
  if(!lean.length&&st.ehp>=base.ehp*2)lean.push('Survivability');
  m.arche=lean.length?listText(lean)+' '+b.item:b.slots.some(s=>s.id)?'Balanced '+b.item:'No mods yet';
  m.archeNote=lean.length?'':'No stat stands out yet. Pick one or two that feed the abilities you use most.';

  for(const s of ['STR','DUR','RNG']){
    const mine=caps.filter(c=>c.stat===s).sort((x,y)=>x.cap-y.cap), uses=m.uses[s], v=st[s], name=STAT[s];
    if(!uses.length){if(!missing.length&&v>100)m.targets.push({state:'info',head:name+': '+pct(v),text:'None of the four abilities use '+name+', so mods for it are wasted here.'});continue}
    const lines=mine.slice(0,3).map(c=>{const cap=c.ab.name+': '+c.label, top=showNum(c.end,c.fmt)+c.suff;
      const at_=c.shared.length?' at your current '+listText(c.shared.map(k=>STAT[k])):'';
      return v>=c.cap?cap+' is maxed at '+top+' (reached at '+c.cap+'%'+at_+').':cap+' is '+showNum(c.now,c.fmt)+c.suff+'. It tops out at '+top+' with '+c.cap+'% '+name+at_+'.'});
    const top=mine[mine.length-1], over=top&&v>top.cap+10;
    if(over){const rest=[...new Set(uses.filter(u=>!mine.some(c=>c.ab===u.ab&&(c.i===u.i||feedsRow(u,c)))).map(u=>u.label))].slice(0,3);
      lines.push(rest.length?'Extra '+name+' past '+top.cap+'% only helps '+listText(rest)+'.':'Anything past '+top.cap+'% does nothing on this '+noun+'.')}
    if(!mine.length)lines.push('No cap in the ability formulas. It feeds '+listText([...new Set(uses.map(u=>u.ab.name))])+'.');
    if(v<100)lines.push('Below 100%, so everything it feeds is weaker than with no mods.');
    m.targets.push({state:v<100?'warn':mine.length&&v>=mine[0].cap?'good':'info',key:s,head:name+': '+pct(v)+(mine.length?' (cap '+[...new Set(mine.slice(0,3).map(c=>c.cap+'%'))].join(', ')+')':''),text:lines.join(' ')});
  }
  if(wf)m.shards=frameShardCards(b,m);
  // energy
  const costs=kit.map(ab=>{const row=ab.data&&abilityAt(ab,st).filter(r=>/energy cost/i.test(r.label)&&r.v>0).sort((x,y)=>y.v-x.v)[0];
    const plainCost=HELM.energy[ab.a.uniqueName]??helminthEntry(ab.a.uniqueName)?.energy;
    return {name:ab.name,v:row?row.v:!ab.data&&plainCost?plainCost*Math.max(200-st.EFF,25)/100:0}}).filter(x=>x.v>0).sort((x,y)=>y.v-x.v);
  const src=b.slots.map(s=>find(s.id)?.name).filter(n=>n&&ENERGY_IN.test(n));if(wf&&L.focus==='Zenurik')src.push('Zenurik focus');
  for(const x of wf?frameShards():[])if(x&&ENERGY_SHARD.test(shardBonus(x)))src.push(shardKind(x)+' ('+shardBonus(x)+')');
  if(!st.energy||!costs.length)m.targets.push({state:'info',head:'ENERGY',text:'The data lists no energy costs for this '+noun+', so there is no energy advice here.'});
  else{
    const c=costs[0], casts=Math.floor(st.energy/c.v), hurts=st.res.abilityLog.filter(x=>x.k===AB_E&&x.v<0&&!x.off).map(x=>x.from);
    const low=st.EFF<75||casts<2;m.costly=!low?-1:b.slots.findIndex(s=>{const n=find(s.id)?.name;return n&&s.kind==='Mod'&&hurts.includes(n)});
    const lines=[c.name+' costs '+Math.round(c.v)+' of your '+st.energy+' energy, so a full pool is '+casts+(casts===1?' cast.':' casts.')];
    if(hurts.length)lines.push(listText([...new Set(hurts)])+' lowers your Efficiency.');
    if(low){const have=new Set(b.slots.map(s=>family(find(s.id)?.name||''))), fix=ENERGY_FIX[noun].filter(n=>!have.has(n)&&MODS.some(x=>x.name===n));if(fix.length)lines.push('Fixes: '+listText(fix)+(!wf||L.focus==='Zenurik'?'':', or the Zenurik focus school')+'.')}
    if(src.length)lines.push('Energy coming in from: '+listText([...new Set(src)])+'.');
    if(st.effRaw>175)lines.push('Casts stop getting cheaper at 175% Efficiency (you have '+pct(st.effRaw)+'). More only helps abilities that drain over time.');
    m.targets.push({state:low?'warn':'good',key:'EFF',head:'ENERGY ECONOMY: '+pct(st.EFF)+' Efficiency',text:lines.join(' ')});
  }
  m.targets.push({state:st.ehp>=base.ehp*1.5?'good':'info',head:'SURVIVABILITY: '+st.ehp.toLocaleString()+' effective health',text:st.ehp>base.ehp*1.02?'That is '+(st.ehp/base.ehp).toFixed(1)+' times this '+noun+' with no mods'+(st.shardEhp?' or shards. Your shards give '+st.shardEhp.toLocaleString()+' of it':'')+'. Ability damage reduction is not included.':'Nothing here makes you tougher yet. Ability damage reduction is not included.'});

  // synergies: an equipped augment with the ability it changes, then links the game itself describes
  const have=b.slots.map((s,i)=>({i,s,mod:find(s.id)})).filter(x=>x.mod);
  for(const {i,s,mod} of have){const ab=kit.find(k=>statsAt(mod,s.rank).join(' ').includes(k.name+' Augment'));if(!ab)continue;
    const feeds=['STR','DUR','RNG'].filter(k=>m.uses[k].some(u=>u.ab===ab)), with_=have.filter(x=>x.mod!==mod&&feeds.some(k=>st.res.abilityLog.some(l=>l.from.startsWith(x.mod.name)&&l.k===SHORT_KEY[k]&&l.v>0)));
    m.syn.push({head:mod.name+(with_.length?' + '+with_[0].mod.name:' + '+ab.name),slots:[i,...with_.slice(0,1).map(x=>x.i)],text:clean(statsAt(mod,s.rank).join(' ').split(' Augment:')[1]||'')+(feeds.length?' '+ab.name+' grows with '+listText(feeds.map(k=>STAT[k]))+'.':'')});
  }
  const word=n=>new RegExp('(^|[^A-Za-z])'+n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![A-Za-z])','i');
  const links=[];
  for(const ab of kit)for(const other of kit){if(other===ab)continue;
    // one-word names such as Pull are also plain words, so those must match with their capital
    const re=other.name.includes(' ')?word(other.name):new RegExp(word(other.name).source);
    const line=clean(ab.a.description||'').split(/\n|(?<=\.)\s+/).find(x=>re.test(x));
    if(line&&!links.some(l=>l.text===line))links.push({head:ab.name+' + '+other.name,text:line})}
  m.links=links.slice(0,3);

  const first=[...caps].sort((x,y)=>x.shared.length-y.shared.length||(x.stat!=='STR')-(y.stat!=='STR')||x.cap-y.cap)[0];
  if(first)m.rules.push(['Know your cap',first.ab.name+' stops improving "'+first.label+'" at '+first.cap+'% '+STAT[first.stat]+'. Reach it, then spend slots on something else.']);
  else if(known.length)m.rules.push(['No hard caps','The formulas for these abilities have no Strength, Duration or Range cap, so more is always more.']);
  const weak=['STR','DUR','RNG'].filter(s=>!m.uses[s].length);
  if(weak.length&&!missing.length)m.rules.push(['Safe to give up',listText(weak.map(s=>STAT[s]))+' does not change any of the four abilities, so mods that lower it cost nothing.']);
  if(missing.length)m.rules.push(['Not verified','No formula on file for '+listText(missing.map(x=>x.name))+', so the coach has no rule for '+(missing.length>1?'them':'it')+'.']);
  m.score=x=>frameScore(x,kit,base);
  m.diff=(from,to)=>{const p=frameStats(from),q=frameStats(to);return [...['STR','DUR','RNG','EFF'].map(k=>[STAT[k],p[k],q[k],'%']),['Effective health',p.ehp,q.ehp,''],['Energy',p.energy,q.energy,'']]
    .filter(x=>x[1]!==x[2]).map(([n,x,y,s])=>n+' '+x.toLocaleString()+s+' to '+y.toLocaleString()+s)};
  m.chips=[...['STR','DUR','RNG'].filter(s=>m.uses[s].length||missing.length).map(s=>STAT[s]),'Energy','Survivability'];
  return m;
}

// ---------- archon shards ----------
const ENERGY_SHARD=/Energy Orb|Max Energy filled|pickup conversion/;
// run something as if the frame carried these shards instead
function withShards(list,fn){const e=L.items.frame, was=e.shards;e.shards=list;try{return fn()}finally{if(was===undefined)delete e.shards;else e.shards=was}}
function shardGroups(list=frameShards()){
  const g=new Map();for(const x of list){if(!x)continue;const k=[x.c,x.o].join(), y=g.get(k)||{x,n:0,v:0,key:SHARDS[x.c][2][x.o][3]};y.n++;y.v+=shardVal(x);g.set(k,y)}
  return [...g.values()];
}
const shardSum=g=>'+'+(+g.v.toFixed(1))+(/ %/.test(SHARDS[g.x.c][2][g.x.o][0])?'%':'')+' '+shardBonus(g.x);
const SHARD_ON={'melee-cd':'melee weapon','violet-cd':'melee weapon','prim-sc':'primary weapon','prim-elec':'primary weapon','sec-cc':'secondary weapon','sec-heat':'secondary weapon','tox-sd':'weapons','cor-max':'weapons'};
// what each kind of shard on the frame does for this build
function frameShardCards(b,m){
  const all=frameShards(), {st,caps,uses}=m, out=[], free=5-all.filter(Boolean).length;
  st.shardEhp=st.ehp-withShards([],()=>frameStats(b).ehp);
  for(const g of shardGroups()){const same=x=>x&&x.c===g.x.c&&x.o===g.x.o, head=shardSum(g)+' ('+g.n+' '+g.x.c+')';
    const k={'Ability Strength':'STR','Ability Duration':'DUR'}[g.key];
    if(k){const was=withShards(all.map(x=>same(x)?null:x),()=>frameStats(b))[k], got=caps.filter(c=>c.stat===k&&was<c.cap&&st[k]>=c.cap);
      const lines=[STAT[k]+' is '+pct(st[k])+' with '+(g.n>1?'them':'it')+' and '+pct(was)+' without.'];
      if(got.length)lines.push('That takes '+listText([...new Set(got.map(c=>c.ab.name))])+' to its cap.');
      const wasted=!uses[k].length||(caps.some(c=>c.stat===k)&&uses[k].every(u=>caps.some(c=>c.stat===k&&was>=c.cap&&c.ab===u.ab&&(c.i===u.i||feedsRow(u,c)))));
      if(wasted&&m.kit.every(x=>x.data))lines.push('Nothing on this frame uses the extra, so this shard could do more as something else.');
      out.push({state:wasted?'warn':'good',head,text:lines.join(' ')})}
    else if(g.key?.startsWith('f-'))out.push({state:'good',head,text:'Added after your mods, so percentage mods do not raise it. Already in the numbers above.'});
    else if(SHARD_ON[g.key])out.push({state:'info',head,text:'Counts on your '+SHARD_ON[g.key]+', not on the frame. Open that weapon\'s mod screen to see it.'});
    else out.push({state:'info',head,text:ENERGY_SHARD.test(shardBonus(g.x))?'Helps your energy, but the calculator cannot put a number on it.':'Works in game, but it is not in the totals here.'})}
  if(free&&all.some(Boolean)){const best=bestShards(b,x=>frameScore(x,m.kit,m.base),1)[0];
    if(best)out.push({state:'info',head:free+(free>1?' empty shard slots':' empty shard slot'),text:'By the calculator, '+best.x.c+' with '+shardBonus(best.x)+' would help this build most.'})}
  return out;
}
// the shards that raise a score most, one slot at a time, for the slots that are still empty
function bestShards(b,score,most=5){
  const now=frameShards(), list=Array.from({length:5},(_,i)=>now[i]||null), added=[];
  const all=Object.keys(SHARDS).flatMap(c=>SHARDS[c][2].map((o,i)=>/^(Ability|f-)/.test(o[3]||'')?{c,o:i,tau:!!now.find(Boolean)?.tau}:null)).filter(Boolean);
  for(let n=0;n<5&&added.length<most;n++){if(list[n])continue;
    let best=null;const base=withShards(list,()=>score(b));
    for(const x of all){list[n]=x;const v=withShards(list,()=>score(b));if(v>base+.001&&(!best||v>best.v))best={v,x}}
    list[n]=best?.x||null;if(!best)break;added.push(best.x)}
  return shardGroups(added);
}

// ---------- weapons ----------
const shardHits=(key,cat)=>({'melee weapon':cat==='Melee','primary weapon':cat==='Primary','secondary weapon':cat==='Secondary'})[SHARD_ON[key]]??['Primary','Secondary','Melee'].includes(cat);
const dpsKey=res=>res.r.some(x=>x[0]==='Sustained DPS')?'Sustained DPS':res.r[0][0];
function weaponScore(b){const r=results(b);return Math.log(Math.max(1,r.calc.math.sustained??r.calc.math.burst))+.1*Math.log(1+readStat(r,'Status chance')/100*(readStat(r,'Multishot')||1))}
function coachWeapon(b){
  const res=results(b), none=results(bare(b)), t=b.cat==='SentinelWeapons'||frameStrength(b)?res.calc.t:totals(b).t, melee=isMelee(b), it=D[b.cat].find(x=>x.name===b.item), hit=melee?'hit':'shot';
  const m={kind:'weapon',targets:[],syn:[],rules:[],links:[]}, g=k=>readStat(res,k), g0=k=>readStat(none,k);
  const cc=g('Critical chance'), cm=g('Critical multiplier'), sc=g('Status chance'), ms=g('Multishot')||1, key=dpsKey(res), dps=g(key), dps0=g0(key);
  const critGain=1+cc/100*(cm-1), procs=sc/100*ms, crit=critGain>=2, stat=procs>=1;
  const any=b.slots.some(s=>s.id);
  m.arche=!any?'No mods yet':(crit&&stat?'Hybrid: critical and status':crit?'Critical':stat?'Status':'Raw damage')+' build';
  m.archeNote='Unmodded: '+g0('Critical chance')+'% critical chance at '+g0('Critical multiplier')+'x, '+g0('Status chance')+'% status chance.';
  if(any)m.targets.push({state:'good',head:key.toUpperCase()+': '+dps.toLocaleString(),text:(dps/Math.max(1,dps0)).toFixed(1)+' times the unmodded weapon. Damage from status effects is not counted.'});
  const dmg=t.Damage||0;
  m.targets.push(dmg<=0?{state:'warn',head:'BASE DAMAGE: +0%',text:'No base damage mod. One of these is usually the first mod a weapon wants, because every element is worked out from it.'}
    :{state:'good',head:'BASE DAMAGE: +'+Math.round(dmg)+'%',text:'These bonuses add together, so another +60% would only be worth '+pct(((1+dmg/100+.6)/(1+dmg/100)-1)*100)+' more damage.'});
  if(!melee)m.targets.push((t.Multishot||0)<=0?{state:'warn',head:'MULTISHOT: '+ms.toFixed(2),text:'No multishot mod. It multiplies your damage and your chances at a status effect, separately from base damage.'}
    :{state:'good',head:'MULTISHOT: '+ms.toFixed(2),text:'That is '+pct(t.Multishot)+' extra projectiles on average, each with its own crit and status rolls.'});
  const onIt=shardGroups().filter(x=>SHARD_ON[x.key]&&shardHits(x.key,b.cat));
  if(onIt.length)m.targets.push({state:'good',head:'ARCHON SHARDS: '+listText(onIt.map(x=>x.n+' '+x.x.c)),text:listText(onIt.map(shardSum))+' from your Warframe. '+(onIt.some(x=>x.key==='sec-heat')&&!$('cond').checked?'The Heat kill bonus only counts with "Conditional bonuses at max" on.':'Already in every number here.')});
  const cc0=g0('Critical chance');
  m.targets.push({state:cc>=100||crit?'good':'info',head:'CRITICAL: '+cc.toFixed(0)+'% at '+cm.toFixed(1)+'x',text:'Adds '+pct((critGain-1)*100)+' damage on average. '+
    (cc>=100?'Every '+hit+' crits, and '+pct(cc%100)+' of them roll one tier higher.':cc0<15?'This weapon starts at only '+cc0+'%, and crit chance mods multiply that, so they give little here.':'Critical chance and critical damage multiply each other, so use them as a pair.')});
  m.targets.push({state:stat?'good':'info',head:'STATUS: '+sc.toFixed(0)+'%',text:'About '+procs.toFixed(1)+' status effects per '+hit+(melee||ms<=1?'.':' with multishot.')});
  const el_=Object.keys(TYPE).filter(k=>res.r.some(x=>x[0]===k+' per hit')&&!['impact','puncture','slash'].includes(k)), title=k=>k[0].toUpperCase()+k.slice(1);
  m.targets.push(el_.length?{state:'good',head:'ELEMENTS: '+el_.map(title).join(', '),text:el_.filter(k=>PAIR[k]).map(k=>title(k)+' is '+PAIR[k].map(title).join(' + ')+'.').join(' ')||'Add a second element to combine it with this one.'}
    :{state:'warn',head:'ELEMENTS: none',text:'Element mods add damage on top of base damage and decide which status effects you cause.'});
  // conflicts written on the mods themselves
  for(const [i,s] of b.slots.entries()){const mod=find(s.id), d=mod?.description||'';if(!mod)continue;
    if(/Fire Rate cannot be modified/i.test(d)&&(t['Fire Rate']||0)>0)m.targets.unshift({state:'warn',slot:i,head:'CONFLICT: '+mod.name,text:'This mod locks fire rate, so your fire rate mods do nothing in game. The numbers here still count them.'});
    const need=d.match(/Only compatible with ([\w-]+) Trigger/i);
    if(need&&it.trigger&&!it.trigger.toLowerCase().includes(need[1].toLowerCase().slice(0,4)))m.targets.unshift({state:'warn',slot:i,head:'WRONG TRIGGER: '+mod.name,text:'It needs a '+need[1]+' trigger. This weapon is '+it.trigger+'.'})}
  for(const k of el_)if(PAIR[k]){const slots=PAIR[k].map(p=>b.slots.findIndex(s=>{const x=find(s.id);return x&&new RegExp('\\+[\\d.]+% '+(p==='tau'?'Tau':p),'i').test(statsAt(x,s.rank).join('\n'))}));
    const got=slots.filter(i=>i>=0);if(got.length)m.syn.push({head:got.map(i=>find(b.slots[i].id).name).filter((x,i,a)=>a.indexOf(x)===i).join(' + '),slots:got,text:PAIR[k].map(title).join(' and ')+' combine into '+title(k)+'.'+(got.length<2?' The other half is built into the weapon.':'')})}
  if((t['Critical Chance']||0)>0&&(t['Critical Damage']||0)>0)m.syn.push({head:'Critical chance + critical damage',slots:[],text:'Together they multiply your damage by '+critGain.toFixed(2)+', up from '+(1+cc0/100*(g0('Critical multiplier')-1)).toFixed(2)+' unmodded.'});
  m.rules.push(['Mix, don\'t stack','Bonuses of the same kind add together. Different kinds multiply. One mod each of base damage'+(melee?', attack speed':', multishot')+', crit and element beats three of the same.']);
  m.rules.push(['Order matters','Elements combine in slot order, left to right. Drag the mods around to change what they make.']);
  if(isExaltedRole(role))m.rules.push(['Exalted weapon',frameStrength(b)?'Your '+(MECHWEAPON[b.item]?'Necramech':'Warframe')+'\'s Ability Strength, '+upTo(frameStrength(b),2)+'%, is counted. '+(STRENGTH_ADDS[plain(b.item)]?'It adds to base damage mods, so the more Strength you have, the less those mods give.':'It multiplies with base damage mods.'):'Your Warframe\'s Ability Strength does not count here.']);
  m.score=weaponScore;
  m.diff=(from,to)=>{const p=results(from),q=results(to),k=dpsKey(p),x=readStat(p,k),y=readStat(q,k);
    const more=['Critical chance','Critical multiplier','Status chance','Multishot','Fire rate','Attack speed'].map(n=>[n,p.r.find(r=>r[0]===n)?.[1],q.r.find(r=>r[0]===n)?.[1]]).filter(z=>z[1]!==z[2]);
    return [...(x!==y?[k+' '+(y>=x*10?Math.round(y/Math.max(1,x))+' times higher':(y>x?'+':'')+pct((y/Math.max(1,x)-1)*100))]:[]),...more.map(z=>z[0]+' '+z[1]+' to '+z[2])]};
  m.chips=['Damage','Critical','Status','Elements',...(melee?['Attack speed']:['Multishot','Fire rate'])];
  return m;
}

// ---------- companions ----------
const PET_UTILITY=['Vacuum','Fetch','Loyal Companion','Regen','Medi-Ray','Medi-Pet Kit','Animal Instinct'];
function coachPet(b){
  const res=results(b), none=results(bare(b)), hp=readStat(res,'Effective health'), hp0=readStat(none,'Effective health'), have=new Set(b.slots.map(s=>family(find(s.id)?.name||'')));
  const m={kind:'pet',targets:[],syn:[],rules:[],links:[]};
  m.arche=!b.slots.some(s=>s.id)?'No mods yet':hp0&&hp>=hp0*2?'Survivability companion':'General companion';
  if(hp0)m.targets.push({state:hp>=hp0*2?'good':'warn',head:'SURVIVABILITY: '+hp.toLocaleString()+' effective health',text:hp>hp0*1.02?(hp/hp0).toFixed(1)+' times an unmodded one'+(b.slots.some(s=>/^Link /.test(find(s.id)?.name||''))?', with what your Warframe passes on through Link mods.':'.'):'No health, shield or armor mods counted yet. A companion that is down does nothing for you.'});
  else m.targets.push({state:'info',head:'SURVIVABILITY',text:needParts(b)?'Pick its parts above first. Its health, shields and armor come from them.':'Base health for this companion is not in the game data, so the coach cannot rate it.'});
  const links=b.slots.map((s,i)=>({i,s,mod:find(s.id)})).filter(x=>/^Link /.test(x.mod?.name||''));
  m.targets.push(links.length?{state:'good',head:'WARFRAME LINKS: '+links.length,text:links.map(x=>x.mod.name+': '+statsAt(x.mod,x.s.rank).join(' ')).join('. ')+'.'}
    :petKind(item())==='sentinel'?{state:'info',head:'WARFRAME LINKS',text:'Sentinels cannot take Link mods.'}:{state:'info',head:'WARFRAME LINKS: none',text:'Link mods give the companion a share of your Warframe\'s health, shields or armor, so they suit a tanky frame.'});
  m.utility=PET_UTILITY.map(n=>MODS.find(x=>x.name===n&&fits(x,'Mod'))).filter(x=>x&&!have.has(family(x.name)));
  m.targets.push({state:'info',head:'ABILITIES AND ATTACK',text:'Its attack is modded on the companion weapon. Damage from its abilities is not in the calculator, so the coach does not rank those mods.'});
  for(const x of links)m.syn.push({head:x.mod.name+' + '+(L.items.frame?build('frame').item:'your Warframe'),slots:[x.i],text:'Grows when you raise the same stat on your Warframe.'});
  m.rules.push(['Keep it alive first','Fill health, shields and armor before utility mods.']);
  m.score=x=>Math.log(Math.max(1,readStat(results(x),'Effective health')));
  m.diff=(from,to)=>['Effective health','Health','Shields','Armor'].map(k=>[k,readStat(results(from),k),readStat(results(to),k)]).filter(x=>x[1]!==x[2]).map(x=>x[0]+' '+x[1].toLocaleString()+' to '+x[2].toLocaleString());
  m.chips=['Survivability','Healing','Loot'];
  return m;
}

// ---------- suggestions ----------
// "Easier" mods: ones the game puts in its ordinary drop pool (the data marks those as transmutable) with no drawback line.
const easyMod=m=>!!m.riven||(m.transmutable===true||m.compatName==='AURA'||(['Archwing','Necramech'].includes(m.compatName)&&!/^Primed /.test(m.name))||PET_UTILITY.includes(m.name))&&!/(^|\n)-[\d.]+%/.test(maxText(m));
const chipTest={Strength:/\+[\d.]+% Ability Strength/,Duration:/\+[\d.]+% Ability Duration/,Range:/\+[\d.]+% Ability Range/,Energy:/\+[\d.]+% (Ability Efficiency|Energy)|to Energy|energy orb/i,
  Survivability:/\+?[\d.]+%? (of )?[^\n]*\b(Health|Shield|Shields|Armor)\b|Damage Reduction/,Damage:/\+[\d.]+% (Melee )?Damage(?! to)/,Critical:/\+[\d.]+% Critical/,Status:/\+[\d.]+% Status/,
  Elements:/\+[\d.]+% (Heat|Cold|Electricity|Toxin|Blast|Radiation|Gas|Magnetic|Viral|Corrosive|Tau)/,Multishot:/\+[\d.]+% Multishot/,'Fire rate':/\+[\d.]+% Fire Rate/,'Attack speed':/\+[\d.]+% Attack Speed/,
  Healing:/heal|regen|restor/i,Loot:/pickup|resource|loot|collect|credits/i};
const coachFilter=m=>!coachOn||!coachChip||!chipTest[coachChip]||chipTest[coachChip].test(maxText(m));
function capacity(b){
  const used=b.slots.reduce((n,s)=>n+Math.max(0,drain(s)),0), cap=ownCapacity()+builtIn()+b.slots.reduce((n,s)=>n+Math.max(0,-drain(s)),0);
  return cap-used;
}
function candidates(b,kind,easy=coachEasy){
  const used=new Set(b.slots.map(s=>oneOf(find(s.id))));
  return [...RIVENS,...MODS].filter(m=>fits(m,kind)&&!used.has(oneOf(m))&&(!easy||easyMod(m))&&!/Only compatible with|cannot be modified/i.test(m.description||''));
}
// best mods for one slot, by how far they move the score
function bestFor(b,i,model,limit){
  const base=model.score(withSlot(b,i,null));
  return candidates(b,b.slots[i].kind).map(mod=>({mod,i,gain:model.score(withSlot(b,i,mod))-base})).filter(x=>x.gain>.005).sort((x,y)=>y.gain-x.gain).slice(0,limit);
}
function suggest(b,model){
  // too expensive to cast: first offer something in place of the mod that costs the most Efficiency
  if(model.costly>=0){const i=model.costly, gone=frameStats(withSlot(b,i,null)), gave=['STR','DUR','RNG'].filter(k=>model.st[k]>gone[k]);
    // something that raises the same stat without the Efficiency cost, or else the best mod that costs none
    const ok=bestFor(b,i,model,60).map(x=>({x,st:frameStats(withSlot(b,i,x.mod))})).filter(y=>y.st.EFF>=gone.EFF);
    const fix=(ok.find(y=>gave.some(k=>y.st[k]>gone[k]))||ok[0])?.x;
    if(fix)return [{...fix,out:find(b.slots[i].id),lead:'Too expensive to cast? ',text:model.diff(b,withSlot(b,i,fix.mod)).slice(0,3).join(', ')},...suggest(b,{...model,costly:-1}).slice(0,1)]}
  const empty=b.slots.findIndex(s=>s.kind==='Mod'&&!s.id);
  if(empty>=0)return bestFor(b,empty,model,3).map(x=>({...x,text:model.diff(b,withSlot(b,empty,x.mod)).slice(0,3).join(', ')}));
  // full build: only a mod the calculator can judge may be called the weakest
  const now=model.score(b), judged=b.slots.map((s,i)=>({s,i})).filter(x=>x.s.kind==='Mod'&&find(x.s.id)).map(x=>({...x,loss:now-model.score(withSlot(b,x.i,null))})).filter(x=>Math.abs(x.loss)>.001).sort((x,y)=>x.loss-y.loss);
  const weak=judged[0];if(!weak)return [];
  return bestFor(b,weak.i,model,3).filter(x=>x.gain>weak.loss+.02).slice(0,2).map(x=>({...x,out:find(weak.s.id),text:model.diff(b,withSlot(b,weak.i,x.mod)).slice(0,3).join(', ')}));
}
// A full set of mods that fits the capacity, one slot at a time. Goes into a new config, so nothing is overwritten.
function starter(b,model){
  let out=withStance({...b,slots:b.slots.map(s=>({...s,id:null,rank:0}))});
  for(const kind of ['Aura','Mod','Exilus'])for(;;){
    const open=out.slots.map((s,i)=>({s,i})).filter(x=>x.s.kind===kind&&!x.s.id);if(!open.length)break;
    const left=capacity(out), base=model.score(out);let best=null;
    for(const mod of candidates(out,kind)){
      if(kind==='Exilus'&&/^Exilus/.test(mod.name))continue;
      const gain=model.score(withSlot(out,open[0].i,mod))-base, r=mod.levelStats.length-1;
      for(const {s,i} of open){const cost=drain({...s,id:mod.uniqueName,rank:r});if(cost>left)continue;
        const worth=kind==='Aura'?gain-cost*.02:gain>.005?gain/(cost+8):0;
        if(worth>0&&(!best||worth>best.worth+1e-9))best={worth,mod,i}}
    }
    if(!best)break;out=withSlot(out,best.i,best.mod);
  }
  if(model.utility)for(const mod of model.utility){const i=out.slots.findIndex(s=>!s.id), r=mod.levelStats.length-1;if(i<0)break;
    if(!out.slots.some(s=>family(find(s.id)?.name||'')===family(mod.name))&&drain({...out.slots[i],id:mod.uniqueName,rank:r})<=capacity(out))out=withSlot(out,i,mod)}
  return out;
}
function starterScreen(model){
  const b=starter(B,model), list=el('div',null,'coachstart'), used=b.slots.filter(s=>s.id), e=L.items[role];
  for(const s of used){const m=find(s.id), row=el('div',null,'coachmod');row.append(pic(m,'coachthumb'));const t=el('div');t.append(el('b',m.name),el('small',statsAt(m,s.rank).join(' · '),'dim'));row.append(t,el('small',s.kind));list.append(row)}
  const gains=model.diff(stripped(B),b);
  if(gains.length)list.prepend(el('p',gains.join(', ')));
  list.append(el('p',(model.kind==='frame'?'Picked by scoring each mod against this '+model.noun+'\'s ability formulas, with some weight on survivability and energy.'+(model.wf?' Your Archon shards are counted.':''):model.kind==='weapon'?'Picked by the damage calculator. It does not count status effect damage or faction bonuses.':'Picked for survivability, then common utility mods.')+' A place to start, not the community\'s best build. '+capacity(b)+' capacity left.','dim'));
  const add=btn('Put it in a new config',()=>{closeAct();e.names=e.names||[];e.configs.push(structuredClone(b));e.names[e.configs.length-1]='Starter';e.active=e.configs.length-1;openUpgrade(role);say('Added as a new config. Your other configs are unchanged.')});
  add.disabled=!used.length||e.configs.length>=20;
  screen('Starter build: '+B.item,used.length?'':'Nothing to suggest',list,[add,btn('Cancel',closeAct)]);
}

// ---------- notes on each equipped mod ----------
function modNotes(b,model){
  const notes=new Map(), now=model.score(b);
  b.slots.forEach((s,i)=>{const mod=find(s.id);if(!mod||s.kind==='Arcane')return;
    const without=withSlot(b,i,null), lines=[], n={lines,tag:'',warn:false};notes.set(i,n);
    if(model.kind==='frame'){
      const p=frameStats(without), q=model.st;
      for(const k of ['STR','DUR','RNG','EFF'])if(p[k]!==q[k])lines.push(STAT[k]+' '+(q[k]>p[k]?'+':'')+(q[k]-p[k])+'%: '+p[k]+'% without it, '+q[k]+'% with it.');
      if(p.ehp!==q.ehp)lines.push('Effective health '+p.ehp.toLocaleString()+' to '+q.ehp.toLocaleString()+'.');
      if(p.energy!==q.energy)lines.push('Energy '+p.energy+' to '+q.energy+'.');
      const got=model.caps.filter(c=>p[c.stat]<c.cap&&q[c.stat]>=c.cap);
      for(const c of got)lines.push('Takes '+c.ab.name+' to its cap ('+c.cap+'% '+STAT[c.stat]+').');
      if(got.length)n.tag=STAT[got[0].stat]+' cap';
      const down=['STR','DUR','RNG','EFF'].filter(k=>q[k]<p[k]&&(k==='EFF'||model.uses[k].length));
      if(down.some(k=>q[k]<(k==='EFF'?75:100))){n.warn=true;lines.push('Watch out: it pulls '+listText(down.map(k=>STAT[k]))+' down.')}
      const caps=model.caps.filter(c=>c.stat==='STR');
      if(q.STR>p.STR&&caps.length&&caps.every(c=>p.STR>=c.cap)&&model.uses.STR.every(u=>caps.some(c=>c.ab===u.ab&&(c.i===u.i||feedsRow(u,c))))){n.tag='Over cap';lines.push('Every Strength cap is already met without it.')}
    }else for(const x of model.diff(without,b))lines.push(x+'.');
    if(model.targets.some(t=>t.slot===i))n.warn=true;
    for(const y of model.syn)if(y.slots.includes(i)){if(!n.tag)n.tag='Synergy';lines.push(y.head+'.')}
    if(!lines.length)lines.push('The calculator does not count this one. Its effect is the text above.');
    n.loss=now-model.score(without);
  });
  return notes;
}
// lines for the pop-up of an equipped mod
function coachWhy(node){
  const i=node.closest?.('#slots .slot,#arcanes .slot')?.dataset.i, n=coachOn&&i!==undefined&&coachNow?.notes.get(+i);if(!n)return [];
  const box=el('div',null,'whymod');box.append(el('h4','Why this mod?'));const ul=el('ul');for(const x of n.lines)ul.append(el('li',x));box.append(ul);return [box];
}

// ---------- the panel ----------
const MARK={good:'M4 12l5 6L20 5',warn:'M12 3 22 21H2zM12 10v5M12 18h.1',info:'M12 3a9 9 0 1 0 .1 0M12 11v6M12 7h.1',aim:'M12 4a8 8 0 1 0 .1 0M12 8a4 4 0 1 0 .1 0M12 1v5M12 18v5M1 12h5M18 12h5'};
function mark(k){const s=el('span',null,'cmark');s.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+MARK[k]+'"/></svg>';return s}
function coachCard(state,head,text){const c=el('div',null,'ccard is-'+state), h=el('b');if(state!=='plain')h.append(mark(state));h.append(el('span',head));c.append(h);if(text)c.append(el('p',text));return c}
function drawCoach(){
  clearTimeout(coachTimer);if(!coachOn||$('upgrade').hidden||!B)return;
  const m=(isSuit(B.cat)?coachFrame:B.cat==='Sentinels'||B.cat==='Pets'?coachPet:coachWeapon)(B);
  m.notes=modNotes(B,m);coachNow=m;
  const box=$('coachbody'), top=box.scrollTop, out=[], section=(title,cards)=>{if(cards.length)out.push(el('h3',title),...cards)};
  $('coachsub').textContent='Build notes: '+B.item;
  const arche=el('div',null,'ccard arche'), at=el('div');at.append(el('small','Archetype detected'),el('b',m.arche));if(m.archeNote)at.append(el('p',m.archeNote));arche.append(mark('aim'),at);out.push(arche);
  section('Key stat targets',m.targets.map(t=>coachCard(t.state,t.head,t.text)));
  if(m.shards?.length)section('Archon shards',m.shards.map(t=>coachCard(t.state,t.head,t.text)));
  section('Mod synergies detected',m.syn.map(s=>coachCard('plain',s.head,s.text)));
  section('How the abilities work together',m.links.map(s=>coachCard('plain',s.head,s.text)));
  const picks=suggest(B,m), left=capacity(B), cards=picks.map(x=>{
    const r=x.mod.levelStats.length-1, c=el('div',null,'ccard is-plain pick'), t=el('div');
    const cost=drain({...B.slots[x.i],id:x.mod.uniqueName,rank:r})-drain(B.slots[x.i]);
    t.append(el('b',x.out?x.out.name+' → '+x.mod.name:x.mod.name),el('p',(x.lead||'')+x.text+(cost>left?'. Needs '+(cost-left)+' more capacity: add forma or lower a rank.':'')));
    c.append(pic(x.mod,'coachthumb'),t,btn(x.out?'Swap':'Add',()=>{const s=B.slots[x.i];s.id=x.mod.uniqueName;s.rank=r;sel=x.i;render()}));return c});
  if(m.utility?.length)cards.push(...m.utility.slice(0,3).map(x=>coachCard('plain',x.name,maxText(x).replace(/\n/g,' '))));
  if(!cards.length)cards.push(coachCard('plain','Nothing clearly better',coachEasy?'No easier mod beats what you have, by the calculator. Turn off the switch below to include late-game mods.':'By the calculator, no single swap beats what you have.'));
  const easy=el('label',null,'switch'), eb=el('input');eb.type='checkbox';eb.checked=coachEasy;eb.onchange=()=>{coachEasy=eb.checked;coachSave('coacheasy',coachEasy?'on':'off');drawCoach()};
  easy.append(el('span'),el('span','Easier mods only: common drops with no drawbacks'),eb,el('i'));
  section('New player recommendation',[...cards,easy,btn('Suggest a full starter build',()=>starterScreen(m),'wide'),btn('Suggest a meta build',()=>metaScreen(m),'wide')]);
  section(m.rules.length>1?'Core rules':'Core rule',m.rules.map(([h,t])=>coachCard('plain',h,t)));
  if(m.kind==='frame'){const feed=['STR','DUR','RNG'].filter(s=>m.uses[s].length).map(s=>{
    const by=new Map();for(const u of m.uses[s])by.set(u.ab.name,[...(by.get(u.ab.name)||[]),u.label]);
    const c=coachCard('plain',STAT[s]);for(const [name,rows] of by){const p=el('p');p.append(el('em',name),': '+rows.slice(0,4).join(', ')+(rows.length>4?' and '+(rows.length-4)+' more':''));c.append(p)}return c});
    section('What each stat feeds',feed)}
  out.push(el('p','Ability caps come from WARFRAME Wiki formulas (CC BY-NC-SA). Everything else is this app\'s calculator and the mods\' own text.','dim'));
  box.replaceChildren(...out);box.scrollTop=top;
  // marks on the mod cards
  document.querySelectorAll('#slots .slot,#arcanes .slot').forEach(d=>{d.querySelector('.ctag')?.remove();const n=m.notes.get(+d.dataset.i), row=d.querySelector('.polrow');if(!n||!row||(!n.tag&&!n.warn))return;
    const t=el('span',null,'ctag'+(n.warn?' warn':''));if(n.warn)t.append(mark('warn'));t.append(el('span',n.tag||'Trade-off'));row.prepend(t)});
  drawChips(m);
}
function drawChips(m){
  const box=$('coachchips');box.hidden=!coachOn||!m||B.slots[sel]?.kind==='Arcane';
  if(coachChip&&(box.hidden||!m.chips.includes(coachChip))){coachChip='';renderList()}
  if(!box.hidden)box.replaceChildren(el('span','Recommended for '+plain(B.item)+':'),...m.chips.map(c=>{const b=btn(c,()=>{coachChip=coachChip===c?'':c;renderList();drawChips(m)},'cchip'+(c===coachChip?' on':''));b.setAttribute('aria-pressed',c===coachChip);return b}));
}
// Called whenever the numbers change. Does nothing while the coach is off.
function renderCoach(){
  renderFoes();alignArcanes();
  clearTimeout(coachTimer);if(!coachOn)return;
  coachTimer=setTimeout(drawCoach,120);
}
// The arcanes sit level with the middle of the mod rows, but never lower than the last one. Frames and melee have an aura or stance row above those, guns do not.
function alignArcanes(){
  const box=$('arcanes'), slots=$('slots'), i=B?B.slots.findIndex(s=>s.kind==='Mod'):-1, j=B?B.slots.findLastIndex(s=>s.kind==='Mod'):-1;
  const first=slots.querySelector('[data-i="'+i+'"]'), last=slots.querySelector('[data-i="'+j+'"]');
  if($('upgrade').hidden)return;
  if(innerWidth<=1000||box.hidden||!first||!last){box.style.marginTop='';return}
  const from=first.offsetParent===slots?0:slots.offsetTop, top=first.offsetTop-from, end=last.offsetTop+last.offsetHeight-from;
  // the arcane cards share the height of the slots, so a long description cannot push the mod list down; hovering shows all of it
  const cards=[...box.children], arcs=cards.filter(x=>!x.classList.contains('mslot')), rest=cards.reduce((n,x)=>n+(arcs.includes(x)?0:x.offsetHeight),10*(cards.length-1));
  const ah=Math.max(110,Math.floor((end-rest)/(arcs.length||1)));box.style.setProperty('--ah',ah+'px');box.classList.toggle('tight',ah<150);
  for(const t of box.querySelectorAll('.stats'))t.style.webkitLineClamp=Math.max(1,Math.floor((t.clientHeight+1)/parseFloat(getComputedStyle(t).lineHeight)));
  box.style.marginTop=Math.round(Math.max(0,Math.min((top+end-box.offsetHeight)/2,end-box.offsetHeight)))+'px';
}
// Whole rows of mods, sized so they end where the panel does. Every screen uses the size that gives a Warframe, with its
// three rows of slots, two rows of mods; screens with fewer slots, and tall windows, get more rows instead of bigger cards.
function fitList(){
  const list=$('list'), h=list.clientHeight, gap=8;if($('upgrade').hidden||innerWidth<=1000||h<40)return;
  const slot=$('slots').firstElementChild?.offsetHeight||0, rest=$('collection').offsetHeight-h, frame=($('collection').parentElement.clientHeight-3*(slot+3)-rest-24-gap)/2;
  const rows=Math.max(h<150?1:2,Math.round((h+gap)/(Math.min(120,Math.max(100,frame))+gap)-.1));
  let best={rows,h:(h+gap)/rows-gap};best.w=best.h*1.4;
  // too few mods to fill the width: use fewer rows and larger cards, whichever covers the most of the panel
  const n=list.querySelectorAll('.mod').length, W=list.clientWidth, few=n>0&&Math.ceil(n/rows)*(best.w+gap)-gap<W;
  if(few){let most=0;for(let r=1;r<=rows;r++){
    const rh=(h+gap)/r-gap, cw=(W+gap)/Math.ceil(n/r)-gap, w=Math.min(cw,rh*2.1,420), x={rows:r,w,h:Math.min(rh,w/.8)};
    if(w*x.h>most){most=w*x.h;best=x}}}
  list.classList.toggle('few',few);
  list.style.setProperty('--rows',best.rows);list.style.setProperty('--rh',best.h+'px');list.style.setProperty('--rw',Math.floor(best.w*100)/100+'px');
}
const listWatch=new ResizeObserver(fitList);listWatch.observe($('list'));
new MutationObserver(fitList).observe($('list'),{childList:true}); // a search, a filter or another slot
const arcaneWatch=new ResizeObserver(alignArcanes);arcaneWatch.observe($('slots'));arcaneWatch.observe($('arcanes'));
// One window at a time stands on the right: the coach, the enemy matchup (foes.js), or none.
function setSide(name){
  // measure, change the layout, then slide the slots and arcanes from where they were
  const moving=[$('slots'),$('arcanes'),$('sidesw')], was=moving.map(x=>x.getBoundingClientRect()), calm=document.documentElement.classList.contains('calm');
  const had=coachOn, on=name==='coach';side=name;coachOn=on;coachSave('coach',on?'on':'off');coachSave('foes',name==='foes'?'on':'off');applySide();alignArcanes();
  if(on)drawCoach();else if(had){coachNow=null;document.querySelectorAll('.ctag').forEach(x=>x.remove());drawChips(null);if(coachChip){coachChip='';renderList()}}
  if(name==='foes')drawFoes();
  if(calm)return;
  const ease={duration:320,easing:'cubic-bezier(.2,.7,.2,1)'};
  moving.forEach((x,i)=>{const r=x.getBoundingClientRect();if(!r.width||!was[i].width)return;const d=was[i].left-r.left, y=was[i].top-r.top;if(d||y)x.animate([{transform:'translate('+d+'px,'+y+'px)'},{transform:'none'}],ease)});
  const panel=on?$('coach'):foesHere()?$('foes'):null;
  if(panel)panel.animate([{transform:'translateX(110%)',opacity:0},{transform:'none',opacity:1}],ease);
}
const setCoach=on=>setSide(on?'coach':'');
function applySide(){
  const foes=foesHere();
  $('coach').hidden=!coachOn;$('coachbox').checked=coachOn;$('coachstate').textContent=coachOn?'Active':'Off';$('coachsw').classList.toggle('on',coachOn);
  $('foes').hidden=!foes;$('foebox').checked=side==='foes';$('foestate').textContent=side==='foes'?'Active':'Off';$('foesw').classList.toggle('on',side==='foes');$('foesw').hidden=!!B&&!isWep();
  document.querySelector('.up').classList.toggle('coaching',coachOn||foes);
}
$('coachbox').onchange=()=>setCoach($('coachbox').checked);
$('coachx').onclick=()=>{setCoach(false);$('coachbox').focus()};
