// Menu, Live, ticker and star chart. Everything here reads public web data only.
const PAGES=[ // id, name, icon drawn in the app's line style
  ['arsenal','Arsenal','M32 6 50 20 44 50 32 58 20 50 14 20ZM32 18v30M22 28l10 8 10-8'],
  ['codex','Codex','M32 14C24 8 14 8 8 10v40c6-2 16-2 24 4 8-6 18-6 24-4V10c-6-2-16-2-24 4ZM32 14v40'],
  ['live','Live feed','M32 34a2 2 0 1 0 .1 0M21 45a16 16 0 0 1 0-22M43 23a16 16 0 0 1 0 22M13 53a27 27 0 0 1 0-38M51 15a27 27 0 0 1 0 38'],
  ['news','News','M10 12h36v36a6 6 0 0 0 6 6H16a6 6 0 0 1-6-6ZM46 24h8v24a6 6 0 0 1-6 6M18 22h20v10H18ZM18 40h20M18 47h14'],
  ['chart','Star chart','M32 24a8 8 0 1 0 .1 0M8 40c-6-12 8-24 26-26s32 8 28 18-20 18-34 18S11 47 8 40ZM52 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z'],
  ['settings','Settings','M8 18h24M44 18h12M38 12a6 6 0 1 0 .1 0M8 32h6M26 32h30M20 26a6 6 0 1 0 .1 0M8 46h28M48 46h8M42 40a6 6 0 1 0 .1 0']];
let liveVisited=false;
function openPage(id){
  if(id==='settings'){openSettings();return} // a window over the current page
  show(id);record({s:id});
  if(id==='live'){renderLive();fetchLive(!liveVisited);liveVisited=true}
  if(id==='news')openNews();
  if(id==='chart')renderChart();
}
function go(id){if(id==='arsenal'){show('arsenal');renderArsenal()}else if(id==='codex')openCodex();else openPage(id)}
// Escape opens the menu in the middle of the screen
function openMenu(){
  hidePop();hidePols();
  const cur=currentPage();
  $('menugrid').replaceChildren(...PAGES.map(([id,name,d])=>{const b=btn('',()=>{$('menu').close();go(id)},'menutile'+(id===cur?' on':''));
    const i=el('span',null,'mi');i.innerHTML='<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';
    b.append(i,el('b',name));if(id==='codex'&&cxNew)b.append(el('small',cxNew+' new','newtag'));return b}));
  $('menu').showModal();
}
addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.repeat||e.defaultPrevented)return;
  if($('polmenu')){hidePols();return}
  if(!$('notices').hidden){closeNotices();return}
  if(e.target.type==='search'&&e.target.value)return; // the first Escape clears the box
  if(document.querySelector('dialog[open]'))return; // Escape closes that window first
  e.preventDefault();openMenu();
});

// ---------- live world state ----------
let live=null, liveAt=0, liveBusy=false, fisTab='Normal', tickSig='';
const list=x=>Array.isArray(x)?x:[];
// Open-world cycles repeat on fixed lengths (seconds, in order), so a late source can be rolled forward.
const DAYNIGHT={day:6000,night:3000};
const CYCLES={cetus:DAYNIGHT,earth:DAYNIGHT,vallis:{warm:400,cold:1200},cambion:{fass:6000,vome:3000},zariman:{corpus:9000,grineer:9000},
  duviri:{sorrow:7200,fear:7200,joy:7200,anger:7200,envy:7200}};
function roll(c,phases,now=Date.now()){
  if(!c)return c;
  let state=String(c.state||'').toLowerCase(),end=Date.parse(c.expiry);
  const order=Object.keys(phases);
  if(!(state in phases)||!(end<=now))return c;
  while(end<=now){state=order[(order.indexOf(state)+1)%order.length];end+=phases[state]*1000}
  return {state,expiry:new Date(end).toISOString(),estimated:true};
}
const when=x=>x?Date.parse(x):NaN;
function left(ms){if(!(ms>0))return 'updating';const s=Math.floor(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);
  return d?d+'d '+h+'h':h?h+'h '+m+'m':m+'m '+String(s%60).padStart(2,'0')+'s'}
function timer(iso){const e=el('span',left(when(iso)-Date.now()),'timer');e.dataset.exp=when(iso)||0;return e}
const rewardText=r=>r?(r.asString||r.itemString||[...list(r.items),...list(r.countedItems).map(c=>(c.count>1?c.count+'x ':'')+(c.type||c.key))].join(', ')||(r.credits?r.credits+' credits':'')):'';
const trader=d=>d.voidTrader||list(d.voidTraders)[0];
const here=t=>t&&Date.now()>=when(t.activation)&&Date.now()<when(t.expiry);
const openFissures=d=>list(d.fissures).filter(f=>when(f.expiry)>Date.now()).sort((a,b)=>(a.tierNum||0)-(b.tierNum||0)||when(a.expiry)-when(b.expiry));
const deFeed=()=>{try{return localStorage.getItem('defeed')!=='off'}catch{return true}};
$('defeed').checked=deFeed();
$('defeed').onchange=e=>{try{localStorage.setItem('defeed',e.target.checked?'on':'off')}catch{}tickSig='';fetchLive(true)};
async function fetchLive(force){
  if(liveBusy||(!force&&Date.now()-liveAt<60000))return;
  liveBusy=true;
  try{live=await(await fetch('/api/live?de='+(deFeed()?1:0))).json()}catch(e){live={data:live?.data||null,error:e.message,fetched:live?.fetched}}
  liveAt=Date.now();liveBusy=false;renderTicker();newsArrived(live);if(!$('live').hidden)renderLive();
}
function box(title,...kids){const s=el('section',null,'panel');s.append(el('h3',title),...kids);return s}
function line(main,sub,iso){const r=el('div',null,'liverow'),t=el('div');t.append(el('b',main));if(sub)t.append(el('small',sub,'dim'));r.append(t);if(iso)r.append(timer(iso));return r}
const none=t=>el('p',t,'dim');
function renderLive(){
  const body=$('livebody'), d=live?.data;
  $('livestamp').textContent=live?.fetched?'Updated '+new Date(live.fetched*1000).toLocaleTimeString()+(live.source?' from '+live.source:'')+(live.error?' (could not refresh)':live.note?' (DE feed unavailable)':''):'';
  if(!d){body.replaceChildren(box('Live info',none(live?.error?'Could not get live info. '+live.error:'Loading...')));return}
  const open=[...body.querySelectorAll('details[open]')].map(x=>x.dataset.k);
  const cyc=(name,raw,key)=>{const c=roll(raw,CYCLES[key]);return c&&c.state?line(name,c.state[0].toUpperCase()+c.state.slice(1)+(c.estimated?' (estimated)':''),c.expiry):null};
  const worlds=[cyc('Plains of Eidolon',d.cetusCycle,'cetus'),cyc('Orb Vallis',d.vallisCycle,'vallis'),cyc('Cambion Drift',d.cambionCycle,'cambion'),cyc('Earth',d.cetusCycle,'earth'),cyc('Zariman',d.zarimanCycle,'zariman'),cyc('Duviri',d.duviriCycle,'duviri')].filter(Boolean);
  const alerts=list(d.alerts).filter(a=>when(a.expiry)>Date.now()).map(a=>line(rewardText(a.mission?.reward)||'Alert',[a.mission?.type,a.mission?.node,a.mission?.faction].filter(Boolean).join(', '),a.expiry));
  const so=d.sortie, ah=d.archonHunt;
  const sortie=so?.variants?[line(so.boss+' ('+so.faction+')','Resets in',so.expiry),...so.variants.map((v,i)=>line((i+1)+'. '+v.missionType+', '+v.node,v.modifier))]:[none('No sortie information')];
  const archon=ah?.missions?[line(ah.boss,'Resets in',ah.expiry),...ah.missions.map((m,i)=>line((i+1)+'. '+m.type+', '+m.node))]:[none('No Archon hunt information')];
  const all=openFissures(d), kinds={Normal:f=>!f.isHard&&!f.isStorm,'Steel Path':f=>f.isHard,'Void Storm':f=>f.isStorm};
  const tabs=el('div',null,'fistabs');for(const k in kinds)tabs.append(btn(k+' ('+all.filter(kinds[k]).length+')',()=>{fisTab=k;renderLive()},k===fisTab?'on':''));
  const fis=all.filter(kinds[fisTab]).map(f=>line(f.tier+', '+f.missionType,[f.node,f.enemy].filter(Boolean).join(', '),f.expiry));
  const bounties=list(d.syndicateMissions).filter(s=>list(s.jobs).length&&when(s.expiry)>Date.now()).map(s=>{
    const b=box(s.syndicate+' bounties',line('New set in','',s.expiry));
    s.jobs.forEach((j,i)=>b.append(more(s.syndicate+i,(j.type||'Bounty')+' · level '+list(j.enemyLevels).join('-')+(j.standingStages?' · '+j.standingStages.reduce((a,x)=>a+x,0)+' standing':''),list(j.rewardPool).map(x=>el('div',x)),open)));return b});
  body.replaceChildren(baroSection(trader(d)),box('Open worlds',...(worlds.length?worlds:[none('No timers')])),box('Alerts',...(alerts.length?alerts:[none('No alerts right now')])),
    box('Sortie',...sortie),box('Archon hunt',...archon),box('Invasions',...(list(d.invasions).length?d.invasions.map(i=>line(i.node,[i.attacker,i.defender].filter(x=>x?.reward).map(x=>x.faction+': '+x.reward).join('  |  '))):[none('None listed')])),
    ...(d.nightwave?.acts?[box('Nightwave',...d.nightwave.acts.map(a=>line(a.title,a.daily?'Daily':'Weekly',a.expiry)))]:[]),
    ...(list(d.dailyDeals).length?[box("Darvo's deal",...d.dailyDeals.map(x=>line(x.item,x.price+' platinum (was '+x.was+'), '+x.left+' left',x.expiry)))]:[]),
    box('Void fissures',tabs,...(fis.length?fis:[none(list(d.fissures).length&&!all.length?'The data source is running behind: every fissure it sent has already ended'+(d.timestamp?' (its data is from '+new Date(d.timestamp).toLocaleString()+')':'')+'.':'None open')])),...bounties);
}
function more(key,title,kids,open){const d=el('details');d.dataset.k=key;d.open=open.includes(key);d.append(el('summary',title),...kids);return d}

// ---------- Baro Ki'Teer ----------
const BAROGROUPS=['Mods','Arcanes','Weapons','Relics','Cosmetics','Decorations','Other'];
const BAROPIC='https://wiki.warframe.com/images/thumb/TennoCon2020BaroCropped.png/300px-TennoCon2020BaroCropped.png?9ac92';
let baroTab='All', baroSig='', baroNode=null;
const baroOpen=()=>{try{return localStorage.getItem('barostock')!=='off'}catch{return true}};
const amount=n=>(n||0).toLocaleString('en-US');
// The section is kept between refreshes, so 70 pictures are not drawn again every two minutes.
function baroSection(t){
  const in_=here(t), sig=JSON.stringify([t,in_,baroTab,baroOpen()]);
  if(baroNode&&sig===baroSig)return baroNode;
  baroSig=sig;
  const s=el('section',null,'panel baro'), head=el('div',null,'barohead'), text=el('div',null,'barotext');
  s.setAttribute('aria-label',"Baro Ki'Teer, the Void Trader");const who=el('div',null,'barowho');who.append(pic({art:BAROPIC},'baroface'),text);head.append(who);s.append(head);
  text.append(el('h2',t?.character||"Baro Ki'Teer"));
  if(!t){text.append(el('p','No trader information right now','dim'));return baroNode=s}
  // "Kronia Relay (Saturn)" is the relay and its planet
  const [,relay,planet]=/^(.*?)(?: \((.+)\))?$/.exec(t.location||''), r=REGIONS.find(x=>x[0]===planet);
  text.append(el('p',in_?'The Void Trader is here':'The Void Trader is away','dim'));
  const place=el('div',null,'baroplace');
  if(r){const disc=el('span',null,'planet '+r[6]);disc.append(el('i'));place.append(disc)}
  const where=el('div');where.append(el('small',in_?'Trading at':'Next stop'),el('b',relay||'Not announced yet'));if(planet)where.append(el('span',planet));
  place.append(where);
  const at=in_?t.expiry:t.activation, clock=el('div',null,'baroclock'), d=new Date(at||NaN);
  clock.append(el('small',in_?'Leaves in':'Arrives in'),timer(at));
  if(!isNaN(d))clock.append(el('span',d.toLocaleString([],{weekday:'long',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})));
  head.append(place,clock);
  const stock=in_?list(t.inventory):[];
  if(!in_)s.append(el('p','His stock shows here, with pictures and prices, once he arrives.','dim'));
  else if(!stock.length)s.append(el('p','His stock has not been sent yet.','dim'));
  else{
    const redraw=()=>{baroSig='';renderLive()}, group=i=>i.group||'Other', groups=BAROGROUPS.filter(g=>stock.some(i=>group(i)===g));
    if(!groups.includes(baroTab))baroTab='All';
    const bar=el('div',null,'fistabs barobar'), open=baroOpen();
    if(open)for(const g of ['All',...groups]){const n=g==='All'?stock.length:stock.filter(i=>group(i)===g).length, b=btn(g+' ('+n+')',()=>{baroTab=g;redraw()},g===baroTab?'on':'');b.setAttribute('aria-pressed',g===baroTab);bar.append(b)}
    const hide=btn(open?'Hide stock':'Show his stock ('+stock.length+')',()=>{try{localStorage.setItem('barostock',open?'off':'on')}catch{}redraw()},'barohide');
    hide.setAttribute('aria-expanded',open);bar.append(hide);s.append(bar);
    if(open){
      const g=el('div',null,'barogrid');
      const rows=stock.filter(i=>baroTab==='All'||group(i)===baroTab).sort((a,b)=>BAROGROUPS.indexOf(group(a))-BAROGROUPS.indexOf(group(b))||a.item.localeCompare(b.item));
      for(const i of rows){
        const card=i.page?btn('',()=>openCodex({view:'page',file:i.page.file,name:i.page.name}),'baroitem'):el('div',null,'baroitem');
        if(i.page)card.title='Open in the codex';
        const art=el('span',null,'baroart '+group(i));art.append(pic({imageName:i.imageName,art:i.art}));
        const cost=el('span',null,'barocost');
        if(i.ducats)cost.append(el('b',amount(i.ducats)+' ducats'));
        cost.append(el('span',amount(i.credits)+' credits'));
        const kind=!i.kind||i.kind==='Skin'||i.kind==='Misc'?group(i).replace(/^Cosmetics$/,'Cosmetic'):i.kind;
        card.append(art,el('b',i.item,'baroname'),el('small',kind+(i.limit?' · limit '+i.limit:''),'dim'),cost);g.append(card)}
      s.append(g);
    }
  }
  return baroNode=s;
}

// ---------- bottom ticker ----------
const tickerOn=()=>{try{return localStorage.getItem('ticker')!=='off'}catch{return true}};
function renderTicker(){
  const bar=$('ticker'), d=live?.data;bar.hidden=!tickerOn();document.body.classList.toggle('ticker-on',!bar.hidden);
  if(bar.hidden)return;
  const items=[];
  if(!d)items.push(['Live info',live?.error?'unavailable right now':'loading',null]);
  else{
    const t=trader(d);if(t)items.push(here(t)?['Void Trader',(t.character||'He')+' is at '+t.location+', leaves in',t.expiry]:['Void Trader',(t.location?'due at '+t.location:'due')+' in',t.activation]);
    for(const a of list(d.alerts))if(when(a.expiry)>Date.now())items.push(['Alert',[rewardText(a.mission?.reward),a.mission?.type,a.mission?.node].filter(Boolean).join(', '),a.expiry]);
    for(const f of openFissures(d))if(!f.isStorm&&!f.isHard)items.push([f.tier+' fissure',f.missionType+', '+f.node,f.expiry]);
  }
  const sig=JSON.stringify(items);if(sig===tickSig)return;tickSig=sig;
  const run=$('tickrun');
  const make=n=>{const g=el('div',null,'tickset');for(let i=0;i<n;i++)for(const [k,text,iso] of items){const s=el('span');s.append(el('b',k),' '+text+' ');if(iso)s.append(timer(iso));g.append(s)}return g};
  run.replaceChildren(make(1));
  // repeat short lists so the strip is never narrower than the window
  const n=Math.max(1,Math.ceil(bar.offsetWidth/(run.firstChild.offsetWidth||1)));
  run.replaceChildren(make(n),make(n));
  scrollTicker(true);
}
let tickAnim=null;
const tickDir=()=>{try{return localStorage.getItem('tickdir')==='ltr'?'ltr':'rtl'}catch{return 'rtl'}};
function scrollTicker(keep){
  const run=$('tickrun');if(!run.firstChild)return;
  const t=keep&&tickAnim?tickAnim.currentTime:0;tickAnim?.cancel();
  const ends=[{transform:'translateX(0)'},{transform:'translateX(-50%)'}];if(tickDir()==='ltr')ends.reverse();
  tickAnim=run.animate(ends,{duration:Math.max(20,run.firstChild.offsetWidth/70)*1000,iterations:Infinity});
  tickAnim.currentTime=t;if($('ticker').matches(':hover'))tickAnim.pause();
}
$('ticker').onmouseenter=()=>tickAnim?.pause();
$('ticker').onmouseleave=()=>tickAnim?.play();
$('tickdir').value=tickDir();
$('tickdir').onchange=e=>{try{localStorage.setItem('tickdir',e.target.value)}catch{}scrollTicker(false)};
$('tickeron').checked=tickerOn();
$('tickeron').onchange=e=>{try{localStorage.setItem('ticker',e.target.checked?'on':'off')}catch{}tickSig='';renderTicker();fetchLive()};
$('liverefresh').onclick=()=>fetchLive(true);
// keep going while the window can be seen; stop when minimised
const wanted=()=>tickerOn()||newsAlerts()||!$('live').hidden||!$('news').hidden;
const watching=()=>!document.hidden&&wanted();
setInterval(()=>{if(!watching())return;let ended=false;
  for(const e of document.querySelectorAll('.timer')){const ms=e.dataset.exp-Date.now();if(ms<=0&&e.textContent!=='updating')ended=true;e.textContent=left(ms)}
  if(ended&&!$('live').hidden)renderLive();
  if(ended||Date.now()-liveAt>120000)fetchLive()},1000);
addEventListener('visibilitychange',()=>{if(watching())fetchLive()});
addEventListener('focus',()=>{if(wanted())fetchLive()});
renderTicker();if(wanted())fetchLive(true);

// ---------- star chart (wiki "Region Resource" table, checked 2026-12-24) ----------
// name, planet x y, label x y, size, look, resources as name:rarity (c common, u uncommon, r rare)
// positions are in the same units as the chart's viewBox
const REGIONS=[
 ['Mercury',1176,636,1180,599,34,'rock','Ferrite:c Polymer_Bundle:u Detonite_Ampule:u Morphics:r'],
 ['Venus',1374,718,1378,673,48,'venus','Alloy_Plate:c Polymer_Bundle:c Circuits:c Fieldron_Sample:u'],
 ['Earth',1538,540,1542,491,54,'earth','Ferrite:c Rubedo:u Detonite_Ampule:u Neurodes:r'],
 ['Lua',1624,538,1628,511,18,'moon','Ferrite:c Rubedo:c Detonite_Ampule:u Neurodes:r'],
 ['Mars',1488,365,1490,321,40,'mars','Salvage:c Morphics:u Fieldron_Sample:u Gallium:r'],
 ['Phobos',1568,280,1570,245,26,'rock','Rubedo:u Plastids:u Alloy_Plate:u Morphics:r'],
 ['Deimos',1365,402,1366,369,40,'infested','Nano_Spores:c Mutagen_Sample:u Orokin_Cell:r Neurodes:r'],
 ['Ceres',1108,313,1112,278,28,'rock','Alloy_Plate:c Circuits:c Detonite_Ampule:u Orokin_Cell:r'],
 ['Jupiter',912,534,916,460,100,'jupiter','Salvage:c Hexenon:u Alloy_Plate:u Neural_Sensors:r'],
 ['Europa',764,538,766,499,34,'rock','Rubedo:c Fieldron_Sample:u Morphics:r Control_Module:r'],
 ['Saturn',1022,800,1028,748,62,'saturn','Nano_Spores:c Plastids:c Detonite_Ampule:u Orokin_Cell:r'],
 ['Uranus',1284,918,1288,869,58,'uranus','Polymer_Bundle:c Plastids:c Detonite_Ampule:u Gallium:r'],
 ['Neptune',1723,840,1728,790,58,'neptune','Ferrite:c Fieldron_Sample:c Nano_Spores:u Control_Module:r'],
 ['Pluto',1932,536,1934,497,34,'moon','Rubedo:c Fieldron_Sample:c Alloy_Plate:u Plastids:u Morphics:r'],
 ['Eris',1740,355,1746,314,44,'spore','Nano_Spores:c Plastids:u Neurodes:r Mutagen_Sample:r'],
 ['Sedna',1292,137,1292,92,54,'sedna','Alloy_Plate:c Salvage:c Rubedo:u Detonite_Ampule:u'],
 ['Void',580,545,580,490,80,'void','Ferrite:c Rubedo:u Control_Module:u Argon_Crystal:r'],
 ['Kuva Fortress',1668,268,1775,238,22,'infested','Salvage:c Circuits:u Detonite_Ampule:u Neural_Sensors:r'],
 ['Zariman',572,375,572,320,80,'rift','Alloy_Plate:c Ferrite:c Voidgel_Orb:u Entrati_Lanthorn:r'],
 ['Dojo',584,765,584,717,72,'dojo',''],
];
const VIEW={x:440,y:60,w:1620,h:920};
const RARITY={c:['Common',0],u:['Uncommon',1],r:['Rare',2]};
const res=r=>r[7].split(' ').filter(Boolean).map(x=>{const [n,k]=x.split(':');return [n.replace(/_/g,' '),k]});
let picked='Earth';
function renderChart(){
  const q=$('chartq').value.trim().toLowerCase(), map=$('chartmap');
  const hit=r=>!q||r[0].toLowerCase().includes(q)||res(r).some(x=>x[0].toLowerCase().includes(q));
  const cx=1288,cy=540;
  let svg='<svg viewBox="'+[VIEW.x,VIEW.y,VIEW.w,VIEW.h].join(' ')+'" preserveAspectRatio="none" aria-hidden="true">';
  for(let i=0;i<16;i++){const t=i*Math.PI/8;svg+='<line x1="'+cx+'" y1="'+cy+'" x2="'+(cx+1400*Math.cos(t))+'" y2="'+(cy+1400*Math.sin(t))+'"/>'}
  for(const rx of [150,260,390,530,710,900])svg+='<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+rx*.6+'"/>';
  map.innerHTML=svg+'</svg><div class="core"></div>';
  const u=v=>v/VIEW.w*100+'cqw';
  for(const r of REGIONS){const [name,bx,by,lx,ly,d,look]=r;
    const b=btn('',()=>{picked=name;renderChart()},'planet '+look+(name===picked?' on':'')+(hit(r)?q?' hit':'':' miss'));
    b.style.left=(bx-VIEW.x)/VIEW.w*100+'%';b.style.top=(by-VIEW.y)/VIEW.h*100+'%';b.style.width=b.style.height=u(d);
    const tag=el('b',name);tag.style.left='calc(50% + '+u(lx-bx)+')';tag.style.top='calc(50% + '+u(ly-by)+')';
    b.title=res(r).map(x=>x[0]).join(', ')||'No resource drops';b.append(el('i'),tag);map.append(b)}
  const r=REGIONS.find(x=>x[0]===picked), side=$('chartside');
  side.replaceChildren(el('h2',r[0]),...res(r).sort((a,b)=>RARITY[a[1]][1]-RARITY[b[1]][1]).map(([n,k])=>{const d=el('div',null,'resrow '+RARITY[k][0]);d.append(el('b',n),el('small',RARITY[k][0]));return d}));
  if(!r[7])side.append(el('p','Your clan dojo. No resource drops here.','dim'));
  if(q){const found=REGIONS.filter(hit);side.append(el('h3','Matches'),el('p',found.map(x=>x[0]).join(', ')||'Nothing on the chart matches','dim'))}
}
$('chartq').oninput=()=>{const q=$('chartq').value.trim().toLowerCase();if(q){const f=REGIONS.find(r=>r[0].toLowerCase().includes(q)||res(r).some(x=>x[0].toLowerCase().includes(q)));if(f)picked=f[0]}renderChart()};
