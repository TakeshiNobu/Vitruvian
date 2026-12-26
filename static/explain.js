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
    p.className='abpop statpop';p.replaceChildren(head,el('p',text),...notes.map(x=>el('small',x,'dim')),...(node.classList.contains('typerow')?[el('small',typePick===type?'Click to show every mod again':'Click to show only the mods that add '+(PAIR[type]?'it, '+madeFrom(type).replace(' + ',' or '):'it'),'cue')]:[]));},'#stats,#preview');
}
for(const [id,name,key] of [['cap','Capacity','Capacity'],['statuslab','Statuses on target','Statuses on target'],['combolab','Combo','Combo']])explain($(id),name,key,HELP[key]);
explain($('cond').parentElement,'Conditional bonuses','Conditional bonuses',HELP['Conditional bonuses']);

// ---------- clicking a damage type ----------
let typePick='';
const typeFamily=k=>[k,...(PAIR[k]||[])];
// a mod adds a type when it raises it, turns other damage into it, or puts its status on the enemy. Less of it, on a riven, does not count
const addsType=(m,k)=>{const T=cap1(k), text=statsAt(m,m.levelStats.length-1).join('\n');
  return new RegExp('\\+[\\d.]+% (?:\\w+ and )?'+T+'\\b(?! (?:Status|Resistance|Range|Radius|Sling|Mode|Regen|Beam|and Fire|on Bullet))|\\bappl(?:y|ies)\\s+(?:an?\\s+|\\+[\\d.]+\\s+)?'+T+'\\b|\\binflict \\+[\\d.]+\\s+'+T+' Status|\\bConverts? all [^\\n]* to '+T+' Damage','i').test(text)};
// where a mod belongs in the list: the type itself first, then what it is made of. -1 when it has nothing to do with it
const typeRank=m=>typeFamily(typePick).findIndex(k=>addsType(m,k));
function pickType(k){
  typePick=typePick===k?'':k;hidePop();$('search').value='';$('list').scrollLeft=0;
  if(coachChip){coachChip='';drawChips(coachNow)}
  if(typePick&&($('type').value||B.slots[sel].kind)!=='Mod'){ // these are normal mods, so an arcane or aura slot makes way for one
    $('type').value='';const free=B.slots.findIndex(s=>s.kind==='Mod'&&!s.id);sel=free>=0?free:B.slots.findIndex(s=>s.kind==='Mod');render()}
  else renderList();
}
// a row of the stats panel that can be clicked: a real button inside, so the keyboard reaches it too
function typeRow(tr,k){
  tr.classList.add('typerow');tr.dataset.k=k;tr.style.setProperty('--k',TYPE[k][0]);
  const td=tr.cells[0], b=el('button',null,'typebtn');b.type='button';b.append(...td.childNodes);td.append(b);tr.onclick=()=>pickType(k);
}
function paintPick(on,count){
  for(const tr of document.querySelectorAll('#out .typerow')){const mine=on&&tr.dataset.k===typePick;tr.classList.toggle('picked',mine);tr.querySelector('.typebtn').setAttribute('aria-pressed',mine)}
  const box=$('typechip');box.hidden=!on;if(!on){box.replaceChildren();return}
  const name=cap1(typePick), b=btn('',()=>pickType(typePick),'cchip on');b.append(...typeFamily(typePick).flatMap((k,i)=>[i===1?' (':i===2?' + ':'',glyph(k),i?'':' '+name]),PAIR[typePick]?') ':' ','\u2715');
  b.title='Show every mod again';b.setAttribute('aria-label','Only mods for '+name+'. Click to show every mod again');box.replaceChildren(b);
  if(!count)$('list').replaceChildren(el('p','Nothing left to add for '+[name,...(PAIR[typePick]||[]).map(cap1)].join(', ').replace(/, ([^,]*)$/,' or $1')+' here. Mods you already have on, or that the filters above hide, are not listed.','dim nomods'));
}
