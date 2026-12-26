// Incarnon evolutions: which perks a weapon has, which ones are picked, and what they do to the numbers.
// incarnon.json holds each perk as the wiki words it, with the effects the calculator understands:
//   ["m",stat,%]    adds with mods             ["b",stat,n]  changes the base stat, so mods multiply it
//   ["f",stat,n]    added after mods           ["s",rule,n]  has a rule of its own below
//   ["i",stat,n]    listed on this screen only
// A fourth item limits it: c needs "Conditional bonuses at max", x stacks, st per status on the target, few under so many statuses,
// w only in the base or the Incarnon form, fm multiplied in Incarnon Form, pp per projectile, at only for attacks named so.
let EVOS={};
const ROMAN=['I','II','III','IV','V'];
const isForm=n=>/^Incarnon Form|^Auto Radial Attack$/.test(n);
const evoData=b=>b&&Object.hasOwn(EVOS,b.item)?EVOS[b.item]:null;
const evoOn=b=>{const w=evoData(b);return !!w&&(!!w.nat||b.evo?.on===true)};
const evoPick=(b,tier)=>evoOn(b)?evoData(b).t[tier].find(p=>p[0]===b.evo?.[tier+1])||null:null; // kept by name, so new data cannot shift a pick
const evoPicks=b=>evoData(b)?evoData(b).t.map((_,i)=>i?evoPick(b,i):null).filter(Boolean):[];
// a Genesis adapter changes how the weapon looks; the normal picture stays as the fallback, and where the wiki has no Incarnon one
function evoLook(b){
  const it=D[b.cat].find(x=>x.name===b.item), file=evoOn(b)&&evoData(b).art;
  return file?{...it,art:'https://wiki.warframe.com/images/'+file}:it;
}
const attackOf=(b,it)=>attacks(it)[b.attack||0]||attacks(it)[0];

// the data lists an Incarnon Form attack for guns but not for melee, and leaves out its multishot and rounds
function evoPrep(){
  for(const c of ['Primary','Secondary','Melee'])for(const it of D[c]){
    const w=Object.hasOwn(EVOS,it.name)&&EVOS[it.name];if(!w||!it.attacks?.length)continue;
    if(c==='Melee'&&!it.attacks.some(a=>isForm(a.name)))it.attacks.push({...it.attacks[0],name:'Incarnon Form'});
    for(const a of it.attacks)if(isForm(a.name)){a.form=true;[a.ms,a.charge]=w.a?.[a.name]||[]}
  }
}

// every effect that applies to the attack being looked at; the rest is passed to `skip` with the reason
function evoEffects(b,skip=()=>{}){
  const w=evoData(b), it=w&&D[b.cat]?.find(x=>x.name===b.item);if(!it)return [];
  const a=attackOf(b,it), form=!!a.form, cond=$('cond').checked, st=+$('statuses').value||0, out=[];
  for(const [name,lines] of [...(form?w.t[0]:[]),...evoPicks(b)])for(const [text,fx,why] of lines){
    if(!fx){if(name!=='Incarnon Form'&&!text.endsWith(':'))skip(name+': '+text+(why?' ('+why+')':''));continue}
    let off='';
    for(const [kind,key,v,o={}] of fx){
      if(kind==='i')continue;
      if((o.w&&(o.w==='form')!==form)||(o.at&&!a.name.includes(o.at)))continue;
      if(o.c&&!cond){off='turn on Conditional bonuses to count it';continue}
      if(o.few&&st>=o.few){off='the target has '+o.few+' or more statuses';continue}
      out.push({from:name,kind,key,o,v:v*(o.x||1)*(o.st?st:1)*(form&&o.fm||1)});
    }
    if(off)skip(name+': '+text+' ('+off+')');
  }
  return out;
}
const evoCountsStatuses=b=>evoPicks(b).some(p=>p[1].some(l=>(l[1]||[]).some(f=>f[3]?.st||f[3]?.few)));

function evoMods(b,t,skipped,sources,elements){
  for(const {from,kind,key,v} of evoEffects(b,x=>skipped.push(x)))if(kind==='m'&&v){
    t[key]=(t[key]||0)+v;sources.push({from,k:key,v});
    if(['Heat','Cold','Electricity','Toxin'].includes(key))elements.push([key.toLowerCase(),v]);
  }
}
function evoBase(b){
  const e={dmg:0,cc:0,cm:0,sc:0,scEach:0,ms:0,mag:0,flat:{cc:0,cm:0,sc:0,scEach:0},half:0,times:1,speed:1,extra:0,extraFlat:0,attrition:0,convert:false};
  const form=evoData(b)&&!!attackOf(b,D[b.cat].find(x=>x.name===b.item)).form;
  for(const {kind,key,v,o} of evoEffects(b)){
    const k=key==='sc'&&o.pp?'scEach':key;
    if(kind==='b')e[k]+=v;
    else if(kind==='f')e.flat[k]+=v;
    else if(kind==='s'){
      if(key==='half'||(key==='halfKunai'&&!form))e.half+=v/100;  // adds with damage mods, and ignores the perk's own base damage
      else if(key==='halfKunai')e.times*=1+v/100;                  // multiplies in Incarnon Form
      else if(key==='slow')e.speed*=1-v/100;
      else if(key==='attrition')e.attrition+=.5*v/100;             // half of the hits that do not crit
      else if(key==='ammoshot')e.extra+=v/100;
      else if(key==='ammoflat')e.extraFlat+=v;
      else if(key==='convert')e.convert=true;
      else e[key]={v,...o};                                        // lowcrit, scFromCc, ccFromSc, bodyshot: see evoCrit
    }
  }
  return e;
}
// more base damage is shared out in the weapon's own mix of damage types
function evoDamage(e,raw){
  if(e.convert){const i=raw.find(x=>x[0]==='impact');if(i){raw=raw.filter(x=>x!==i);const p=raw.find(x=>x[0]==='puncture');raw=p?raw.map(x=>x===p?[x[0],+x[1]+ +i[1]]:x):[...raw,['puncture',i[1]]]}}
  const sum=raw.reduce((s,[,v])=>s+ +v,0);
  return e.dmg&&sum?raw.map(([k,v])=>[k,+v*(1+e.dmg/sum)]):raw;
}
function evoCrit(e,a,pellets,p){
  // status chance is split over the weapon's own projectiles, unless the perk says "per projectile"
  const each=x=>x.sc/pellets+x.scEach, cond=$('cond').checked, pc=1+p('Critical Chance'), ps=1+p('Status Chance');
  let cc0=(a.crit_chance||0)+e.cc, sc0=(a.status_chance||0)+each(e);
  if(e.ccFromSc)cc0+=Math.min(e.ccFromSc.cap,e.ccFromSc.v/100*(sc0*ps+each(e.flat)));
  let cc=Math.max(0,cc0*(pc+(e.bodyshot&&cond?e.bodyshot.v/100:0))+e.flat.cc)/100;
  if(e.bodyshot&&!cond)cc=0; // body shots cannot crit; "Conditional bonuses" counts weak point hits instead
  if(e.scFromCc)sc0+=Math.min(e.scFromCc.cap,e.scFromCc.v*cc);
  const cm=((a.crit_mult||1)+e.cm+(e.lowcrit&&cc*100<e.lowcrit.lim?e.lowcrit.v:0))*(1+p('Critical Damage'))+e.flat.cm;
  return {cc,cm,sc:Math.max(0,sc0*ps+each(e.flat))/100,cc0:cc0/100,cm0:(a.crit_mult||1)+e.cm,sc0:sc0/100};
}

// ---------- picking ----------
// evolutions belong to the weapon, so every config of it gets the change
function setEvo(role,change){
  for(const c of L.items[role].configs)c.evo={...(c.evo&&typeof c.evo==='object'?c.evo:{}),...change};
}
const EVOICON=[ // first match on the perk's text wins; drawn for this app
  ['form','','M12 2l3.2 6.8L22 12l-6.8 3.2L12 22l-3.2-6.8L2 12l6.8-3.2zM12 9v6M9 12h6'],
  ['critstatus',/Critical (Chance|Damage).*Status Chance|Status Chance.*Critical Chance/i,'M12 2.5 21.5 12 12 21.5 2.5 12zM12 6.5v5M9.5 9h5M9.5 15.5h5'],
  ['noncrit',/non-critical|Critical nor/i,'M12 3a9 9 0 1 0 .1 0M5.6 5.6l12.8 12.8M12 8v3M12 15v.1'],
  ['headshot',/Headshot|Weakpoint/i,'M12 3a7 7 0 0 0-4 12.7V19h8v-3.3A7 7 0 0 0 12 3zM9.3 10.5h.1M14.7 10.5h.1M11 22v-3M13 22v-3'],
  ['multishot',/Multishot/i,'M5 20 8 5M12 20V3M19 20 16 5M6 8l2-3 2 2M10 6l2-3 2 3M14 7l2-2 2 3'],
  ['rate',/Fire Rate|Attack Speed/i,'M4 7h9M4 12h13M4 17h9M13 4l3 3-3 3M17 9l3 3-3 3M13 14l3 3-3 3'],
  ['damage',/Base Damage|Increase Damage|% (Direct |Melee )?Damage/i,'M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M19 5l-3.5 3.5M8.5 15.5 5 19M12 10l2 2-2 2-2-2z'],
  ['crit',/Critical/i,'M12 2v20M2 12h20M12 6a6 6 0 1 0 .1 0M12 10.5a1.5 1.5 0 1 0 .1 0'],
  ['status',/Status|Bleed|Toxin|Cold/i,'M12 2.5c4 5 6 7.6 6 11a6 6 0 0 1-12 0c0-3.4 2-6 6-11zM12 11v6M9 14h6'],
  ['reload',/Reload/i,'M19.5 9A8 8 0 0 0 5 8M4.5 15A8 8 0 0 0 19 16M5 3.5V8h4.5M19 20.5V16h-4.5'],
  ['magazine',/Magazine|Ammo/i,'M7 21V8h10v13zM9.5 8V4.5l2.5-2 2.5 2V8M7 12h10M7 16h10'],
  ['combo',/Combo/i,'M4 18 9 6l3 8 3-10 5 14M3 21h18'],
  ['heavy',/Heavy|Slam|Finisher/i,'M5 4h14l-2 6H7zM12 10v11M8 21h8'],
  ['accuracy',/Accuracy|Recoil|Zoom/i,'M12 4a8 8 0 1 0 .1 0M12 8a4 4 0 1 0 .1 0M12 1.5V6M12 18v4.5M1.5 12H6M18 12h4.5'],
  ['reach',/Range|Punch Through/i,'M3 12h16M14 6l6 6-6 6M7 7v10'],
  ['speed',/Projectile|Speed|Jump|Slide|Vault/i,'M8 17 20 5M20 5h-6M20 5v6M3 12l4-4M4 20l3-3M12 21l4-4'],
  ['other',/./,'M12 3l9 9-9 9-9-9zM12 8l4 4-4 4-4-4z']];
function evoIcon(perk){
  const text=perk?perk[1].map(l=>l[0]).join(' '):'', d=(perk?.[0]==='Incarnon Form'?EVOICON[0]:EVOICON.slice(1).find(x=>x[1].test(text)))[2], s=el('span',null,'evoicon');
  s.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';return s;
}
// the ring of evolutions: a diamond on top for the form, then the picks clockwise
function evoRing(r,on,click){
  const b=build(r), w=evoData(b), n=w.t.length, ring=el('div',null,'evoring'+(evoOn(b)?'':' off'));
  const at=w.t.map((_,i)=>{const a=(i/n*2-.5)*Math.PI;return [50+38*Math.cos(a),50+38*Math.sin(a)]});
  ring.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true">'+at.slice(0,-1).map((p,i)=>{const q=at[i+1], lit=evoOn(b)&&evoPick(b,i+1);
    return '<path class="'+(lit?'lit':'')+'" d="M'+p.map(x=>x.toFixed(1)).join(' ')+'L'+q.map(x=>x.toFixed(1)).join(' ')+'"/>'}).join('')+'</svg>';
  at.forEach(([x,y],i)=>{
    const pick=i?evoPick(b,i):evoOn(b)?w.t[0][0]:null, k=btn('',()=>click(i),'evonode'+(i?'':' first')+(pick?' lit':'')+(i===on?' on':''));
    k.style.left=x+'%';k.style.top=y+'%';k.append(pick||!i?evoIcon(pick||w.t[0][0]):el('span',ROMAN[i]));
    k.title=b.item+', Evolution '+ROMAN[i]+': '+(pick?pick[0]:i?'nothing picked':'Genesis adapter not installed');k.setAttribute('aria-label',k.title);
    if(on!==undefined)k.setAttribute('aria-pressed',i===on);
    ring.append(k)});
  return ring;
}
// on the Arsenal, between the weapons and the loadout buttons
function renderEvos(){
  const box=$('evos'), roles=tab==='Warframe'?['primary','secondary','melee'].filter(r=>evoData(build(r))):[];
  box.hidden=!roles.length;box.className='n'+roles.length;
  box.replaceChildren(...roles.map(r=>{
    const b=build(r), w=evoData(b), d=el('div',null,'evocard'), text=el('div',null,'evoname'), picks=evoPicks(b);
    text.append(el('b',b.item),el('small',!evoOn(b)?'No Genesis adapter':picks.length+' of '+(w.t.length-1)+' picked','dim'));
    if(roles.length===1&&picks.length)text.append(...picks.map(p=>el('span',p[0])));
    d.append(evoRing(r,undefined,i=>openEvo(r,i||(evoOn(b)?1:0))),text);return d}));
}

// ---------- the evolution screen ----------
let evo={role:null,tier:1,try:null};
function openEvo(r,tier=evo.role===r?evo.tier:1){
  evo={role:role=r,tier:Math.min(tier,evoData(build(r)).t.length-1),try:null};B=build(r);
  record({s:'incarnon',role:r});show('incarnon');renderEvo();
}
function choose(tier,name){
  const b=build(evo.role), same=evoPick(b,tier)?.[0]===name;
  setEvo(evo.role,{on:true,[tier+1]:same?'':name});evo.try=null;renderEvo();
}
// where the orbs sit, in percent of the picture; the energy line runs through them in order
const ORBS={5:[[7,64],[25,17],[51,10],[77,17],[93,64]],4:[[8,60],[29,13],[71,13],[92,60]]};
function renderEvo(){
  const b=B=build(evo.role), w=evoData(b), it=D[b.cat].find(x=>x.name===b.item), i=evo.tier, orbs=ORBS[w.t.length], on=evoOn(b);
  $('evotitle').replaceChildren(el('span','Incarnon /','dim'),' '+b.item);
  // Genesis adapter
  const g=$('evogenesis');g.replaceChildren();
  if(!w.nat){const lab=el('label',null,'switch'), box=el('input');box.type='checkbox';box.checked=on;box.onchange=()=>{setEvo(evo.role,{on:box.checked});renderEvo();$('evogenesis').querySelector('input').focus()};lab.append(el('span','Genesis adapter installed'),box,el('i'));g.append(lab)}
  // the weapon with its orbs
  const art=el('div',null,'evoart'+(on?'':' off')), line=orbs.map((p,n)=>{if(!n)return 'M'+p;const q=orbs[n-1], m=(q[0]+p[0])/2;return 'C'+[m,q[1],m,p[1],...p]});
  art.innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="beam" d="'+line.join('')+'"/><path class="beam flow" d="'+line.join('')+'"/></svg>';
  art.append(pic(evoLook(b),'evoweapon'));
  orbs.forEach(([x,y],n)=>{const o=btn('',()=>{evo.tier=n;evo.try=null;renderEvo()},'orb'+(n===i?' on':'')+((n?evoPick(b,n):on)?' lit':''));o.style.left=x+'%';o.style.top=y+'%';
    o.append(el('i'),el('span',ROMAN[n]));o.setAttribute('aria-label','Evolution '+ROMAN[n]);o.setAttribute('aria-pressed',n===i);art.append(o)});
  // its choices
  const box=el('div',null,'evopick panel');box.append(el('h2','Evolution '+ROMAN[i]),el('p',i?'Change the upgrade:':w.nat?'Built into this weapon.':on?'Unlocked by the Genesis adapter.':'Needs this weapon\'s Incarnon Genesis adapter. Picking an upgrade installs it.','dim'));
  const row=el('div',null,'evoopts');
  for(const p of w.t[i]){
    const have=i?evoPick(b,i)===p:on, c=i?btn('',()=>{choose(i,p[0]);document.querySelector('.evoopt[data-n="'+CSS.escape(p[0])+'"]')?.focus()},'evoopt'+(have?' on':'')):el('div',null,'evoopt fixed'+(have?' on':''));
    c.dataset.n=p[0];c.append(evoIcon(p),el('b',p[0]));
    for(const l of p[1]){const q=el('p',l[0]), tag=evoTag(l,i);if(tag)q.append(el('small',tag[0],tag[1]));c.append(q)}
    if(i){c.setAttribute('aria-pressed',have);
      c.onmouseenter=c.onfocus=()=>{evo.try=p[0];evoStats()};c.onmouseleave=c.onblur=()=>{evo.try=null;evoStats()}}
    row.append(c)}
  box.append(row);
  $('evostage').replaceChildren(art,box,...evoWarn(b));
  $('evoring').replaceChildren(evoRing(evo.role,i,n=>{evo.tier=n;evo.try=null;renderEvo()}));
  evoStats();
}
// says beside each line whether the numbers include it
function evoTag([text,fx,why],tier){
  if(!fx)return text.endsWith(':')||!tier?null:['Not counted'+(why?': '+why:''),'dim'];
  if(fx.every(f=>f[0]==='i'))return ['In the stats list only, no effect on damage','dim'];
  const o=fx.map(f=>f[3]||{}), max=o[0].x?' at '+o[0].x+' stacks':'';
  if(o.some(x=>x.st))return ['Counted for each status on the target'+(o.some(x=>x.c)?', with conditional bonuses on':''),'good'];
  if(o.some(x=>x.few))return ['Counted while the target has fewer than '+o[0].few+' statuses','good'];
  if(fx[0][1]==='bodyshot')return ['Counted as body shots, or as weak point hits with conditional bonuses on','good'];
  if(fx[0][1]==='lowcrit')return ['Counted whenever your modded crit chance is that low','good'];
  if(o.some(x=>x.c))return ['Counted'+max+' with conditional bonuses on','cond'];
  return ['Counted'+(o[0].w==='form'?' in Incarnon Form':''),'good'];
}
// bonuses typed in by hand before this screen existed would count twice
function evoTwice(b){
  const from=[];
  for(const p of evoPicks(b))for(const [,fx] of p[1])for(const [kind,key,v,o={}] of fx||[]){
    const name={cc:'Critical Chance',sc:'Status Chance',cm:'Critical Damage'}[key]||(kind==='m'?key:'');if(!name)continue;
    for(const x of [v,v*(o.x||1)]){const n=kind==='m'||key!=='cm'?x:x*100;from.push([(n>0?'+':'')+ +n.toFixed(2)+'|'+name.toLowerCase(),p[0]])}
  }
  return b.custom.split('\n').flatMap(l=>{const m=l.trim().match(/^([+-]?[\d.]+)%? (.+?)\.?$/);if(!m)return [];
    const k=(+m[1]>0?'+':'')+ +(+m[1]).toFixed(2)+'|'+m[2].toLowerCase().replace('attack speed','fire rate').replace('melee damage','damage'), hit=from.find(f=>f[0]===k);
    return hit?[{line:l,perk:hit[1]}]:[]});
}
function evoWarn(b){
  if(!b.custom.trim()||!evoPicks(b).length)return [];
  const twice=evoTwice(b), d=el('div',null,'evowarn'+(twice.length?' bad':''));
  if(!twice.length)d.append(el('p','This config also has manual bonuses. If any of them stand in for these perks, remove them on the mod screen, or they count twice.'));
  for(const {line,perk} of twice){const p=el('p','Manual bonuses has "'+line.trim()+'", the same as '+perk+'. It is being counted twice. ');
    p.append(btn('Remove the manual line',()=>{const rows=b.custom.split('\n');rows.splice(rows.indexOf(line),1);b.custom=rows.join('\n');renderEvo()}));d.append(p)}
  return [d];
}
// base stats and the Incarnon Form side by side with what the picks change, then the same with your mods
const EVOROWS=['Fire rate','Attack speed','Magazine','Reload','Multishot','Critical chance','Critical multiplier','Status chance','Initial combo','Combo duration','Combo count chance','Heavy attack efficiency','Range','Wind-up'];
function evoStats(){
  const b=build(evo.role), it=D[b.cat].find(x=>x.name===b.item), w=evoData(b), all=attacks(it), forms=all.flatMap((a,i)=>a.form?[i]:[]);
  const at=(x,i,mods)=>results(mods?{...x,attack:i}:{...bare(x),attack:i}), plainEvo={...b,evo:{}};
  let from=plainEvo, to=b;
  if(evo.try){from=b;to={...b,evo:{...b.evo,on:true,[evo.tier+1]:evo.try}}}
  const P=el('div'), val=v=>typeof v==='number'?v.toLocaleString():v;
  const cell=(k,x,y)=>{const td=el('td'), c=x!==undefined&&y!==undefined&&x!==y?effect(k==='Wind-up'?'Reload':k,y,x):'';
    if(c)td.append(el('span',val(x),'was'),' \u25b8 ',el('b',val(y),c));else td.append(val(y??x??'\u2013'));return td};
  // one column per attack: `cols` holds [before, after] pairs of stat maps
  const row=(t,k,cols,label=k)=>{if(cols.every(([x,y])=>x.get(k)===undefined&&y.get(k)===undefined))return;
    const tr=el('tr');tr.append(/ per hit$/.test(k)&&TYPE[k.slice(0,-8)]?statLabel(k):el('td',label),...cols.map(([x,y])=>cell(k,x.get(k),y.get(k))));t.append(tr)};
  const table=heads=>{const t=el('table'), h=el('tr');h.append(...heads.map(x=>el('th',x)));t.append(h);P.append(t);return t};
  const own=all[b.attack||0]&&!all[b.attack||0].form?b.attack||0:0, main=[own,...forms.slice(0,1)], formName=i=>all[i].name.replace(/^Auto Radial Attack$/,'Incarnon Form blast');
  // reach and wind-up are not part of the damage numbers, so they are added up here
  const sum=(x,k,form)=>[...(form?w.t[0]:[]),...evoPicks(x)].flatMap(p=>p[1]).flatMap(l=>l[1]||[]).filter(f=>f[0]==='i'&&f[1]===k).reduce((s,f)=>s+f[2],0);
  const stats=(x,i)=>{const m=new Map(at(x,i).r);if(m.get('Multishot')==='1.00')m.delete('Multishot');
    if(b.cat==='Melee'){if(it.range)m.set('Range',(it.range+sum(x,'range',all[i].form)).toFixed(1)+'m');if(it.windUp)m.set('Wind-up',(it.windUp/(1+sum(x,'windUp',all[i].form)/100)).toFixed(2)+'s')}
    return m};
  const pairs=(list,mods)=>list.map(i=>mods?[new Map(at(from,i,1).r),new Map(at(to,i,1).r)]:[stats(from,i),stats(to,i)]);
  const damage=(t,cols)=>{for(const k of new Set(cols.flat().flatMap(m=>[...m.keys()])))if(/ per hit$/.test(k)&&TYPE[k.slice(0,-8)])row(t,k,cols);row(t,cols.flat().some(m=>m.has('Total x multishot'))?'Total x multishot':'Total per hit',cols,'Total')};
  const modded=(t,cols)=>{for(const k of ['Burst DPS','Average DPS (hits only)','Sustained DPS','Damage per full charge','Heavy attack, no crit'])row(t,k,cols,k.replace(' (hits only)','').replace('per full charge','per charge'))};
  P.append(el('p',evo.try?'If you '+(evoPick(b,evo.tier)?.[0]===evo.try?'keep ':'pick ')+evo.try+':':evoPicks(b).length?'What your picks change:':'Nothing picked yet.','evohead'));
  let t=table(['Without mods',all.length-forms.length>1&&b.cat!=='Melee'?all[own].name:'Base','Incarnon'].slice(0,main.length+1)), cols=pairs(main);
  for(const k of EVOROWS)row(t,k,cols);
  row(t,'Rounds per full charge',cols,'Rounds per charge');damage(t,cols);
  t=table(['With your mods','Base','Incarnon'].slice(0,main.length+1));modded(t,pairs(main,1));
  for(const i of forms.slice(1)){t=table([formName(i),'']);const c=pairs([i]);for(const k of ['Critical chance','Critical multiplier','Status chance'])row(t,k,c);damage(t,c);modded(t,pairs([i],1).map(p=>p.map(m=>new Map([...m].filter(([k])=>k==='Burst DPS')))))}
  const top=$('evostats').scrollTop, lab=el('label'), box=el('input'), n=el('label','Statuses on target '), num=el('input',null,'num');
  box.type='checkbox';box.checked=$('cond').checked;box.onchange=()=>{$('cond').checked=box.checked;evoStats()};lab.append(box,' Conditional bonuses at max');
  Object.assign(num,{type:'number',min:0,max:10,value:$('statuses').value});num.onchange=()=>{$('statuses').value=num.value;evoStats()};n.append(num);
  const opts=el('div',null,'evoset');opts.append(lab);if(evoCountsStatuses(b)||evoCountsStatuses(to))opts.append(n);
  $('evostats').replaceChildren(opts,P);$('evostats').scrollTop=top;
}
// a way in from the mod screen, where the picks are counted
function renderEvoChip(){
  const box=$('evochip'), w=evoData(B);box.hidden=!w;if(!w)return;
  const c=btn('Incarnon: '+(evoOn(B)?evoPicks(B).length+' of '+(w.t.length-1)+' evolutions':'no Genesis adapter'),()=>openEvo(role),'chip');box.replaceChildren(c);
}
$('evoback').onclick=()=>history.back();
$('evomods').onclick=()=>openUpgrade(evo.role);
