// Plain words for every number: the pop-up when the mouse rests on a stat, and the damage types that narrow the mod list when clicked.
const TRIGGERS={Auto:'Keeps firing while you hold the trigger.',Semi:'One shot each time you pull the trigger.',Burst:'Fires a few shots each time you pull the trigger.','Auto Burst':'Keeps firing bursts while you hold the trigger.',
  Held:'Fires without a break while you hold the trigger.',Charge:'Hold the trigger to charge the shot.',Duplex:'Fires once when you pull the trigger and again when you let go.',Active:'What you fire stays out until you set it off.'};
const HELP={
  'Fire rate':'How many shots it fires each second.','Attack speed':'How fast it swings. Every attack animation plays at this speed.',
  'Multishot':'Projectiles per shot, on average. 1.8 means one for certain and an 80% chance of a second. Each rolls its own crit and status, and the extra ones cost no ammo.',
  'Magazine':'Rounds it holds before you have to reload.','Reload':'How long a reload takes. Lower is better.',
  'Charge Time':'How long a full charge takes. Fire rate mods shorten it.','Accuracy':'How close to your aim the shots land.',
  'Punch Through':'How many meters of enemies and cover a shot goes through before it stops.','Beam Range':'How many meters the beam reaches.',
  'Critical chance':'The chance that a hit is critical. Above 100% every hit is, and the part over 100% is the chance of a stronger, orange one.',
  'Critical multiplier':'What a critical hit multiplies the damage by.',
  'Status chance':'The chance that a hit puts a status effect on the enemy. The type that deals the most damage comes up most often.',
  'Total x multishot':'Every damage type added up, times multishot. Before crits and enemy armor.','Total per hit':'Every damage type of one hit added up. Before crits and enemy armor.',
  'Range':'How far your swings reach.','Slam attack':'Damage when you slam into the ground from the air.','Slide attack':'Damage of an attack made while sliding.',
  'Combo duration':'How long the combo counter lasts after your last hit.','Follow through':'How much damage is left for each further enemy in the same swing. Higher is better.',
  'Heavy attack, no crit':'Damage of a heavy attack before crits and before the combo multiplier.','Heavy slam attack':'Damage of a slam done with a heavy attack, before the combo multiplier.',
  'Wind Up':'How long a heavy attack takes before it lands. Lower is better.',
  'Combo multiplier':'Multiplies heavy attacks, and some mods grow with it. Normal hits do not.','Initial combo':'The combo count you start with and fall back to.',
  'Combo count chance':'The chance that a hit adds extra to the combo counter.','Heavy attack efficiency':'How much of the combo counter you keep after a heavy attack.','Heavy wind up speed':'How much faster heavy attacks wind up.',
  'Status damage':'Extra damage from the statuses that hurt over time or explode, such as Heat and Slash.','Status duration':'How much longer or shorter statuses last on the enemy.',
  'Average damage per shot':'What one shot deals on average, with multishot and crits counted.','Average damage per hit':'What one hit deals on average, with crits counted.',
  'Average DPS (hits only)':'Damage per second from normal attacks. Combo moves and status damage are left out.',
  'Burst DPS':'Damage per second while you hold the trigger, with reloads left out. Enemy armor and status damage are not counted.',
  'Sustained DPS':'Damage per second over a long fight, with reloads counted. Best for comparing builds.',
  'Rounds per full charge':'Rounds the Incarnon form gets from a full charge.','Damage per full charge':'What all the rounds of one full Incarnon charge deal together.',
  'Effective health':'Roughly how much damage it takes to bring you down, with armor and shields counted.',
  'Health':'When it runs out, you go down.','Shields':'Take damage before health does, and recharge when you have not been hit for a moment. Toxin goes past them.',
  'Armor':'Cuts damage to your health. 300 halves it, 900 leaves a quarter.','Energy':'The most energy you can hold. Abilities spend it.',
  'Sprint speed':'How fast you sprint. 1 is the usual speed.','Flight speed':'How fast you fly. 1 is the usual speed.',
  'Health regen':'Health it gets back each second.','Recovery time':'How long it is out of the fight after going down.',
  'Ability Duration':'How long abilities last. It also slows the energy drain of abilities you keep running.','Ability Efficiency':'Lowers what abilities cost. 100% is the normal cost. It stops at 175%, a quarter of the cost.',
  'Ability Range':'How far abilities reach.','Ability Strength':'How strong abilities are: their damage, healing and buffs.',
  'Capacity':'What your mods may cost in total. A matching polarity halves a mod\'s cost.','Conditional bonuses':'Counts bonuses that need something first, such as a kill or aiming, as if they were always at their highest.',
  'Statuses on target':'How many different statuses the enemy has. Some mods, such as Condition Overload, hit harder for each one.','Combo':'Your combo multiplier. It raises Blood Rush, Weeping Wounds, the Gladiator set and heavy attacks, not normal hits.'
};
// on a companion's panel these are its own, not yours
const PETHELP={'Effective health':'Roughly how much damage it takes to bring your companion down, with armor and shields counted.','Health':'When it runs out, your companion goes down.','Armor':'Cuts damage to its health. 300 halves it, 900 leaves a quarter.'};
const helpFor=key=>{
  const type=key.endsWith(' per hit')&&key.slice(0,-8);
  if(STATUS[type])return (PAIR[type]?madeFrom(type)+' together. ':'')+'Its status: '+STATUS[type].does;
  if(/^Heavy attack at /.test(key))return 'Damage of a heavy attack at the combo you set above, before crits.';
  if(/^Burst DPS vs /.test(key))return 'Burst DPS with your faction bonus against '+key.slice(13)+'. Their armor is not counted.';
  return (isPet(B?.cat)&&PETHELP[key])||HELP[key]||null};
// Shows the pop-up beside the panel the node is in, never over its numbers. `fill` puts the words in when it opens
function popBeside(node,fill,panel){
  const open=()=>{clearTimeout(popTimer);popTimer=setTimeout(()=>{if(drag||!node.isConnected||document.querySelector('dialog[open]'))return;
    const p=$('pop');fill(p);p.hidden=false;
    const r=node.getBoundingClientRect(), side=(node.closest(panel)||node).getBoundingClientRect(), right=side.right+8+p.offsetWidth<innerWidth&&side.left<innerWidth/2;
    p.style.left=(right?side.right+8:Math.max(8,side.left-p.offsetWidth-8))+'px';
    p.style.top=Math.max(8,Math.min(innerHeight-p.offsetHeight-8-parseFloat(getComputedStyle(document.body).paddingBottom),r.top+r.height/2-p.offsetHeight/2))+'px'},200)};
  node.addEventListener('mouseenter',open);node.addEventListener('mouseleave',hidePop);
  node.addEventListener('focus',()=>{if(node.matches(':focus-visible'))open()});node.addEventListener('blur',hidePop);
  return node;
}
// Attaches the pop-up. The tooltips already on the row, such as the exact number, move into it so that two never show at once
function explain(node,name,key,text){
  text=text||helpFor(key);if(!text)return node;
  const notes=[];
  for(const x of [node,...node.querySelectorAll('[title]')]){if(!x.title)continue;
    if(!x.classList.contains('st')&&x.title!==x.textContent)notes.push(x.title.replace(/\d+\.\d{5,}/g,v=>+(+v).toFixed(4)));
    if(x.classList.contains('fmark'))x.setAttribute('aria-label',x.title);x.removeAttribute('title')}
  const type=key.endsWith(' per hit')&&key.slice(0,-8);
  return popBeside(node,p=>{const head=el('b');if(TYPE[type]){const g=glyph(type);g.removeAttribute('title');head.append(g,' ')}head.append(name);
    p.className='abpop statpop';p.replaceChildren(head,el('p',text),...notes.map(x=>el('small',x,'dim')),...(node.classList.contains('typerow')?[el('small',node.classList.contains('picked')?'Click to show every mod again':'Click to show only the mods that '+(PAIR[type]?'add it, '+madeFrom(type).replace(' + ',' or '):type?'add it':'change it'),'cue')]:[]));},'#stats,#preview');
}
for(const [id,name,key] of [['cap','Capacity','Capacity'],['statuslab','Statuses on target','Statuses on target'],['combolab','Combo','Combo']])explain($(id),name,key,HELP[key]);
explain($('cond').parentElement,'Conditional bonuses','Conditional bonuses',HELP['Conditional bonuses']);

// ---------- which mods change a stat ----------
// Read from the mods' own text: "+30% Critical Chance", "increases Critical Chance by 4%" and the like. Bonuses that need something first count too.
const ANYTYPE='(?:Heat|Cold|Electricity|Toxin|Blast|Radiation|Gas|Magnetic|Viral|Corrosive|Impact|Puncture|Slash|Tau)', NOTTYPE='(?! (?:Status|Resistance|Range|Radius|Sling|Mode|Regen|Beam|and Fire|on Bullet))';
const STATWORDS={
  damage:'(?<!Critical Chance and )(?:(?:Melee|Direct|Rifle|Pistol|Shotgun|Sniper Rifle) )?Damage(?! (?:to|on Heavy|on Health|Reduction|Resistance|dealt|against|matching|during Bleedout))',
  types:ANYTYPE+NOTTYPE, multi:'Multishot', cc:'(?:(?:Weak Point|Headshot|Primary Weapon) )?Critical Chance|Critical and Status Chance', cd:'Critical (?:Chance and )?Damage', rate:'(?:Fire Rate|(?:Melee )?Attack Speed|(?:Fire/)?Charge Rate)',
  mag:'Magazine Capacity', reload:'Reload Speed', status:'(?:Final |Primary Weapon |Critical and )?Status Chance', accuracy:'Accuracy', punch:'(?:Projectile )?Punch Through', beam:'Beam Range',
  range:'(?:Melee |Attack )?Range(?! \\()', slam:'Slam Attack Damage', heavy:'Melee Damage on Heavy Attack', slide:'(?:Slide Attack Damage|Critical Chance for Slide Attack)', wind:'Heavy Attack Wind Up Speed', keep:'Heavy Attack Efficiency',
  combo:'(?:Melee )?Combo Duration', count:'(?:Additional )?Combo Count Chance', start:'Initial Combo', sdmg:'Status Damage', sdur:'Status Duration(?! on Self)',
  hp:'(?:Max(?:imum)? )?Health(?! (?:Regen|per|on|Orb))', shield:'(?:Max )?Shield(?: Capacity|s)?(?! (?:Re|Gate))', armor:'(?:Max )?Armor', energy:'Energy Max', sprint:'Sprint Speed', fly:'Flight Speed', regen:'(?:Companion )?Health Regen',
  ...Object.fromEntries(['Duration','Efficiency','Range','Strength'].map(x=>['ab'+x,'(?:personal )?Ability '+x]))};
// a number that is worked out from others is changed by the mods for each of them, in this order
const PERHIT=['damage','types'], PERSHOT=['damage','multi','cc','cd','types'];
const STATPARTS={'Fire rate':['rate'],'Attack speed':['rate'],'Charge Time':['rate'],'Multishot':['multi'],'Magazine':['mag'],'Reload':['reload'],'Accuracy':['accuracy'],'Punch Through':['punch'],'Beam Range':['beam'],
  'Critical chance':['cc'],'Critical multiplier':['cd'],'Status chance':['status'],'Status damage':['sdmg'],'Status duration':['sdur'],'Total x multishot':['damage','multi','types'],'Total per hit':PERHIT,
  'Range':['range'],'Slam attack':['slam',...PERHIT],'Slide attack':['slide',...PERHIT],'Heavy attack, no crit':['heavy',...PERHIT],'Heavy slam attack':['heavy','slam',...PERHIT],'Wind Up':['wind'],'Heavy wind up speed':['wind'],'Heavy attack efficiency':['keep'],
  'Combo duration':['combo'],'Combo count chance':['count'],'Combo multiplier':['start','count'],'Initial combo':['start'],
  'Average damage per shot':PERSHOT,'Average damage per hit':['damage','cc','cd','types'],'Damage per full charge':PERSHOT,'Average DPS (hits only)':['damage','rate','cc','cd','types'],'Burst DPS':['damage','multi','rate','cc','cd','types'],'Sustained DPS':['damage','multi','rate','cc','cd','reload','mag','types'],
  'Effective health':['hp','armor','shield'],'Health':['hp'],'Shields':['shield'],'Armor':['armor'],'Energy':['energy'],'Sprint speed':['sprint'],'Flight speed':['fly'],'Health regen':['regen'],'Recovery time':['back'],
  ...Object.fromEntries(['Duration','Efficiency','Range','Strength'].map(x=>['Ability '+x,['ab'+x]]))};
const partsFor=key=>/^Heavy attack at /.test(key)?['heavy',...PERHIT,'start','count']:/^Burst DPS vs /.test(key)?['vs '+key.slice(13)]:Object.hasOwn(STATPARTS,key)?STATPARTS[key]:null;
const partTests=new Map();
function partTest(p){
  if(!partTests.has(p)){
    const w=STATWORDS[p], n='[\\d.,]+(?:%|s|m)?', list=p==='back'?[/Recovery Time/i]:p.startsWith('vs ')?[new RegExp('x[\\d.]+ Damage to (?:the )?'+p.slice(3),'i')]:[
      new RegExp('(?:^([+-])?|([+-]))'+n+' (?:[A-Z][\\w ]* and )?(?:'+w+')\\b','gm'),
      new RegExp('\\b[Ii]ncreas(?:es?|ed|ing) (?:[A-Z][\\w ]* and )?(?:'+w+')\\b(?: and [\\w ]+?| for Companions)? by '),
      new RegExp('\\b(?:'+w+')\\b(?: and [\\w ]+?)? (?:(?:is |are )?increased by|fluctuates between) ')];
    if(p==='abStrength')list.push(/\b(?:grants?|gains?|more) [\d.]+% (?:more )?Ability Strength/);
    if(p==='armor')list.push(/\bgrants? [\d.,]+ Armor/);
    if(p==='shield')list.push(/x[\d.]+ Max Shield Capacity/);
    partTests.set(p,list)}
  return partTests.get(p);
}
// what a mod does to one part: 1 raises it, -1 only lowers it, 0 leaves it alone. Lines about enemies or another weapon are not about this stat
function moves(m,p){
  const text=statsAt(m,m.levelStats.length-1).join('\n').split('\n').filter(l=>!/^Enem(?:y|ies)\b|pickups give|\b(?:on|for) (?:(?:Primary|Secondary|Melee) Weapons?|Shotguns|Nikanas)$/.test(l.trim())).join('\n');let down=false;
  for(const re of partTest(p)){if(!re.global){if(re.test(text))return 1;continue}
    for(const x of text.matchAll(re)){if((x[1]||x[2])!=='-')return 1;down=true}}
  return down?-1:0;
}
// mods that raise the stat first, in the order of its parts, then the ones that lower it. -1 when it does nothing to the stat
function statRank(m,key){
  let low=-1;for(const [i,p] of partsFor(key).entries()){const d=moves(m,p);if(d>0)return i;if(d<0&&low<0)low=100+i}
  return low;
}
// a stat is only clickable when some mod for this item changes it. The answer is kept until the item or the game data changes
let changeable={of:null,item:'',keys:new Map()};
function canChange(key){
  if(!partsFor(key))return false;
  if(changeable.of!==MODS||changeable.item!==B.cat+B.item)changeable={of:MODS,item:B.cat+B.item,mods:MODS.filter(m=>!m.unreleased&&fits(m,'Mod')),keys:new Map()};
  if(!changeable.keys.has(key))changeable.keys.set(key,changeable.mods.some(m=>statRank(m,key)>=0));
  return changeable.keys.get(key);
}

// ---------- clicking a damage type or a stat ----------
let typePick='', pickLabel=''; // a damage type, or the name of a stat
const typeFamily=k=>[k,...(PAIR[k]||[])];
// a mod adds a type when it raises it, turns other damage into it, or puts its status on the enemy. Less of it, on a riven, does not count
const addsType=(m,k)=>{const T=cap1(k), text=statsAt(m,m.levelStats.length-1).join('\n');
  return new RegExp('\\+[\\d.]+% (?:\\w+ and )?'+T+'\\b(?! (?:Status|Resistance|Range|Radius|Sling|Mode|Regen|Beam|and Fire|on Bullet))|\\bappl(?:y|ies)\\s+(?:an?\\s+|\\+[\\d.]+\\s+)?'+T+'\\b|\\binflict \\+[\\d.]+\\s+'+T+' Status|\\bConverts? all [^\\n]* to '+T+' Damage','i').test(text)};
// where a mod belongs in the list: the type itself first, then what it is made of. -1 when it has nothing to do with it
const typeRank=m=>!TYPE[typePick]?statRank(m,typePick):typeFamily(typePick).findIndex(k=>addsType(m,k));
// aura and exilus slots follow the pick when they have something for it; arcanes always show in full
const pickWorks=kind=>!!typePick&&(kind==='Mod'||(kind!=='Arcane'&&MODS.some(m=>takes(m,kind)&&typeRank(m)>=0)));
function pickType(k,label){
  typePick=typePick===k&&!$('typechip').hidden?'':k;pickLabel=label||cap1(k);hidePop();$('search').value='';$('list').scrollLeft=0;
  if(coachChip){coachChip='';drawChips(coachNow)}
  if(typePick&&($('type').value||B.slots[sel].kind)!=='Mod'){ // these are normal mods, so an arcane or aura slot makes way for one
    $('type').value='';const free=B.slots.findIndex(s=>s.kind==='Mod'&&!s.id);sel=free>=0?free:B.slots.findIndex(s=>s.kind==='Mod');render()}
  else renderList();
}
// a row of the stats panel that can be clicked: a real button inside, so the keyboard reaches it too
function typeRow(tr,k,label){
  tr.classList.add('typerow');tr.dataset.k=k;tr.style.setProperty('--k',TYPE[k]?.[0]||'var(--gold)');
  tr.onclick=()=>pickType(k,label);
  if(!tr.cells){tr.tabIndex=0;tr.setAttribute('role','button');tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pickType(k,label)}};return} // one of the DPS boxes
  const td=tr.cells[0], b=el('button',null,'typebtn');b.type='button';b.append(...td.childNodes);td.append(b);
}
// makes a stat clickable where there are mods to show: only on the mod screen, and only if one of them changes it
function modRow(node,key,label){
  if($('upgrade').hidden)return;
  const type=key.endsWith(' per hit')&&key.slice(0,-8);
  if(TYPE[type])typeRow(node,type);else if(canChange(key))typeRow(node,key,label);
}
function paintPick(on,count){
  for(const tr of document.querySelectorAll('#out .typerow')){const mine=on&&tr.dataset.k===typePick;tr.classList.toggle('picked',mine);(tr.querySelector('.typebtn')||tr).setAttribute('aria-pressed',mine)}
  const box=$('typechip');box.hidden=!on;if(!on){box.replaceChildren();return}
  const name=pickLabel, b=btn('',()=>pickType(typePick),'cchip on');b.append(...!TYPE[typePick]?[name+' ']:typeFamily(typePick).flatMap((k,i)=>[i===1?' (':i===2?' + ':'',glyph(k),i?'':' '+name]),PAIR[typePick]?') ':' ','\u2715');
  b.title='Show every mod again';b.setAttribute('aria-label','Only mods for '+name+'. Click to show every mod again');box.replaceChildren(b);
  if(!count)$('list').replaceChildren(el('p','Nothing left to add for '+[name,...(PAIR[typePick]||[]).map(cap1)].join(', ').replace(/, ([^,]*)$/,' or $1')+' here. Mods you already have on, or that the filters above hide, are not listed.','dim nomods'));
}
