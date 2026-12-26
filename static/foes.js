// Enemy matchup: what the weapon on the mod screen does to one heavy enemy of each faction, and which of your setups does it best.
// Weaknesses, health, shields, armor and their growth with level: WARFRAME Wiki, checked 2026-12-26 (see LICENSE-wiki-ability-data.txt).
// It shoots at a target that never dies and adds up hits and status damage, on average rolls. A comparison between builds, not a promise for a mission.
const FOES=[ // [id, faction, enemy, emblem, base health, shields, armor, level those are for, weak to, resists, health curve, shield curve, faction bonus that counts]
  ['grineer','Grineer','Heavy Gunner','Grineer',300,0,500,8,['impact','corrosive'],[],'grineer','','Grineer'],
  ['kuva','Kuva Grineer','Kuva Heavy Gunner','Grineer',300,0,500,8,['impact','corrosive'],['heat'],'grineer','','Grineer'],
  ['corpus','Corpus','Corpus Tech','Corpus',700,250,0,15,['puncture','magnetic'],[],'corpus','corpus','Corpus'],
  ['bursa','Corpus, armored','Denial Bursa','Corpus',1200,700,200,1,['puncture','magnetic'],[],'corpus','corpus','Corpus'],
  ['amalgam','Corpus Amalgam','Amalgam Alkonost','Corpus',650,300,0,1,['electricity','magnetic'],['blast'],'corpus','corpus','Corpus'],
  ['orokin','Orokin (Corrupted)','Corrupted Heavy Gunner','Corrupted',700,0,500,8,['puncture','viral'],['radiation'],'orokin','','Orokin'],
  ['infested','Infested','Ancient Healer','Infested',400,0,0,1,['slash','heat'],[],'infested','','Infested'],
  ['deimos','Infested Deimos','Deimos Jugulus','Infested',1200,0,300,1,['blast','gas'],['viral'],'infested','','Infested'],
  ['sentient','Sentient','Conculyst','Sentient',1150,0,150,1,['cold','radiation'],['corrosive'],'other','','Sentient'],
  ['narmer','Narmer','Narmer Heavy Gunner','Narmer',300,0,500,1,['slash','toxin'],['magnetic'],'grineer','',''],
  ['murmur','The Murmur','Rogue Culverin','Murmur',500,0,175,1,['electricity','radiation'],['viral'],'other','','Murmur'],
  ['zariman','Zariman','Thrax Centurion','',3600,0,200,1,['void'],[],'other','',''],
  ['scaldra','Scaldra','Scaldra Eradicator','Scaldra',325,0,500,1,['impact','corrosive'],['gas'],'grineer','','Scaldra'],
  ['techrot','Techrot','Techrot Scaart','Techrot',1200,0,300,1,['gas','magnetic'],['cold'],'techrot','','Techrot'],
  ['anarchs','Anarchs','Anarch Libritor','Anarchs',325,0,150,1,['impact','electricity'],['radiation'],'orokin','',''],
  ['sump','Sump Dazannah','Sump Breachgunner','Sump Dazannah',325,0,150,1,['impact','tau'],['radiation'],'other','',''],
  ['drowners','Fornax Drowners','Drowner Clotholyst','Fornax Drowners',375,0,100,1,['cold','electricity'],['toxin'],'other','','Sentient']
].map(([id,name,unit,art,hp,sh,ar,base,weak,resist,hc,sc,bane])=>({id,name,unit,art,hp,sh,ar,base,weak,resist,hc,sc,bane}));
// how a stat grows: 1 + a x levels^b up to 70 levels above its base, 1 + c x levels^d from 80, blended in between
const GROWTH={grineer:[.015,2.12,10.7332,.72],corpus:[.015,2.12,13.4165,.55],infested:[.0225,2.12,16.0998,.72],orokin:[.015,2.1,10.7332,.685],other:[.015,2,10.7332,.5],techrot:[.02,2.12,15.0998,.7]};
const SHIELDGROWTH={corpus:[.02,1.76,2,.76]}, ARMORGROWTH=[.005,1.75,.4,.75], ARMOR_MIN=200, ARMOR_MAX=2700;
const FOE_LIMIT=60; // seconds before it stops waiting for a kill
let side='', foeSet={level:100,secs:5,steel:false}, foeOpen='', foeTimer;
try{side=localStorage.getItem('foes')==='on'&&!coachOn?'foes':'';const x=JSON.parse(localStorage.getItem('foeset')||'{}');
  if(x.level>=1&&x.level<=9999)foeSet.level=Math.round(x.level);if([2,5,10,20].includes(x.secs))foeSet.secs=x.secs;foeSet.steel=x.steel===true}catch{}
const foeSave=()=>{coachSave('foeset',JSON.stringify(foeSet))};

function grown([a,b,c,d],levels){
  const q=Math.max(0,levels), low=a*q**b, high=c*q**d, t=Math.min(1,Math.max(0,(q-70)/10));
  return 1+low+(high-low)*t*t*(3-2*t);
}
// the armor cap and floor are for what it spawns with; stripping can go lower
const foeArmor=(ar,levels)=>ar?Math.min(ARMOR_MAX,Math.max(ARMOR_MIN,ar*grown(ARMORGROWTH,levels))):0;
const armorBlocks=ar=>.9*Math.sqrt(ar/ARMOR_MAX);
function foeStats(f,{level,steel}){
  const up=level-f.base, more=steel?2.5:1; // The Steel Path raises health and shields, no longer armor
  return {health:f.hp*grown(GROWTH[f.hc],up)*more,shield:f.sh?f.sh*grown(SHIELDGROWTH[f.sc],up)*more:0,armor:foeArmor(f.ar,up)};
}
// these two auras on your Warframe weaken every enemy
function foeAuras(){
  const f=build('frame'), cut=(name,re)=>f?Math.min(.8,firstNum(modText(f,name),re)*drift(f)/100):0;
  return {armor:cut('Corrosive Projection',/-([\d.]+)% Armor/),shield:cut('Shield Disruption',/-([\d.]+)% Shield/)};
}
// What a build throws at an enemy, before the enemy matters. Null when it is no weapon or deals nothing.
function foeWeapon(b){
  const c=results(b)?.calc;if(!c||!c.hit)return null;
  const m=c.math, pc=k=>(c.t[k]||0)/100, long=Math.max(0,1+pc('Status Duration')), dots={}, share={}, chain=[], forced=[];
  for(const k in c.dmg)share[k]=c.dmg[k]/c.hit;
  for(const k in STATUS){const S=STATUS[k];
    if(S.dot||S.blast)dots[k]=c.base*(S.dot||.3)*c.scale*c.again**2*(S.elem?1+pc(S.elem):1)*(1+pc('Status Damage')+pc(cap1(k)+' Status Damage'));
    for(const f of followUps(b,k,c))f.on?chain.push([f.on,k,f.pct/100]):forced.push([k,f.n])}
  // +30% chance to apply Slash on Critical
  const bleed=b.slots.reduce((n,s)=>{const x=find(s.id);return n+(x?+(statsAt(x,s.rank).join(' ').match(/\+([\d.]+)% chance to apply Slash on Critical/i)?.[1]||0):0)},0)/100;
  return {c,m,share,dots,chain,forced,bleed,long};
}
// One fight on average rolls, a tenth of a second at a time. Hits land first, then what they apply starts to count.
function foeFight(w,f,set,auras,wait=true){
  const {c,m,share,dots,long}=w, DT=.1, at=foeStats(f,set), window=Math.round(set.secs/DT), last=wait?Math.max(window,FOE_LIMIT/DT):window;
  const mod=k=>f.weak.includes(k)?1.5:f.resist.includes(k)?.5:1, bane=f.bane?(c.again+(c.t['Damage to '+f.bane]||0)/100)/c.again:1;
  const armor=at.armor*(1-auras.armor);let shield=at.shield*(1-auras.shield), health=at.health, kill=null, total=0, lowest=armor;
  // damage of one hit by what stops it: armor and shields, only shields (true damage), only armor (Toxin)
  let normal=0, pierce=0, toxic=0;
  for(const k in share){if(k==='toxin')toxic+=share[k]*mod(k);else if(k==='true'||k==='finisher'||k==='cinematic')pierce+=share[k];else normal+=share[k]*mod(k)}
  const by={}, count=(k,v)=>{by[k]=(by[k]||0)+v}, S=last+1;
  // statuses that change the fight: how many are on it now, and when each batch runs out
  const live={}, gone={}, dur={};
  for(const k of ['corrosive','viral','magnetic','cold','puncture','tau','gas','heat']){live[k]=0;gone[k]=new Float64Array(S);dur[k]=Math.round(STATUS[k].dur*long/DT)}
  const cap={corrosive:10+(c.t['Corrosive Stacks']||0)}, n=k=>Math.min(cap[k]||STATUS[k].max||Infinity,live[k]);
  const by1=(x,one,more)=>(one-more)*(1-Math.exp(-x))+more*x; // the first stack does more than the rest, and 1 - e^-x is the chance of having any when x is the average
  // damage over time, by the tick it lands on
  const ticks={}, seed=k=>ticks[k]=ticks[k]||new Float64Array(S), heatEnd=new Float64Array(S), heatN=new Float64Array(S), burns=new Float64Array(S); // heatN: how much new Heat to expect before the timer ends
  const perSec=Math.round(1/DT), fuse=Math.round(STATUS.blast.dur*long/DT), count1=k=>Math.floor(STATUS[k].dur*long+1e-9);
  let heat=0, firstHeat=-1, shot=0;
  const shots=m.shots||Infinity, next=()=>m.charge+(shots===Infinity?shot/m.pace:Math.floor(shot/shots)*(shots/m.pace+m.rl)+shot%shots/m.pace);
  for(let i=0;i<last;i++){
    for(const k in live)live[k]=Math.max(0,live[k]-gone[k][i]);
    if(heatEnd[i]){ // new Heat restarts the timer of what is already burning, so only what gets no new Heat goes out
      const stays=1-Math.exp(-heatN[i]), keep=heatEnd[i]*stays;heat=Math.max(0,heat-heatEnd[i]+keep);const again=i+dur.heat;if(again<S&&dur.heat>0){heatEnd[again]+=keep;heatN[again]=heatN[i]}}
    // Heat melts armor in four steps over two seconds, down to half: each step has happened if it was already burning that long ago
    burns[i]=1-Math.exp(-n('heat'));let melt=0;
    if(burns[i])for(let q=1;q<=4;q++){const was=i-Math.round(q*5*long);if(was>=0)melt+=burns[was]*(.5**((q-1)/4)-.5**(q/4))}
    const left=armor*(1-melt)*Math.max(0,1-by1(n('corrosive'),.26,.06)), through=1-armorBlocks(left), viral=1+by1(n('viral'),1,.25), magnetic=1+by1(n('magnetic'),1,.25);
    if(i<window&&left<lowest)lowest=left;
    const hurt=(kind,normal,pierce,toxic)=>{
      const onShield=normal+pierce;let rest=1, dealt=0;
      if(shield>0&&onShield>0){const took=Math.min(shield,onShield*magnetic);shield-=took;rest=1-took/(onShield*magnetic);dealt+=took}
      const h=((normal*through+pierce)*rest+toxic*through)*viral;health-=h;dealt+=h;
      if(i<window){total+=dealt;count(kind,dealt)}
      if(health<=0&&kill===null)kill=i*DT};
    for(const k in ticks){const v=ticks[k][i];if(!v)continue;
      if(k==='slash')hurt(k,0,v,0);else if(k==='toxin')hurt(k,0,0,v*mod(k));else hurt(k,v*mod(k)*(k==='gas'?Math.min(1,n(k)/Math.max(1e-9,live[k])):1),0,0)}
    if(heat&&firstHeat>=0&&i>firstHeat&&(i-firstHeat)%perSec===0)hurt('heat',heat*mod('heat'),0,0);
    if(kill!==null&&i>=window)break;
    let fresh=0;while(next()<(i+1)*DT-1e-9){fresh++;shot++}
    if(!fresh)continue;
    // Cold raises crit damage and Puncture crit chance, both after mods
    const cc=c.cc+Math.min(.25,.05*n('puncture')), cm=c.cm+by1(Math.min(9,n('cold')),.1,.05), crit=1+cc*(cm-1);
    const one=c.hit*(m.ms+Math.max(0,m.ms-m.pellets)*m.extra)*(crit+Math.max(0,1-cc)*m.attrition)*bane*fresh;
    hurt('hits',one*normal,one*pierce,one*toxic);
    const rolls=c.sc*(1+.1*n('tau'))*m.ms*fresh, got={};
    for(const k in share)got[k]=rolls*share[k];
    for(const [k,x] of w.forced)got[k]=(got[k]||0)+x*fresh;
    for(const [on,k,x] of w.chain)got[k]=(got[k]||0)+(got[on]||0)*x;
    const bleeds=w.bleed*Math.min(1,cc)*m.ms*fresh;
    if(bleeds){const v=bleeds*dots.slash*bane**2*(cc>1?crit:cm), t=seed('slash');for(let s=1;s<=count1('slash');s++)if(i+s*perSec<S)t[i+s*perSec]+=v}
    for(const k in got){const x=got[k];if(!x)continue;
      if(k in live){live[k]+=x;if(i+dur[k]<S)gone[k][i+dur[k]]+=x}
      if(!dots[k])continue;const v=x*dots[k]*crit*bane**2; // faction bonuses count twice on status damage
      if(k==='heat'){if(firstHeat<0)firstHeat=i;heat+=v;if(i+dur.heat<S){heatEnd[i+dur.heat]+=v;heatN[i+dur.heat]=x/fresh*m.pace*STATUS.heat.dur*long}}
      else if(k==='blast'){const t=seed(k);if(i+fuse<S)t[i+fuse]+=v}
      else{const t=seed(k), from=k==='electricity'||k==='gas'?0:1;
        for(let s=0;s<count1(k);s++){const j=i+Math.max(1,(s+from)*perSec);if(j<S)t[j]+=v}}}
  }
  return {total,dps:total/set.secs,kill,by,at,armor,lowest};
}

// ---------- the window ----------
const foesHere=()=>side==='foes'&&!!B&&isWep();
const foeTime=x=>x===null?'over '+FOE_LIMIT+'s':x<.05?'first shot':x.toFixed(1)+'s';
const foeNum=v=>v>=1e7?(v/1e6).toFixed(1)+'M':Math.round(v).toLocaleString('en-US');
// your setups for this weapon: the one on screen first, then every other config that has mods and is not a copy
function foeSetups(){
  const e=L.items[role], seen=new Set(), key=b=>JSON.stringify({...b,notes:'',attack:0,slots:b.slots.map(s=>[s.id,s.rank])});
  return [e.active,...e.configs.keys()].filter(i=>{const b=i===e.active?B:e.configs[i], k=key(b);if(seen.has(k)||(i!==e.active&&!b.slots.some(s=>s.id)))return false;seen.add(k);return true})
    .map(i=>({i,name:configName(e,i),b:{...(i===e.active?B:e.configs[i]),attack:B.attack}})).map(x=>({...x,w:foeWeapon(x.b)})).filter(x=>x.w||x.i===e.active);
}
function foeCard(f,setups,auras){
  const runs=setups.map(x=>({...x,r:foeFight(x.w,f,foeSet,auras)})), mine=runs[0], ranked=[...runs].sort((x,y)=>y.r.dps-x.r.dps), best=ranked[0], open=foeOpen===f.id;
  const card=el('section',null,'foe'+(open?' open':'')), head=btn('',()=>{foeOpen=open?'':f.id;drawFoes();$('foesbody').querySelector('[data-foe="'+f.id+'"]')?.focus({preventScroll:true})},'foehead');
  head.dataset.foe=f.id;head.setAttribute('aria-expanded',open);
  const name=el('span',null,'foename'), nums=el('span',null,'foenum'), types=(list,cls,word)=>{const s=el('span',null,'foetypes '+cls);s.title=word+list.map(cap1).join(', ');for(const k of list){const g=glyph(k);g.title=word+cap1(k);s.append(g)}return s};
  name.append(el('b',f.name),el('small',f.unit));nums.append(el('b',foeNum(mine.r.dps)),el('small','kill '+foeTime(mine.r.kill)));
  head.append(f.art?factionPic(f.art):glyph('void'),name,types(f.weak,'weak','Weak to '),nums);card.append(head);
  const behind=best!==mine&&best.r.dps>mine.r.dps*1.005;
  const bar=el('div',null,'foebar');bar.append(el('i'));bar.firstChild.style.width=Math.max(2,100*mine.r.dps/Math.max(1,best.r.dps))+'%';
  if(runs.length>1){card.append(bar);card.append(el('small',behind?'Best: '+best.name+', '+foeAhead(best.r.dps,mine.r.dps)+' more damage':'Best of your setups',behind?'foebest behind':'foebest'))}
  if(!open)return card;
  const more=el('div',null,'foemore'), row=(a,b,cls)=>{const d=el('div',null,'foerow'+(cls?' '+cls:''));d.append(el('span',a),el('b',b));return d}, at=mine.r.at;
  const facts=['Level '+foeSet.level+': '+foeNum(at.health)+' health',at.shield&&foeNum(at.shield)+' shields',at.armor?foeNum(at.armor)+' armor, which blocks '+pctOf(armorBlocks(at.armor),0):'no armor'].filter(Boolean);
  more.append(el('p',facts.join(', ')+'.'));
  if(f.resist.length)more.append(el('p','Weak to '+listText(f.weak.map(cap1))+' (x1.5). Resists '+listText(f.resist.map(cap1))+' (x0.5).'));else more.append(el('p','Weak to '+listText(f.weak.map(cap1))+' (x1.5).'));
  if(at.armor)more.append(el('p',mine.r.lowest<at.armor*.99?'This setup strips it to '+foeNum(mine.r.lowest)+' armor, which blocks '+pctOf(armorBlocks(mine.r.lowest),0)+'.':'This setup does not strip its armor.'));
  if(f.id==='sentient')more.append(el('p','Sentients adapt to the damage they take most. That is not counted.','dim'));
  if(f.id==='zariman')more.append(el('p','Its Overguard is not counted.','dim'));
  more.append(el('h4','Where the damage comes from'));
  const parts=Object.entries(mine.r.by).filter(x=>x[1]/mine.r.total>=.005).sort((x,y)=>y[1]-x[1]);
  for(const [k,v] of parts)more.append(row(k==='hits'?'Hits':cap1(k)+' status',pctOf(v/mine.r.total,0)));
  if(runs.length>1){more.append(el('h4','Your setups, best first'));
    ranked.forEach((x,n)=>{const b=btn('',()=>{L.items[role].active=x.i;openUpgrade(role)},'foerow'+(x===mine?' mine':''));b.append(el('span',(n+1)+'. '+x.name+(x===mine?' (on screen)':'')),el('small','kill '+foeTime(x.r.kill)),el('b',foeNum(x.r.dps)));if(x===mine)b.disabled=true;else b.title='Open this setup';more.append(b)})}
  more.append(btn('Find the best mods for this enemy',()=>{const b=document.activeElement;b.disabled=true;b.textContent='Searching...';setTimeout(()=>{try{metaScreen(coachWeapon(B),'foe:'+f.id)}finally{b.disabled=false;b.textContent='Find the best mods for this enemy'}},30)},'wide'));
  card.append(more);return card;
}
const foeAhead=(x,y)=>x>=y*10?Math.round(x/Math.max(1,y))+' times':pct((x/Math.max(1,y)-1)*100);
function drawFoes(){
  clearTimeout(foeTimer);if(!foesHere()||$('upgrade').hidden)return;
  const setups=foeSetups(), box=$('foesbody'), top=box.scrollTop, auras=foeAuras();
  $('foessub').textContent=B.item+(attacks(item()).length>1?' · '+(attacks(item())[B.attack||0]||attacks(item())[0]).name:'')+' · '+setups[0].name;
  if(!setups[0].w){box.replaceChildren(el('p','The game data lists no damage for this attack, so there is nothing to compare.','dim'));return}
  const out=[el('p','Damage a second over '+foeSet.secs+' seconds of shooting, with armor, weaknesses and status effects counted. Click an enemy for the details and its best mods.','foelead')];
  if(setups.length<2)out.push(el('p','Save a second setup with the + at the top, and this window shows which one is better against each enemy.','dim'));
  for(const f of FOES)out.push(foeCard(f,setups,auras));
  const notes=['Body shots on one target, with every shot landing and average luck.','Uses the switches on the left: conditional bonuses, statuses on target and combo.',
    auras.armor?'Your Corrosive Projection is counted.':'',auras.shield?'Your Shield Disruption is counted.':'',
    'Not counted: headshots, other weapons, abilities, squad buffs, Eximus Overguard, shields recharging, and armor stripped by impact mods.',
    'Good for comparing setups. Real kill times differ.','Enemy data: WARFRAME Wiki (CC BY-NC-SA).'].filter(Boolean);
  out.push(el('h3','What it assumes'),...notes.map(x=>el('p',x,'dim')));
  box.replaceChildren(...out);box.scrollTop=top;
}
// called whenever the numbers change; costs nothing while the window is closed
function renderFoes(){
  if(side!=='foes'){$('foesw').hidden=!isWep();return}
  if($('foes').hidden===foesHere())applySide();
  clearTimeout(foeTimer);if(foesHere())foeTimer=setTimeout(drawFoes,120);
}
for(const [id,k] of [['foelevel','level'],['foesecs','secs']]){$(id).value=foeSet[k];
  $(id).onchange=()=>{const v=Math.round(+$(id).value);if(k==='level')foeSet.level=Math.min(9999,Math.max(1,v||100));else foeSet.secs=v;$(id).value=foeSet[k];foeSave();drawFoes()}}
$('foesteel').checked=foeSet.steel;$('foesteel').onchange=()=>{foeSet.steel=$('foesteel').checked;foeSave();drawFoes()};
$('foebox').onchange=()=>setSide($('foebox').checked?'foes':'');
$('foesx').onclick=()=>{setSide('');$('foebox').focus()};
applySide();
