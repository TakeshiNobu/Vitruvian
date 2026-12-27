// Builds from a picture: paste a screenshot of the game's mod screen and get a new config.
// The picture is one the player took. It never leaves this computer: Windows' own text reader gives the words (src/ocr.rs), the rest happens here,
// and nothing runs until a picture is pasted or picked.
// 1. read the whole picture and find the slots, 2. cut out every name, enlarge it and read again, 3. count the rank dots, 4. show it all for a check.

// The mod screen, measured on a 3440 x 1440 screenshot. Everything is in slot widths (from one slot's middle to the next), so any size works.
const SHOT={row:.555, // height from one row of slots to the next
  cap:[-2.48,-.555,-.808], search:1.571, // "CAPACITY" and "SEARCH..." on the left: left edge and height from the top row's names, then the right edge of the capacity number
  arcane:[3.993,.061,.959], // the arcane column, and the heights of its two names
  dots:[.19,.0494], stones:[.083,.0686]}; // rank marks: distance under the name, and from one to the next
const SHOTMAX=40e6; // pixels
const NOSLOTS='Nothing to copy was found in that picture. It works with four screens of the game: Upgrade, the main Arsenal, the Helminth\'s Archon Shards, and a weapon\'s Incarnon evolution tree. Take a picture of the whole screen.';

// ---------- matching what was read against names the app knows ----------
const letters=s=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'');
function alike(a,b){ // 1 is the same, 0 has nothing in common
  if(a===b)return 1;const n=Math.max(a.length,b.length);if(!n||Math.abs(a.length-b.length)>n/2)return 0;
  let was=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const now=[i];for(let j=1;j<=b.length;j++)now[j]=Math.min(was[j]+1,now[j-1]+1,was[j-1]+(a[i-1]===b[j-1]?0:1));was=now}
  return 1-was[b.length]/n;
}
// every line, and every two lines under each other, since long names are written on two
function phrases(lines){
  const l=[...lines].sort((a,b)=>a.y-b.y), out=l.map(x=>[letters(x.text),[x]]);
  for(let i=0;i+1<l.length;i++)out.push([letters(l[i].text+l[i+1].text),[l[i],l[i+1]]]);
  return out.filter(x=>x[0].length>2);
}
// the closest names, best first: {m, sure, lines}
function closest(lines,list){
  const said=phrases(lines), out=[];
  for(const m of list){let best=null;const name=letters(m.name);
    for(const [t,from] of said){const sure=alike(t,name);if(!best||sure>best.sure)best={m,sure,lines:from}}
    if(best?.sure>.45)out.push(best)}
  return out.sort((a,b)=>b.sure-a.sure);
}
// fits() and its kind ask about the gear on the mod screen, so lend them this one for a moment
function lend(cat,name,ask){const was=B;B={cat,item:name,slots:[]};try{return ask()}finally{B=was}}
const fitting=(cat,name,kind)=>lend(cat,name,()=>(kind==='Arcane'?ARC:kind==='Mod'?[...MODS,...RIVENS]:MODS).filter(m=>fits(m,kind)));

// ---------- the picture ----------
async function shotCanvas(file){
  let bmp;try{bmp=await createImageBitmap(file)}catch{throw Error('That picture could not be opened.')}
  if(bmp.width*bmp.height>SHOTMAX)throw Error('That picture is too large. Take one of the game\'s screen only.');
  const cv=el('canvas');cv.width=bmp.width;cv.height=bmp.height;cv.getContext('2d',{willReadFrequently:true}).drawImage(bmp,0,0);bmp.close();return cv;
}
// [{text, x, y, w, h}] in the picture's own pixels
async function readWords(cv){
  let k=1, src=cv;
  for(;;){
    const j=await post('/api/readshot',{png:src.toDataURL('image/png').split(',')[1]});
    if(!j.max)return j.lines.map(l=>({text:l.text,words:l.words.map(([text,x,y,w,h])=>({text,x:x/k,y:y/k,w:w/k,h:h/k}))})).filter(l=>l.words.length)
      .map(l=>({...l,...around(l.words)}));
    if(src!==cv)throw Error('That picture is too large for the Windows text reader.');
    k=j.max/Math.max(cv.width,cv.height);src=el('canvas');src.width=Math.floor(cv.width*k);src.height=Math.floor(cv.height*k); // older Windows 10 reads up to 2600 pixels
    const g=src.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(cv,0,0,src.width,src.height);
  }
}
const around=b=>{const x=Math.min(...b.map(o=>o.x)), y=Math.min(...b.map(o=>o.y));return {x,y,w:Math.max(...b.map(o=>o.x+o.w))-x,h:Math.max(...b.map(o=>o.y+o.h))-y}};
const mid=b=>[b.x+b.w/2,b.y+b.h/2];

// ---------- where the slots are ----------
// Each kind of gear has its own places: [kind, column, row] for every slot but the arcanes, in the order the app keeps them. Counted from the first column and the top row of a Warframe.
// Warframes, guns, melee, companions and hound weapons are measured. Where no screenshot was at hand there are several possible ones, and the picture decides.
function shotLayouts(cat,name){
  const kinds=name?slotKinds(cat,name):baseKinds(cat), has=k=>kinds.includes(k), rows=(x,y,n=4,k=2)=>Array.from({length:n*k},(_,i)=>['Mod',x+i%n,y+Math.floor(i/n)]);
  if(cat==='Warframes'||has('Stance')&&cat==='Melee')return [[[kinds[0],1,0],['Exilus',2,0],...rows(0,1)]];
  if(has('Exilus'))return [[['Exilus',4,1],...rows(0,.5)]];
  if(isPet(cat))return [rows(0,.5,5)];
  if(cat==='Necramechs')return [rows(0,0,4,3),rows(.5,0,4,3),rows(-1,.5,6),rows(-.5,.5,6),rows(0,.5,6)];
  const claws=[[['Stance',1.5,0],...rows(.5,1)],[['Stance',1,0],...rows(0,1)]], plain=[rows(.5,.5),rows(0,.5),...(cat==='Melee'?[rows(0,1)]:[])];
  return has('Stance')?claws:cat==='SentinelWeapons'&&!name?[...plain,...claws]:plain;
}
// the kinds of gear a mod goes in, to tell what a build is for when the title does not
const MODFOR={'Warframe Mod':['Warframes'],'Peculiar Mod':['Warframes'],'Primary Mod':['Primary','SentinelWeapons'],'Shotgun Mod':['Primary','SentinelWeapons'],'Secondary Mod':['Secondary','SentinelWeapons'],'Melee Mod':['Melee','SentinelWeapons'],'Stance Mod':['Melee'],
  'Companion Mod':['Sentinels','Pets','SentinelWeapons'],'Posture Mod':['SentinelWeapons'],'Archwing Mod':['Archwing'],'Necramech Mod':['Necramechs'],'Arch-Gun Mod':['Arch-Gun'],'Arch-Melee Mod':['Arch-Melee']};
const topKind=m=>(m.compatName||'').trim()==='AURA'?'Aura':/^(Stance|Posture) Mod$/.test(m.type)?'Stance':''; // these only go in their own slot
// the size and place that suit all of these: [{at: the middle of a name}, its slot]
function settle(on){
  const suit=on=>{const avg=f=>on.reduce((s,x)=>s+f(x),0)/on.length, u=x=>x[1][1], v=x=>x[1][2]*SHOT.row, [mx,my,mu,mv]=[x=>x[0].at[0],x=>x[0].at[1],u,v].map(avg);
    const over=on.reduce((s,x)=>s+(x[0].at[0]-mx)*(u(x)-mu)+(x[0].at[1]-my)*(v(x)-mv),0), under=on.reduce((s,x)=>s+(u(x)-mu)**2+(v(x)-mv)**2,0);
    if(under<1)return null;const p=over/under, g={p,x:mx-mu*p,y:my-mv*p};
    return {g,off:Math.sqrt(avg(x=>(x[0].at[0]-g.x-u(x)*p)**2+(x[0].at[1]-g.y-v(x)*p)**2))/p}};
  let now=suit(on), left=on;
  while(now?.off>.006&&left.length>4){ // a name that was only half read has its middle in the wrong place
    const less=left.map((_,i)=>left.filter((_,j)=>j!==i)).map(l=>[suit(l),l]).filter(x=>x[0]).sort((a,b)=>a[0].off-b[0].off)[0];
    if(!less||less[0].off>.6*now.off)break;[now,left]=less}
  return now?.g;
}
// what the first reading gives: the words around the slots, and the names that can be read right away
function landmarks(lines){
  const word=(w,from=lines)=>{for(const l of from)for(const [i,x] of l.words.entries()){const y=l.words[i+1]; // one word is sometimes read as two
    if(alike(letters(x.text),w)>=.75)return x;if(y&&alike(letters(x.text+y.text),w)>=.8)return around([x,y])}};
  const cap=word('capacity'), search=word('search'), floor=(search||word('rank',lines.filter(l=>!/bonus/i.test(l.text)&&(!cap||l.y>cap.y+4*cap.h))))?.y??Infinity;
  // the mods under the search box are the collection, not the build
  const seen=lines.filter(l=>l.y+l.h<floor).map(l=>{const t=letters(l.text);if(t.length<4)return null;const x=shotNames().find(x=>alike(t,x.key)>=.82);return x&&{at:mid(l),m:x.m,top:topKind(x.m)}}).filter(Boolean);
  const tries=[];
  if(cap&&search&&search.y>cap.y+cap.h*5){const p=(mid(search)[1]-mid(cap)[1])/(SHOT.search-SHOT.cap[1]);
    tries.push({p,x:cap.x-SHOT.cap[0]*p,y:mid(cap)[1]-SHOT.cap[1]*p,n:3})}
  else if(cap){ // the search box was cut off: the capacity number ends where the panel does
    const n=lines.flatMap(l=>l.words).filter(w=>/\d{2}$/.test(w.text)&&w.x>cap.x+cap.w&&w.x<cap.x+4*cap.w&&Math.abs(mid(w)[1]-mid(cap)[1])<.6*cap.h).sort((a,b)=>a.x-b.x)[0];
    if(n){const p=(n.x+n.w-cap.x)/(SHOT.cap[2]-SHOT.cap[0]);tries.push({p,x:cap.x-SHOT.cap[0]*p,y:mid(cap)[1]-SHOT.cap[1]*p,n:3})}}
  return {cap,search,seen,tries};
}
// where this layout sits in the picture, if it does: {p, x, y}, how many names agree (n), and which (on)
function findSlots({seen,tries:known},lay){
  const tries=[...known];
  for(const a of seen)for(const b of seen)for(const [ka,ca,ra] of lay)for(const [kb,cb,rb] of lay){
    if(cb<=ca||a.top!==(ka==='Mod'||ka==='Exilus'?'':ka)||b.top!==(kb==='Mod'||kb==='Exilus'?'':kb))continue; // from two names side by side, when the left panel was cut off
    const p=(b.at[0]-a.at[0])/(cb-ca);if(p<60||Math.abs(b.at[1]-a.at[1]-(rb-ra)*SHOT.row*p)>.05*p)continue;
    tries.push({p,x:a.at[0]-ca*p,y:a.at[1]-ra*SHOT.row*p,n:0})}
  let best=null;
  for(const t of tries){
    const on=[];for(const s of seen){const c=(s.at[0]-t.x)/t.p, r=(s.at[1]-t.y)/t.p/SHOT.row, at=lay.find(([,a,b])=>Math.abs(a-c)<.13&&Math.abs(b-r)<.2);if(at)on.push([s,at,s.top===(at[0]==='Mod'||at[0]==='Exilus'?'':at[0])])}
    const n=t.n+on.reduce((k,x)=>k+(x[2]?1:-2),0);if(!best||n>best.n)best={...t,n,on};
  }
  if(!best||best.n<2)return null;
  best.on=best.on.filter(x=>x[2]);
  if(best.on.length>2)Object.assign(best,settle(best.on));
  return best;
}
let shotKnown=null;
function shotNames(){
  if(shotKnown?.of!==MODS)shotKnown={of:MODS,list:MODS.filter(m=>MODFOR[m.type]).map(m=>({key:letters(m.name),m}))};
  return shotKnown.list;
}
// The layout that explains the picture best, out of those these kinds of gear have. A name on a slot counts, and so do the bars around an empty one.
function pickLayout(cv,marks,gear){
  let best=null;const tried=new Map();
  for(const [cat,name] of gear)for(const lay of shotLayouts(cat,name)){
    const key=lay.join();if(!tried.has(key)){let g=findSlots(marks,lay);if(g&&g.on.length<3)g=lineUp(cv,g,lay);tried.set(key,g&&{g,bars:barred(cv,g,lay)})}
    const {g,bars}=tried.get(key)||{};if(!g)continue;
    const free=lay.filter((at,i)=>bars[i]&&!g.on.some(x=>x[1].join()===at.join())).length, blank=lay.length-free-g.on.length;
    const n=2*g.on.length+free-.5*blank+g.on.reduce((k,x)=>k+(MODFOR[x[0].m.type]?.includes(cat)?.5:-.5),0);
    if(!best||n>best.n)best={n,g,lay,cat,name};
  }
  return best;
}

// ---------- reading each name on its own ----------
// one picture with every name cut out, enlarged, and turned into dark letters on white
function namesSheet(cv,cells,k){
  const pad=60, names=cells.filter(c=>c.kind), wide=Math.max(1,...names.map(c=>c.w))*k+pad, cols=Math.max(1,Math.min(4,Math.floor(2500/wide))), out=el('canvas'), rows=cells.filter(c=>!c.kind).map(c=>[c]);
  for(let i=0;i<names.length;i+=cols)rows.push(names.slice(i,i+cols));
  let y=pad;for(const r of rows){r.forEach((c,i)=>{c.sx=pad+i*wide;c.sy=y});y+=Math.max(...r.map(c=>c.h))*k+pad*2}
  out.width=Math.ceil(Math.max(cols*wide,...cells.map(c=>c.w*k+pad))+pad);out.height=Math.ceil(y);
  const g=out.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,out.width,out.height);g.imageSmoothingQuality='high';
  for(const c of cells){const w=Math.round(c.w*k), h=Math.round(c.h*k);g.drawImage(cv,c.x,c.y,c.w,c.h,c.sx,c.sy,w,h);
    const im=g.getImageData(c.sx,c.sy,w,h), d=im.data, v=new Uint8ClampedArray(w*h);
    for(let i=0;i<v.length;i++)v[i]=c.low?Math.min(d[i*4],d[i*4+1],d[i*4+2]):Math.max(d[i*4],d[i*4+1]); // `low`: gold or dark letters on a pale background
    const s=v.slice().sort(), dark=!c.low&&s[s.length>>1]<128, at=q=>s[Math.floor(q*(s.length-1))], lo=dark?at(.7):at(.005), hi=dark?at(.995):at(.5), span=Math.max(24,hi-lo);
    for(let i=0;i<v.length;i++){const t=Math.max(0,Math.min(1,(v[i]-lo)/span)), q=dark?255*(1-t):255*t;d[i*4]=d[i*4+1]=d[i*4+2]=q;d[i*4+3]=255}
    g.putImageData(im,c.sx,c.sy)}
  return out;
}
async function readCells(cv,cells,k){
  const lines=await readWords(namesSheet(cv,cells,k));
  for(const c of cells){c.lines=[];
    for(const l of lines){const inside=l.words.filter(w=>{const [x,y]=mid(w);return x>=c.sx&&x<c.sx+c.w*k&&y>=c.sy&&y<c.sy+c.h*k&&(!c.kind||c.numbers||/[a-z]/i.test(w.text))});
      if(!inside.length)continue;const words=inside.map(w=>({text:w.text,x:c.x+(w.x-c.sx)/k,y:c.y+(w.y-c.sy)/k,w:w.w/k,h:w.h/k}));
      c.lines.push({text:words.map(w=>w.text).join(' '),words,...around(words)})}}
}

// ---------- rank marks ----------
function brightness(cv,x,y,w,h){const d=cv.getContext('2d').getImageData(x,y,w,h).data, v=new Float32Array(w*h);for(let i=0;i<v.length;i++)v[i]=.3*d[i*4]+.6*d[i*4+1]+.1*d[i*4+2];
  return (a,b)=>{a=Math.round(a-x);b=Math.round(b-y);return a<0||b<0||a>=w||b>=h?0:v[b*w+a]}}
function pixels(cv,x,y,w,h){x=Math.round(x);y=Math.round(y);w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));
  const d=cv.getContext('2d').getImageData(x,y,w,h).data;return (a,b)=>{const i=(Math.min(h-1,Math.max(0,Math.round(b-y)))*w+Math.min(w-1,Math.max(0,Math.round(a-x))))*4;return [d[i],d[i+1],d[i+2]]}}
// Marks are counted from the left: lit up to the rank, dim after it. `sure` is false when that is not what the picture shows.
function countLit(v,least){
  const line=Math.max(least,.45*Math.max(...v)), lit=v.map(x=>x>line);let rank=lit.indexOf(false);if(rank<0)rank=v.length;
  return {rank,v,sure:lit.slice(rank).every(x=>!x)&&v.every(x=>x<line*.85||x>line*1.12)};
}
// try the marks a pixel or two around where they should be, and keep the place where they stand out most
function bestPlace(p,far,score){
  let best=null;for(let dy=-far;dy<=far+1e-6;dy+=.003)for(let dx=-.015;dx<=.0151;dx+=.003){const r=score(dx*p,dy*p);if(!best||r.s>best.s)best=r}return best.v;
}
// how much of a card is purple, as only a riven's is
function purple(cv,x,y,p){
  const at=pixels(cv,x-.47*p,y-.24*p,.94*p,.47*p);let n=0;
  for(let i=0;i<60;i++)for(let j=0;j<30;j++){const [r,g,b]=at(x+(-.46+i*.0155)*p,y+(-.23+j*.0155)*p);if(b>110&&b>1.3*g&&r>1.1*g&&r<1.05*b)n++}
  return n/1800;
}
// a mod's lit dots glow in a color, the ones still to come are small gray stars
function countDots(cv,x,y,p,max){
  const step=SHOT.dots[1]*p, at=pixels(cv,x-.32*p,y+.1*p,.64*p,.18*p), r=Math.max(1,.009*p);
  const glow=(a,b)=>{let s=0;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const c=at(a+i*r,b+j*r), hi=Math.max(...c);s+=Math.min(hi,2.2*(hi-Math.min(...c)))}return s/9};
  return countLit(bestPlace(p,.024,(dx,dy)=>{const v=[], b=y+SHOT.dots[0]*p+dy;let s=0;
    for(let i=0;i<max;i++){const a=x+dx+(i-(max-1)/2)*step, q=glow(a,b);v.push(q);s+=Math.max(0,q-glow(a+step/2,b))} // between two dots there is only the thin line they sit on
    return {s,v}}),45);
}
// an arcane's stones: a filled middle stands out from the background, an empty one does not
function countStones(cv,x,y,p,max){
  const step=SHOT.stones[1]*p, at=pixels(cv,x-.32*p,y-.08*p,.64*p,.16*p), light=(a,b)=>{const c=at(a,b);return .3*c[0]+.6*c[1]+.1*c[2]}, r=.006*p, o=.0275*p;
  return countLit(bestPlace(p,.033,(dx,dy)=>{const v=[], b=y+dy, left=x+dx-(max-1)/2*step;let s=0;
    const gaps=Array.from({length:max+1},(_,i)=>light(left+(i-.5)*step,b)), back=[...gaps].sort((q,w)=>q-w)[max+1>>1], off=(q,w)=>Math.abs(light(q,w)-back);
    for(let i=0;i<max;i++){const a=left+i*step;
      s+=off(a+o,b)+off(a-o,b)+off(a,b+o)+off(a,b-o)-off(a,b+1.7*o)-off(a,b-1.7*o)+2*off(a,b);v.push((off(a,b)+off(a+r,b)+off(a-r,b)+off(a,b+r)+off(a,b-r))/5)}
    return {s:s-4*gaps.reduce((n,q)=>n+Math.abs(q-back),0),v}}),40); // nothing stands between, above or below them, unlike in a line of text
}

// ---------- polarities ----------
// A mod's cost is green in a slot of its own polarity, white in a slot without one, and red in a slot of another.
// Where that leaves the slot open (red, or green through Omni) the game adds a small speech bubble with the slot's own polarity. An empty slot shows it faintly.
// The game's polarity marks, 16 by 16, a brightness from 0 to f for each point, left to right and top to bottom. Together they are SHOTPOL.mark slot widths wide.
const SHOTPOL={mark:.072, empty:[.371,-.139], own:[.382,-.132], bubble:[.509,-.3], cost:[.28,.37,-.165,-.12]};
const POLMARKS={
  madurai:'0000000000000000000000000000000000000330000000000003dfa00029a2000001ff9005fff8000000ef902ff810000000efa3d71000000000effe400000000000efe2000000000000ef40000000000000e800000000000000d000000000000000800000000000000010000000000000000000000000000000000000000000',
  vazarin:'000000000000000000000000000000000000000000000000006aaaaaaabf20000002afffffff7000000005ffbaadc0000000003f8000e00000000004f502f000000000006f5bf000000000000cffe0000000000005ffc0000000000000df700000000000007e1000000000000000000000000000000000000000000000000000',
  naramon:'000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000003000001222222223e50000bffffffffffb00005fffffffffff20001f755555555510000400000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
  zenurik:'00000000000000000000000000000000000000000000000000000000000000000000000000000000000dfffe700000000009ffecc300000000003100000000000000000000000000000000afffc920000000003dfb97700000000000000000000000000000000000000000000000000000000000000000000000000000000000',
  unairu:'00000000000000000000000000000000000000000000000000000037b500000000002bffe30000000002fffe10000000000afffd73000000000ffecbabc93000002fd00000000000001fa00000000000000da000000000000007b000000000000000000000000000000000000000000000000000000000000000000000000000',
  penjaga:'0000000000000000000000000000000000000195000000000003aef60000000000016ff60000000000000ef60004400000000ef603efa00000000ef608ffa00000000ef608ff600000000ef60571000000000ef60000000000000efb1000000000000eff8000000000000d700000000000000000000000000000000000000000',
  umbra:'0000000000000000000000000000000000020000000020000001b000000b10000000b000000b0000000450022005400000057005500750000002d108801d20000000bfbeebfa000000000bffffb00000000000699600000000000025520000000000000770000000000000044000000000000000000000000000000000000000',
  universal:'000000000000000000000000000000000000000167500000000003bfd400000000004ffa000000000000dfe0003000000005ff2000ca1000000afa0000af7000000afa0000cf70000004ea0002ff4000000004001efc000000000000cff200000000002afe400000000006a74000000000000000000000000000000000000000'};
let polMarks=null;
// the polarity mark near a place, as [polarity, how well it fits (1 is perfect), how well the next best fits]
function markAt(cv,x,y,p){
  polMarks??=Object.entries(POLMARKS).map(([k,s])=>{const v=[...s].map(c=>parseInt(c,16)), m=v.reduce((a,b)=>a+b,0)/256, d=v.map(q=>q-m), n=Math.hypot(...d);return [k,d.map(q=>q/n)]});
  const step=SHOTPOL.mark*p/16, far=.02*p, room=8*step+far+2, at=pixels(cv,x-room,y-room,2*room,2*room), light=[], top={};
  const near=(a,b)=>{const i=Math.floor(a), j=Math.floor(b), u=a-i, w=b-j, l=(q,r)=>{const c=at(q,r);return .3*c[0]+.6*c[1]+.1*c[2]};return (l(i,j)*(1-u)+l(i+1,j)*u)*(1-w)+(l(i,j+1)*(1-u)+l(i+1,j+1)*u)*w};
  for(let dy=-far;dy<=far+.01;dy+=.004*p)for(let dx=-far;dx<=far+.01;dx+=.004*p){
    let sum=0;for(let i=0;i<256;i++)sum+=light[i]=near(x+dx+(i%16-7.5)*step-.5,y+dy+((i>>4)-7.5)*step-.5);
    const m=sum/256;let n=0;for(let i=0;i<256;i++){light[i]-=m;n+=light[i]**2}n=Math.sqrt(n);if(n<24)continue; // nothing drawn here
    for(const [k,d] of polMarks){let s=0;for(let i=0;i<256;i++)s+=d[i]*light[i];s=Math.abs(s/n);if(!(top[k]>=s))top[k]=s} // lighter or darker than what is behind it, by theme
  }
  const o=Object.entries(top).sort((a,b)=>b[1]-a[1]);return [o[0]?.[0]||'',o[0]?.[1]||0,o[1]?.[1]||0];
}
// With hardly any mods on there are no names to line the slots up with, only the words around them. The metal bars around the empty slots do it instead.
// Each bar: middle and half its length, in slot widths, then whether it lies flat.
const SHOTBARS=[[0,-.232,.15,1],[0,.242,.12,1],[-.463,-.138,.05,0],[.463,-.138,.05,0]];
// how clearly they stand out around one place; `at` gives the brightness of a point. Capped, so one bright spot behind a slot does not decide it.
const barsAt=(at,x,y,p)=>SHOTBARS.map(([u,v,len,flat])=>{let on=0, by=0;
  for(let k=-3;k<=3;k++){const a=x+(u+(flat?k/3*len:0))*p, b=y+(v+(flat?0:k/3*len))*p, o=.04*p;on+=at(a,b);by+=(flat?at(a,b-o)+at(a,b+o):at(a-o,b)+at(a+o,b))/2}
  return Math.min(140,Math.abs(on-by)/7)});
const softer=new WeakMap(); // the last small copy of a picture
function small(cv,p){
  const f=Math.min(1,110/p), was=softer.get(cv);if(was&&Math.abs(was.f/f-1)<.1)return was;
  const c=el('canvas');c.width=Math.round(cv.width*f);c.height=Math.round(cv.height*f);
  const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(cv,0,0,c.width,c.height);
  const now={f,at:brightness(c,0,0,c.width,c.height)};softer.set(cv,now);return now;
}
// which of these slots show the bars of an empty one
const barred=(cv,g,lay)=>{const {f,at}=small(cv,g.p);return lay.map(([,c,r])=>barsAt(at,(g.x+c*g.p)*f,(g.y+r*SHOT.row*g.p)*f,g.p*f).every(v=>v>25))};
function lineUp(cv,g,lay){
  const {f,at}=small(cv,g.p), mods=lay.filter(s=>s[0]==='Mod'), score=(x,y,p)=>mods.reduce((n,[,col,r])=>n+barsAt(at,x+col*p,y+r*SHOT.row*p,p).reduce((a,b)=>a+b,0),0)/mods.length/4;
  let best={x:g.x*f,y:g.y*f,p:g.p*f,n:-1};const was=best;
  for(const [reach,step,grow] of [[.12,.012,.01],[.012,.004,.004]]){const o=best;
    for(let k=-3;k<=3;k++){const p=o.p*(1+k*grow);for(let a=-reach;a<=reach+1e-6;a+=step)for(let b=-reach;b<=reach+1e-6;b+=step){const x=o.x+a*o.p, y=o.y+b*o.p, n=score(x,y,p);if(n>best.n)best={x,y,p,n}}}}
  return best.n>50&&best.n>1.5*score(was.x,was.y+.06*was.p,was.p)?{...g,x:best.x/f,y:best.y/f,p:best.p/f}:g;
}
// What the picture says about a slot's polarity: {tone, mod, pol, sure}. tone is the color of the cost: match, clash, plain, or nothing readable. mod is the mod's own polarity.
// pol is only there when a mark was read, in the bubble or on an empty slot.
function readPol(cv,cx,cy,p,filled){
  const [bx,by]=SHOTPOL.bubble.map(v=>v*p), box=pixels(cv,cx+bx-.045*p,cy+by-.045*p,.09*p,.09*p);let dark=0, lit=0, all=0;
  for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){const c=box(cx+bx+i*.009*p,cy+by+j*.009*p);all++;if(Math.max(...c)<60)dark++;else if(c[1]>110&&c[1]>1.2*c[0]&&c[1]>1.8*c[2])lit++}
  if(filled&&dark>.45*all&&lit>.08*all){const [k,fit,next]=markAt(cv,cx+bx,cy+by,p);if(fit>.6)return {pol:k,sure:fit-next>.08}}
  if(!filled){const [k,fit,next]=markAt(cv,cx+SHOTPOL.empty[0]*p,cy+SHOTPOL.empty[1]*p,p);return fit>.58?{pol:k,sure:fit>.66&&fit-next>.035}:{pol:'',sure:fit<.53}}
  const [x0,x1,y0,y1]=SHOTPOL.cost.map((v,i)=>v*p+(i<2?cx:cy)), at=pixels(cv,x0,y0,x1-x0,y1-y0), s=Math.max(1,.004*p);let match=0, clash=0, plain=0;
  for(let y=y0;y<y1;y+=s)for(let x=x0;x<x1;x+=s){const [r,g,b]=at(x,y);if(g>120&&g>1.25*r&&g>1.8*b)match++;else if(r>130&&g<.5*r&&b<.5*r)clash++;else if(Math.min(r,g)>150&&b>100)plain++}
  const most=Math.max(match,clash,plain);const [k,fit]=markAt(cv,cx+SHOTPOL.own[0]*p,cy+SHOTPOL.own[1]*p,p); // beside the cost stands the mod's own polarity
  return {tone:most<6?'':most===match?'match':most===clash?'clash':'plain',mod:fit>.75?k:null};
}
// The slot's polarity from what was read and the mod that sits there. null when the picture does not settle it.
function slotPol(seen,m){
  if(!seen)return null;if(seen.pol!==undefined)return seen.pol;
  return seen.tone==='plain'?'':seen.tone==='match'?seen.mod||m?.polarity||null:null;
}

// ---------- the name and the numbers on the left ----------
function activeTab(cv,g,lines){ // the config in use is the one that is underlined
  const y=g.y+SHOT.cap[1]*g.p, from=g.x-.7*g.p, to=g.x+3.72*g.p, words=lines.flatMap(l=>l.words).filter(w=>Math.abs(mid(w)[1]-y)<.07*g.p&&w.x>from&&w.x+w.w<to).sort((a,b)=>a.x-b.x), tabs=[];
  for(const w of words){const t=tabs.at(-1), last=t?.at(-1);last&&w.x-last.x-last.w<.07*g.p?t.push(w):tabs.push([w])}
  let best=null;
  for(const t of tabs){if(!t.some(w=>/[a-z0-9]/i.test(w.text)))continue;const b=around(t), at=pixels(cv,b.x,b.y,b.w,.2*g.p);let line=0;
    for(let dy=.03;dy<.085;dy+=.003){const row=Array.from({length:24},(_,i)=>at(b.x+b.w*(i+.5)/24,mid(b)[1]+(dy+.01)*g.p)), up=Array.from({length:24},(_,i)=>at(b.x+b.w*(i+.5)/24,mid(b)[1]+(dy-.012)*g.p));
      const diff=row.map((c,i)=>Math.max(...c.map((v,j)=>Math.abs(v-up[i][j])))).sort((a,b)=>a-b);line=Math.max(line,diff[4])} // all along the name, not just under one letter
    if(!best||line>best.line)best={line,text:t.map(w=>w.text).join(' ')}}
  return best?.line>40?best.text.slice(0,30):'';
}
function shotStats(g,lines){
  const out={};
  const words=lines.flatMap(l=>l.words).filter(w=>w.x>g.x+(SHOT.cap[0]-.06)*g.p&&w.x<g.x-.44*g.p);
  for(const k of ['Duration','Efficiency','Range','Strength']){const w=words.find(x=>alike(letters(x.text),letters(k))>=.8);if(!w)continue;
    const v=words.find(x=>x!==w&&x.x>w.x+w.w&&Math.abs(mid(x)[1]-mid(w)[1])<.6*w.h&&/^\d{1,3}\s?[%\u00b0]?/.test(x.text)&&/\d{2,}/.test(x.text)), n=v&&/^(\d{1,3})\s?%/.exec(v.text);if(n)out['Ability '+k]=+n[1]}
  return out;
}

// what the game has written next to CAPACITY: [left, all of it]
function shotCapacity(g,lines){
  const y=g.y+SHOT.cap[1]*g.p, row=lines.flatMap(l=>l.words).filter(w=>Math.abs(mid(w)[1]-y)<.08*g.p&&w.x>g.x+(SHOT.cap[0]-.06)*g.p&&w.x<g.x-.44*g.p).sort((a,b)=>a.x-b.x);
  const n=/(-?\d{1,3})\/(\d{2,3})$/.exec(row.map(w=>w.text).join('').replace(/\s/g,''));return n&&+n[1]<=+n[2]?[+n[1],+n[2]]:null;
}

// ---------- all of it ----------
const SHOTGEAR=['Warframes','Primary','Secondary','Melee','Pets','SentinelWeapons','Archwing','Necramechs','Arch-Gun','Arch-Melee']; // Sentinels share everything with Pets
// a companion, a Kitgun or a Zaw carries the name you gave it. Once you have said what it is, the app knows it next time
const shotNamed=()=>{try{const o=JSON.parse(stored('shotnames'));return o&&typeof o==='object'?o:{}}catch{return {}}};
// the slots of a kind of gear: a kind for each place in the layout, then the arcanes. An exalted weapon's own stance is not a slot you fill.
function shotKinds(cat,name,lay){
  const kinds=slotKinds(cat,name), stuck=lend(cat,name,lockedStance);
  return [...lay.map(([k])=>k==='Stance'&&stuck?null:kinds.includes(k)?k:null),...kinds.filter(k=>k==='Arcane')];
}
async function readShot(cv,lines){
  lines??=await readWords(cv);const marks=landmarks(lines), gear=[...SHOTGEAR,'Sentinels'].flatMap(c=>D[c].map(x=>({name:x.name,cat:c})));
  const titled=l=>2*(l.words.some(w=>w.text.split('/').some(x=>alike(letters(x),'upgrades')>=.7)))+/\[\d*/.test(l.text); // UPGRADES / NAME [30]
  const top=lines.filter(l=>titled(l)>1||(marks.cap&&l.y+l.h<marks.cap.y)).sort((a,b)=>titled(b)-titled(a)||a.x-b.x)[0];
  // the name in the title: {name, cat, sure} of the closest gear, and the words themselves
  const whose=from=>{const runs=new Set(), rows=[]; // the title often comes back in pieces next to each other
    for(const l of [...from].sort((a,b)=>a.x-b.x)){const r=rows.find(r=>Math.abs(mid(r)[1]-mid(l)[1])<.5*r.h&&l.x>=r.x+r.w-.6*l.h);if(r)Object.assign(r,around([r,l]),{text:r.text+' '+l.text});else rows.push({...around([l]),text:l.text})}
    let said='';
    for(const l of [...rows,...from]){const t=l.text.split(/[\s\/|]+/), up=t.findIndex(x=>alike(letters(x),'upgrades')>=.7), cut=t.slice(up+1).join(' ').replace(/[\[({].*$/,'');if(up>=0&&!said)said=letters(cut);
      const w=cut.split(/[\s\/|]+/).filter(x=>letters(x)&&!/unranked/i.test(x));
      for(let i=0;i<Math.min(3,w.length);i++)for(let n=1;n<=w.length-i&&n<30;n++)runs.add(letters(w.slice(i,i+n).join('')))}
    let best=null;for(const t of runs)if(t.length>2)for(const o of gear){const sure=alike(t,letters(o.name))+.004*Math.min(t.length,20);if(!best||sure>best.sure)best={...o,sure}} // the longest name wins a tie: Nova Prime, not Nova
    return {...best,said}};
  const known=w=>w?.sure>=.84, row=top?lines.filter(l=>Math.abs(mid(l)[1]-mid(top)[1])<.5*top.h):[];
  const plan=w=>pickLayout(cv,marks,known(w)?[[w.cat,w.name]]:SHOTGEAR.map(c=>[c]));
  let who=whose(row), found=plan(who);
  if(!found&&known(who))found=pickLayout(cv,marks,SHOTGEAR.map(c=>[c]));
  if(!found)throw Error(top||lines.length>3?NOSLOTS:'There is nothing readable in that picture.');

  // cut out the names, the title, and what is left of the slots
  let {g,lay}=found, {p}=g, cells, inside, title=null;const from=(x0,x1,y0,y1)=>{const x=Math.max(0,g.x+x0*p), y=Math.max(0,g.y+y0*p);return {x,y,w:Math.min(cv.width,g.x+x1*p)-x,h:Math.min(cv.height,g.y+y1*p)-y}};
  const place=({x,y,p})=>[...lay.map(([kind,c,r])=>({kind,faint:kind==='Exilus'&&c===4,cx:x+c*p,cy:y+r*SHOT.row*p,x:x+(c-.395)*p,y:y+(r*SHOT.row-.105)*p,w:.79*p,h:.215*p})),
    ...SHOT.arcane.slice(1).map(h=>({kind:'Arcane',cx:x+SHOT.arcane[0]*p,cy:y+h*p,x:x+(SHOT.arcane[0]-.42)*p,y:y+(h-.06)*p,w:.84*p,h:.19*p}))];
  const arrange=()=>{cells=place(g);inside=cells.filter(c=>c.x>=0&&c.y>=0&&c.x+c.w<=cv.width&&c.y+c.h<=cv.height)};arrange();
  const zoom=Math.max(1,Math.min(3,490/p));
  if(top){title={x:Math.max(0,top.x-.1*p),y:Math.max(0,top.y-.5*top.h)};title.w=Math.min(cv.width-title.x,2.6*p);title.h=Math.min(cv.height-title.y,2*top.h);if(title.w<9||title.h<9)title=null}
  await readCells(cv,title?[title,...inside]:inside,zoom);
  const better=w=>{if(w.sure>(who.sure||0))who={...w,said:who.said||w.said};else who.said||=w.said};
  better(whose([...(title?.lines||[]),...row]));
  let name=activeTab(cv,g,lines), stats=shotStats(g,lines), room=shotCapacity(g,lines);
  if(!known(who)||!name||!room||(who.cat==='Warframes'&&Object.keys(stats).length<4)){ // thin letters on a busy background: cut those parts out too
    const parts=[from(-4,.4,-.95,-.68),from(-.7,3.72,-.63,-.47),from(-2.56,-.85,-.45,.75),...(room?[]:[from(-2.56,-.7,-.63,-.48)])].filter(c=>c.w>20&&c.h>10);
    if(parts.length){await readCells(cv,parts,zoom);
      const more=parts.flatMap(c=>c.lines);better(whose(more.filter(l=>l.y<g.y-.65*p)));
      name||=activeTab(cv,g,more);stats={...shotStats(g,more),...stats};room||=shotCapacity(g,more)}
  }
  // the second look at the title can name gear with its slots in other places than we thought
  if(known(who)&&!shotLayouts(who.cat,who.name).some(l=>l.join()===lay.join())){const again=plan(who);if(again){({g,lay}=again);p=g.p;arrange();await readCells(cv,inside,zoom)}}

  // what it is. Without a name in the title, the mods say which kind, and then it is what you named so before, what you have equipped, or the first that takes these mods
  const spots=l=>l.map(([,c,r])=>c+','+r).join(' '), alikeCats=[...SHOTGEAR,'Sentinels'].filter(c=>shotLayouts(c).some(l=>spots(l)===spots(lay)));
  let cat, item, itemSure=known(who), cats=itemSure?[who.cat]:alikeCats;
  if(itemSure){({cat,name:item}=who)}
  else{
    const seen=inside.filter(c=>c.kind!=='Arcane').map(c=>closest(c.lines,shotNames().map(x=>x.m))[0]).filter(x=>x?.sure>=.86).map(x=>x.m), score=c=>seen.filter(m=>MODFOR[m.type].includes(c)).length;
    if(inside.some(c=>c.kind==='Arcane'&&closest(c.lines,ARC)[0]?.sure>=.86)){const more=cats.filter(c=>baseKinds(c).includes('Arcane'));if(more.length)cats=more}
    const most=Math.max(...cats.map(score));cats=cats.filter(c=>score(c)===most);
    const all=cats.flatMap(c=>pickable(c).map(x=>[c,x.name])), takes=([c,n])=>lend(c,n,()=>seen.filter(m=>['Mod','Exilus','Aura','Stance'].some(k=>fits(m,k))).length);
    const best=Math.max(0,...all.map(takes)), could=all.filter(x=>takes(x)===best), had=shotNamed()[who.said], on=Object.keys(ROLES).filter(r=>!isExaltedRole(r)).map(build).filter(Boolean).map(b=>[b.cat,b.item]);
    const is=(a,b)=>a[0]===b[0]&&a[1]===b[1], told=Array.isArray(had)&&could.find(x=>is(x,had));
    [cat,item]=told||on.find(b=>could.some(x=>is(x,b)))||(who.sure>=.7&&could.find(x=>is(x,[who.cat,who.name])))||could[0]||all[0]||['Warframes',D.Warframes[0].name];
    itemSure=!!told;
  }
  const kinds=shotKinds(cat,item,lay);cells.length=kinds.length;cells.forEach((c,i)=>c.kind=kinds[i]);inside=inside.filter(c=>cells.includes(c)&&c.kind);
  // the names are read well now, so their middles say exactly where the slots are
  const sure=inside.filter(c=>c.kind!=='Arcane').map(c=>{const n=closest(c.lines,fitting(cat,item,c.kind))[0];return n?.sure>=.95&&[{at:mid(around(n.lines))},lay[cells.indexOf(c)]]}).filter(Boolean), exact=sure.length>3&&settle(sure);
  if(exact&&Math.abs(exact.p/p-1)<.05){p=exact.p;const now=place(exact);cells.forEach((c,i)=>Object.assign(c,{cx:now[i].cx,cy:now[i].cy,exact:true}))}
  // rank marks are counted on a smaller, softer copy: their lines are a single pixel wide in a large screenshot
  const f=Math.min(1,190/p), soft=f<1?el('canvas'):cv;
  if(f<1){soft.width=Math.round(cv.width*f);soft.height=Math.round(cv.height*f);const c=soft.getContext('2d',{willReadFrequently:true});c.imageSmoothingQuality='high';c.drawImage(cv,0,0,soft.width,soft.height)}
  const slots=cells.map(c=>readSlot([soft,f],c,p,cat,item,inside.includes(c)));
  // names that were unclear get a second look at another size
  const again=inside.filter(c=>slots[cells.indexOf(c)].unclear);
  if(again.length){await readCells(cv,again,Math.max(1,Math.min(2.2,330/p)));
    for(const c of again){const i=cells.indexOf(c), s=readSlot([soft,f],c,p,cat,item,true);if(s.sure>slots[i].sure)slots[i]=s}}
  if(!known(who)&&!marks.cap&&!slots.some(s=>s.sure>=.86))throw Error(NOSLOTS);
  for(const [i,s] of slots.entries())if(s.kind&&s.kind!=='Arcane'&&inside.includes(cells[i])){
    s.seen=readPol(cv,cells[i].cx,cells[i].cy,p,!!s.id||s.unclear);const m=s.id&&find(s.id);if(m&&s.seen.mod&&m.polarity&&s.seen.mod!==m.polarity&&!s.check){s.check=true;s.why='Is this the right mod?'}}
  return {cat,item,itemSure,cats,said:itemSure?'':who.said,name,stats:cat==='Warframes'?stats:{},room,lay,slots};
}
function readSlot([soft,f],c,p,cat,item,seen){
  const s={kind:c.kind,id:null,rank:0,sure:0,check:!seen&&!!c.kind,why:seen?'':'Outside the picture',cut:null,guess:[]};if(!seen)return s;
  const arc=c.kind==='Arcane';
  s.cut=[c.cx-.47*p,c.cy-(arc?.205:.235)*p,.94*p,.47*p]; // the piece of the picture to show beside it
  const text=c.lines.map(l=>l.text).join(' ');
  const got=closest(c.lines,fitting(cat,item,c.kind));s.guess=got.slice(0,5).map(x=>x.m.uniqueName);
  const base=letters(rivenBase(item)), said=letters(text), named=said.length>base.length+3&&alike(said.slice(0,base.length),base)>=.8; // a riven is called after its weapon, and its frame is purple
  const riven=!arc&&!(got[0]?.sure>=.9)&&!!lend(cat,item,rivenKind)&&(/riven/i.test(text)||named||purple(soft,c.cx*f,c.cy*f,p*f)>.06);
  // half a name is enough for a guess when no other name comes close, but it gets an outline
  if(!riven&&(got[0]?.sure>=.7||(got[0]?.sure>=.55&&got[0].sure-(got[1]?.sure||0)>.12))&&!(arc&&/empty|requires|adapter/i.test(text)&&/slot|adapter/i.test(text))){
    const {m,sure,lines}=got[0], max=m.levelStats.length-1, off=mid(around(lines))[0]-c.cx, cx=!(c.exact&&!arc)&&sure>=.95&&Math.abs(off)<.06*p?c.cx+off:c.cx; // the marks sit right under the middle of the name, or of the slot when that is known well
    const n=arc?countStones(soft,cx*f,(c.cy+(SHOT.stones[0]+(lines.length-1)*.083)*p)*f,p*f,max):countDots(soft,cx*f,c.cy*f,p*f,max);
    s.id=m.uniqueName;s.rank=n.rank;s.sure=sure;s.unclear=sure<.86;s.marks=n.v;s.check=sure<.86||!n.sure;s.why=sure<.86?'Is this the right name?':n.sure?'':'Check the rank';
  }else if(riven){
    s.guess=RIVENS.filter(m=>lend(cat,item,()=>rivenFits(m))).map(m=>m.uniqueName);s.check=s.unclear=s.riven=true;
    s.why=s.guess.length?'A riven. Pick yours from the list':'A riven. Add yours on the mod screen first, or leave this empty for now';
  }else if(!arc){
    // A card is dark behind its cost and has a row of lit dots, whatever is behind the slot. The bars show an empty slot, though many cards have something like them.
    const box=pixels(soft,(c.cx+.27*p)*f,(c.cy-.17*p)*f,.12*p*f,.06*p*f), dark=[];for(let i=0;i<48;i++)dark.push(Math.max(...box((c.cx+(.27+.015*(i%8))*p)*f,(c.cy+(-.17+.01*(i>>3))*p)*f)));
    const card=dark.sort((a,b)=>a-b)[24]<110&&countDots(soft,c.cx*f,c.cy*f,p*f,10).v.filter(v=>v>80).length>1;
    const bars=barsAt(brightness(soft,Math.round((c.cx-.55*p)*f),Math.round((c.cy-.32*p)*f),Math.round(1.1*p*f),Math.round(.64*p*f)),c.cx*f,c.cy*f,p*f).every(v=>v>25);
    if(card||(!bars&&!c.faint&&letters(text).length>3)){s.check=s.unclear=true;s.why='Could not read this one'}
  }else if(!/empty|arc|slot|requires|adapter/i.test(text)&&(cat!=='Arch-Gun'||letters(text).length>3)){s.check=s.unclear=true;s.why='Could not read this one'} // an empty arcane slot says so, and an arch-gun on a Necramech has none
  return s;
}

// ---------- the check before it is added ----------
let shotTurn=0;
async function importShot(file){
  const me=++shotTurn, wait=el('div');wait.append(el('p','Reading your screenshot...'),el('p','Windows does this on your computer. The picture is not sent anywhere or kept.','dim'));
  screen('Copy from a screenshot','',wait,[btn('Cancel',closeAct)]);$('act').classList.add('snug');
  const gone=()=>me!==shotTurn||!wait.isConnected||!$('act').open;
  try{const cv=await shotCanvas(file), r=await readPicture(cv);if(!gone())({build:checkShot,arsenal:checkArsenal,shards:checkShards,tree:checkTree})[r.kind](cv,r)}
  catch(e){if(!gone())askShot(e.message)}
}
// no picture yet, or one that did not work
function askShot(problem){
  const d=el('div'), pick=el('input');pick.type='file';pick.accept='image/*';pick.hidden=true;pick.onchange=()=>{if(pick.files[0])importShot(pick.files[0])};
  if(problem){const p=el('p',problem,'bad');p.setAttribute('role','alert');d.append(p)}
  const ol=el('ol',null,'shotsteps');for(const t of ['In the game, open one of these screens: Upgrade on any gear for its mods, the main Arsenal for what you have equipped, the Helminth\'s Archon Shards for your shards, or a weapon\'s Incarnon tree for its evolutions.','Take a screenshot of the screen: Print Screen, or Windows + Shift + S.','Come back here and press Ctrl+V. That works on any page of the app, and it sees by itself which screen it is.'])ol.append(el('li',t));
  d.append(ol,el('p','You check everything before it is added. Mods always become a new config. The picture stays on this computer.','dim'),pick);
  screen('Copy from a screenshot','',d,[btn('Cancel',closeAct),btn('Pick a picture file',()=>pick.click(),'primary')]);$('act').classList.add('snug');
}
$('shotb').onclick=()=>askShot();
addEventListener('paste',e=>{
  const file=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));if(!file||!D)return;
  const open=[...document.querySelectorAll('dialog[open]')].at(-1), ours=$('act').open&&$('actbody').querySelector('.shotsteps,.shotcheck');
  if(open&&!(open===$('act')&&ours)){say('Close this window first, then paste the screenshot again');return}
  e.preventDefault();importShot(file);
});

// where this gear goes in a loadout: the places that can hold it
const shotBound=r=>!!lend(r.cat,r.item,item)?.bound;
const shotRoles=r=>Object.keys(ROLES).filter(k=>isExaltedRole(k)===shotBound(r)&&ROLES[k][1].includes(r.cat));
// the n-th slot of a kind in the picture goes to the n-th of that kind on the config
function shotPairs(r,c){const nth={};return c.slots.map(s=>{const n=nth[s.kind]=(nth[s.kind]??-1)+1;return r.slots.filter(x=>x.kind===s.kind)[n]})}
// The new config, with the polarities of the picture. Where that does not show one, the slot keeps what it has now.
function shotConfig(r,entry){
  const c=fresh(r.cat,r.item), was=entry&&normalize(entry.configs[entry.active]);
  if(was)for(const k of ['valence','parts','evo','attack'])if(was[k]!==undefined)c[k]=structuredClone(was[k]); // these belong to the weapon or companion, not to its mods
  shotPairs(r,c).forEach((s,i)=>{const to=c.slots[i];if(was)to.pol=was.slots[i].pol;if(!s)return;to.id=s.id;to.rank=s.id?s.rank:0;if(s.kind!=='Arcane'&&s.pol!=null)to.pol=s.pol});
  return c;
}
// The fewest forma that turn the polarities it comes with into these. Mod slots can trade places for free.
function formaFor(c){
  const own=fresh(c.cat,c.item).slots, left=own.filter(s=>s.kind==='Mod').map(s=>s.pol);let n=0;
  c.slots.forEach((s,i)=>{if(s.kind==='Arcane')return;if(s.kind!=='Mod'){n+=s.pol!==own[i].pol;return}const k=left.indexOf(s.pol);if(k<0)n++;else left.splice(k,1)});
  return n;
}
const samePols=(a,b)=>a.slots.every((s,i)=>s.kind==='Arcane'||s.pol===b.slots[i].pol);
// ask something about a config as if it were the open one
function asOpen(config,entry,ask){
  const k=shotRoles(config)[0], keep=L.items[k], was=[B,role];
  try{role=k;B=config;L.items[k]={active:0,names:[],configs:[config],reactor:entry?.reactor,forma:entry?.forma,...(entry?.shards?{shards:entry.shards}:{})};return ask()}
  finally{[B,role]=was;if(keep)L.items[k]=keep;else delete L.items[k]}
}
function shotRoom(config,entry){ // [left, all of it], like the game
  return asOpen(config,entry,()=>{const cost=config.slots.map(drain), all=ownCapacity()+builtIn()-cost.reduce((n,d)=>n+Math.min(0,d),0);return [all-cost.reduce((n,d)=>n+Math.max(0,d),0),all]});
}
// the ability numbers this build gives without conditional bonuses, as the game's own panel lists them
function shotNumbers(config,entry){
  const cond=$('cond'), on=cond.checked;
  try{cond.checked=false;return asOpen(config,entry,()=>Object.fromEntries(results(config).r))}finally{cond.checked=on}
}
function shotPlaces(r){ // where it can go: the open loadout, your saved ones with this gear, or a new one
  const out=[], roles=shotRoles(r), label=k=>k.startsWith('mechgun')?', on your Necramech':'';
  for(const k of roles){const b=build(k);
    if(b?.item===r.item&&b.cat===r.cat)out.push({key:'open',role:k,entry:L.items[k],text:'The open loadout, "'+L.name+'"'+label(k)});
    else if(!b&&!shotBound(r)&&(k!=='cweapon'||swapFits(k,r.cat,lend(r.cat,r.item,item))))out.push({key:'open',role:k,...(setEntry(k,r.cat,r.item)?{entry:setEntry(k,r.cat,r.item)}:{}),text:'The open loadout, "'+L.name+'", which has no '+ROLES[k][0].toLowerCase()+' yet'})}
  if(isShared(r.cat)){ // its configs are the same in every loadout, so there is one place for them
    for(const k of roles){const e=SETS.has(setKey(k,r.item))&&!out.some(p=>p.role===k&&p.entry)&&setEntry(k,r.cat,r.item);
      if(e&&!out.some(p=>p.set===setKey(k,r.item)))out.push({key:'set',role:k,set:setKey(k,r.item),entry:e,text:'Your '+r.item+label(k)+', in every loadout that has it'})}
  }else for(const b of saved)for(const k of roles){const e=b.items?.[k], c=e?.configs?.[e.active];if(b.shared||c?.item!==r.item||c.cat!==r.cat||(out.some(p=>p.key==='open'&&p.role===k&&p.entry)&&b.name===L.name))continue;out.push({key:'saved',role:k,name:b.name,entry:e,text:'Your saved loadout "'+b.name+'"'+label(k)})}
  const had=out.filter(p=>p.entry), room=[...had,...out.filter(p=>!p.entry)].filter(p=>!p.entry||p.entry.configs.length<20);
  return [...room,{key:'new',text:'A new loadout'}];
}
// a new loadout around this gear: an exalted weapon needs the Warframe it belongs to, claws the beast that has them
function shotLoadout(r,entry){
  const it=lend(r.cat,r.item,item), keep=[L,tab,hover,pins];
  try{
    L={name:r.item,focus:'',items:{}};pins={};
    if(it.claws)equip('companion','Pets',it.claws.pet);
    if(shotBound(r)){
      const own=(l,x)=>l.exalted?.includes(x.uniqueName), pet=it.claws?D.Pets.find(x=>x.name===it.claws.pet):D.Pets.find(x=>x.bound&&ownWeapon(x)===it)||it;
      const mech=D.Necramechs.find(m=>own(m,it)), wf=D.Warframes.filter(w=>own(w,pet)).at(-1);delete L.items.companion;
      if(mech)equip('mech','Necramechs',mech.name);else if(wf)equip('frame','Warframes',wf.name);
      syncExalted();
    }
    const k=shotRoles(r).find(k=>build(k)?.item===r.item)||shotRoles(r)[0];
    if(shotBound(r)&&build(k)?.item!==r.item)throw Error('Add the Warframe it belongs to first.');
    L.items[k]=entry;return {name:L.name,focus:'',items:L.items,role:k};
  }finally{[L,tab,hover,pins]=keep;syncExalted()}
}
// how the preview lays the slots out: [column, row] for each, in whole steps
function shotView(r){
  const xs=[...new Set(r.lay.filter(s=>s[0]==='Mod').map(s=>s[1]))].sort((a,b)=>a-b), ys=[...new Set(r.lay.map(s=>s[2]))].sort((a,b)=>a-b), side=r.lay.some(([k])=>k==='Aura'||k==='Stance');
  let arc=0;return {side,cols:Math.max(5,xs.length),at:r.slots.map((s,i)=>{const l=r.lay[i];if(!l)return [5,(side?1:2)+arc++];
    if(side)return [l[0]==='Mod'?xs.indexOf(l[1])+1:l[0]==='Exilus'?3:2,l[0]==='Mod'?ys.filter(y=>y>0).indexOf(l[2])+2:1];
    return l[0]==='Exilus'?[5,3]:[xs.indexOf(l[1])+1,ys.filter(y=>r.lay.some(q=>q[0]==='Mod'&&q[2]===y)).indexOf(l[2])+2]})};
}
function checkShot(cv,r){
  const d=el('div',null,'shotcheck'), head=el('div',null,'shothead'), grid=el('div',null,'shotgrid'), tip=el('p','','dim shottip'), nums=el('div',null,'shotnums'), msg=el('p');msg.setAttribute('role','status');
  const gear=el('select'), name=el('input'), where=el('select'), forma=el('input'), others=el('label',null,'shotothers'), both=el('input');let places=[], counted=null, view=null;
  const field=(label,node)=>{const l=el('label',label);l.append(node);head.append(l)}, key=(c,n)=>c+'|'+n;
  const kind=c=>isPet(c)?'Companion':c==='SentinelWeapons'?'Companion weapon':ROLES[Object.keys(ROLES).find(k=>ROLES[k][1][0]===c&&!isExaltedRole(k))]?.[0]||c, kinds=[...new Set(r.cats.map(kind))];
  const list=c=>{const l=pickable(c);return c===r.cat&&!l.some(x=>x.name===r.item)?[lend(r.cat,r.item,item),...l]:l}; // an exalted weapon is not on the list you pick from
  for(const k of kinds){const opts=r.cats.filter(c=>kind(c)===k).flatMap(c=>list(c).map(x=>new Option(x.name,key(c,x.name)))).sort((a,b)=>a.text.localeCompare(b.text));if(kinds.length<2)gear.append(...opts);else{const g=el('optgroup');g.label=k;g.append(...opts);gear.append(g)}}
  gear.value=key(r.cat,r.item);name.maxLength=30;name.value=r.name;name.placeholder='From screenshot';
  field(kinds.length>1?'Gear':kinds[0],gear);field('Config name',name);field('Add it to',where);field('Forma used',forma);
  forma.type='number';forma.min=0;forma.max=999;forma.title='The fewest forma that give these polarities. The game shows your real count next to the name.';forma.oninput=()=>{counted=forma.value;count()};
  both.type='checkbox';both.checked=true;both.onchange=()=>count();others.append(both,el('span'));
  if(!r.itemSure){gear.classList.add('look');gear.title='The screenshot does not say which one this is'}
  const setPlaces=()=>{places=shotPlaces(r);where.replaceChildren(...places.map((p,i)=>new Option(p.text,i)))};
  const place=()=>places[where.value]||places[0];
  const cell=(s,i)=>{
    const c=el('div',null,'shotcell'), cut=el('canvas'), pickm=el('select'), row=el('div',null,'ctl'), pol=el('select',null,'shotpol'), why=el('small');
    const at=view.at[i];c.style.gridArea=at[1]+'/'+at[0];
    if(s.cut){const [x,y,w,h]=s.cut;cut.width=Math.round(w);cut.height=Math.round(h);cut.getContext('2d').drawImage(cv,x,y,w,h,0,0,cut.width,cut.height)}else{cut.width=300;cut.height=150}
    cut.setAttribute('role','img');cut.setAttribute('aria-label','From your screenshot');
    const nth=r.slots.slice(0,i+1).filter(x=>x.kind===s.kind).length, label=s.kind==='Mod'?'Mod '+nth:s.kind==='Arcane'?'Arcane '+nth:s.kind==='Stance'&&r.cat==='SentinelWeapons'?'Posture':s.kind, list=fitting(r.cat,r.item,s.kind), byId=new Map(list.map(m=>[m.uniqueName,m])), near=s.guess.filter(u=>byId.has(u));
    pickm.setAttribute('aria-label',label);
    const group=(t,ms)=>{const g=el('optgroup');g.label=t;g.append(...ms.map(m=>new Option(m.name,m.uniqueName)));return g};
    pickm.append(new Option('Empty',''),...(near.length?[group(s.riven?'Your rivens':'Closest to the picture',near.map(u=>byId.get(u)))]:[]),group('All',list));pickm.value=s.id||'';
    const settlePol=()=>{if(s.picked||s.kind==='Arcane')return;const p=slotPol(s.seen,s.id&&byId.get(s.id));s.pol=p;s.polCheck=p===null||s.seen.sure===false};
    pol.setAttribute('aria-label',label+', polarity of the slot');pol.append(...polsFor({cat:r.cat,item:r.item}).map(p=>new Option(p==='universal'?'Omni':p?polTitle(p):'No polarity',p)));
    pol.onchange=()=>{s.pol=pol.value;s.picked=true;s.polCheck=false;paint();count()};
    const paint=()=>{const m=s.id&&byId.get(s.id), max=m?m.levelStats.length-1:0;settlePol();
      if(s.kind!=='Arcane'){const c=shotConfig(r,place().entry);pol.value=s.pol??c.slots[shotPairs(r,c).indexOf(s)]?.pol??'';pol.classList.toggle('look',s.polCheck)}
      c.classList.toggle('look',!!(s.check||s.polCheck));why.textContent=s.check&&s.why?s.why:s.polCheck?'Check the polarity':'';
      const less=btn('\u2212',()=>{s.rank=Math.max(0,s.rank-1);s.check=false;paint();count()}), more=btn('+',()=>{s.rank=Math.min(max,s.rank+1);s.check=false;paint();count()});
      less.setAttribute('aria-label',label+', lower rank');more.setAttribute('aria-label',label+', higher rank');less.disabled=!s.rank;more.disabled=s.rank>=max;
      row.replaceChildren(...(m?[less,el('small','Rank '+s.rank+'/'+max),more]:[el('small',label+(s.check?'':', empty'),'dim')]),...(s.kind==='Arcane'?[]:[pol]))};
    pickm.onchange=()=>{s.id=pickm.value||null;s.rank=s.id?byId.get(s.id).levelStats.length-1:0;s.check=false;paint();count()};
    c.append(cut,pickm,row,why);paint();s.paint=paint;return c;
  };
  const twice=()=>{const ids=r.slots.filter(s=>s.kind).map(s=>find(s.id)).filter(Boolean);return lend(r.cat,r.item,()=>ids.find((m,i)=>ids.findIndex(x=>same(x,m))<i))};
  const add=btn('Add as a new config',()=>keep(),'primary');
  const count=()=>{
    const n=r.slots.filter(s=>s.kind&&(s.check||s.polCheck)).length+!r.itemSure, dup=twice(), p=place();add.disabled=!!dup;
    msg.className='shotmsg'+(n||dup?' warn':'');
    msg.textContent=dup?dup.name+' is there twice, or next to one it does not go with.':!r.itemSure&&n===1?'Is it a '+r.item+'? The screenshot only shows the name you gave it.':n?(n>1?n+' spots are outlined in gold. Check them':'One spot is outlined in gold. Check it')+' against your screenshot.':'Everything was read clearly. A quick look is still a good idea.';
    const c=shotConfig(r,p.entry), need=formaFor(c), rest=(p.entry?.configs||[]).filter(x=>!samePols(normalize(x),c));
    if(counted===null)forma.value=Math.max(need,p.entry?.forma||0);
    const entry={...p.entry,forma:+forma.value||0};
    others.hidden=!rest.length;const over=rest.filter(x=>shotRoom({...normalize(x),slots:normalize(x).slots.map((s,i)=>({...s,pol:c.slots[i].pol}))},entry)[0]<0).length;
    others.lastChild.textContent='Put these polarities on the other '+(rest.length>1?rest.length+' configs':'config')+' there too. In the game all configs share them.'+(over?' '+(over>1?over+' of them go':rest.length>1?'One of them goes':'It goes')+' over capacity with these.':'');
    nums.replaceChildren();const keys=Object.keys(r.stats);if(!keys.length&&!r.room)return;
    const got=keys.length?shotNumbers(c,entry):{}, room=shotRoom(c,entry), t=el('table'), h=el('tr');h.append(el('th',''),el('th','Game'),el('th','Here'));t.append(h);let off=0;
    for(const k of keys){const tr=el('tr'), v=parseInt(got[k]), ok=Math.abs(v-r.stats[k])<=1;if(!ok)off++;tr.append(el('td',k.replace('Ability ','')),el('td',r.stats[k]+'%'),el('td',v+'%',ok?'buff':'nerf'));t.append(tr)}
    let wrong=false;if(r.room){wrong=room.some((v,i)=>v!==r.room[i]);const tr=el('tr');tr.append(el('td','Capacity'),el('td',r.room.join('/')),el('td',room.join('/'),wrong?'nerf':'buff'));t.append(tr)}
    nums.append(t,wrong?el('p',r.slots.some(s=>s.riven&&!s.id)?'Capacity differs because the riven is missing.':'Capacity differs: check the polarities and ranks.'):
      el('p',off?r.room?'Capacity fits, so the difference is most likely Archon shards this build does not have yet.':'Different: a wrong rank, or Archon shards this build does not have yet.':keys.length?'These match your screenshot.':'The mods, ranks and polarities add up.',off?'':'dim'));
  };
  const draw=()=>{
    view=shotView(r);grid.classList.toggle('flat',!view.side);grid.style.setProperty('--cols',view.cols);
    tip.textContent=r.cat==='Warframes'?'Archon shards and abilities are not read.':partsOf(r)?'Parts are not read.':isSuit(r.cat)||isPet(r.cat)||r.cat==='SentinelWeapons'||shotBound(r)?'':'Incarnon evolutions and Valence bonuses are not read.';
    grid.replaceChildren(msg,tip,nums,...r.slots.map((s,i)=>s.kind&&cell(s,i)).filter(Boolean));count()};
  gear.onchange=()=>{
    const [c,...n]=gear.value.split('|');r.cat=c;r.item=n.join('|');gear.classList.remove('look');r.itemSure=true;r.told=!!r.said;
    const kinds=shotKinds(r.cat,r.item,r.lay);r.slots.forEach((s,i)=>s.kind=kinds[i]||null);
    for(const s of r.slots)if(s.id&&s.kind&&!fitting(r.cat,r.item,s.kind).some(m=>m.uniqueName===s.id)){s.id=null;s.rank=0;s.check=true;s.why='Does not fit this one'}counted=null;setPlaces();draw()};
  where.onchange=()=>{r.slots.forEach(s=>s.kind&&s.paint());count()};
  const keep=async()=>{
    const p=place(), c=shotConfig(r,p.entry), title=name.value.trim().slice(0,30)||'From screenshot', used=Math.max(0,Math.min(999,Math.round(+forma.value)||0));add.disabled=true;
    if(r.said){const o=shotNamed();o[r.said]=[r.cat,r.item];stored('shotnames',JSON.stringify(o))}
    const first={active:0,names:[title],configs:[c],forma:used};
    // a forma is on the item, so its other configs get the same polarities, unless you said no
    const put=e=>{if(both.checked&&!others.hidden)e.configs=e.configs.map(x=>{const n=normalize(x);n.slots.forEach((s,i)=>s.pol=c.slots[i].pol);return n});e.forma=used;e.names=Array.isArray(e.names)?e.names:[];e.configs.push(c);e.names[e.configs.length-1]=title;e.active=e.configs.length-1};
    try{
      if(p.key==='open'){ // saved straight away, unless that would also save other changes you have not kept yet
        const clean=!dirty()&&!L.shared&&saved.some(b=>b.name===L.name);
        if(p.entry)put(L.items[p.role]=L.items[p.role]||p.entry);else L.items[p.role]=first;
        closeAct();openUpgrade(p.role);
        if(clean){try{await saveOpen();markClean();say('Added "'+title+'" and saved '+L.name)}catch(x){say('Added "'+title+'", but it could not be saved: '+x.message)}}
        else say('Added "'+title+'". Click Save to keep it');
        return;
      }
      if(p.key==='set'){put(p.entry);await saveSet(p.role,p.entry,true);await loadSaved();closeAct();say('Added "'+title+'" to your '+r.item+'. It is there in every loadout that has it');return}
      let done, to=p.role;
      if(p.key==='new'){const {role,...b}=shotLoadout(r,first);to=role;done=await post('/api/add',b)}
      else{const b=structuredClone(saved.find(b=>b.name===p.name));put(b.items[to]);done=await post('/api/save',b)}
      const busy=dirty();await loadSaved();closeAct();
      if(!busy){open_(saved.find(b=>b.name===done.name));markClean();remember(done.name);openUpgrade(to)}
      say('Added "'+title+'" to '+done.name+(busy?'. Your open loadout has unsaved changes, so it stays open. Pick '+done.name+' from Load saved':''));
    }catch(e){msg.className='shotmsg bad';msg.textContent='Could not add it: '+e.message;add.disabled=false}
  };
  d.append(head,others,grid);setPlaces();
  screen('Check your build','',d,[btn('Cancel',closeAct),add]);$('act').classList.add('shotwin');draw();typedIn.add($('act')); // a stray click outside does not throw the reading away
}
