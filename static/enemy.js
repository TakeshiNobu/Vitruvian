// Enemies: how their stats grow with level, what they are weak to, and the stats page in the Codex. Enemy matchup (foes.js) uses the same numbers.
// Growth curves, weaknesses and what the switches do: WARFRAME Wiki, checked 2026-12-26 (see LICENSE-wiki-ability-data.txt).
const FOEWEAK={ // faction: [takes half more damage from, takes half as much from]
  Grineer:[['impact','corrosive'],[]],'Kuva Grineer':[['impact','corrosive'],['heat']],Corpus:[['puncture','magnetic'],[]],'Corpus Amalgam':[['electricity','magnetic'],['blast']],
  Orokin:[['puncture','viral'],['radiation']],Infested:[['slash','heat'],[]],'Infested Deimos':[['blast','gas'],['viral']],Sentient:[['cold','radiation'],['corrosive']],
  Narmer:[['slash','toxin'],['magnetic']],'The Murmur':[['electricity','radiation'],['viral']],Zariman:[['void'],[]],Scaldra:[['impact','corrosive'],['gas']],
  Techrot:[['gas','magnetic'],['cold']],Anarchs:[['impact','electricity'],['radiation']],'Sump Dazannah':[['impact','tau'],['radiation']],'Fornax Drowners':[['cold','electricity'],['toxin']]};
const FOE_WEAK=1.5, FOE_RESIST=.5;
// how a stat grows: 1 + a x levels^b up to 70 levels above its base, 1 + c x levels^d from 80, blended in between
const GROWTH={grineer:[.015,2.12,10.7332,.72],corpus:[.015,2.12,13.4165,.55],infested:[.0225,2.12,16.0998,.72],orokin:[.015,2.1,10.7332,.685],other:[.015,2,10.7332,.5],techrot:[.02,2.12,15.0998,.7]};
const SHIELDGROWTH={corpus:[.02,1.76,2,.76],orokin:[.02,1.75,2,.75],techrot:[.02,1.76,3.5,.76],other:[.02,1.75,1.6,.75]};
const ARMORGROWTH=[.005,1.75,.4,.75], OVERGROWTH=[.0015,4,260,.9], ARMOR_MIN=200, ARMOR_MAX=2700, EXIMUS_OVERGUARD=12;
const HITGROWTH={two:[.015,1.75,.0075,1.55],one:[.015,1.55]}, HITSCALE={grineer:2,corpus:2,techrot:2,infested:3};

function grown([a,b,c,d],levels,from=70,to=80){
  const q=Math.max(0,levels), low=a*q**b, high=c*q**d, t=Math.min(1,Math.max(0,(q-from)/(to-from)));
  return 1+low+(high-low)*t*t*(3-2*t);
}
const armorBlocks=ar=>.9*Math.sqrt(ar/ARMOR_MAX);
// An Eximus has more health and shields to start from, and that start rises with its level until 100
const eximusRise=l=>l<=15?1:l<=25?1+.025*(l-15):l<=35?1.25+.125*(l-25):l<=50?2.5+(l-35)*2/15:l<=100?4.5+.03*(l-50):6;
/** One enemy at one level. `e` is a version from enemies.json: h health, s shields, a armor, b base level, c growth curve and so on (gen.py lists them). */
function enemyAt(e,{level,steel,eximus,arch,ice,players=1}){
  const pick=(k,own)=>eximus&&e[k]||e[own]||0, base=eximus?1:e.b||1, up=level-base, curve=e.c||'other';
  let hp=pick('eh','h')+(steel?e.ph||0:0)+(arch?e.ah||0:0), sh=pick('es','s')+(steel?e.ps||0:0), ar=pick('ea','a');
  if(eximus){const rise=eximusRise(level);hp=Math.max(hp*1.1,(sh||ar?.25:.375)*(hp+900)*rise);sh*=Math.max(1.1,rise)}
  // The Steel Path raises health and shields, no longer armor. The Icebind raises all three
  const more=(steel?2.5:1)*(arch?2+players/2:1), all=ice?3+players:1;
  const health=hp*more*all*grown(GROWTH[curve],up), shield=sh*more*all*grown(SHIELDGROWTH[curve]||SHIELDGROWTH.other,up);
  // the armor cap and floor are for what it spawns with; stripping can go lower
  const armor=ar?Math.min(ARMOR_MAX,Math.max(ARMOR_MIN,Math.floor(ar*all*grown(ARMORGROWTH,up)))):0;
  const over=(eximus?e.eo||EXIMUS_OVERGUARD:e.o||0)*grown(OVERGROWTH,level-1,45,50);
  const hits=e.d||e.c, two=HITSCALE[hits]===2;
  const damage=(two?grown(HITGROWTH.two,up,1,25):1+HITGROWTH.one[0]*Math.max(0,up)**HITGROWTH.one[1])*(HITSCALE[hits]||1);
  const affinity=Math.floor(pick('ef','af')*((eximus?3:1)+.1425*Math.sqrt(level)));
  return {health,shield,armor,over,damage,affinity,total:health/(1-armorBlocks(armor))+shield+over};
}

// ---------- the stats page in the Codex ----------
const ENEMY_MAX=9999, ENEMY_SLIDER=999;
let enemySet=null; // null: every enemy opens at its own level. Once you change something, the next enemy opens the same way
const enemyNum=v=>v>=1e9?(v/1e9).toFixed(2)+' billion':v>=1e7?(v/1e6).toFixed(1)+' million':Math.round(v).toLocaleString('en-US');
const enemyIs=(e,re)=>re.test(e.t||'');
// "Head: 3.0x" becomes ["Head", 3]
const bodyParts=e=>(e.m||[]).map(x=>/^(.*?):\s*([\d.]+)\s*x$/i.exec(x)).filter(Boolean).map(x=>[x[1].trim(),+x[2]]);
function damageChips(list,times,cls){
  const box=el('div',null,'enchips '+cls);
  for(const k of list){const c=el('span',null,'enchip'), g=glyph(k);g.removeAttribute('title');c.append(g,el('span',cap1(k)),el('b','x'+times));box.append(c)}
  return box;
}
/** What a faction takes more or less damage from: the same words in the Codex and in Enemy matchup. */
function weaknessList(kind,{over,immune}={}){
  const w=FOEWEAK[kind], more=[];
  if(over)more.push(el('h4','Its Overguard is weak to'),damageChips(['void'],FOE_WEAK,'weak'));
  if(immune?.length)more.push(el('h4','Cannot be given'),el('p',listText(immune.map(cap1))+' status.'));
  if(!w)return [el('p','The wiki lists no weaknesses or resistances for this enemy.','dim'),...more];
  return [el('h4','Weak to'),damageChips(w[0],FOE_WEAK,'weak'),el('h4','Resists'),w[1].length?damageChips(w[1],FOE_RESIST,'resist'):el('p','Nothing.','dim'),...more];
}
function enemyPanel(x){
  const all=x.versions||[];let at=0, e=all[0];
  const box=el('div',null,'enemy'), stats=el('table'), weak=el('div'), facts=el('div'), notes=el('div',null,'ennotes');
  const section=(title,...kids)=>{const s=el('section',null,'panel');s.append(el('h3',title),...kids);return s};
  const canEximus=()=>!enemyIs(e,/boss/i)&&x.type!=='Wildlife';
  const own=()=>({level:e.sp||e.b||1,eximus:/e/.test(e.on||''),steel:/s/.test(e.on||''),arch:/a/.test(e.on||''),ice:false,players:1});
  const now=()=>{const s={...(enemySet||own())};s.eximus=s.eximus&&canEximus();s.level=Math.max(s.eximus?1:e.b||1,s.level);if(!s.ice)s.players=Math.min(4,s.players);return s};
  const change=c=>{enemySet={...(enemySet||own()),...c};paint()};

  // ---- controls
  const slide=el('input'), level=el('input',null,'num'), players=el('input',null,'num'), lowest=el('span',null,'dim');
  slide.type='range';slide.max=ENEMY_SLIDER;slide.setAttribute('aria-label','Level');slide.oninput=()=>change({level:+slide.value});
  level.type='number';level.max=ENEMY_MAX;level.setAttribute('aria-label','Level, up to '+ENEMY_MAX);
  level.oninput=()=>{const v=Math.round(+level.value);if(v>=1&&v<=ENEMY_MAX&&v>=(now().eximus?1:e.b||1))change({level:v})};
  level.onchange=()=>{const v=Math.round(+level.value)||1;change({level:Math.min(ENEMY_MAX,Math.max(1,v))});level.value=now().level};
  players.type='number';players.min=1;players.title='How many players are in the squad';
  players.oninput=()=>{const v=Math.round(+players.value);if(v>=1&&v<=+players.max)change({players:v})};players.onchange=()=>{players.value=now().players};
  const reset=btn('Reset',()=>{enemySet=null;paint()});
  const switches={}, toggles=el('div',null,'enswitches');
  for(const [k,name,help] of [['eximus','Eximus','More health and shields, plus Overguard'],['steel','The Steel Path','2.5 times the health and shields'],
    ['arch','Archon Hunt, Netracell or Archimedea','2.5 times the health and shields, more with a squad'],['ice','The Icebind','4 times the health, shields and armor, more with a squad']]){
    const l=el('label',null,'switch'), i=el('input'), words=el('span',null,'csw');i.type='checkbox';words.append(el('b',name),el('small',help));l.append(words,i,el('i'));
    i.onchange=()=>change({[k]:i.checked});switches[k]=[i,l];toggles.append(l)}
  const squad=el('label',null,'ensquad');squad.append('Players in the squad ',players);toggles.append(squad);
  const row=el('div',null,'enlevel');row.append(el('b','Level'),lowest,slide,el('span',ENEMY_SLIDER,'dim'),level,reset);
  const picks=el('div',null,'enpicks');
  if(all.length>1)picks.append(el('span','Version','dim'),...all.map((v,i)=>btn(v.v,()=>{at=i;e=all[at];paint();facts.replaceChildren(...about())})));

  // ---- what the numbers say
  const line=(label,value,small,help,cls)=>{const tr=el('tr'), td=el('td',null,cls||'');if(small)td.append(el('small',small,'dim'),' ');td.append(value);tr.append(el('td',label),td);return explain(tr,label,label,help)};
  const lost=k=>(e.u||'').includes(k);
  function paint(){
    const s=now(), v=enemyAt(e,s), first=s.eximus?1:e.b||1, base=(k,ex)=>s.eximus&&e[ex]||e[k];
    slide.min=level.min=first;slide.value=Math.min(ENEMY_SLIDER,s.level);slide.style.setProperty('--at',100*(Math.min(ENEMY_SLIDER,s.level)-first)/(ENEMY_SLIDER-first)+'%');
    lowest.textContent=first;if(document.activeElement!==level)level.value=s.level;
    for(const k in switches)switches[k][0].checked=s[k];switches.eximus[1].hidden=!canEximus();
    squad.hidden=!s.arch&&!s.ice;players.max=s.ice?6:4;if(document.activeElement!==players)players.value=s.players;
    reset.disabled=!enemySet;[...picks.querySelectorAll('button')].forEach((b,i)=>b.setAttribute('aria-pressed',i===at));
    const unknown='Not listed', was=(k,ex)=>'base '+base(k,ex).toLocaleString('en-US'), none=k=>lost(k)?unknown:'None', rows=[];
    rows.push(line('Health',e.h||s.eximus&&e.eh?enemyNum(v.health):unknown,e.h&&was('h','eh'),'What you have to take down to kill it.','big'));
    rows.push(line('Shields',base('s','es')?enemyNum(v.shield):none('s'),base('s','es')&&was('s','es'),'They sit in front of its health and are not covered by armor. Toxin goes through them.'));
    rows.push(line('Armor',v.armor?enemyNum(v.armor):none('a'),v.armor&&was('a','ea'),'Blocks part of the damage to its health. No enemy starts below 200 or above 2,700.'));
    if(v.armor)rows.push(line('Damage blocked by armor',pctOf(armorBlocks(v.armor),1),'','How much less damage its health takes. Slash status ignores it, and Corrosive and Heat statuses strip it.'));
    rows.push(line('Overguard',v.over?enemyNum(v.over):'None',v.over?'':canEximus()?'only as an Eximus':'','A layer on top of shields and health. It blocks status effects and crowd control until it is gone.'));
    if(e.h&&!lost('s')&&!lost('a'))rows.push(line('Effective health',enemyNum(v.total),'','Damage it takes to kill with everything counted: health behind its armor, shields and Overguard. Weaknesses are not in it.','big'));
    rows.push(line('Damage it deals','x'+(v.damage<10?v.damage.toFixed(2):enemyNum(v.damage)),'','Its attacks at this level, against the base damage of those attacks.'));
    rows.push(line('Affinity',base('af','ef')?enemyNum(v.affinity):unknown,base('af','ef')&&was('af','ef'),'Experience for a kill, before boosters and stealth bonuses.'));
    stats.replaceChildren(...rows);
    const w=weaknessList(e.k,{over:v.over>0,immune:e.pr});
    const parts=bodyParts(e);
    if(parts.length){w.push(el('h4','Damage by body part'));const t=el('div',null,'enchips');for(const [n,m] of parts){const c=el('span',null,'enchip'+(m>1?' good':m<1?' poor':''));c.append(el('span',n),el('b','x'+m));t.append(c)}w.push(t)}
    if(FOEWEAK[e.k])w.push(el('p','Every other damage type does its normal damage.','dim'));
    weak.replaceChildren(...w);
    const say=[];
    if(s.steel&&enemySet)say.push('The Steel Path also adds 100 levels to a mission. Set the level you meet it at yourself.');
    if(e.sp&&s.level<e.sp)say.push('You do not meet this enemy below level '+e.sp+'.');
    if(e.u)say.push('Not listed means that the wiki has no number for it, not that it is zero.');
    notes.replaceChildren(...say.map(t=>el('p',t,'dim')));notes.hidden=!say.length;
  }
  function about(){
    const t=el('table'), add=(a,b)=>{if(b==null||b==='')return;const tr=el('tr');tr.append(el('td',a),el('td',String(b)));t.append(tr)};
    add('Role',e.t);add('Scans to complete its Codex entry',e.sc);add('Base level',e.b||1);add('First met at level',e.sp);add('Introduced',e.i&&(/^\d/.test(e.i)?'Update '+e.i:e.i));
    return [t];
  }
  paint();facts.replaceChildren(...about());
  const set=section('Level scaling',row,toggles);if(all.length>1)set.insertBefore(picks,row);set.append(notes);
  box.append(set,section('Stats',stats),section('Weaknesses and resistances',weak),section('About',facts));
  return box;
}
