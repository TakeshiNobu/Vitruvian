// Rivens: typed in from the card in game, saved in builds/rivens, then used like any other mod.
// Which stats a riven can have and how big they get comes from the game data, so new ones appear by themselves.
const RIVEN_TOP=8;
// what kind of riven the weapon on screen takes, as the game data names it; empty when it takes none
function rivenKind(b=B){
  const it=b&&D[b.cat]?.find(x=>x.name===b.item);
  if(!it||it.bound||it.claws||it.productCategory==='OperatorAmps')return '';
  if(b.cat==='Primary')return it.type==='Shotgun'?'LotusShotgunRandomModRare':'LotusRifleRandomModRare';
  if(b.cat==='Secondary')return 'LotusPistolRandomModRare';
  if(b.cat==='Melee')return 'PlayerMeleeWeaponRandomModRare';
  if(b.cat==='Arch-Gun')return 'LotusArchgunRandomModRare';
  if(b.cat==='SentinelWeapons')return isMelee(b)?'PlayerMeleeWeaponRandomModRare':'LotusRifleRandomModRare';
  return '';
}
// Soma and Soma Prime share rivens. Mutalist weapons are not variants: they have their own.
const rivenBase=n=>n.replace(/^MK1-|^(Prisma|Kuva|Tenet|Coda|Mara|Rakta|Sancti|Secura|Synoid|Telos|Vaykor|Dex|Carmine|Ceti) /,'').replace(/ (Prime|Wraith|Vandal)$/,'').replace(/^Dual Decurions$/,'Dual Decurion');
const rivenFits=m=>!!rivenKind()&&m.riven.cat===B.cat&&rivenBase(m.riven.weapon)===rivenBase(B.item);

// the stats this kind of riven can have: [{tag,label,unit,size,pre,suf}]. "size" is one rank's worth
function rivenStats(kind){
  const e=D.Mods.find(m=>m.uniqueName.endsWith('/'+kind))?.upgradeEntries||[];
  return e.map(u=>{const v=u.upgradeValues[0], raw=v.locTag||'', label=raw.replace(/<[^>]*>/g,'').replace(/^\|\w+\|%?s? ?/,'').trim();
    return {tag:u.tag,label,unit:/^Damage to /.test(label)?'x':(raw.match(/^\|\w+\|(%|s)/)||[,''])[1],size:Math.abs(v.value),pre:u.prefixTag||'',suf:u.suffixTag||''}})
    .filter(s=>s.label).sort((a,b)=>a.label.localeCompare(b.label));
}
const lowerIsBetter=s=>/Recoil/.test(s.label);
const rivenSign=s=>s.unit==='x'?'x':!!s.bad!==lowerIsBetter(s)?'-':'+';
// one line of the card, at a rank. The card's own rank shows exactly what was typed
function rivenLine(s,rank,was){
  const share=(rank+1)/(was+1), n=(v,d)=>String(rank===was?v:+v.toFixed(d));
  if(s.unit==='x')return 'x'+n(1+(s.v-1)*share,2).replace(/^(\d+\.\d{4})\d+$/,'$1')+' '+s.label;
  return rivenSign(s)+n(s.v*share,s.unit?1:2)+s.unit+' '+s.label;
}
// how the value usually falls: rank, how many bonuses, and whether there is a negative (WARFRAME Wiki, Riven Mods)
function rivenRange(s,stat,good,bad,rank,power){
  const share=s.bad?(good>2?.75:.495):(good>2?.75:.99)*(bad?1.25:1), mid=stat.size*10*(rank+1)*power*share, f=v=>s.unit==='x'?+(s.bad?1-v:1+v).toFixed(2):+(v*(s.unit==='%'?100:1)).toFixed(s.unit?1:2);
  return [f(mid*.9),f(mid*1.1)].sort((a,b)=>a-b);
}
const capital=s=>s?s[0].toUpperCase()+s.slice(1):s;
// the game's pattern: Visi-critatis for three bonuses, Crititis for two. Only a suggestion, the name can be typed
function rivenName(parts){
  const p=parts.filter(x=>x.pre);if(!p.length)return '';
  const last=p[p.length-1].suf;
  return p.length===1?capital(p[0].pre):p.length===2?capital(p[0].pre+last):capital(p[0].pre)+'-'+p[1].pre+last;
}
// a riven in the same shape as the game's mods, so slots, cards, search and numbers need nothing special
function asMod(r){
  return {uniqueName:'riven:'+r.id,name:r.weapon+' '+r.name,rarity:'Riven',polarity:r.polarity,baseDrain:10,compatName:r.weapon,type:'Riven Mod',category:'Mods',imageName:'OmegaModIndistinctUnveiled.jpg',riven:r,
    levelStats:Array.from({length:RIVEN_TOP+1},(_,k)=>({stats:r.stats.map(s=>rivenLine(s,k,r.rank))}))};
}
// anything read from a file is checked and copied field by field; returns null when it is not a riven
function readRiven(x){
  if(!x||typeof x!=='object'||!/^[A-Za-z0-9-]{1,40}$/.test(x.id)||typeof x.weapon!=='string'||!x.weapon||!CATS.includes(x.cat)||!Array.isArray(x.stats))return null;
  const stats=x.stats.slice(0,4).map(s=>({tag:String(s?.tag||''),label:String(s?.label||'').slice(0,80),unit:['%','s','x'].includes(s?.unit)?s.unit:'',v:Math.abs(+s?.v),...(s?.bad?{bad:true}:{})})).filter(s=>s.label&&Number.isFinite(s.v));
  if(!stats.length)return null;
  const rank=Number.isInteger(x.rank)?Math.min(RIVEN_TOP,Math.max(0,x.rank)):RIVEN_TOP;
  return {id:x.id,weapon:x.weapon.slice(0,60),cat:x.cat,name:String(x.name||'Riven').slice(0,40),polarity:['madurai','naramon','vazarin'].includes(x.polarity)?x.polarity:'madurai',rank,stats,...(x.shared===true?{shared:true}:{})};
}
const rivenId=()=>'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
async function loadRivens(){
  const list=await(await fetch('/api/rivens')).json();
  RIVENS=list.map(readRiven).filter(Boolean).map(asMod);
}
async function storeRiven(r){
  await post('/api/riven',r);
  const m=asMod(r), at=RIVENS.findIndex(x=>x.uniqueName===m.uniqueName);
  if(at<0)RIVENS.push(m);else RIVENS[at]=m;
  return m;
}
// ---- loadouts that use rivens ----
const slotIds=l=>[...Object.values(l.items||{}).flatMap(e=>e?.configs||[]),...(l.items?[]:[l])].flatMap(c=>c?.slots||[]).map(s=>s?.id);
// an exported loadout carries its rivens, so it still works on another computer
function rivensIn(l){const ids=new Set(slotIds(l));return RIVENS.filter(m=>ids.has(m.uniqueName)).map(m=>m.riven)}
async function takeRivens(list){
  let n=0;
  for(const r of (Array.isArray(list)?list:[]).slice(0,200).map(readRiven))if(r&&!find('riven:'+r.id)){await storeRiven(r);n++} // one you already have is left alone
  return n;
}

// ---- the list of saved rivens ----
function rivenScreen(){
  const mine=RIVENS.filter(rivenFits), rest=RIVENS.filter(m=>!mine.includes(m)).sort((a,b)=>a.name.localeCompare(b.name));
  if(!RIVENS.length)return rivenEditor();
  const box=el('div',null,'rivlist');
  const group=(title,list,use)=>{
    if(!list.length)return;
    box.append(el('h3',title));const g=el('div',null,'rivgrid');
    for(const m of list){const c=el('div',null,'rivcard'), row=el('div',null,'rivbtns');
      if(use)row.append(btn('Equip',()=>{if(equipRiven(m))closeAct()},'primary'));
      row.append(btn('Edit',()=>rivenEditor(m)),btn('Delete',()=>rivenDelete(m)));
      c.append(rivenCard(m,m.riven.rank),row);g.append(c)}
    box.append(g);
  };
  group('For '+B.item,mine,true);
  if(!mine.length)box.append(el('p','None saved for '+B.item+' yet.','dim'));
  group('Other weapons',rest,false);
  screen('Rivens','',box,[btn('Add a riven for '+B.item,()=>rivenEditor(),'primary'),btn('Close',closeAct)]);
}
function rivenCard(m,rank){
  const c=el('div',null,'rivface Riven'), art=pic(m,'rivart'), top=el('span',null,'drain');
  top.append(String(m.baseDrain+rank),polGlyph(m.polarity));
  c.append(art,top,el('b',m.name),...m.levelStats[rank].stats.map((t,i)=>el('span',t,m.riven.stats[i].bad?'rivbad':'')),el('small','Rank '+rank+(m.riven.shared?' \u00b7 from a shared build':''),'dim'));
  return c;
}
async function rivenDelete(m){
  const inUse=[...[...SETS].filter(([,e])=>slotIds({items:{e}}).includes(m.uniqueName)).map(([k])=>'your '+k),...saved.filter(l=>l.shared&&slotIds(l).includes(m.uniqueName)).map(l=>l.name),...(slotIds(L).includes(m.uniqueName)?['the loadout you have open']:[])];
  if(!confirm('Delete "'+m.name+'"?'+(inUse.length?'\n\nIt is used in '+[...new Set(inUse)].join(', ')+'. Those builds will lose it.':'')))return;
  try{await post('/api/rivendelete',{id:m.riven.id})}catch(e){say(e.message);return}
  RIVENS=RIVENS.filter(x=>x!==m);
  for(const e of Object.values(L.items))for(const c of e.configs)for(const s of c.slots)if(s.id===m.uniqueName)s.id=null;
  say('Deleted. A copy is in builds/history.');
  RIVENS.length?rivenScreen():closeAct();
}
// the picked slot if it can take it, else the riven already there, else the first empty one
function equipRiven(m){
  const old=B.slots.findIndex(s=>find(s.id)?.riven), picked=B.slots[sel]?.kind==='Mod'&&!B.slots[sel].id?sel:-1;
  const i=old>=0?old:picked>=0?picked:B.slots.findIndex(s=>s.kind==='Mod'&&!s.id);
  if(i<0){say('No empty mod slot. Drag the riven onto the mod it should replace.');return false}
  Object.assign(B.slots[i],{id:m.uniqueName,rank:m.levelStats.length-1});sel=i;return true;
}

// ---- typing one in ----
function rivenEditor(m){
  hidePop();
  const old=m?.riven, weapon=old?old.weapon:rivenBase(B.item), cat=old?old.cat:B.cat;
  // a riven for another weapon is edited with that weapon's own list
  const owner=old&&!rivenFits(m)?D[cat].find(x=>rivenBase(x.name)===rivenBase(weapon)):item(), kind=rivenKind({cat,item:owner?.name});
  const list=rivenStats(kind), power=owner?.omegaAttenuation||1.2, sure=cat!=='SentinelWeapons';
  for(const s of old?.stats||[])if(!list.some(x=>x.tag===s.tag))list.push({...s,size:0,pre:'',suf:''}); // keep a stat the game has since dropped
  if(!list.length){screen('Rivens','',el('p','The game data on this computer has no riven stats. Use "Update game data" in Settings, then try again.'),[btn('Close',closeAct)]);return}
  const variants=[...new Set(D[cat].filter(x=>!x.bound&&rivenBase(x.name)===rivenBase(weapon)).map(x=>x.name))];
  let pol=old?.polarity||'madurai';
  const field=(label,node,cls)=>{const l=el('label',null,'rivfield '+(cls||''));l.append(el('span',label),node);return l};
  const name=el('input'), rank=el('input',null,'num'), pols=el('div',null,'rivpols'), rows=el('div',null,'rivrows'), view=el('div',null,'rivview'), warn=el('p',null,'dim');
  name.maxLength=40;name.autocomplete='off';name.value=old?.name||'';
  Object.assign(rank,{type:'number',min:0,max:RIVEN_TOP,step:1,value:old?.rank??RIVEN_TOP});
  warn.setAttribute('role','status');
  const good=(old?.stats||[]).filter(s=>!s.bad), bad=(old?.stats||[]).find(s=>s.bad);
  const lines=[0,1,2,3].map(i=>{
    const neg=i===3, s=neg?bad:good[i], pick=el('select'), val=el('input',null,'num'), sign=el('span',null,'rivsign'), unit=el('span',null,'rivunit'), hint=el('small'), row=el('div',null,'rivrow'+(neg?' neg':''));
    const what=neg?'Negative':'Bonus '+(i+1);
    pick.setAttribute('aria-label',what);val.setAttribute('aria-label',what+' value');Object.assign(val,{type:'number',step:'any',min:0});
    if(s){val.value=s.v}
    row.append(el('span',what,'rivwhat'),pick,sign,val,unit,hint);rows.append(row);
    return {neg,pick,val,sign,unit,hint,want:s?.tag||''};
  });
  const read=()=>{
    const r=Math.min(RIVEN_TOP,Math.max(0,Math.round(+rank.value)||0)), out=[];
    for(const l of lines){const stat=list.find(x=>x.tag===l.pick.value), v=Math.abs(parseFloat(l.val.value));
      l.stat=stat;if(stat)out.push({l,stat,s:{tag:stat.tag,label:stat.label,unit:stat.unit,v,...(l.neg?{bad:true}:{})}})}
    const made=rivenName(out.filter(x=>!x.l.neg).map(x=>x.stat));
    return {r,out,made,full:out.length>0&&out.some(x=>!x.l.neg)&&out.every(x=>x.s.v>0),
      riven:{id:old?.id||rivenId(),weapon,cat,name:name.value.trim()||made||'Riven',polarity:pol,rank:r,stats:out.filter(x=>x.s.v>0).map(x=>x.s)}};
  };
  const draw=()=>{
    const chosen=lines.map(l=>l.pick.value||l.want);
    lines.forEach((l,i)=>{ // a stat appears once per riven, and one of them only ever as the negative
      const now=chosen[i], open=list.filter(x=>x.tag===now||!chosen.includes(x.tag)&&(l.neg||!/Chance to Gain Combo Count/.test(x.label)));
      l.pick.replaceChildren(new Option(l.neg||i===2?'None':'Pick a stat',''),...open.map(x=>new Option(x.label,x.tag)));l.pick.value=now;l.want='';
    });
    const x=read(), pos=x.out.filter(o=>!o.l.neg).length, neg=x.out.length>pos;let odd=0;
    for(const l of lines){const o=x.out.find(o=>o.l===l);l.val.disabled=!o;l.sign.textContent=o?rivenSign(o.s):'';l.unit.textContent=o&&o.s.unit!=='x'?o.s.unit:'';l.hint.textContent='';l.hint.className='dim';
      if(!o||!sure||!o.stat.size||pos<2)continue;
      const [lo,hi]=rivenRange(o.s,o.stat,pos,neg,x.r,power), slack=o.s.unit==='x'?.011:Math.max(.11,hi*.006), off=o.s.v>0&&(o.s.v<lo-slack||o.s.v>hi+slack);
      l.hint.textContent='usually '+lo+' to '+hi;if(off){l.hint.className='bad';odd++}}
    name.placeholder=x.made||'Name on the card';
    warn.textContent=odd?'A value in red is outside what this riven should roll. Check it, the rank and the number of stats against the card. You can still save it.':'';
    pols.replaceChildren(...['madurai','vazarin','naramon'].map(p=>{const b=btn('',()=>{pol=p;draw()},p===pol?'on':'');b.type='button';b.append(polGlyph(p),capital(p));b.setAttribute('aria-pressed',p===pol);return b}));
    const card=asMod({...x.riven,stats:x.riven.stats.length?x.riven.stats:[]});
    view.replaceChildren(rivenCard(card,x.r),el('p','At rank '+RIVEN_TOP+' it costs '+(10+RIVEN_TOP)+' capacity, or 9 in a matching slot.','dim'));
    for(const b of done)b.disabled=!x.full;
  };
  const keep=async equipIt=>{
    const x=read();if(!x.full)return;
    try{const mod=await storeRiven(x.riven);
      say(equipIt&&equipRiven(mod)?'Riven saved and equipped':equipIt?'Riven saved. No empty mod slot, so drag it in from the list.':'Riven saved');closeAct()}
    catch(e){warn.textContent='Could not save: '+e.message}
  };
  const here=!old||rivenFits(m), on=old&&B.slots.some(s=>s.id===m.uniqueName);
  const done=[btn('Save',()=>keep(false),here&&!on?'':'primary'),...(here&&!on?[btn('Save and equip',()=>keep(true),'primary')]:[])];
  const form=el('div',null,'rivform'), wrap=el('div',null,'rivedit');
  form.append(el('p','Copy the numbers from the card in game. Works on '+variants.join(', ')+'.','dim'),field('Name',name),field('Polarity',pols,'rivpol'),field('Rank on the card',rank),rows,
    el('p','Two elements on one riven combine in the order you list them here.','dim'),warn);
  wrap.append(form,view);
  for(const l of lines){l.pick.onchange=()=>{draw();if(l.pick.value)l.val.focus()};l.val.oninput=draw}
  name.oninput=rank.oninput=draw;
  screen(old?'Edit riven':'Add a riven: '+weapon,'',wrap,[...done,btn('Cancel',RIVENS.length?rivenScreen:closeAct)]);draw();
}
$('rivens').onclick=rivenScreen;
