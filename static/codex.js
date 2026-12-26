// ---------- codex ----------
let CX={view:'home'}, cxIndex=[], cxTurn=0;
const cxClean=c=>c&&{view:c.view,cat:c.cat,title:c.title,file:c.file,name:c.name,q:c.q,g:c.g,v:c.v,sort:c.sort,n:c.n,y:c.y};
const getJSON=async u=>{const r=await fetch(u),j=await r.json();if(!r.ok)throw Error(j.error);return j};
const wiki=x=>/^https:\/\/wiki\.warframe\.com\//.test(x.wikiaUrl||'')?x.wikiaUrl:'https://wiki.warframe.com/w/'+encodeURIComponent(x.name.replace(/ /g,'_'));
const link=(text,url)=>{const a=el('a',text);if(/^https:\/\//.test(url||'')){a.href=url;a.target='_blank';a.rel='noreferrer noopener'}return a};
const num=v=>typeof v==='number'?+v.toFixed(3):v;
let cxNew=0;
async function badge(){try{cxIndex=await getJSON('/api/codex')}catch{return}
  cxNew=cxIndex.reduce((s,c)=>s+c.changed,0);paintNav()}
async function openCodex(state){
  const turn=++cxTurn;CX={...(state||{view:'home'})};record({s:'codex',cx:cxClean(CX)});show('codex');const body=$('cxbody');
  $('cxsearch').hidden=$('cxsort').hidden=CX.view!=='list';$('cxgroups').hidden=true;
  try{
    if(CX.view==='home'){await badge();if(turn!==cxTurn)return;$('cxtitle').textContent='Codex';
      const g=el('div',null,'tiles cxhome');for(const c of cxIndex){const b=btn('',()=>openCodex({view:'list',cat:c.id,title:c.title}),'big-tile cxtile');
        b.append(codexArt(c.id),el('b',c.title),el('small',c.count+' entries'));if(c.changed)b.append(el('small','\u25cf '+c.changed+' with new information','newtag'));g.append(b)}
      body.replaceChildren(g,btn('Mark everything as seen',async()=>{await post('/api/seen',{all:true});openCodex(CX)}));}
    else if(CX.view==='list'){$('cxtitle').textContent=CX.title;const items=await getJSON('/api/codex?cat='+CX.cat);if(turn!==cxTurn)return;
      CX.items=items;if(CX.cat==='relics'){const at=g=>CXGROUPS.relics.indexOf(g);items.sort((a,b)=>at(a.group)-at(b.group)||a.name.localeCompare(b.name,'en',{numeric:true}))}$('cxopen').hidden=$('cxopen').disabled=CX.cat!=='relics';$('cxsearch').value=CX.q||'';$('cxsort').value=CX.sort||'name';drawGroups();drawList(CX.n);scrollTo(0,CX.y||0)}
    else{const page=await getJSON('/api/entry?file='+encodeURIComponent(CX.file)+'&name='+encodeURIComponent(CX.name));if(turn===cxTurn)drawPage(page)}
  }catch(e){body.replaceChildren(el('p','Could not open this page: '+e.message+'. Open Settings and click "Update game data".','bad'))}
}
// Buttons across the top that narrow a list. The order here is the game's or the most used first, not the alphabet's.
const CXGROUPS={warframes:['Base','Prime','Umbra','Necramech'],weapons:['Primary','Secondary','Melee','Companion','Archwing','Zaw parts'],
  mods:['Warframe','Warframe augments','Aura','Primary','Secondary','Melee','Stance','Rivens','Companion','Archwing','Necramech','Railjack','Parazon','K-Drive','Tektolyst','Other'],
  objects:['Resources','Gems','Plants','Gear','Fishing','Conservation','Companion','Focus','Forma & adapters','Ayatan','Medallions','Kitgun parts','Amp parts','K-Drive parts','Archwings','Ship','Scenes','Nightwave','Other'],
  relics:['Lith','Meso','Neo','Axi','Requiem','Vanguard','Other'],arcanes:['Warframe','Primary','Secondary','Melee','Operator','Amp','Kitgun','Zaw','Other'],
  factions:['Grineer','Corpus','Corrupted','Infested','Sentient','Narmer','Murmur','Stalker','Techrot','Scaldra','Anarchs','Sump Dazannah','Fornax Drowners','Duviri','Wildlife','Other']};
const FACTIONART={Grineer:'IconGrineerOn(xWhite).png?28616',Corpus:'IconCorpusOn(xWhite).png?9a680',Corrupted:'IconOrokinOn(xWhite).png?07e7d',Infested:'Infestation(xWhite).svg?f34ff',
  Sentient:'SentientFactionIcon(xWhite).png?19c23',Narmer:'IconNarmer(xWhite).png?1337d','Murmur':'MurmurIcon(xWhite).png?e4daf',Stalker:'StalkerSigil(SxWhite).png?d3bc8',Techrot:'TechrotIcon(xWhite).png?5b58e',
  Scaldra:'ScaldraIcon(xWhite).png?55f29',Anarchs:'IconAnarchs(xWhite).png?f3538','Sump Dazannah':'SumpDazannahIcon(xWhite).png?4723f','Fornax Drowners':'IconFornaxDrowners(xWhite).png?f59b7',Duviri:'DuviriIcon.png?f714f',Wildlife:'IconWild(xWhite).png?e17ff'};
const factionPic=(f,cls='fac')=>{const [name,v]=FACTIONART[f].split('?'), file=encodeURI(name);
  return pic({imageName:null,wikiaThumbnail:'https://wiki.warframe.com/images/'+(/svg$|^IconFornax/.test(name)?'':'thumb/'+file+'/64px-')+file+'?'+v},cls)};
// an enemy the wiki has no picture of shows its faction's emblem
const cxPic=(x,cls)=>x.file==='Enemy'&&!x.wikiaThumbnail&&FACTIONART[x.group]?factionPic(x.group,cls+' emblem'):pic(x,cls);
const CXVERSIONS=['Base','Prime','Umbra','Prisma','Vandal','Wraith','Syndicate','Kuva','Tenet','Coda','Special'];
function drawGroups(){
  // one row per question: `field` is what the entries carry, `at` is where the choice is kept
  const row=(field,at,known,all,items)=>{
    const n={};for(const x of items)if(x[field])n[x[field]]=(n[x[field]]||0)+1;
    const names=[...known.filter(g=>n[g]),...Object.keys(n).filter(g=>!known.includes(g))];
    if(!n[CX[at]])CX[at]=undefined;
    if(names.length<2)return null;
    const r=el('div',null,'cxrow');
    r.append(...[undefined,...names].map(g=>{
      const b=btn('',()=>{CX[at]=g;drawGroups();[...$('cxgroups').querySelectorAll('button')].find(c=>c.dataset.at===at&&c.dataset.g===(g||''))?.focus({preventScroll:true});scrollTo(0,0);drawList();keepList()});
      if(CX.cat==='factions'&&FACTIONART[g])b.append(factionPic(g));b.append(el('span',g||all),el('small',g?n[g]:items.length));
      b.dataset.at=at;b.dataset.g=g||'';b.setAttribute('aria-pressed',CX[at]===g);return b}));
    return r};
  const first=row('group','g',CXGROUPS[CX.cat]||[],'All',CX.items);
  const second=row('version','v',CXVERSIONS,'All versions',CX.items.filter(x=>!CX.g||x.group===CX.g));
  $('cxgroups').replaceChildren(...[first,second].filter(Boolean));$('cxgroups').hidden=!first&&!second;
}
// remember where you were in a list, so Back returns to the same filter, search and scroll position
function keepList(){
  if($('codex').hidden||CX.view!=='list'||!CX.items)return;
  Object.assign(CX,{q:$('cxsearch').value,sort:$('cxsort').value,n:CX.shown,y:scrollY});history.replaceState({s:'codex',cx:cxClean(CX)},'');
}
function drawList(keep){
  const q=$('cxsearch').value.toLowerCase(), mode=$('cxsort').value;
  let list=CX.items.filter(x=>(!CX.g||x.group===CX.g)&&(!CX.v||x.version===CX.v)&&(x.name+' '+x.sub).toLowerCase().includes(q));
  if(mode==='mr')list=[...list].sort((a,b)=>(b.mr||0)-(a.mr||0));
  if(mode==='new')list=list.filter(x=>x.changed);
  if(mode==='open')list=list.filter(x=>!x.vaulted);
  if(mode==='type')list=[...list].sort((a,b)=>String(a.sub).localeCompare(b.sub));
  const g=el('div',null,'cxgrid'), more=el('div',null,'bar');let shown=0;
  const page=()=>{for(const x of list.slice(shown,shown+200)){const b=btn('',()=>{keepList();openCodex({view:'page',file:x.file,name:x.name})},'tile cxcard');
      b.append(cxPic(x,'thumb'),el('b',x.name),el('small',x.sub+(x.vaulted?' \u00b7 vaulted':''),'dim'));if(x.changed)b.append(el('span','\u25cf NEW','newtag corner'));g.append(b)}
    CX.shown=shown+=200;more.replaceChildren(...(shown<list.length?[btn('Show more ('+(list.length-shown)+')',page)]:[]))};
  do page();while(typeof keep==='number'&&shown<keep&&shown<list.length);
  $('cxbody').replaceChildren(el('p',list.length+' entries','dim'),g,more);
}
function table(head,rows){
  const t=el('table',null,'cxt'), h=el('tr');head.forEach(x=>h.append(el('th',x)));t.append(h);
  for(const r of rows){const tr=el('tr');r.forEach(c=>{const td=el('td');td.append(c instanceof Node?c:String(c??'\u2013'));tr.append(td)});t.append(tr)}
  return t;
}
const dropTable=(rows,more,first='Source')=>{const d=el('div');d.append(table([first,'Chance','Expected tries','Rarity'],rows.map(([w,c,r])=>[w,c!=null?num(c)+'%':null,c>0?'about '+Math.max(1,Math.round(100/c)):null,r])));
  if(more)d.append(el('p','+ '+more+' more sources','dim'));return d};
const craftText=r=>[r.credits!=null?r.credits.toLocaleString()+' credits':'',...r.ing.map(([n,c])=>c.toLocaleString()+' '+n)].filter(Boolean).join(', ')+(r.time?' ('+(r.time>=86400?r.time/86400+' d':num(r.time/3600)+' h')+')':'');
function drawPage(x){
  $('cxtitle').textContent=x.name;
  const key=CX.file+'|'+CX.name, ch=x.changes, body=$('cxbody');
  // highlight what is new; hovering it marks it as seen
  const flag=(node,field)=>{if(!ch||!(field==='new'?ch.new:field in ch.fields))return node;
    node.classList.add('fresh');const was=ch.fields[field];node.title='New since your last visit'+(was!=null&&typeof was!=='object'&&String(was).length<200?'. Was: '+was:'');
    node.onmouseenter=()=>{node.onmouseenter=null;setTimeout(()=>node.classList.remove('fresh'),600);post('/api/seen',{key,field}).catch(()=>{})};return node};
  const section=(title,field,...kids)=>{const s=el('section',null,'panel');s.append(el('h3',title),...kids);return field?flag(s,field):s};
  const head=el('div',null,'cxhead panel'), info=el('div');
  info.append(flag(el('h2',x.name),'new'),el('small',[x.type,x.vaulted?'vaulted':null,x.introduced?.date?'added '+x.introduced.date:null].filter(Boolean).join(' \u00b7 '),'dim'));
  if(x.description)info.append(flag(el('p',clean(x.description)),'description'));
  info.append(link('Open the wiki page',wiki(x)));head.append(cxPic({...x,file:CX.file,group:x.type},'cxart'),info);
  const tabs=el('div',null,'bar'), pane=el('div');
  const overview=()=>{const out=[];
    if(x.versions)out.push(enemyPanel(x));
    const stats=[['Health','health'],['Shields','shield'],['Armor','armor'],['Energy','power'],['Sprint speed','sprintSpeed'],['Mastery rank','masteryReq'],['Fire rate / attack speed','fireRate'],['Magazine','magazineSize'],['Reload (s)','reloadTime'],['Multishot','multishot'],['Riven disposition','disposition'],['Base drain','baseDrain']].filter(([,f])=>x[f]!=null&&!x.versions);
    if(x.criticalChance!=null)stats.push(['Critical chance','criticalChance'],['Critical multiplier','criticalMultiplier'],['Status chance','procChance']);
    if(stats.length){const t=el('table');for(const [label,f] of stats){const tr=flag(el('tr'),f);tr.append(el('td',label),el('td',String(['criticalChance','procChance'].includes(f)?num(x[f]*100)+'%':num(x[f]))));t.append(tr)}out.push(section('Base stats',null,t))}
    const dmg=Object.entries(x.damage&&typeof x.damage==='object'?x.damage:{}).filter(([k,v])=>v>0&&k!=='total');
    if(dmg.length)out.push(section('Base damage','damage',table(['Type','Amount'],dmg.map(([k,v])=>{const n=el('span');if(TYPE[k])n.append(glyph(k),' ');n.append(k);return [n,num(v)]}))));
    if(x.passiveDescription)out.push(section('Passive','passiveDescription',el('p',clean(x.passiveDescription))));
    if(x.abilities?.length){const list=el('div');for(const a of x.abilities){const row=el('div',null,'abil'),t=el('div');t.append(el('b',a.name),el('p',clean(a.description||''),'dim'));row.append(pic(a,'abimg'),t);list.append(row)}out.push(section('Abilities','abilities',list))}
    if(x.levelStats)out.push(section('By rank','levelStats',table(['Rank','Effect'],x.levelStats.map((l,i)=>[i,clean((l.stats||[]).join(' \u00b7 '))]))));
    if(x.rewards)out.push(section('Rewards','rewards',table(['Item','Rarity','Intact','Exceptional','Flawless','Radiant'],Object.entries(x.rewards).map(([n,r])=>[n,r.rarity,...['Intact','Exceptional','Flawless','Radiant'].map(k=>r.chance[k]!=null?r.chance[k]+'%':null)]))));
    if(x.resistances?.length&&CX.file!=='Enemy')out.push(section('Resistances','resistances',table(['Layer','Amount','Damage modifiers'],x.resistances.map(r=>[r.type,r.amount,(r.affectors||[]).map(a=>a.element+' '+(a.modifier>0?'+':'')+num(a.modifier*100)+'%').join(', ')]))));
    if(x.planets||x.missions)out.push(section('Where it appears',null,...[['Planets',x.planets],['Missions',x.missions]].filter(r=>r[1]).map(([k,v])=>{const p=el('p');p.append(el('b',k+': '),v.join(', '));return p})));
    if(x.versions)out.push(el('p','Stats, weaknesses and level scaling: WARFRAME Wiki, checked 2026-12-26. They do not update by themselves.','dim'));
    else if(CX.file==='Enemy')out.push(el('p','The wiki has no stats for this enemy, so these are the community database\'s base numbers. It lists no level scaling or weaknesses.','dim'));
    return out};
  const acquisition=()=>{const out=[], e=x.extra;
    if(e){const s=section('Farming guide',null,...e.notes.map(n=>el('p',n)),table(['Component','Source','Drop chance','Expected stages','To craft'],e.parts.map(p=>[p.name,p.where,p.chance,p.stages,p.craft])));
      const src=el('p',null,'dim');src.append('Hand-added from the ',link('Warframe wiki',e.url),', checked '+e.checked+'. This table does not update by itself.');s.append(src);out.push(s)}
    if(x.buildPrice||x.recipe){const s=section('Crafting','components',el('p',x.recipe?craftText(x.recipe):x.buildPrice.toLocaleString()+' credits'+(x.parts.length?', '+x.parts.map(p=>p.count+' \u00d7 '+p.name).join(', '):'')));out.push(s)}
    for(const p of x.parts){if(!p.drops.length&&!p.recipe)continue;const s=section(p.name+(p.count>1?' \u00d7 '+p.count:''),'components');
      if(p.recipe){const c=el('p');c.append(el('b','To craft: '),craftText(p.recipe));s.append(c)}
      s.append(p.drops.length?dropTable(p.drops,p.more):el('p','No drop source listed for this part.','dim'));out.push(s)}
    if(x.drops.length)out.push(CX.file==='Enemy'?section('What it drops','drops',dropTable(x.drops,x.dropsMore,'Item'),...(x.wikiDrops?[el('p','From the WARFRAME Wiki, checked 2026-12-26.','dim')]:[])):section('Drops from','drops',dropTable(x.drops,x.dropsMore)));
    if(CX.file==='Enemy'){if(!out.length)out.push(section('What it drops',null,el('p','The drop data lists nothing for this enemy. Check the wiki page above.','dim')))}
    else if(!out.length||(!e&&!x.drops.length&&x.parts.every(p=>!p.drops.length)))out.push(section('Where to get it',null,el('p','The drop data has no source for this. It may come from the market, a quest, a syndicate, a dojo, or be too new for the data. Check the wiki page above.','dim')));
    return out};
  const patches=()=>x.patches.length?[section('Patch notes that mention '+x.name,'patches',...x.patches.map(p=>{const d=el('div',null,'patch');d.append(link(p.date+'  '+p.name,p.url),...p.lines.map(l=>el('p',l,'dim')));return d}))]:[section('Patch history',null,el('p','No patch notes mention this by name.','dim'))];
  const views={Overview:['description','health','shield','armor','power','abilities','damage','levelStats','rewards',overview],Acquisition:['drops','components',acquisition],'Patch history':['patches',patches]};
  if(CX.file==='Enemy'){const past=views['Patch history'];views.Drops=views.Acquisition;delete views.Acquisition;delete views['Patch history'];if(!x.wikiOnly)views['Patch history']=past}
  const pick=name=>{CX.tab=name;const fn=views[name].at(-1);pane.replaceChildren(...fn());[...tabs.children].forEach(b=>b.classList.toggle('on',b.dataset.n===name))};
  for(const [name,v] of Object.entries(views)){const fields=v.slice(0,-1), b=btn(name+(ch&&Object.keys(ch.fields).some(f=>fields.includes(f))?' \u25cf':''),()=>pick(name));b.dataset.n=name;tabs.append(b)}
  body.replaceChildren(head,tabs,pane);pick('Overview');scrollTo(0,0);
}
$('cxback').onclick=()=>history.back();
$('cxsearch').oninput=$('cxsort').onchange=()=>drawList();
badge();
