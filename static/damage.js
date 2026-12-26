// The numbers on every weapon: laid out like the game's own Arsenal panel, with damage per second under it, and the window that shows the math.
// The game lists each damage type for one projectile, then multiplies the total by multishot. Its rounding is copied too; hover a number for the full one.
let SHOTS={}; // per attack: projectiles and ammo a shot where they differ from the weapon, degrees of deviation while aiming, how many beams multishot mods count (step), shots in a burst and the seconds between them (burst), and beam range as read off the game's own screen. pt is the punch through it has by itself, by the wiki. The empty name holds the weapon's own magazine and reload, and inf where the game shows no magazine
function shotPrep(){
  const gunLike=['Primary','Secondary','SentinelWeapons','Arch-Gun'];
  // where the data has no attack list at all, by the wiki
  const corecracker=D.Secondary.find(x=>x.name==='Corecracker');
  if(corecracker&&!corecracker.attacks?.length)corecracker.attacks=[['Normal Attack',{impact:400,puncture:75,slash:75},40,3.5,35,1.8333334],['Alt-Fire',{impact:25,puncture:25,slash:25},20,1.8,40,4.1667],['Alt-Fire Radial Attack',{impact:50,puncture:25,slash:25},20,1.8,40,4.1667]]
    .map(([name,damage,crit_chance,crit_mult,status_chance,speed])=>({name,damage,crit_chance,crit_mult,status_chance,speed}));
  for(const it of D.Primary)if(it.name==='Haalvu')for(const [i,n] of [33,34].entries())if(it.attacks?.[i]&&!Object.keys(it.attacks[i].damage||{}).length)it.attacks[i].damage={tau:n};
  for(const it of D.Melee)if(/^Shadow Clones( Prime)?$/.test(it.name)&&it.attacks?.[0]&&!Object.keys(it.attacks[0].damage||{}).length)it.attacks[0].damage={finisher:1500};
  for(const c of gunLike)for(const it of D[c]){
    const own=Object.hasOwn(SHOTS,it.name)&&SHOTS[it.name];if(!own)continue;
    if(own['']){it.magazineSize=own[''].mag??it.magazineSize;it.reloadTime=own[''].rl??it.reloadTime;it.noMag=own[''].inf} // the game's export has these wrong or not at all
    for(const a of it.attacks||[]){const x=Object.hasOwn(own,a.name)&&own[a.name];if(x){a.ms??=x.ms;for(const k of ['ammo','step','dev','beam','burst','pt'])a[k]=x[k]}}
  }
}
const gamePanel=b=>!isPet(b.cat)&&!isSuit(b.cat);
const upTo=(v,n)=>(+v).toLocaleString('en-US',{maximumFractionDigits:n});
const pctOf=(v,n=1)=>upTo(v*100,n)+'%';
// top to bottom as the game lists them, as far as screenshots of it show; the rest sit beside their own kind
const TYPEORDER=['heat','cold','electricity','toxin','radiation','magnetic','gas','slash','corrosive','puncture','viral','impact','blast','bind','marrow','rend','void','tau'];
const byGame=dmg=>Object.keys(dmg).sort((x,y)=>TYPEORDER.indexOf(x)-TYPEORDER.indexOf(y));
// the game's words for deviation, by the wiki's table. It gives no word between 10 and 12 degrees
const accuracyWord=d=>d<=1?'Very High':d<=3?'High':d<=6?'Medium':d<=10?'Low':d>12?'Very Low':null;
// what is equipped that changes a stat all the time, not just while aiming or after a hit: [name, amount, unit, rank]
const always=(b,stat)=>[...slotMods(b).map(x=>[x.m.name,fullStats(x.m,x.s.rank),x.s.rank]),...evoPicks(b).map(x=>[x[0],x[1].map(l=>l[0])])]
  .flatMap(([name,lines,rank])=>lines.filter(l=>!/\b(when|while|with|on|for)\b/i.test(l)||/\n?On Kill:/i.test(l)).flatMap(l=>l.split(/On Kill:/i)[0].split('\n')).map(l=>l.match(new RegExp('([+-]?[\\d.]+)(%|m) '+stat,'i'))).filter(Boolean).map(x=>[name,+x[1],x[2],rank||0]));
// These three widen the spread by degrees a rank, and some weapons take extra. By the wiki's tables
const WIDER={'Heavy Caliber':[.27,{Dera:.9,Ferrox:1,'Flux Rifle':.27,Javlok:1.5,Miter:1.36,Ogris:5,Scourge:1.75,Synapse:.36,Torid:3}],
  'Vicious Spread':[0,{'Arca Plasmor':5,Phantasma:5}],
  'Magnum Force':[.5,{Acrid:5.15,Atomos:.2,Castanas:.5,Cycron:.55,Despair:.58,Embolist:.5,Gammacor:.15,Hikou:.58,'Hikou Prime':1.08,Kunai:.59,'Mk1-Kunai':1.17,Nukor:.5,Ocucor:1.5,Pox:.5,'Sancti Castanas':1,Spectra:.4,Spira:.5,'Spira Prime':1,Staticor:.15,Stug:.5,'Synoid Gammacor':.3,Talons:.5}]};
function deviation(b,own){
  let pct=0, flat=0;const kin=b.item.replace(/^(Kuva|Tenet) | (Prime|Vandal)$/g,'');
  for(const [name,v,,rank] of always(b,'Accuracy')){const w=WIDER[name];
    if(w)flat+=(w[0]+(w[1][b.item]??w[1][kin]??0))*(rank+1);
    if(!w||name==='Vicious Spread')pct-=v}
  return Math.max(0,own*(1+pct/100))+flat;
}
// a percentage raises the range; an added length has not been seen on the game's screen yet, so it says nothing
function beamRange(b,own){const all=always(b,'Beam Range');return all.some(x=>x[2]==='m')?null:own*(1+all.reduce((n,x)=>n+x[1],0)/100)}
// "+1.8 Punch Through" on mods and evolutions, on top of the weapon's own
const punch=(b,a)=>[...slotMods(b).flatMap(x=>fullStats(x.m,x.s.rank)),...evoPicks(b).flatMap(x=>x[1].map(l=>l[0]))].flatMap(l=>l.split('\n'))
  .reduce((n,l)=>n+ +(l.match(/^([+-][\d.]+)m? Punch Through$/i)?.[1]||0),a.pt||0);
// The game lists every way a bow can be shot under each other: Quick, Charged and Perfect Shot on Nataruk. Which of the weapon's attacks those are
const BOWSHOT=/^(Quick|Uncharged|Charged|Perfect)( Horizontal\/Vertical)? Shot$/;
function bowShots(b){const it=itemOf(b), list=it.type==='Bow'?(it.attacks||[]).flatMap((a,i)=>BOWSHOT.test(a.name)?[i]:[]):[];return list.length>1&&list.includes(b.attack||0)?list:[]}
// by weapon, then by how much wind up speed was equipped, in percent
const WINDUP={Harmony:{0:1.99},Edun:{60:1.26}}, windUp=(b,t)=>WINDUP[b.item]?.[t['Heavy Attack Wind Up Speed']||0];
const mathOn=()=>{try{return localStorage.getItem('math')!=='off'}catch{return true}};

// rows whose own label does not say enough on the button above the mod list
const PICKNAME={'Status chance':'Status Chance','Heavy attack, no crit':'Heavy Attack','Heavy slam attack':'Heavy Slam'};
function weaponTable(b,now,base,old){
  const c=now.calc, m=c.math, melee=isMelee(b), it=itemOf(b), r=new Map(now.r), used=new Set(), t=el('table',null,'gtable'), many=m.pellets>1;
  const head=text=>{const tr=el('tr'),th=el('th',text);th.colSpan=2;tr.append(th);t.append(tr)};
  // the pop-up that explains a row, and on the mod screen the click that shows its mods
  const helped=(tr,key,text)=>{const k=key.endsWith(' per hit')&&key.slice(0,-8), name=TYPE[k]?cap1(k):tr.cells[0].firstChild.textContent;modRow(tr,key,PICKNAME[key]||name);return explain(tr,name,key,text)};
  const rowOf=(r,base)=>(label,key,text,exact)=>{if(!r.has(key))return;used.add(key);
    const tr=el('tr'), td=el('td',text), c_=base&&effect(key,r.get(key),base.get(key));if(c_)td.classList.add(c_);if(exact)td.title=exact;
    tr.append(typeof label==='string'?el('td',label):label,td);t.append(helped(tr,key))};
  const row=rowOf(r,base), bow=bowShots(b), hound=cwIs(b,CWHOUND)&&melee;
  const shots=bow.map(i=>{const x={...b,attack:i};return i===(b.attack||0)?{name:it.attacks[i].name,now,base}:{name:it.attacks[i].name,now:results(x),base:base&&new Map(results(bare(x)).r)}});
  head('Primary'); // the primary fire: the game says so on every weapon
  // a bow shows how long a full charge takes, not its fire rate, which is listed further down. A hound's weapon shows a magazine of 1 and no speed
  const drawn=it.type==='Bow'&&(shots.find(x=>x.name.startsWith('Charged'))?.now.calc.math||m);
  if(drawn?.charge){const tr=el('tr'), td=el('td',upTo(drawn.charge,2)+'s'), was=drawn.attack.charge_time;if(base&&Math.abs(drawn.charge-was)>1e-6)td.className=drawn.charge<was?'buff':'nerf';td.title=upTo(drawn.charge,3)+'s';tr.append(el('td','Charge Time'),td);t.append(helped(tr,'Charge Time'))}
  else{if(!hound)row('Attack Speed','Attack speed',upTo(c.rate.toPrecision(3),3),c.rate+' a second');row('Fire Rate','Fire rate',upTo(c.rate,3),c.rate+' a second')}
  if(m.ms!==1)row('Multishot','Multishot',upTo(m.ms,1),m.ms+' projectiles a shot');else used.add('Multishot'); // the game leaves it out at 1
  if(it.noMag){row('Magazine','Magazine','\u221e','It never runs out of arrows');row('Reload','Reload','0.0s','The game shows 0.0s. Getting the next arrow ready takes '+upTo(m.rl,3)+'s by the wiki, and that is what DPS counts')}
  else{row('Magazine','Magazine',upTo(m.mag,0));row('Reload','Reload',upTo(m.rl,1)+'s',upTo(m.rl,3)+'s')}
  // melee, in the game's order. Wind Up is only shown where it was read off the game's own screen: it is not the number in the game's data
  const swing=m.melee||{};
  if(melee){
    row('Range','Range',upTo(parseFloat(r.get('Range')),2)+'m');
    row('Slam Attack','Slam attack',upTo(swing.slam,1),upTo(swing.slam,3)+', at the center of the slam');
    row('Slide Attack','Slide attack',upTo(swing.slide,1),upTo(swing.slide,3)+' a hit');
    row('Combo Duration','Combo duration',r.get('Combo duration'));
    row('Follow Through','Follow through',r.get('Follow through'));
  }
  const fact=(k,v,tip)=>{const tr=el('tr'), td=el('td',v);if(tip)td.title=tip;tr.append(el('td',k),td);t.append(helped(tr,k,k==='Trigger'&&TRIGGERS[it.trigger]))}, lead=shots.length?it.attacks[bow[0]]:m.attack, dev=lead.dev===undefined?NaN:deviation(b,lead.dev), word=dev>=0&&accuracyWord(dev), beam=m.attack.beam&&beamRange(b,m.attack.beam);
  if(word)fact('Accuracy',word,upTo(dev,2)+' degrees of deviation while aiming');
  if(hound)fact('Magazine','1');
  if(it.trigger&&(shots.length||!(b.attack>0)))fact('Trigger',it.trigger.toUpperCase());
  const through=!melee&&punch(b,shots.length?it.attacks[bow.at(-1)]:m.attack);if(through>0)fact('Punch Through',upTo(through,1),upTo(through,3)+'m');
  if(beam)fact('Beam Range',upTo(beam,1),upTo(beam,3)+'m');
  const damage=(title,now,base)=>{
    const c=now.calc, m=c.math, r=new Map(now.r), row=rowOf(r,base);
    head(title);
    row('Critical Chance','Critical chance',pctOf(c.cc),pctOf(c.cc,3));
    row('Critical Damage','Critical multiplier',upTo(c.cm,1)+'x',upTo(c.cm,3)+'x');
    row(many?'Status / Projectile':'Status','Status chance',pctOf(c.sc),pctOf(c.sc,3));
    const talonOnly=k=>m.talon[k]&&Object.entries(PAIR).some(([mix,of])=>c.dmg[mix]&&of.includes(k)&&of.includes('tau'));
    const typeCell=k=>{const td=TYPE[k]?statLabel(k+' per hit'):el('td',cap1(k));if(m.talon[k]){const f=focusMark('Madurai');f.title=upTo(m.talon[k]*c.scale*c.again,1)+' of this is Phoenix Talons, from the Madurai focus school';if(talonOnly(k))td.append(el('small','Phoenix Talons','tag'));td.append(' ',f)}return td};
    for(const k of byGame(c.dmg))row(typeCell(k),k+' per hit',upTo(c.dmg[k],1),c.dmg[k]+(melee?' a hit':' a projectile'));
    const power=frameStrength(b), tags=[!melee&&m.ms>1&&'x '+upTo(m.ms,2)+' multishot',power&&upTo(power,1)+'% Strength'].filter(Boolean).join(', ');
    used.add('Total per hit');
    if(melee){used.delete('Total per hit');row(tags?basis('Total',tags):'Total','Total per hit',upTo(c.hit,1),String(c.hit))}
    else row(tags?basis('Total',tags):'Total','Total x multishot',upTo(c.hit*m.ms,1),upTo(c.hit,3)+' a projectile x '+m.ms+' multishot = '+c.hit*m.ms);
  };
  // the Arsenal screen has no room for the shots under each other, so there they stand side by side
  const sideBySide=()=>{
    const plainType=k=>{const td=el('td');if(TYPE[k])td.append(glyph(k));td.append(el('span',cap1(k),'tname'));return td};
    used.add('Fire rate'); // Show the math has it
    const line=(label,cells,key)=>{const tr=el('tr'), tag=key?'td':'th';tr.append(typeof label==='string'?el(tag,label):label,...cells.map(x=>el(tag,x)));wide.append(key?helped(tr,key):tr)}, wide=el('table',null,'gtable shots'), all=shots.map(x=>x.now.calc);
    line('Damage',shots.map(x=>x.name.split(' ')[0]));
    line('Critical Chance',all.map(c=>pctOf(c.cc)),'Critical chance');line('Critical Damage',all.map(c=>upTo(c.cm,1)+'x'),'Critical multiplier');line('Status',all.map(c=>pctOf(c.sc)),'Status chance');
    for(const k of byGame(Object.assign({},...all.map(c=>c.dmg))))line(plainType(k),all.map(c=>c.dmg[k]?upTo(c.dmg[k],1):'\u2013'),k+' per hit');
    line('Total',all.map(c=>upTo(c.hit*c.math.ms,1)),'Total x multishot');
    for(const k of r.keys())if(/^(Critical chance|Critical multiplier|Status chance|Total per hit|Total x multishot)$| per hit$/.test(k))used.add(k);
    return wide};
  const wide=shots.length&&$('upgrade').hidden&&sideBySide();
  if(shots.length){if(!wide)for(const x of shots)damage(x.name,x.now,x.base)}else damage(many?'Damage / Projectile':'Damage',now,base);
  if(swing.heavy){
    head('Heavy Attack');
    row('Damage','Heavy attack, no crit',upTo(swing.heavy,1),upTo(swing.heavy,3)+' at 1x combo');
    row('Slam Attack','Heavy slam attack',upTo(swing.heavySlam,1),upTo(swing.heavySlam,3)+' at 1x combo, at the center of the slam');
    if(windUp(b,c.t))fact('Wind Up',upTo(windUp(b,c.t),2)+'s');
    const at=[...r.keys()].find(k=>k.startsWith('Heavy attack at '));if(at)row(basis('Damage',at.slice(16)),at,upTo(r.get(at),0));
  }
  // damage per second: not on the game's screen, so it is kept apart and every number says what it includes
  const strip=el('div',null,'dps'), cell=(name,key,v,tag)=>{if(!r.has(key))return;used.add(key);const d=el('div'), under=el('small',tag,'tag'), was=old&&old.r.find(x=>x[0]===key)?.[1];
    d.append(el('small',name),el('b',upTo(v,v<1000&&!/DPS/.test(key)?1:0)),under);d.title=upTo(v,3);
    if(was&&r.get(key)!==was){const p=(r.get(key)/was-1)*100;under.append(el('small',(p>=0?'+':'')+p.toFixed(1)+'% vs pinned',p<0?'bad':'good'))}
    modRow(d,key,name);strip.append(explain(d,name,key))};
  cell(melee?'Average hit':shots.length?'Avg '+BOWSHOT.exec(it.attacks[b.attack||0].name)[1].toLowerCase()+' shot':'Average shot','Average damage per '+(melee?'hit':'shot'),m.shot,m.ms>1?'x '+upTo(m.ms,2)+', with crits':'with crits');
  cell(melee?'DPS':'Burst DPS',melee?'Average DPS (hits only)':'Burst DPS',m.burst,melee?'hits only':m.charge?'charging included':'trigger held');
  cell('Sustained DPS','Sustained DPS',m.sustained,'reloads included');
  if(m.form&&r.has('Damage per full charge')){used.add('Rounds per full charge');cell('Full charge','Damage per full charge',m.shot*m.attack.charge,m.attack.charge+' rounds')}
  const more=el('table'), out=el('div',null,'gunstats'+(melee?' swing':''));
  if($('upgrade').hidden)used.add('Combo multiplier'); // the Arsenal screen has no box to change it
  for(const [k,v] of now.r)if(!used.has(k)){const tr=el('tr');tr.append(statLabel(k),el('td',typeof v==='number'?upTo(v,1):v));more.append(helped(tr,k))}
  out.append(t);if(wide)out.append(wide);
  if($('cond').checked&&!b.bare)out.append(el('p','Conditional bonuses are on, so this reads higher than the game\'s Arsenal.','dim gnote'));
  out.append(strip);if(more.rows.length)out.append(more);
  strip.style.setProperty('--cells',strip.childElementCount);
  if(mathOn())strip.append(btn('Show the math',()=>openMath(b),'mathbtn'));
  return out;
}
function basis(label,tag){const td=el('td',label);td.append(el('small',tag,'tag'));return td}

// ---------- the math window ----------
// the numbers come from results(); this only writes down how each was reached, and what is left over is named, never hidden
const MATHGROUPS=[['Base damage','Raises everything the weapon deals',['Damage','Melee Damage After Mods','Faction Damage']],
  ['Elements and physical','A share of the weapon\'s own damage, added on top',['Heat','Cold','Electricity','Toxin','Blast','Radiation','Gas','Magnetic','Viral','Corrosive','Void','Impact','Puncture','Slash','Tau Damage']],
  ['Critical','How often a hit crits, and how hard',['Critical Chance','Critical Damage']],
  ['Status','How often it causes a status. Does not raise these hits',['Status Chance','Status Damage','Status Duration']],
  ['Shots','How many projectiles, how fast, how long',['Multishot','Fire Rate','Charge Rate','Magazine Capacity','Reload Speed']],
  ['Heavy, slam and reach','Does not raise normal hits',['Melee Damage on Heavy Attack','Slam Attack Damage','Heavy Attack Wind Up Speed','Heavy Attack Efficiency','Reach','Combo Duration','Initial Combo']]];
const PLAIN={Reach:'m range','Combo Duration':'s combo duration','Initial Combo':' initial combo'}; // not percentages
const flatText=x=>x.k==='Magazine Capacity'?signedNum(x.v)+' rounds, after mods':x.k==='Critical Damage'?signedNum(x.v)+'x after mods':signedNum(x.v)+'% '+x.k.toLowerCase().replace(' after mods','')+', after mods';
const signedNum=v=>(v>0?'+':'')+upTo(v,2);
// "own x (1 + mods)", and whatever is added after the mods
function modded(own,pct,final,show){
  const rest=final-own*(1+pct/100);
  return show(own)+(pct?' x (1 '+(pct<0?'- ':'+ ')+upTo(Math.abs(pct),2)+'%)':'')+(Math.abs(rest)>1e-6?(rest>0?' + ':' - ')+show(Math.abs(rest))+' after mods':'');
}
const speedup=(c,m)=>m.attack.charge_time/m.charge;
// how the shots of one trigger pull are spread over time
const paceText=(c,m)=>{const n=m.attack.burst?.[0]||1;return upTo(n,0)+' / ('+[m.charge&&upTo(m.charge,3)+'s charge',upTo(1/c.rate,3)+'s between '+(n>1?'bursts':'shots'),m.gap&&upTo(m.gap,3)+'s inside the burst'].filter(Boolean).join(' + ')+')'};
function mathSteps(b,c){
  const m=c.math, melee=isMelee(b), t=k=>c.t[k]||0, mult=c.scale*c.again, own=m.own, x2=v=>upTo(v,2)+'x', one=melee?'hit':'projectile', out=[];
  const add=(title,...rows)=>out.push([title,rows.filter(Boolean)]);
  const parts=k=>PAIR[k]?.map(cap1).join(' + ');
  // an element from mods is a share of the weapon's damage; what the weapon deals by itself is just a number
  const from=(k,v)=>m.talon[k]?upTo(v,2)+(v-m.talon[k]>1e-6?', '+upTo(m.talon[k],2)+' of it from Phoenix Talons,':' from Phoenix Talons,'):m.raw.some(([x])=>x===k||(x==='fire'&&k==='heat')||PAIR[k]?.includes(x))?upTo(v,2):upTo(v/m.base*100,2)+'% of '+upTo(m.base,2);
  const plain=1+t('Damage')/100, other=mult/plain;
  add('One '+one,
    ['The weapon\'s own damage',upTo(m.base,2),m.raw.map(([k,v])=>upTo(v,2)+' '+cap1(k==='fire'?'heat':k)).join(' + ')+(m.power?', from '+upTo(m.base/m.power*100,2)+' x '+upTo(m.power,2)+'% Ability Strength':'')],
    ['Base damage multiplier','x '+upTo(mult,3),'1 '+(t('Damage')<0?'- ':'+ ')+upTo(Math.abs(t('Damage')),2)+'%'+(Math.abs(other-1)>1e-6?' x '+upTo(other,3)+' from perks and companions':'')],
    ...byGame(c.dmg).map(k=>[cap1(k)+(parts(k)?' ('+parts(k)+')':''),upTo(c.dmg[k],2),from(k,c.dmg[k]/mult)+' x '+upTo(mult,3)]),
    ['One '+one,upTo(c.hit,2),byGame(c.dmg).map(k=>upTo(c.dmg[k],2)).join(' + '),1]);
  add('Critical and status',
    ['Critical chance',pctOf(c.cc,2),modded(own.cc,t('Critical Chance'),c.cc,v=>pctOf(v,2))],
    ['Critical damage',x2(c.cm),modded(own.cm,t('Critical Damage'),c.cm,x2)],
    ['Status chance',pctOf(c.sc,2),modded(own.sc,t('Status Chance'),c.sc,v=>pctOf(v,2))]);
  const speed=own.rate*(1+t('Fire Rate')/100);
  add('Speed',
    !melee&&['Multishot',upTo(m.ms,3),c.t.fixedShots?upTo(own.ms,2)+', a mod here says multishot cannot change':m.attack.step&&t('Multishot')?upTo(own.ms,2)+' + '+m.attack.step+' x '+upTo(t('Multishot'),2)+'%, as mods count one beam fewer here':modded(own.ms,t('Multishot'),m.ms,v=>upTo(v,2))],
    [melee?'Attack speed':'Fire rate',upTo(c.rate,3)+' a second',Math.abs(speed-c.rate)<1e-6?modded(own.rate,t('Fire Rate'),c.rate,v=>upTo(v,3)):'held at the lowest rate counted'],
    m.charge&&['Charge time',upTo(m.charge,3)+'s',upTo(m.attack.charge_time,2)+'s'+(speedup(c,m)!==1?' / '+upTo(speedup(c,m),3)+' fire rate':'')],
    (m.charge||m.attack.burst)&&['Shots a second'+(m.charge?', charging included':', '+m.attack.burst[0]+' to a burst'),upTo(m.pace,3),paceText(c,m)],
    m.mag&&['Magazine',upTo(m.mag,0),upTo(own.mag,0)+(t('Magazine Capacity')?' x (1 '+(t('Magazine Capacity')<0?'- ':'+ ')+upTo(Math.abs(t('Magazine Capacity')),2)+'%), rounded':'')+(t('Magazine Capacity flat')?' + '+upTo(t('Magazine Capacity flat'),0):'')],
    m.shots&&m.shots!==m.mag&&['Shots in a magazine',upTo(m.shots,0),upTo(m.mag,0)+' ammo / '+m.attack.ammo+' ammo a shot'+(m.attack.ammo<1?', so it fires longer before each reload':'')],
    m.mag&&['Reload',upTo(m.rl,3)+'s',upTo(own.rl,2)+'s'+(t('Reload Speed')?' / (1 '+(t('Reload Speed')<0?'- ':'+ ')+upTo(Math.abs(t('Reload Speed')),2)+'%)':'')]);
  if(m.melee&&Object.keys(m.melee).length>1){const s=m.melee, x=v=>upTo(v/c.hit,3)+' x '+upTo(c.hit,2)+', the total of one hit';
    add('Slide, slam and heavy',
      s.slide&&['Slide attack',upTo(s.slide,1),x(s.slide)],
      s.slam&&['Slam attack',upTo(s.slam,1),'Counts as Impact, so only elements, Tau and Impact mods add to it'+(t('Slam Attack Damage')||slamSet(b)?', x '+upTo(1+t('Slam Attack Damage')/100+slamSet(b),2)+' slam damage':'')],
      s.heavy&&['Heavy attack, 1x combo',upTo(s.heavy,1),upTo(s.times,3)+' x '+upTo(c.hit,2)+(s.big?' x '+upTo(s.bigger,3)+', as +'+upTo(s.big,1)+'% on heavy attacks adds with damage mods':'')],
      s.heavySlam&&['Heavy slam attack, 1x combo',upTo(s.heavySlam,1),'Counts as Blast, so physical mods do not add to it'])}
  const total=c.hit*m.ms, avg=m.shot/total, perks=m.extra||m.attrition;
  add('Put together',
    !melee&&['Total, as the game\'s Arsenal shows it',upTo(total,2),upTo(c.hit,2)+' a projectile x '+upTo(m.ms,3)+' multishot'],
    ['Average '+(melee?'hit':'shot'),upTo(m.shot,2),upTo(total,2)+' x '+upTo(avg,4)+(perks?', crits and Incarnon perks averaged':', from 1 + '+pctOf(c.cc,2)+' x ('+upTo(c.cm,2)+' - 1)')],
    [melee?'DPS, hits only':m.charge?'Burst DPS, charging included':'Burst DPS, trigger held',upTo(m.burst,1),upTo(m.shot,2)+' x '+upTo(m.pace,3)+' a second',m.sustained===undefined],
    m.sustained!==undefined&&['Sustained DPS, reloads included',upTo(m.sustained,1),upTo(m.shot,2)+' x '+upTo(m.shots,0)+(m.shots===1?' shot':' shots')+' / ('+upTo(m.shots/m.pace,3)+'s firing + '+upTo(m.rl,3)+'s reloading)',1]);
  return out;
}
function mathNotes(b,now){
  const out=[];
  if(MECHWEAPON[b.item])out.push('Your Necramech\'s Ability Strength is counted, as the wiki describes. Whether the game\'s Arsenal shows it too is not confirmed.');
  if(frameStrength(b)&&!MECHWEAPON[b.item]&&modText(build('frame'),'Precision Intensify'))out.push('Precision Intensify raises this weapon in a mission. It is left out here, as in the game\'s Arsenal.');
  if(plain(b.item)==='Regulators')out.push('Peacemaker\'s damage bonus that builds while you shoot is not in these numbers. It never needs to reload, so there is no Sustained DPS.');
  if(now.calc?.math.melee&&itemOf(b).windUp&&!windUp(b,now.calc.t))out.push('Wind Up: the game shows a different time than its own data gives, and the rule is not known yet, so it is left out.');
  if(isMelee(b)&&b.cat!=='SentinelWeapons')out.push('Each move of a stance combo hits for its own multiplier. DPS here is plain hits at attack speed.');
  out.push('Enemy armor, resistances, headshots and damage from status effects are not in these numbers. Enemy matchup, on the mod screen, counts armor, resistances and status effects.',...now.skipped);
  return out;
}
function openMath(b){
  hidePop();
  const now=results(b), c=now.calc, m=c.math, melee=isMelee(b), body=$('mathbody');
  $('mathtitle').textContent='The math: '+b.item;
  $('mathsub').textContent=[attacks(itemOf(b)).length>1&&m.attack.name,$('cond').checked?'conditional bonuses on':'conditional bonuses off, like the game\'s Arsenal'].filter(Boolean).join(' · ');
  const line=(label,value,small,hot)=>{const d=el('div',null,'mline'+(hot?' hot':''));d.append(el('span',label),el('i'),el('b',value));if(small)d.append(marked('small',small));return d};
  const left=el('section'), right=el('section');
  left.append(el('h3','What you have equipped adds'));
  for(const [title,what,keys] of MATHGROUPS){
    const same=new Map();for(const x of c.sources)if(keys.includes(x.k)&&x.v&&(x.flat||x.k in c.t)){const id=x.from+'|'+x.k+'|'+!!x.flat, was=same.get(id);was?was.v+=x.v:same.set(id,{...x})}
    if(!same.size)continue;
    left.append(el('h4',title),el('small',what,'dim'),...[...same.values()].map(x=>line(x.from,x.flat?flatText(x):signedNum(x.v)+(PLAIN[x.k]||'% '+x.k.toLowerCase()))));
  }
  if(!left.querySelector('.mline'))left.append(el('p','Nothing yet. These are the weapon\'s own numbers.','dim'));
  left.append(el('h4','Not in these numbers'),...mathNotes(b,now).map(x=>marked('p',x,'dim')));
  right.append(el('h3','Step by step'));
  const steps=el('div',null,'msteps');right.append(steps);
  for(const [title,rows] of mathSteps(b,c)){const g=el('div');g.append(el('h4',title),...rows.map(x=>line(...x)));steps.append(g)}
  const receipt=el('div',null,'receipt'), box=(v,l,hot)=>{const d=el('div',null,hot?'hot':'');d.append(el('b',v),el('small',l));return d}, sign=s=>el('span',s);
  receipt.append(box(upTo(c.hit,2),melee?'one hit':'one projectile'));
  if(!melee)receipt.append(sign('\u00d7'),box(upTo(m.ms,2),'multishot'));
  receipt.append(sign('\u00d7'),box(upTo(m.shot/(c.hit*m.ms),3),m.extra||m.attrition?'crits and perks':'crits, averaged'),sign('\u00d7'),box(upTo(m.pace,2),melee?'attacks a second':'shots a second'),sign('='),box(upTo(m.burst,0),melee?'DPS':'burst DPS',1));
  if(m.sustained!==undefined)receipt.append(sign('\u00d7'),box(pctOf(m.sustained/m.burst),'of the time firing'),sign('='),box(upTo(m.sustained,0),'sustained DPS',1));
  const cols=el('div',null,'mathcols');cols.append(left,right);
  body.replaceChildren(receipt,cols,el('p','Nothing is rounded until it is shown, so steps can look off by a digit when you redo them by hand.','dim'));
  $('math').showModal();$('math').scrollTop=0;
}
$('mathx').onclick=()=>$('math').close();
$('math').onclose=()=>$('mathbody').replaceChildren();
$('mathon').checked=mathOn();
$('mathon').onchange=e=>{try{localStorage.setItem('math',e.target.checked?'on':'off')}catch{}if(!D)return;if(!$('arsenal').hidden)preview();else if(!$('upgrade').hidden)renderStats()};
