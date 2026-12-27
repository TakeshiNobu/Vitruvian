// More pictures the paste understands: the game's Arsenal (what is equipped) and the Helminth's Archon shard screen. shot.js has the reading itself, shottree.js the Incarnon tree.
// readPicture() tells them apart, so the player never has to say which one it is.
async function readPicture(cv){
  const lines=await readWords(cv), has=w=>lines.some(l=>l.words.some(x=>alike(letters(x.text),w)>=.8));
  if(!has('capacity')){
    const a=findArsenal(lines);if(a)return {kind:'arsenal',...await readArsenal(cv,a)};
    const t=findTree(cv), tree=t&&await readTree(cv,t);if(tree)return {kind:'tree',...tree};
    const h=findHexes(cv);if(h)return {kind:'shards',...await readShards(cv,h,lines)};
  }
  return {kind:'build',...await readShot(cv,lines)};
}

// ---------- the Arsenal ----------
// The list on the left, in heights of a weapon's box: what each row is, and how far its name is under the Warframe's. Measured on a 3440 x 1440 screenshot.
const GEARROWS=[['frame',0],['primary',1.378],['secondary',2.381],['melee',3.384],['focus',4.377]], GEARSUB=.353; // "Max Rank" stands this far under a name
const GEARCAT={frame:'Warframes',primary:'Primary',secondary:'Secondary',melee:'Melee'};
const gearWords=text=>text.replace(/\u2026/g,'...').split(/[\s\/|]+/).filter(x=>letters(x));
// The gear a line can be: {names, sure}. Long names end in dots, and an adversary's weapon has its owner's name in front, so any run of words counts.
function gearNamed(text,cat){
  const w=gearWords(text), all=pickable(cat).map(x=>x.name), keys=all.map(letters), cut=/\.\.\s*$|\u2026\s*$/.test(text);let best=null;
  for(let i=0;i<w.length;i++)for(let n=1;n<=w.length-i;n++){const t=letters(w.slice(i,i+n).join(''));if(t.length<3)continue;
    keys.forEach((k,j)=>{const s=alike(t,k)+.004*Math.min(20,t.length);if(!best||s>best.s)best={s,name:all[j]}})}
  if(best?.s>=.86)return {names:[best.name],sure:true};
  if(cut)for(let i=0;i<w.length;i++){const t=letters(w.slice(i).join(''));if(t.length<4)break; // the start of a name
    const fit=all.filter((_,j)=>keys[j].length>t.length&&alike(keys[j].slice(0,t.length),t)>=(t.length>7?.85:1));if(fit.length)return {names:fit,sure:fit.length===1}}
  return {names:best?.s>=.6?[best.name]:[],sure:false};
}
function findArsenal(lines){
  const spots=[];
  for(const l of lines){const t=letters(l.text), y=mid(l)[1], add=(row,n)=>spots.push({row,y,x:l.x,n,l});if(t.length<3||l.words.length>9)continue;
    for(const [k,at] of GEARROWS)if(k==='focus'?Object.keys(FOCUS).some(f=>alike(letters(l.words[0].text),letters(f))>=.85):gearNamed(l.text,GEARCAT[k]).sure)add(at,2);
    if(/^(maxrank|rank\d|unranked)/.test(t))for(const [k,at] of GEARROWS)if(k!=='focus')add(at+GEARSUB,1)}
  let best=null;
  for(const a of spots)for(const b of spots){const p=(b.y-a.y)/(b.row-a.row);if(!(b.row>a.row+.5)||p<20||Math.abs(a.x-b.x)>.6*p)continue;
    const y=a.y-a.row*p, on=new Map();for(const s of spots)if(Math.abs((s.y-y)/p-s.row)<.09&&Math.abs(s.x-a.x)<.6*p&&!on.has(s.l))on.set(s.l,s);
    const n=[...on.values()].reduce((q,s)=>q+s.n,0);if(!best||n>best.n)best={p,y,n,names:[...on.values()].filter(s=>s.n>1).length,x:Math.min(...[...on.values()].map(s=>s.x))}}
  return best?.names>1&&best.n>4?best:null;
}
async function readArsenal(cv,{p,x,y}){
  const rows=GEARROWS.map(([role,at])=>({kind:'Gear',role,x:Math.max(0,x-.12*p),y:Math.max(0,y+(at-.17)*p),w:(role==='focus'?3:4.6)*p,h:.34*p}));
  const inside=rows.filter(c=>c.x+c.w<=cv.width&&c.y+c.h<=cv.height);
  await readCells(cv,inside,Math.max(1,Math.min(3,150/p)));
  let focus='';const gear=[];
  for(const c of rows){const text=(c.lines||[]).sort((a,b)=>a.x-b.x).map(l=>l.text).join(' '), cut=[c.x,c.y-.09*p,c.w,.76*p];
    if(c.role==='focus'){focus=Object.keys(FOCUS).map(f=>[f,Math.max(0,...gearWords(text).map(w=>alike(letters(w),letters(f))))]).filter(q=>q[1]>=.75).sort((a,b)=>b[1]-a[1])[0]?.[0]||'';continue}
    const cat=GEARCAT[c.role], got=inside.includes(c)?gearNamed(text,cat):{names:[],sure:false}, has=build(c.role)?.item;
    gear.push({role:c.role,cat,cut,said:text,names:got.names,check:!got.sure,item:got.names.includes(has)?has:got.names[0]||''})}
  return {gear,focus};
}
// what the app already has for this item: the open loadout first, then the saved one with the most mods on it
function gearEntry(role,cat,item){
  if(build(role)?.item===item&&build(role).cat===cat)return {entry:L.items[role],open:true};
  const own=setEntry(role,cat,item);if(own)return {entry:own};if(isShared(cat))return {};
  const mods=e=>e.configs.reduce((n,c)=>n+(c.slots||[]).filter(s=>s.id).length,0);let best=null;
  for(const b of saved){const e=b.items?.[role], c=e?.configs?.[e.active];if(b.shared||c?.item!==item||c.cat!==cat||!e.configs.every(okBuild))continue;if(!best||mods(e)>mods(best.entry))best={entry:e,from:b.name}}
  return best||{};
}
function checkArsenal(cv,r){
  const d=el('div',null,'shotcheck'), head=el('div',null,'shothead two'), grid=el('div',null,'geargrid'), msg=el('p',null,'shotmsg'), where=el('select'), focus=el('select');msg.setAttribute('role','status');
  const field=(label,node)=>{const l=el('label',label);l.append(node);head.append(l)};
  const same=()=>r.gear.every(g=>!g.item||build(g.role)?.item===g.item), known=saved.some(b=>b.name===L.name)||dirty();
  where.append(new Option('A new loadout. The open one stays as it is','new'),new Option('The open loadout, "'+L.name+'"','open'));where.value=same()||!known?'open':'new';
  focus.append(new Option('None',''),...Object.keys(FOCUS).map(f=>new Option(f,f)));focus.value=r.focus||(same()?L.focus:'')||'';
  field('Put it in',where);field('Focus school',focus);
  const count=()=>{const n=r.gear.filter(g=>g.check).length;msg.className='shotmsg'+(n?' warn':'');
    msg.textContent=n?(n>1?n+' names are':'One name is')+' outlined in gold: cut off, or hard to read. Pick the right one.':'Everything was read clearly.'};
  for(const g of r.gear){
    const c=el('div',null,'shotcell'), cut=el('canvas'), pick=el('select'), note=el('small'), [x,y,w,h]=g.cut, label=ROLES[g.role][0], all=pickable(g.cat);
    cut.width=Math.round(w);cut.height=Math.round(h);cut.getContext('2d').drawImage(cv,x,y,w,h,0,0,cut.width,cut.height);cut.setAttribute('role','img');cut.setAttribute('aria-label','From your screenshot');
    const group=(t,names)=>{const o=el('optgroup');o.label=t;o.append(...names.map(n=>new Option(n,n)));return o};
    pick.setAttribute('aria-label',label);pick.append(new Option('Leave it out',''),...(g.names.length&&g.check?[group('Fits what can be read',g.names)]:[]),group('All',all.map(x=>x.name)));pick.value=g.item;
    const paint=()=>{const {entry,from,open}=g.item?gearEntry(g.role,g.cat,g.item):{};c.classList.toggle('look',g.check);
      note.textContent=!g.item?'Nothing is changed here':open?'Equipped now'+(entry.configs.length>1?', with its '+entry.configs.length+' configs':''):entry?from?'With your configs from "'+from+'"':'With its '+entry.configs.length+' configs':'New here, no mods yet'};
    pick.onchange=()=>{g.item=pick.value;g.check=false;paint();count()};
    c.append(el('small',label,'dim'),cut,pick,note);paint();grid.append(c)}
  count();
  const add=btn('Fill it in',async()=>{
    add.disabled=true;const items={};
    for(const g of r.gear){if(!g.item)continue;const {entry}=gearEntry(g.role,g.cat,g.item), c=fresh(g.cat,g.item);
      items[g.role]=entry?structuredClone(entry):{active:0,names:[],configs:[c,structuredClone(c),structuredClone(c)]}}
    if(!Object.keys(items).length){msg.className='shotmsg bad';msg.textContent='Nothing is picked yet.';add.disabled=false;return}
    try{
      if(where.value==='open'){
        for(const [k,e] of Object.entries(items))if(build(k)?.item!==e.configs[e.active].item){shelve(k);L.items[k]=e;delete pins[k]}
        L.focus=focus.value;tab='Warframe';hover='frame';closeAct();show('arsenal');renderArsenal();say(dirty()?'Filled in from your screenshot. Click Save to keep it':'That is what you have equipped already');return}
      const busy=dirty(), done=await post('/api/add',{name:build('frame')?.item===r.gear[0].item||!r.gear[0].item?'From screenshot':r.gear[0].item,focus:focus.value,items});await loadSaved();closeAct();
      if(!busy){open_(saved.find(b=>b.name===done.name));markClean();remember(done.name)}
      say('Added the loadout '+done.name+(busy?'. Your open loadout has unsaved changes, so it stays open. Pick '+done.name+' from Load saved':''));
    }catch(e){msg.className='shotmsg bad';msg.textContent='Could not add it: '+e.message;add.disabled=false}
  },'primary');
  d.append(head,msg,grid,el('p','Mods are not in this picture, so each item comes with the configs the app already has for it. For the Archon shards, paste a screenshot of the Helminth\'s Archon Shards screen.','dim'));
  screen('Check your loadout','',d,[btn('Cancel',closeAct),add]);$('act').classList.add('shotwin');typedIn.add($('act'));
}

// ---------- the Helminth's Archon shards ----------
// Five light hexagons in a V. In distances from one to the next: where they are around the lowest one, how far down each row is, and where the text under one is: all of it, and its first line with the number.
const HEXES=[[-2,-2],[-1,-1],[0,0],[1,-1],[2,-2]], HEXROW=.574, HEXTEXT=[[-.41,.365,.82,.42],[-.41,.375,.82,.09]];
const HEXIN=[[.2,-.17],[-.2,.17],[.28,0],[-.28,0],[.08,-.27],[-.08,.27]], HEXOUT=[[.46,0],[-.46,0],[.35,-.24],[-.35,-.24],[.35,.24],[-.35,.24],[.12,-.43],[-.12,-.43]];
// what the game writes under each bonus, in the order of SHARDS (WARFRAME Wiki, Archon Shard, and a screenshot)
const SHARDSAY={Crimson:['Melee Critical Damage','Primary Status Chance','Secondary Critical Chance','Ability Strength','Ability Duration'],
  Amber:['Maximum Energy is filled on Spawn','Effectiveness on Health Orbs','Effectiveness on Energy Orbs','Casting Speed','Parkour Velocity'],
  Azure:['Health Max','Shield Capacity','Energy Max','Armor','Health Regenerated per second'],
  Topaz:['Gain Max Health per enemy killed with Blast Damage. Max Health','Regenerate Shields when you inflict an enemy with Blast Status','Increase Secondary Critical Chance by every time you kill an enemy affected by Heat Damage. Max','Gain Ability Damage on enemies affected by Radiation Status'],
  Violet:['Gain Ability Damage on enemies affected by Electricity Status','Gain Primary Electricity Damage. Gain an additional per Crimson, Azure, or Violet Archon Shard equipped','Gain Melee Critical Damage. When max Energy is over 500, the damage boost doubles','Health pickups give Energy. Energy pickups give Health'],
  Emerald:['Increase Toxin Status Effect Damage by','Recover Health each time enemies are damaged by a Toxin Status Effect','Gain Ability Damage on enemies affected by Corrosion Status','Increase max stacks of Corrosion Status by']};
const SHARDHUE={Crimson:352,Topaz:24,Amber:54,Emerald:140,Azure:208,Violet:283};
function findHexes(cv){
  const f=Math.min(1,700/cv.width), c=el('canvas');c.width=Math.round(cv.width*f);c.height=Math.round(cv.height*f);
  const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(cv,0,0,c.width,c.height);const at=brightness(c,0,0,c.width,c.height);
  // every hexagon has to stand out, so the weakest one counts most
  const score=(x,y,p)=>{let low=999, sum=0;for(const [a,b] of HEXES){const avg=l=>l.reduce((n,[u,v])=>n+at(x+(a+u)*p,y+(b*HEXROW+v)*p),0)/l.length, n=Math.abs(avg(HEXIN)-avg(HEXOUT));if(n<low)low=n;sum+=Math.min(n,130)}return low+sum/10};
  let best={n:0};
  for(let p=c.height*.2;p<Math.min(c.height*.5,c.width/4.6);p*=1.035)for(let x=2.3*p;x<c.width-2.3*p;x+=.04*p)for(let y=1.45*p;y<c.height-.3*p;y+=.04*p){const n=score(x,y,p);if(n>best.n)best={x,y,p,n}}
  for(const s of [.02,.008]){const o=best;for(const i of [-2,-1,0,1,2])for(const k of [-1,0,1])for(const j of [-2,-1,0,1,2]){const p=o.p*(1+k*s*.7), x=o.x+i*s*o.p, y=o.y+j*s*o.p, n=score(x,y,p);if(n>best.n)best={x,y,p,n}}}
  return best.n>125?{x:best.x/f,y:best.y/f,p:best.p/f,n:best.n}:null;
}
// the color of the crystal in the middle of a hexagon, by its hue; empty when nothing colorful is there
function shardColor(cv,x,y,p){
  const at=pixels(cv,x-.12*p,y-.12*p,.24*p,.24*p);let a=0, b=0, n=0;
  for(let t=-1;t<=1.01;t+=.1)for(const q of [-.02,0,.02]){const [r,g,l]=at(x+(t*.09+q)*p,y+(t*.09-q)*p), hi=Math.max(r,g,l), lo=Math.min(r,g,l), s=hi-lo;n++;if(s<70)continue;
    const h=(hi===r?((g-l)/s+6)%6:hi===g?(l-r)/s+2:(r-g)/s+4)*Math.PI/3;a+=s*Math.cos(h);b+=s*Math.sin(h)}
  if(Math.hypot(a,b)/n<45)return '';
  const h=(Math.atan2(b,a)*180/Math.PI+360)%360, far=c=>{const d=Math.abs(SHARDHUE[c]-h);return Math.min(d,360-d)};return Object.keys(SHARDHUE).sort((q,w)=>far(q)-far(w))[0];
}
// the bonus that fits the words and the number: {o, tau, sure}
function shardBonusOf(c,text){
  const said=[...new Set(text.split(/[^A-Za-z]+/).map(letters).filter(w=>w.length>2))], nums=[...text.matchAll(/\d+(?:[.,]\d+)?/g)].map(m=>+m[0].replace(',','.')), out=[];
  SHARDS[c][2].forEach(([,low,high],o)=>{const words=wordsOf(SHARDSAY[c][o]), others=SHARDSAY[c].filter((_,i)=>i!==o).map(wordsOf);let hit=0, all=0;
    for(const w of words){const k=others.some(x=>x.includes(w))?1:2.5;all+=k;if(said.some(s=>alike(s,w)>=.75))hit+=k} // words no other bonus of this color has say more
    for(const [tau,v] of [[false,low],[true,high]]){const num=nums.some(n=>n===v||n===Math.floor(v));out.push({o,tau,num,n:hit/all+(num?.5:0)})}});
  out.sort((a,b)=>b.n-a.n);const best=out[0], rival=out.find(x=>x.o!==best.o), against=wordsOf(SHARDSAY[c][rival.o]);
  const told=wordsOf(SHARDSAY[c][best.o]).filter(w=>!against.includes(w)).some(w=>said.some(s=>alike(s,w)>=.75)); // Health or Energy Orbs: the word that tells them apart has to be there
  return {...best,sure:told&&best.num&&best.n>.8&&best.n-out[1].n>.15};
}
const wordsOf=t=>[...new Set(t.split(/[^A-Za-z]+/).map(letters).filter(w=>w.length>2))];
async function readShards(cv,{x,y,p},lines){
  const cells=[];
  const spots=HEXES.map(([a,b])=>({cx:x+a*p,cy:y+b*HEXROW*p}));
  for(const s of spots)s.color=shardColor(cv,s.cx,s.cy,p);
  for(const s of spots)if(s.color)for(const [tx,ty,tw,th] of HEXTEXT)for(const low of [true,false])cells.push({kind:'Shard',numbers:true,low,s,x:Math.max(0,s.cx+tx*p),y:s.cy+ty*p,w:Math.min(tw*p,cv.width-s.cx-tx*p),h:Math.min(th*p,cv.height-s.cy-ty*p)});
  // the numbers on the right, to see if this is the Warframe we think it is
  const says=(list,t)=>list.find(w=>w.x>x+1.8*p&&alike(letters(w.text),t)>=.8), all=lines.flatMap(l=>l.words), first=says(all,'health'), last=says(all,'strength');
  const panel=first&&last&&last.y>first.y?[[-.03,.75],[.8,.42]].map(([a,w])=>({low:a>0,x:first.x+a*p,y:first.y-.05*p,w:Math.min(w*p,cv.width-first.x-a*p),h:last.y+last.h-first.y+.1*p})):[]; // the names, then their numbers
  const good=[...cells.filter(c=>c.w>20&&c.h>10),...panel.filter(c=>c.w>20)];if(good.length)await readCells(cv,good,Math.max(1,Math.min(3,820/p)));
  const shards=spots.map(s=>{const cut=[s.cx-.42*p,s.cy-.36*p,.84*p,1.14*p];if(!s.color)return {x:null,cut,check:false};
    const text=good.filter(c=>c.s===s).flatMap(c=>c.lines).map(l=>l.text).join(' '), b=shardBonusOf(s.color,text);return {x:{c:s.color,o:b.o,tau:b.tau},num:b.num,cut,check:!b.sure}});
  const sharp=shards.filter(s=>s.num);for(const s of shards)if(s.x&&!s.num)s.x.tau=sharp.filter(q=>q.x.tau).length>sharp.length/2; // no number to go by: most likely like the others, and outlined to be checked
  const stats={}, words=[...panel.flatMap(c=>c.lines||[]),...lines].flatMap(l=>l.words);
  for(const [k,to] of [['Health','Health'],['Shield','Shields'],['Armor','Armor'],['Energy','Energy'],['Duration','Ability Duration'],['Efficiency','Ability Efficiency'],['Range','Ability Range'],['Strength','Ability Strength']])
    for(const w of words.filter(w=>w.x>x+1.8*p&&alike(letters(w.text),letters(k))>=.8)){const v=words.find(v=>v.x>w.x+w.w&&Math.abs(mid(v)[1]-mid(w)[1])<.6*w.h&&/^[\d,]+%?$/.test(v.text));if(v)stats[to]??=parseInt(v.text.replace(',',''))}
  return {shards,stats};
}
function checkShards(cv,r){
  const d=el('div',null,'shotcheck'), head=el('div',null,'shothead two'), grid=el('div',null,'geargrid five'), msg=el('p',null,'shotmsg'), nums=el('div',null,'shotnums'), where=el('select'), places=[];msg.setAttribute('role','status');
  if(build('frame'))places.push({entry:L.items.frame,text:build('frame').item+', in the open loadout "'+L.name+'"'});
  for(const b of saved){const e=b.items?.frame, c=e?.configs?.[e.active];if(b.shared||!c||!okBuild(c)||(build('frame')&&b.name===L.name))continue;places.push({name:b.name,entry:e,text:c.item+', in your saved loadout "'+b.name+'"'})}
  if(!places.length)return askShot('Those are Archon shards, but there is no Warframe to put them on yet. Pick one in the Arsenal first.');
  where.append(...places.map((p,i)=>new Option(p.text,i)));const label=el('label','Whose shards are these? The screenshot does not say');label.append(where);head.append(label);
  const place=()=>places[where.value]||places[0], list=()=>r.shards.map(s=>s.x);
  const count=()=>{const n=r.shards.filter(s=>s.check).length;msg.className='shotmsg'+(n?' warn':'');
    msg.textContent=n?(n>1?n+' shards are':'One shard is')+' outlined in gold. Check '+(n>1?'them':'it')+' against your screenshot.':'Every shard was read clearly.';
    nums.replaceChildren();const keys=Object.keys(r.stats);if(!keys.length)return;
    const e=place().entry, got=shotNumbers(normalize(e.configs[e.active]),{...e,shards:list()}), t=el('table'), h=el('tr');let off=0;h.append(el('th',''),el('th','Game'),el('th','Here'));t.append(h);
    for(const k of keys){const pct=/^Ability/.test(k), v=parseInt(String(got[k]).replace(',','')), ok=Math.abs(v-r.stats[k])<=1, tr=el('tr');if(!ok)off++;tr.append(el('td',k.replace('Ability ','')),el('td',r.stats[k]+(pct?'%':'')),el('td',v+(pct?'%':''),ok?'buff':'nerf'));t.append(tr)}
    nums.append(t,el('p',off?'Different when the mods on it here are not the ones in the game, or when it is another Warframe.':'These match your screenshot.',off?'':'dim'))};
  r.shards.forEach((s,i)=>{
    const c=el('div',null,'shotcell'), cut=el('canvas'), pick=el('select'), [x,y,w,h]=s.cut;cut.width=Math.round(w);cut.height=Math.round(h);cut.getContext('2d').drawImage(cv,x,y,w,h,0,0,cut.width,cut.height);cut.setAttribute('role','img');cut.setAttribute('aria-label','From your screenshot');
    pick.setAttribute('aria-label','Shard '+(i+1));pick.append(new Option('Empty',''));
    for(const k of [s.x?.c,...Object.keys(SHARDS).filter(k=>k!==s.x?.c)].filter(Boolean))for(const tau of [false,true]){const o=el('optgroup');o.label=(tau?'Tauforged ':'')+k;o.append(...SHARDS[k][2].map((_,n)=>{const x={c:k,o:n,tau};return new Option(shardAmount(x)+' '+shardBonus(x),[k,n,+tau].join())}));pick.append(o)}
    pick.value=s.x?[s.x.c,s.x.o,+s.x.tau].join():'';const name=el('small');
    const paint=()=>{c.classList.toggle('look',s.check);name.textContent=s.x?shardKind(s.x):'Empty';name.style.color=s.x?SHARDS[s.x.c][0]:''};
    pick.onchange=()=>{const [k,n,t]=pick.value.split(',');s.x=k?{c:k,o:+n,tau:t==='1'}:null;s.check=false;paint();count()};
    c.append(cut,pick,name);paint();grid.append(c)});
  where.onchange=count;count();
  const add=btn('Put them on',async()=>{
    add.disabled=true;const p=place(), clean=!dirty()&&!L.shared&&saved.some(b=>b.name===L.name);
    try{
      if(!p.name){L.items.frame.shards=list();closeAct();if(!$('arsenal').hidden)renderArsenal();else if(!$('upgrade').hidden)render();
        if(clean){await saveOpen();markClean();say('Archon shards saved on '+build('frame').item)}else say('Archon shards are on '+build('frame').item+'. Click Save to keep them');return}
      const b=structuredClone(saved.find(b=>b.name===p.name));b.items.frame.shards=list();await post('/api/save',b);await loadSaved();closeAct();say('Archon shards saved in '+p.name);
    }catch(e){if($('act').open){msg.className='shotmsg bad';msg.textContent='Could not save them: '+e.message;add.disabled=false}else say('The shards are on, but could not be saved: '+e.message)}
  },'primary');
  d.append(head,msg,grid,nums);
  screen('Check your Archon shards','',d,[btn('Cancel',closeAct),add]);$('act').classList.add('shotwin');typedIn.add($('act'));
}
