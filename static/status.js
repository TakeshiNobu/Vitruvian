// Status effects: the grid on the Arsenal panel, its pop-ups, and the combinations window.
// Numbers and formulas: WARFRAME Wiki (see LICENSE-wiki-ability-data.txt). Each entry:
//   max   stack cap, null when there is none        dur   seconds before Status Duration
//   does  what it does, in one line                 at    what a given number of stacks gives
//   dot   share of the weapon's modded base damage dealt each second
//   elem  the damage bonus that raises the status damage a second time
const STATUS={
  impact:{max:5,dur:6,does:'Staggers the enemy and lets you Mercy kill it sooner.',at:n=>'+'+8*n+'% Mercy threshold',
    notes:['The stagger gets longer as stacks build.']},
  puncture:{max:5,dur:10,does:'The enemy deals less damage and is easier to crit.',at:n=>'-'+(30+10*Math.min(n,5))+'% enemy damage, +'+5*Math.min(n,5)+'% crit chance against it',
    notes:['The crit chance is added after mods. It does not help abilities or area damage.']},
  slash:{max:null,dur:6,dot:.35,does:'Bleed. Damage every second that ignores armor.',
    notes:['Slash mods do not raise the bleed itself, they make Slash happen more often.']},
  cold:{max:10,dur:6,does:'Slows the enemy and raises crit damage against it. 10 stacks freeze it solid for 3s.',
    at:n=>n>9?'Frozen for 3s, +1.0x crit damage':'-'+(45+5*n)+'% speed, +'+(.05+.05*n).toFixed(2)+'x crit damage',
    notes:['9 stacks: -90% speed and +0.50x crit damage.','After the freeze ends, 3 stacks stay on the enemy.']},
  electricity:{max:null,dur:6,dot:.5,elem:'Electricity',does:'Stuns for 3s and shocks everything within 3m every second.',
    notes:['Status Duration adds more ticks but does not lengthen the stun.']},
  heat:{max:null,dur:6,dot:.5,elem:'Heat',does:'Burns every second, panics the enemy and melts up to 50% of its armor.',
    notes:['Each new Heat status adds to the same burn and restarts its timer.','The armor melts over 2s and comes back after the burn ends.']},
  toxin:{max:null,dur:6,dot:.5,elem:'Toxin',does:'Poison. Damage every second that goes past shields to health.'},
  void:{max:1,dur:3,does:'Opens a 2.5m bubble that pulls bullets to the spot you hit.',at:()=>'2.5m bullet attraction',
    notes:['Void does not mix with other elements.']},
  corrosive:{max:10,dur:8,does:'Strips the enemy\'s armor.',at:n=>'-'+Math.min(100,20+6*n)+'% armor',
    notes:['The first stack strips 26%, each one after it 6%.','Emerald shards can raise the stack cap. 14 stacks strip all armor.']},
  viral:{max:10,dur:6,does:'Everything you deal to health hits harder.',at:n=>'+'+(75+25*n)+'% damage to health',
    notes:['The first stack gives +100%, each one after it +25%.']},
  radiation:{max:10,dur:12,does:'Confuses the enemy, so it fights its own side and they hurt it more.',at:n=>'+'+(50+50*n)+'% damage taken from its allies',
    notes:['The first stack gives +100%, each one after it +50%.']},
  magnetic:{max:10,dur:6,does:'Shields and Overguard take more damage, and shields stop recharging.',at:n=>'+'+(75+25*n)+'% damage to shields and Overguard',
    notes:['Breaking the shield or Overguard sets off an Electricity status: 3% of its maximum per stack, over 6s.']},
  gas:{max:10,dur:6,dot:.5,elem:'Gas',does:'Leaves a 3m gas cloud that damages everything inside it every second.',at:n=>+(3+(n-1)/3).toFixed(1)+'m cloud',
    notes:['Heat and Toxin mods do not raise the cloud\'s damage. Only a direct Gas bonus does.']},
  blast:{max:10,dur:1.5,blast:true,does:'Explodes after 1.5s. At 10 stacks, or if the enemy dies, every stack goes off at once in a 5m blast.',
    notes:['Heat and Cold mods do not raise the explosion.','The 5m blast hits the enemies around the target, not the target itself.']},
  tau:{max:10,dur:8,does:'Makes the enemy easier to hit with every other status.',at:n=>'+'+10*n+'% status chance against it',
    notes:['It multiplies your status chance: +100% turns 40% into 80%.']},
  bind:{max:10,dur:8,does:'When the enemy dies, it pulls up to 8 others to where it fell.',at:n=>(n+4)+'m pull',
    notes:['The wiki lists both 7s and 8s for Bind. 8s is used here.']},
  marrow:{max:8,dur:8,does:'Sends part of the damage you take to the enemy instead.',at:n=>(10+5*n)+'% of damage redirected',
    notes:['Several enemies with Marrow can add up to 80%.']},
  rend:{max:10,dur:8,does:'When the enemy dies, it can drop Health and Energy orbs.',at:n=>20*n+'% Health orb, '+5*n+'% Energy orb',
    notes:['200% means two Health orbs for certain.']}
};
// one order for the panel and the combinations window
const ST_BASIC=['heat','cold','toxin','electricity','void','impact','slash','puncture','tau'];
const ST_COMBINED=['corrosive','viral','radiation','gas','blast','magnetic','bind','rend','marrow'];
const ST_WEAPONS=['Primary','Secondary','Melee','Arch-Gun','Arch-Melee','SentinelWeapons'];
const cap1=s=>s[0].toUpperCase()+s.slice(1);
const aMod=k=>(/^[aeiou]/.test(k)?'an ':'a ')+cap1(k)+' mod';
const neat=v=>v>=100?Math.round(v).toLocaleString():String(+v.toFixed(1));
const secs=v=>+v.toFixed(2)+'s';
const madeFrom=k=>PAIR[k]?.map(cap1).join(' + ');

// what a status could come from: everything equipped beside a frame, a companion with its weapon, or just the weapon being looked at
const ownRole=r=>{const b=build(r);return !!b&&(isPet(b.cat)||b.cat==='SentinelWeapons')}; // a companion or its weapon
function statusRoles(){
  const has=r=>{const b=build(r);return !!b&&ST_WEAPONS.includes(b.cat)};
  const beside=r=>r==='archwing'?['archgun','archmelee']:r==='mech'?['mechgun','mechex']:r==='companion'?['cweapon']:isPet(build(r)?.cat)?['exalted3']:[r]; // a companion is shown by the weapon it carries
  return (hover==='frame'?[...TABS.Warframe,...TABS.Companion]:beside(hover)).filter(has);
}
const whose=roles=>roles.every(ownRole)?'your companion applies':roles.length<2?'this weapon applies':roles.some(ownRole)?'your weapons or companion apply':'your weapons apply';
// each mod on a companion with the companion's name, to tell its help apart from a weapon's own mods
const petMods=()=>new Map(petsOut().flatMap(({pet})=>slotMods(pet).map(x=>[x.m.name,pet.item])));
// Statuses that do not come from a weapon's own damage. Internal Bleeding and its like put a second status on top of the first,
// and some claw mods add stacks to every attack.
function followUps(b,k,c){
  const name=cap1(k), out=[], forced=[], later=[];
  for(const s of b.slots){const m=find(s.id);if(!m)continue;const text=statsAt(m,s.rank).join('\n');let x;
    if((x=text.match(/(?:apply|inflict) \+(\d+)\s+(\w+) Status Effects?/i)))forced.push({from:m.name,k:x[2].toLowerCase(),n:+x[1]});
    if((x=text.match(/(\w+) Status Effects? have ([\d.]+)% chance to apply an? (\w+) Status/i)))
      later.push({from:m.name,on:x[1].toLowerCase(),k:x[3].toLowerCase(),pct:+x[2]*(/x2 when Fire Rate is below ([\d.]+)/.test(text)&&c.rate<2.5?2:1)});
    else if((x=text.match(/([\d.]+)% Chance to apply an? (\w+) Status Effect when inflicting an? (\w+) Status/i)))
      later.push({from:m.name,on:x[3].toLowerCase(),k:x[2].toLowerCase(),pct:+x[1]});}
  for(const f of forced)if(f.k===k)out.push({from:f.from,n:f.n,text:'+'+f.n+' '+name+' every attack'});
  for(const f of later)if(f.k===k&&(c.dmg[f.on]>0||forced.some(x=>x.k===f.on)))out.push({from:f.from,on:f.on,pct:f.pct,text:f.pct+'% of '+cap1(f.on)+' statuses'});
  return out;
}
// one weapon's numbers for one status; null when the weapon cannot apply it
function statusOn(r,k){
  const b=build(r), c=results(b)?.calc;if(!c)return null;
  const more=followUps(b,k,c);
  if(!(c.dmg[k]>0)&&!more.length)return null;
  const S=STATUS[k], name=cap1(k), pct=key=>(c.t[key]||0)/100;
  const dur=S.dur*Math.max(0,1+pct('Status Duration')), max=S.max&&S.max+(c.t[name+' Stacks']||0);
  const keys=['Status Duration','Status Chance',name+' Stacks'];
  const out={r,b,c,more,dur,max,share:(c.dmg[k]||0)/c.hit,base:c.base};
  if(S.dot||S.blast){
    keys.unshift('Damage','Status Damage',name+' Status Damage');if(S.elem)keys.splice(1,0,S.elem);
    out.mult=c.scale*c.again**2*(S.elem?1+pct(S.elem):1)*(1+pct('Status Damage')+pct(name+' Status Damage'));
    out.raw=c.base*(S.dot||.3);out.tick=out.raw*out.mult;out.ticks=S.dot?Math.floor(dur+1e-9):1;
  }
  // a companion can raise its owner's weapons, and that includes their critical hits
  const pet=petMods(), hurts=S.dot||S.blast;
  const same=new Map(); // two of the same shard are one line
  for(const x of c.sources){if(!keys.includes(x.k)&&!(hurts&&x.flat&&['Critical Damage','Faction Damage','Melee Damage After Mods'].includes(x.k)))continue;const id=[x.from,x.k].join('|'), was=same.get(id);
    if(was){was.v+=x.v;was.n++}else same.set(id,{...x,n:1,pet:pet.get(x.from)})}
  out.boosts=[...same.values()];
  return out;
}
const BOOST={'Damage':'base damage','Status Damage':'status damage','Status Duration':'status duration','Status Chance':'status chance','Critical Damage':'critical damage'};
const boostName=k=>BOOST[k]||(/ Stacks$/.test(k)?'max stacks':/ Status Damage$/.test(k)?k.toLowerCase():k+' damage');
// after mods: added to the finished number rather than to the other mods
const boostText=({k,v,flat})=>k==='Critical Damage'&&flat?'+'+v+'x critical multiplier':(v>0?'+':'')+(+v.toFixed(1))+(/ Stacks$/.test(k)?' ':'% ')+
  (k==='Faction Damage'?'damage, counted twice':k==='Melee Damage After Mods'?'damage, after mods':boostName(k)+(flat?', after mods':''));
// equipped things that mention this status but are not part of the numbers above
function statusRelated(k,roles){
  const name=cap1(k), out=[], seen=new Set(), applied=roles.some(r=>ownRole(r)&&statusOn(r,k)), says=new RegExp('\\b'+name+' (Status|Damage)|\\bStatus Damage','i');
  const pets=hover==='frame'||roles.some(ownRole)?['companion',...TABS.Warframe].filter(r=>isPet(build(r)?.cat)):[];
  const used=roles.flatMap(r=>[...results(build(r))?.calc?.sources.map(x=>x.from)||[],...statusOn(r,k)?.more.map(f=>f.from)||[]]);
  for(const r of new Set(['frame',...roles,...pets])){const b=build(r);if(!b)continue;
    const own=ownRole(r);
    for(const s of b.slots){const m=find(s.id);if(!m||used.includes(m.name)||seen.has(m.name))continue;
      const text=statsAt(m,s.rank).filter(t=>says.test(t)&&!/chance to resist|on Self|Resistance/i.test(t)).join(' ').replace(/\s+/g,' ').trim();
      // a companion's own attacks and abilities often name an element without the word damage
      if(!text&&own){const all=statsAt(m,s.rank).join(' ').replace(/\s+/g,' ').trim();
        if(new RegExp('\\b'+name+'\\b').test(all)||(/\bStatus Effects\b[^.]*\bCompanion weapons|\bStatus Effect spreads/i.test(all)&&applied)){seen.add(m.name);out.push([m.name,all]);continue}}
      if(text){seen.add(m.name);out.push([m.name,text])}}}
  const word=k==='corrosive'?'Corrosion':name;
  const shards=frameShards().filter(x=>x&&new RegExp('\\b'+word+'\\b').test(SHARDS[x.c][2][x.o][0])&&!SHARDS[x.c][2][x.o][3]);
  for(const x of shards)out.push([shardKind(x),shardAmount(x)+' '+shardBonus(x)]);
  return out;
}
// says how to get a status that no equipped weapon applies
function statusHow(k,roles){
  if(k==='void')return 'Void comes from a few weapons and abilities. No mod adds it.';
  if(k==='tau')return 'Add a Sensate mod, with no Impact, Puncture or Slash mod on the weapon.';
  const p=PAIR[k];if(!p)return ['impact','puncture','slash'].includes(k)?'Use a weapon that already deals '+cap1(k)+'.':'Add '+aMod(k)+' to a weapon.';
  if(p[1]==='tau')for(const r of roles){const c=results(build(r))?.calc;
    if(c?.t['Tau Damage']&&c.t[cap1(p[0])])return build(r).item+' has both mods, but the weapon itself does not deal '+cap1(p[0])+', so they cannot combine.'}
  if(p[1]==='tau')return 'Use a weapon that already deals '+cap1(p[0])+', then add '+aMod(p[0])+' and a Sensate (Tau) mod.';
  for(const r of roles){const c=results(build(r))?.calc;if(!c||!p.every(e=>elementFrom(build(r),c,e).length))continue;
    return build(r).item+' has '+p.map(cap1).join(' and ')+', but they are pairing with other elements first. Move their mods next to each other.'}
  return 'Add '+aMod(p[0])+' and '+aMod(p[1])+' to the same weapon, next to each other.';
}
// what gives a weapon this element: its mods, its valence bonus, or the weapon itself
function elementFrom(b,c,e){
  const list=c.sources.filter(x=>x.k===cap1(e)&&x.v>0).map(x=>x.from);
  if(b.valence?.type===e&&adversary(b.item))list.push('Valence bonus');
  const own=attacks(D[b.cat].find(x=>x.name===b.item))[b.attack||0]?.damage||{};
  if(own[e]>0||(e==='heat'&&own.fire>0))list.push('built in');
  return list;
}

// The card behind both the pop-up and the inspector: one page per weapon that applies the status, then the details.
function statusCard(k,roles){
  const S=STATUS[k], name=cap1(k), on=roles.map(r=>statusOn(r,k)).filter(Boolean);
  const row=(label,v,cls,title)=>{const tr=el('tr'),td=el('td',v,cls);if(title)td.title=title;tr.append(el('td',label),td);return tr};
  const stacks=(max,extra)=>{const d=el('div',null,'stk');d.append(el('span','Max stacks'),el('b',max?String(max):'Unlimited',extra?'buff':''));
    if(max>1){const p=el('span',null,'stkpips');for(let i=0;i<max;i++)p.append(el('i'));d.append(p)}return d};
  const head=()=>{const h=el('div',null,'sthead'), t=el('div');h.append(glyph(k),t);t.append(el('b',name+' status'));if(PAIR[k])t.append(el('small',madeFrom(k)));return h};
  const weaponPage=w=>{
    const {c}=w, t=el('table'), base=el('table'), out=[head(),stacks(w.max,w.max!==S.max),el('p',S.does)];
    out.push(el('h4',w.b.item+' · '+ROLES[w.r][0]));
    if(S.dot)base.append(row('Base, '+S.dot*100+'% of '+neat(w.base)+' damage',neat(w.raw)+' a second'));
    if(S.blast)base.append(row('Base, 30% of '+neat(w.base)+' damage',neat(w.raw)+' a stack'));
    base.append(row(S.blast?'Fuse':'Duration',secs(w.dur),w.dur>S.dur?'buff':w.dur<S.dur?'nerf':'','Base '+secs(S.dur)));
    const per=c.sc*w.share;
    if(w.share)base.append(row(per<=1&&c.sc<=1?'Chance per hit':'Average per hit',c.sc<=1?(per*100).toFixed(1)+'%':per.toFixed(2),'','Status chance '+(c.sc*100).toFixed(1)+'%, and '+name+' is '+(w.share*100).toFixed(0)+'% of the damage'));
    for(const f of w.more)base.append(row(f.from,f.text));
    out.push(base,el('h5','Mod & shard boosts'));
    if(w.boosts.length){const list=el('div',null,'boosts');for(const x of w.boosts){const d=el('div',null,'abrow2');d.append(el('span',x.from+(x.n>1?' x'+x.n:'')+(x.pet?' ('+x.pet+')':'')),el('b',boostText(x),x.v>0?'buff':'nerf'));list.append(d)}out.push(list)}
    else out.push(el('p','None active','dim'));
    if(S.dot){
      t.append(row('Total per stack',neat(w.tick)+' a second','big'),row('Over '+secs(w.dur),neat(w.tick*w.ticks)));
      if(k==='gas')t.append(row('At '+w.max+' stacks',neat(w.tick*w.max)+' a second, '+S.at(w.max)));
      if(c.cm>1)t.append(row('From a critical hit',neat(w.tick*c.cm)+' a second'));
    }else if(S.blast){
      t.append(row('Total per stack',neat(w.tick),'big'),row('Target, all '+w.max+' stacks',neat(w.tick*w.max)),row('Enemies within 5m, '+w.max+' stacks',neat(w.tick*10*w.max)));
      if(c.cm>1)t.append(row('From a critical hit',neat(w.tick*c.cm)+' a stack'));
    }else t.append(row('1 stack',S.at(1)),...(w.max>1?[row('Total at '+w.max+' stacks',S.at(w.max),'big')]:[]));
    if(w.tick)for(const f of ['Grineer','Corpus','Infested','Orokin','Murmur','Sentient']){const v=c.t['Damage to '+f];if(v)t.append(row('Against '+f,neat(w.tick*((c.again+v/100)/c.again)**2)+(S.dot?' a second':' a stack'),'','Faction bonuses count twice on status damage'))}
    out.push(t);
    if(k==='puncture'&&w.max>5)out.push(el('p','The wiki does not say what the extra stack gives, so 5 stacks are shown.','dim'));
    return out;
  };
  const infoPage=()=>{
    const out=[head()], related=statusRelated(k,roles);
    if(!on.length){
      const t=el('table');out.push(stacks(S.max),el('p',S.does));
      if(S.dot)t.append(row('Base damage',S.dot*100+'% of weapon damage a second'));
      if(S.blast)t.append(row('Base damage','30% of weapon damage a stack'));
      t.append(row(S.blast?'Fuse':'Duration',secs(S.dur)));
      if(S.at&&!S.dot){t.append(row('1 stack',S.at(1)));if(S.max>1)t.append(row(S.max+' stacks',S.at(S.max)))}
      out.push(t);
      if(roles.length)out.push(el('p',(roles.length>1?(roles.some(ownRole)?'Nothing you have equipped applies':'None of your equipped weapons apply'):build(roles[0]).item+' does not apply')+' this right now.','bad'),el('p',statusHow(k,roles)));
    }else{
      const not=roles.filter(r=>!on.some(w=>w.r===r));
      if(not.length)out.push(el('p','Not applied by '+not.map(r=>build(r).item).join(', ').replace(/, ([^,]*)$/,' or $1')+'.','dim'));
    }
    for(const n of S.notes||[])out.push(el('p',n));
    if(related.length){out.push(el('h5','Also equipped, not in the totals'));for(const [from,text] of related){const p=el('p');p.append(el('b',from+': ','inl'),text);out.push(p)}}
    if(on.length)out.push(el('p','Totals are for a normal hit before enemy armor and resistances. Squad auras and ability buffs are not counted.'+($('cond').checked?'':' Conditional mod bonuses are off; turn them on from the Upgrade screen.'),'dim'));
    return out;
  };
  const pages=[...on.map(w=>[w.b.item,()=>weaponPage(w)]),[on.length?'Details':'About',infoPage]];
  return {tabs:pages.map(p=>p[0]),on,draw:i=>pages[i][1]()};
}

// ---------- the grid on the Arsenal panel ----------
function statusPop(node,k){
  node.onmouseenter=node.onfocus=()=>{clearTimeout(popTimer);popTimer=setTimeout(()=>{if(!node.isConnected||document.querySelector('dialog[open]'))return;
    const p=$('pop'), card=statusCard(k,statusRoles()), n=card.tabs.length;p.className='abpop stpop';abTab=0;
    const draw=()=>{
      const dots=el('div',null,'tabdots');card.tabs.forEach((t,j)=>dots.append(el('i',null,j===abTab?'on':'')));dots.append(el('kbd','Tab'),el('span',card.tabs[(abTab+1)%n]));
      p.replaceChildren(...card.draw(abTab),...(n>1?[dots]:[]),el('small','Click for combinations','dim'));
      const r=node.getBoundingClientRect(), side=$('preview').getBoundingClientRect(), left=side.left-p.offsetWidth-10;
      p.style.left=Math.max(8,left>=8?left:Math.min(innerWidth-p.offsetWidth-8,r.left))+'px';
      p.style.top=Math.max(8,left>=8?Math.min(innerHeight-p.offsetHeight-8-parseFloat(getComputedStyle(document.body).paddingBottom),r.top-40):r.bottom+8)+'px'};
    abOpen=n>1?{node,draw,count:n}:null;p.hidden=false;draw()},120)};
  node.onmouseleave=node.onblur=hidePop;
}
function statusSection(){
  const box=el('section',null,'status'), roles=statusRoles(), gear=roles.map(r=>[build(r),results(build(r))?.calc]).filter(([,c])=>c),
    live=new Set(Object.keys(STATUS).filter(k=>gear.some(([b,c])=>c.dmg[k]>0||followUps(b,k,c).length)));
  const top=el('h3','Status effects');if(roles.length)top.append(el('small','underlined: '+whose(roles)+' it','dim'));box.append(top);
  for(const [title,list] of [['Basic',ST_BASIC],['Combined',ST_COMBINED]]){
    const g=el('div',null,'stgrid');
    for(const k of list){const b=btn('',()=>openSynth(k),'stbtn'+(live.has(k)?' live':''));b.style.setProperty('--k',TYPE[k][0]);
      const i=glyph(k);i.removeAttribute('title');b.append(i,el('span',cap1(k)));b.setAttribute('aria-label',cap1(k)+' status'+(live.has(k)?', applied by your gear':''));statusPop(b,k);g.append(b)}
    box.append(el('h4',title),g);
  }
  return box;
}

// ---------- Status Combinations & Tau Synthesis ----------
// node: [x, y, label side]; positions are in the drawing's own units
// Impact, Puncture and Slash sit on a circle around Tau, a third of a turn apart
const TAU_MAP={w:820,h:800,ring:[410,450,190],nodes:{tau:[410,450,'s'],impact:[410,260,'e raised'],puncture:[245,545,'s'],slash:[575,545,'s'],bind:[410,75,'e'],marrow:[90,635,'s'],rend:[730,635,'s']}};
// each combination sits halfway between its two elements. Gas and Magnetic share the middle, and are never shown together
const ELEM_MAP={w:1000,h:870,web:true,nodes:{heat:[120,130,'n'],cold:[880,130,'n'],electricity:[120,735,'s'],toxin:[880,735,'s'],
  blast:[500,130,'n'],radiation:[120,432,'e'],viral:[880,432,'w'],corrosive:[500,735,'s'],gas:[500,432,'n'],magnetic:[500,432,'n']}};
const SHORT={impact:'Stagger, earlier Mercy',puncture:'Weaker enemies',slash:'Bleed, ignores armor',tau:'More status chance',
  bind:'Pulls enemies in on kill',marrow:'Redirects damage',rend:'Orbs on kill'};
let synth=null; // {sel, hov, base, roles, page}
// Clicking the picked element again starts over; clicking the picked combination again goes back to its element.
function pickNode(k){
  if(k===synth.sel)k=PAIR[k]&&synth.base?synth.base:ELEM_MAP.nodes[k]?null:k;
  synth.base=!k||PAIR[k]?PAIR[k]?.includes(synth.base)?synth.base:null:k;
  synth.sel=k;synth.hov=null;synth.page=0;paintSynth();
}
const partners=k=>PAIR[k]?[k,...PAIR[k]]:[k,...Object.keys(PAIR).filter(c=>PAIR[c].includes(k)).flatMap(c=>[c,...PAIR[c]])];
function synthMap(map){
  const d=el('div',null,'smap'+(map.ring?' taumap':'')+(map.web?' web':'')), N=map.nodes, NS='http://www.w3.org/2000/svg';
  d.style.aspectRatio=map.w+'/'+map.h;
  const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 '+map.w+' '+map.h);svg.setAttribute('aria-hidden','true');
  const add=(tag,at)=>{const n=document.createElementNS(NS,tag);for(const a in at)n.setAttribute(a,at[a]);svg.append(n);return n};
  if(map.ring)add('circle',{cx:map.ring[0],cy:map.ring[1],r:map.ring[2],class:'tauring'});
  for(const c in PAIR){if(!N[c])continue;
    for(const e of PAIR[c]){
      // Tau reaches its result through the physical type it joins
      const from=N[e], to=e==='tau'?N[PAIR[c][0]]:N[c], big=52, gap=e==='tau'?56:58;
      const [dx,dy]=[to[0]-from[0],to[1]-from[1]], len=Math.hypot(dx,dy), [ux,uy]=[dx/len,dy/len];
      const a=[from[0]+ux*big,from[1]+uy*big], b=[to[0]-ux*gap,to[1]-uy*gap];
      const g=add('g',{class:'edge','data-a':e,'data-c':c});g.style.setProperty('--k',TYPE[e][0]);
      for(const cls of ['wire','flow']){const l=add('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],class:cls});if(cls==='wire')l.setAttribute('pathLength',1);g.append(l)}
      const h=add('path',{d:'M-14 -9 4 0-14 9z',transform:'translate('+b+') rotate('+Math.atan2(dy,dx)*180/Math.PI+')',class:'tip'});g.append(h);
    }}
  d.append(svg);
  if(map.web)d.onclick=()=>{if(ELEM_MAP.nodes[synth.sel])pickNode(null)}; // empty space starts over
  for(const k in N){const [x,y,side]=N[k], b=btn('',()=>pickNode(k),'snode'+(PAIR[k]?' combo':''));
    b.dataset.k=k;b.style.cssText='left:'+x/map.w*100+'%;top:'+y/map.h*100+'%';b.style.setProperty('--k',TYPE[k][0]);
    const i=glyph(k), l=el('span',null,'slabel '+side);i.removeAttribute('title');
    l.append(el('b',cap1(k)));if(PAIR[k])l.append(el('small',madeFrom(k),'mix'));if(SHORT[k]&&N.tau)l.append(el('small',SHORT[k]));
    b.append(i,l);b.setAttribute('aria-label',cap1(k)+(PAIR[k]?', '+madeFrom(k):''));
    b.onmouseenter=b.onfocus=()=>{if(synth.hov===k)return;synth.hov=k;synth.page=0;paintInspector()};
    b.onmouseleave=b.onblur=()=>{if(!synth||!synth.hov)return;synth.hov=null;synth.page=0;paintInspector()};
    d.append(b)}
  return d;
}
function paintInspector(){
  const k=synth.hov||synth.sel, box=$('synthinfo');
  if(!k){box.replaceChildren(el('h3','Nothing selected'),el('p','Click an element to see what it makes, or hover any status to read about it.','dim'));return}
  const card=statusCard(k,synth.roles), page=Math.min(synth.page,card.tabs.length-1);
  const out=[el('h3',synth.hov&&synth.hov!==synth.sel?'Looking at':'Selected')], tabs=el('div',null,'fistabs');
  if(card.tabs.length>1){card.tabs.forEach((t,i)=>tabs.append(btn(t,()=>{synth.page=i;paintInspector()},i===page?'on':'')));out.push(tabs)}
  const [head,...rest]=card.draw(page);out.push(head);
  if(PAIR[k]){ // the recipe, ticked off against the weapon on this page
    const w=card.on[page], rec=el('div',null,'recipe');
    const from=(r,e)=>{const b=build(r), c=results(b)?.calc;return !c?[]:e==='tau'?c.sources.filter(x=>x.k==='Tau Damage').map(x=>x.from):elementFrom(b,c,e).filter(x=>PAIR[k][1]!=='tau'||x!=='built in')};
    const parts=r=>PAIR[k].filter(e=>from(r,e).length).length; // with none active, use the weapon that is closest
    const r=w?w.r:[...synth.roles].sort((x,y)=>parts(y)-parts(x))[0];
    PAIR[k].forEach((e,i)=>{if(i)rec.append(el('span','+','plus'));
      const got=r?from(r,e):[], s=el('div',null,got.length?'have':'');s.append(glyph(e),el('b',cap1(e)),el('small',got.length?got.join(', '):r?'missing':''));rec.append(s)});
    out.push(rec);if(r)out.push(el('small','Checked against '+build(r).item,'dim'));
  }
  out.push(...rest);
  const st=el('p',null,'active '+(card.on.length?'good':'dim'));st.textContent=card.on.length?'Active on '+card.on.map(w=>w.b.item).join(', '):'Not active on anything equipped';out.push(st);
  box.replaceChildren(...out);
}
function paintSynth(){
  const k=synth.sel, on=new Set(k?partners(k):[]), body=$('synthbody');
  for(const n of body.querySelectorAll('.snode')){const x=n.dataset.k, known=k!=='void';
    n.classList.toggle('sel',x===k);n.classList.toggle('gone',!!PAIR[x]&&!!ELEM_MAP.nodes[x]&&!on.has(x));n.classList.toggle('lit',known&&on.has(x));n.setAttribute('aria-pressed',x===k)}
  for(const e of body.querySelectorAll('.edge')){const {a,c}=e.dataset;e.classList.toggle('lit',PAIR[k]?c===k:a===k||PAIR[c].includes(k))}
  for(const m of body.querySelectorAll('.smap'))m.classList.toggle('quiet',!m.querySelector('.snode.sel'));
  if(!k){$('synthline').replaceChildren('Click an element to see what it makes');paintInspector();return}
  const made=ST_COMBINED.filter(c=>PAIR[c].includes(k)), other=c=>PAIR[c].find(x=>x!==k), line=$('synthline');
  line.replaceChildren();
  const say_=(...parts)=>line.append(...parts.map(p=>typeof p==='string'?p:(()=>{const b=el('b',cap1(p.k));b.style.color=TYPE[p.k][0];return b})()));
  if(PAIR[k])say_({k:PAIR[k][0]},' + ',{k:PAIR[k][1]},' makes ',{k});
  else if(made.length)made.forEach((c,i)=>say_(...(i?['   ·   ']:[]),{k},' + ',{k:other(c)},' = ',{k:c}));
  else say_({k},' does not combine with anything');
  paintInspector();
}
function openSynth(k){
  hidePop();synth={sel:k,hov:null,base:PAIR[k]?null:k,roles:statusRoles(),page:0};
  const col=(title,note,map)=>{const s=el('section');s.append(el('h3',title),el('p',note,'dim'),synthMap(map));return s};
  $('synthsub').textContent='Active loadout: '+(build('frame')?.item||L.name);
  $('synthbody').replaceChildren(
    col('Tau & physical combinations','A physical mod plus a Sensate (Tau) mod',TAU_MAP),
    col('Elemental synthesis','Click an element to bring out what it makes. Click a combination to see only its path.',ELEM_MAP));
  paintSynth();if(!$('synth').open)$('synth').showModal();
  $('synthbody').querySelector('.snode.sel')?.focus({preventScroll:true});synth.hov=null;paintInspector();
}
$('synthx').onclick=()=>$('synth').close();
$('synth').onclick=e=>{if(e.target===$('synth'))$('synth').close()};
$('synth').onclose=()=>{synth=null;$('synthbody').replaceChildren();$('synthinfo').replaceChildren()};
// Tab turns the inspector's pages while the mouse is on a node, as it does in the pop-ups
$('synth').addEventListener('keydown',e=>{
  if(e.key!=='Tab'||!synth?.hov||!$('synthbody').querySelector('.snode:hover'))return;
  const n=$('synthinfo').querySelectorAll('.fistabs button').length;if(n<2)return;
  e.preventDefault();synth.page=(synth.page+(e.shiftKey?n-1:1))%n;paintInspector();
});
