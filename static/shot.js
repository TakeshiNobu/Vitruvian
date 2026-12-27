// Builds from a picture: paste a screenshot of the game's mod screen and get a new config. Warframes only for now.
// The picture is one the player took. It never leaves this computer: Windows' own text reader gives the words (src/ocr.rs), the rest happens here,
// and nothing runs until a picture is pasted or picked.
// 1. read the whole picture and find the slots, 2. cut out every name, enlarge it and read again, 3. count the rank dots, 4. show it all for a check.

// The mod screen, measured on a 3440 x 1440 screenshot. Everything is in slot widths (from one slot's middle to the next), so any size works.
const SHOT={row:.555, // height from one row of slots to the next
  cap:[-2.48,-.555], search:1.571, // "CAPACITY" and "SEARCH..." on the left: left edge, height, both from the top row's names
  arcane:[3.993,.061,.959], // the arcane column, and the heights of its two names
  dots:[.19,.0494], stones:[.083,.0686]}; // rank marks: distance under the name, and from one to the next
const SHOTMAX=40e6; // pixels
const NOSLOTS='No Warframe build found in that picture. Open Upgrade on your Warframe in the game and take the screenshot there, with the whole screen in it.';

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
// fits() asks about the gear on the mod screen, so lend it this frame for a moment
function fitting(frame,kind){const was=B;B={cat:'Warframes',item:frame,slots:[]};
  try{return (kind==='Arcane'?ARC:MODS).filter(m=>fits(m,kind))}finally{B=was}}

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
// columns and rows of the ten slots: aura and exilus on top, then two rows of four
const SHOTSLOTS=[[1,0],[2,0],...[1,2].flatMap(r=>[0,1,2,3].map(c=>[c,r]))];
// the size and place that suit all of these: [{at: the middle of a name}, its slot]
function settle(on){
  const suit=on=>{const avg=f=>on.reduce((s,x)=>s+f(x),0)/on.length, u=x=>x[1][0], v=x=>x[1][1]*SHOT.row, [mx,my,mu,mv]=[x=>x[0].at[0],x=>x[0].at[1],u,v].map(avg);
    const over=on.reduce((s,x)=>s+(x[0].at[0]-mx)*(u(x)-mu)+(x[0].at[1]-my)*(v(x)-mv),0), under=on.reduce((s,x)=>s+(u(x)-mu)**2+(v(x)-mv)**2,0);
    if(under<1)return null;const p=over/under, g={p,x:mx-mu*p,y:my-mv*p};
    return {g,off:Math.sqrt(avg(x=>(x[0].at[0]-g.x-u(x)*p)**2+(x[0].at[1]-g.y-v(x)*p)**2))/p}};
  let now=suit(on), left=on;
  while(now?.off>.006&&left.length>4){ // a name that was only half read has its middle in the wrong place
    const less=left.map((_,i)=>left.filter((_,j)=>j!==i)).map(l=>[suit(l),l]).filter(x=>x[0]).sort((a,b)=>a[0].off-b[0].off)[0];
    if(!less||less[0].off>.6*now.off)break;[now,left]=less}
  return now?.g;
}
function findSlots(lines){
  const word=(w,from=lines)=>{for(const l of from)for(const [i,x] of l.words.entries()){const y=l.words[i+1]; // one word is sometimes read as two
    if(alike(letters(x.text),w)>=.75)return x;if(y&&alike(letters(x.text+y.text),w)>=.8)return around([x,y])}};
  const cap=word('capacity'), search=word('search'), floor=(search||word('rank',lines.filter(l=>!/bonus/i.test(l.text)&&(!cap||l.y>cap.y+4*cap.h))))?.y??Infinity;
  // names that can be read right away; the mods under the search box are the collection, not the build
  const seen=lines.filter(l=>l.y+l.h<floor).map(l=>{const t=letters(l.text);if(t.length<4)return null;
    const m=shotNames().find(x=>alike(t,x.key)>=.82);return m&&{at:mid(l),aura:m.aura}}).filter(Boolean);
  const tries=[];
  if(cap&&search&&search.y>cap.y+cap.h*5){const p=(mid(search)[1]-mid(cap)[1])/(SHOT.search-SHOT.cap[1]);
    tries.push({p,x:cap.x-SHOT.cap[0]*p,y:mid(cap)[1]-SHOT.cap[1]*p,n:3})}
  for(const a of seen)for(const b of seen)for(const [ca,ra] of SHOTSLOTS)for(const [cb,rb] of SHOTSLOTS){
    if(a.aura!==(ca===1&&!ra)||b.aura!==(cb===1&&!rb)||cb<=ca)continue; // from two names side by side, when the left panel was cut off
    const p=(b.at[0]-a.at[0])/(cb-ca);if(p<60||Math.abs(b.at[1]-a.at[1]-(rb-ra)*SHOT.row*p)>.05*p)continue;
    tries.push({p,x:a.at[0]-ca*p,y:a.at[1]-ra*SHOT.row*p,n:0})}
  let best=null;
  for(const t of tries){
    const on=[];for(const s of seen){const c=(s.at[0]-t.x)/t.p, r=(s.at[1]-t.y)/t.p/SHOT.row, i=SHOTSLOTS.findIndex(([a,b])=>Math.abs(a-c)<.13&&Math.abs(b-r)<.2);if(i>=0)on.push([s,SHOTSLOTS[i],s.aura===!i])}
    const n=t.n+on.reduce((k,x)=>k+(x[2]?1:-2),0);if(!best||n>best.n)best={...t,n,on};
  }
  if(!best||best.n<2)return null;
  const on=best.on.filter(x=>x[2]);
  if(on.length>2)Object.assign(best,settle(on));
  return {...best,cap,search};
}
let shotKnown=null;
function shotNames(){
  if(shotKnown?.of!==MODS)shotKnown={of:MODS,list:MODS.filter(m=>/^(AURA|WARFRAME)$/.test((m.compatName||'').trim())||m.type==='Warframe Mod').map(m=>({key:letters(m.name),aura:(m.compatName||'').trim()==='AURA'}))};
  return shotKnown.list;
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
    for(let i=0;i<v.length;i++)v[i]=Math.max(d[i*4],d[i*4+1]);
    const s=v.slice().sort(), dark=s[s.length>>1]<128, at=q=>s[Math.floor(q*(s.length-1))], lo=dark?at(.7):at(.005), hi=dark?at(.995):at(.5), span=Math.max(24,hi-lo);
    for(let i=0;i<v.length;i++){const t=Math.max(0,Math.min(1,(v[i]-lo)/span)), q=dark?255*(1-t):255*t;d[i*4]=d[i*4+1]=d[i*4+2]=q;d[i*4+3]=255}
    g.putImageData(im,c.sx,c.sy)}
  return out;
}
async function readCells(cv,cells,k){
  const lines=await readWords(namesSheet(cv,cells,k));
  for(const c of cells){c.lines=[];
    for(const l of lines){const inside=l.words.filter(w=>{const [x,y]=mid(w);return x>=c.sx&&x<c.sx+c.w*k&&y>=c.sy&&y<c.sy+c.h*k&&(!c.kind||/[a-z]/i.test(w.text))});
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
const SHOTPOL={mark:.072, empty:[.371,-.139], bubble:[.509,-.3], cost:[.28,.37,-.165,-.12]};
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
function lineUp(cv,g){
  const f=Math.min(1,110/g.p), small=el('canvas');small.width=Math.round(cv.width*f);small.height=Math.round(cv.height*f);
  const c=small.getContext('2d',{willReadFrequently:true});c.imageSmoothingQuality='high';c.drawImage(cv,0,0,small.width,small.height);
  const at=brightness(small,0,0,small.width,small.height), score=(x,y,p)=>SHOTSLOTS.reduce((n,[col,r])=>n+barsAt(at,x+col*p,y+r*SHOT.row*p,p).reduce((a,b)=>a+b,0),0)/SHOTSLOTS.length/4;
  let best={x:g.x*f,y:g.y*f,p:g.p*f,n:-1};const was=best;
  for(const [reach,step,grow] of [[.12,.012,.01],[.012,.004,.004]]){const o=best;
    for(let k=-3;k<=3;k++){const p=o.p*(1+k*grow);for(let a=-reach;a<=reach+1e-6;a+=step)for(let b=-reach;b<=reach+1e-6;b+=step){const x=o.x+a*o.p, y=o.y+b*o.p, n=score(x,y,p);if(n>best.n)best={x,y,p,n}}}}
  return best.n>50&&best.n>1.5*score(was.x,was.y+.06*was.p,was.p)?{...g,x:best.x/f,y:best.y/f,p:best.p/f}:g;
}
// What the picture says about a slot's polarity: {tone, pol, sure}. tone is the color of the cost: match, clash, plain, or nothing readable.
// pol is only there when a mark was read, in the bubble or on an empty slot.
function readPol(cv,cx,cy,p,filled){
  const [bx,by]=SHOTPOL.bubble.map(v=>v*p), box=pixels(cv,cx+bx-.045*p,cy+by-.045*p,.09*p,.09*p);let dark=0, lit=0, all=0;
  for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){const c=box(cx+bx+i*.009*p,cy+by+j*.009*p);all++;if(Math.max(...c)<60)dark++;else if(c[1]>110&&c[1]>1.2*c[0]&&c[1]>1.8*c[2])lit++}
  if(filled&&dark>.45*all&&lit>.08*all){const [k,fit,next]=markAt(cv,cx+bx,cy+by,p);if(fit>.6)return {pol:k,sure:fit-next>.08}}
  if(!filled){const [k,fit,next]=markAt(cv,cx+SHOTPOL.empty[0]*p,cy+SHOTPOL.empty[1]*p,p);return fit>.58?{pol:k,sure:fit>.66&&fit-next>.035}:{pol:'',sure:fit<.53}}
  const [x0,x1,y0,y1]=SHOTPOL.cost.map((v,i)=>v*p+(i<2?cx:cy)), at=pixels(cv,x0,y0,x1-x0,y1-y0), s=Math.max(1,.004*p);let match=0, clash=0, plain=0;
  for(let y=y0;y<y1;y+=s)for(let x=x0;x<x1;x+=s){const [r,g,b]=at(x,y);if(g>120&&g>1.25*r&&g>1.8*b)match++;else if(r>130&&g<.5*r&&b<.5*r)clash++;else if(Math.min(r,g)>150&&b>100)plain++}
  const most=Math.max(match,clash,plain);return {tone:most<6?'':most===match?'match':most===clash?'clash':'plain'};
}
// The slot's polarity from what was read and the mod that sits there. null when the picture does not settle it.
function slotPol(seen,m){
  if(!seen)return null;if(seen.pol!==undefined)return seen.pol;
  return seen.tone==='plain'?'':seen.tone==='match'&&m?m.polarity||null:null;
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
async function readShot(cv){
  const lines=await readWords(cv);let g=findSlots(lines);
  const all=(cats)=>cats.flatMap(c=>D[c].map(x=>({name:x.name,cat:c,x})));
  const top=lines.filter(l=>/up.?grad/i.test(l.text)||(g&&l.y<g.y-.7*g.p)).sort((a,b)=>/up.?grad/i.test(b.text)-/up.?grad/i.test(a.text))[0];
  if(!g)throw Error(top||lines.length>3?NOSLOTS:'There is nothing readable in that picture.');
  if(!(g.on.length>2))g=lineUp(cv,g);
  const place=({x,y,p})=>[...SHOTSLOTS.map(([c,r],i)=>({kind:i?i===1?'Exilus':'Mod':'Aura',cx:x+c*p,cy:y+r*SHOT.row*p,x:x+(c-.395)*p,y:y+(r*SHOT.row-.105)*p,w:.79*p,h:.215*p})),
    ...SHOT.arcane.slice(1).map(h=>({kind:'Arcane',cx:x+SHOT.arcane[0]*p,cy:y+h*p,x:x+(SHOT.arcane[0]-.42)*p,y:y+(h-.06)*p,w:.84*p,h:.19*p}))];
  let {p}=g;const cells=place(g);
  const inside=cells.filter(c=>c.x>=0&&c.y>=0&&c.x+c.w<=cv.width&&c.y+c.h<=cv.height&&c.x>=0);
  const title=top?{x:Math.max(0,top.x-.1*p),y:Math.max(0,top.y-.5*top.h),h:0}:null;
  if(title){title.w=Math.min(cv.width-title.x,2.6*p);title.h=Math.min(cv.height-title.y,2*top.h)}
  await readCells(cv,title&&title.w>9&&title.h>9?[title,...inside]:inside,Math.max(1,Math.min(3,490/p)));

  // whose build it is, what the config is called and the ability numbers
  const gear=[...all(['Warframes']),...all(['Primary','Secondary','Melee','Sentinels','Pets','SentinelWeapons','Archwing','Necramechs','Arch-Gun','Arch-Melee'])];
  const whose=from=>{const runs=new Set(), rows=[]; // the title often comes back in pieces next to each other
    for(const l of [...from].sort((a,b)=>a.x-b.x)){const r=rows.find(r=>Math.abs(mid(r)[1]-mid(l)[1])<.5*r.h&&l.x>=r.x+r.w-.05*p);if(r)Object.assign(r,around([r,l]),{text:r.text+' '+l.text});else rows.push({...around([l]),text:l.text})}
    for(const l of [...rows,...from]){const w=l.text.replace(/^.*upgrades?/i,'').replace(/[\[({].*$/,'').split(/[\s\/|]+/).filter(x=>letters(x)&&!/unranked/i.test(x));
      for(let i=0;i<Math.min(3,w.length);i++)for(let n=1;n<=w.length-i&&n<30;n++)runs.add(letters(w.slice(i,i+n).join('')))}
    let best=null;for(const t of runs)if(t.length>2)for(const o of gear){const sure=alike(t,letters(o.name))+.004*Math.min(t.length,20);if(!best||sure>best.sure)best={...o,sure}} // the longest name wins a tie: Nova Prime, not Nova
    return best};
  let who=whose([...(title?.lines||[]),...(top?lines.filter(l=>Math.abs(mid(l)[1]-mid(top)[1])<.5*top.h):[])]), name=activeTab(cv,g,lines), stats=shotStats(g,lines), room=shotCapacity(g,lines);
  if(!(who?.sure>=.84)||!name||!room||Object.keys(stats).length<4){ // thin letters on a busy background: cut those parts out too
    const part=(x0,x1,y0,y1)=>{const x=Math.max(0,g.x+x0*p), y=Math.max(0,g.y+y0*p);return {x,y,w:Math.min(cv.width,g.x+x1*p)-x,h:Math.min(cv.height,g.y+y1*p)-y}};
    const parts=[part(-4,.4,-.95,-.68),part(-.7,3.72,-.63,-.47),part(-2.56,-.85,-.45,.75),...(room?[]:[part(-2.56,-.85,-.63,-.48)])].filter(c=>c.w>20&&c.h>10);
    if(parts.length){await readCells(cv,parts,Math.max(1,Math.min(3,490/p)));
      const more=parts.flatMap(c=>c.lines), w2=whose(more.filter(l=>l.y<g.y-.65*p));if(w2&&!(who?.sure>=w2.sure))who=w2;
      name||=activeTab(cv,g,more);stats={...shotStats(g,more),...stats};room||=shotCapacity(g,more)}
  }
  if(who?.sure>=.84&&who.cat!=='Warframes')throw Error('That looks like '+who.name+'. Only Warframe builds can be read from a picture for now.');
  let frame=who?.sure>=.7&&who.cat==='Warframes'?who.name:'', frameSure=!!frame&&who.sure>=.84;
  // augments say which frame it is when the title does not
  if(!frameSure){const own=D.Warframes.map(w=>[w.name,inside.filter(c=>c.kind==='Mod').filter(c=>{const best=closest(c.lines,MODS.filter(m=>m.type==='Warframe Mod'))[0];return best?.sure>.85&&(best.m.compatName||'').trim()===w.name}).length]).sort((a,b)=>b[1]-a[1])[0];
    if(!frame&&own?.[1])frame=own[0]}
  if(!frame)frame=build('frame')?.item||D.Warframes[0].name;
  // the names are read well now, so their middles say exactly where the slots are
  const sure=inside.filter(c=>c.kind!=='Arcane').map(c=>{const n=closest(c.lines,fitting(frame,c.kind))[0];return n?.sure>=.95&&[{at:mid(around(n.lines))},SHOTSLOTS[cells.indexOf(c)]]}).filter(Boolean), exact=sure.length>3&&settle(sure);
  if(exact&&Math.abs(exact.p/p-1)<.05){p=exact.p;place(exact).forEach(({cx,cy},i)=>Object.assign(cells[i],{cx,cy,exact:true}))}
  // rank marks are counted on a smaller, softer copy: their lines are a single pixel wide in a large screenshot
  const f=Math.min(1,190/p), soft=f<1?el('canvas'):cv;
  if(f<1){soft.width=Math.round(cv.width*f);soft.height=Math.round(cv.height*f);const c=soft.getContext('2d',{willReadFrequently:true});c.imageSmoothingQuality='high';c.drawImage(cv,0,0,soft.width,soft.height)}
  const slots=cells.map(c=>readSlot([soft,f],c,p,frame,inside.includes(c)));
  // names that were unclear get a second look at another size
  const again=inside.filter(c=>slots[cells.indexOf(c)].unclear);
  if(again.length){await readCells(cv,again,Math.max(1,Math.min(2.2,330/p)));
    for(const c of again){const i=cells.indexOf(c), s=readSlot([soft,f],c,p,frame,true);if(s.sure>slots[i].sure)slots[i]=s}}
  if(!frameSure&&!slots.some(s=>s.sure>=.86))throw Error(NOSLOTS);
  for(const [i,s] of slots.entries())if(s.kind!=='Arcane'&&inside.includes(cells[i]))s.seen=readPol(cv,cells[i].cx,cells[i].cy,p,!!s.id||s.unclear);
  return {frame,frameSure,name,stats,room,slots};
}
function readSlot([soft,f],c,p,frame,seen){
  const s={kind:c.kind,id:null,rank:0,sure:0,check:!seen,why:seen?'':'Outside the picture',cut:null,guess:[]};if(!seen)return s;
  const arc=c.kind==='Arcane';
  s.cut=[c.cx-.47*p,c.cy-(arc?.205:.235)*p,.94*p,.47*p]; // the piece of the picture to show beside it
  const text=c.lines.map(l=>l.text).join(' ');
  const got=closest(c.lines,fitting(frame,c.kind));s.guess=got.slice(0,5).map(x=>x.m.uniqueName);
  // half a name is enough for a guess when no other name comes close, but it gets an outline
  if((got[0]?.sure>=.7||(got[0]?.sure>=.55&&got[0].sure-(got[1]?.sure||0)>.12))&&!(arc&&alike(letters(text),'emptyarcaneslot')>.6)){
    const {m,sure,lines}=got[0], max=m.levelStats.length-1, off=mid(around(lines))[0]-c.cx, cx=!(c.exact&&!arc)&&sure>=.95&&Math.abs(off)<.06*p?c.cx+off:c.cx; // the marks sit right under the middle of the name, or of the slot when that is known well
    const n=arc?countStones(soft,cx*f,(c.cy+(SHOT.stones[0]+(lines.length-1)*.083)*p)*f,p*f,max):countDots(soft,cx*f,c.cy*f,p*f,max);
    s.id=m.uniqueName;s.rank=n.rank;s.sure=sure;s.unclear=sure<.86;s.marks=n.v;s.check=sure<.86||!n.sure;s.why=sure<.86?'Is this the right name?':n.sure?'':'Check the rank';
  }else if(!arc&&barsAt(brightness(soft,Math.round((c.cx-.55*p)*f),Math.round((c.cy-.32*p)*f),Math.round(1.1*p*f),Math.round(.64*p*f)),c.cx*f,c.cy*f,p*f).every(v=>v>25)){ // the bars of an empty slot
  }else if(!arc&&(letters(text).length>3||countDots(soft,c.cx*f,c.cy*f,p*f,10).v.filter(v=>v>95).length>1)){
    const riven=/riven/i.test(text);s.check=s.unclear=true;s.why='Could not read this one'+(riven?'. Rivens do not go on Warframes':'')}
  return s;
}

// ---------- the check before it is added ----------
let shotTurn=0;
async function importShot(file){
  const me=++shotTurn, wait=el('div');wait.append(el('p','Reading your screenshot...'),el('p','Windows does this on your computer. The picture is not sent anywhere or kept.','dim'));
  screen('Build from a screenshot','',wait,[btn('Cancel',closeAct)]);$('act').classList.add('snug');
  const gone=()=>me!==shotTurn||!wait.isConnected||!$('act').open;
  try{const cv=await shotCanvas(file), r=await readShot(cv);if(!gone())checkShot(cv,r)}
  catch(e){if(!gone())askShot(e.message)}
}
// no picture yet, or one that did not work
function askShot(problem){
  const d=el('div'), pick=el('input');pick.type='file';pick.accept='image/*';pick.hidden=true;pick.onchange=()=>{if(pick.files[0])importShot(pick.files[0])};
  if(problem){const p=el('p',problem,'bad');p.setAttribute('role','alert');d.append(p)}
  const ol=el('ol',null,'shotsteps');for(const t of ['In the game, open Upgrade on your Warframe and pick the config you want.','Take a screenshot of the screen: Print Screen, or Windows + Shift + S.','Come back here and press Ctrl+V. That works on any page of the app.'])ol.append(el('li',t));
  d.append(ol,el('p','You check everything before it is added, and it always becomes a new config. Only Warframes for now. The picture stays on this computer.','dim'),pick);
  screen('Build from a screenshot','',d,[btn('Cancel',closeAct),btn('Pick a picture file',()=>pick.click(),'primary')]);$('act').classList.add('snug');
}
$('shotb').onclick=()=>askShot();
addEventListener('paste',e=>{
  const file=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));if(!file||!D)return;
  const open=[...document.querySelectorAll('dialog[open]')].at(-1), ours=$('act').open&&$('actbody').querySelector('.shotsteps,.shotgrid');
  if(open&&!(open===$('act')&&ours)){say('Close this window first, then paste the screenshot again');return}
  e.preventDefault();importShot(file);
});

// The new config, with the polarities of the picture. Where that does not show one, the slot keeps what it has now.
function shotConfig(r,entry){
  const c=fresh('Warframes',r.frame), was=entry&&normalize(entry.configs[entry.active]);
  c.slots.forEach((to,i)=>{const s=r.slots[i];to.id=s.id;to.rank=s.id?s.rank:0;if(s.kind!=='Arcane')to.pol=s.pol??(was?was.slots[i].pol:to.pol)});
  return c;
}
// The fewest forma that turn the polarities a Warframe comes with into these. Mod slots can trade places for free.
function formaFor(c){
  const own=fresh(c.cat,c.item).slots, left=own.filter(s=>s.kind==='Mod').map(s=>s.pol);let n=0;
  c.slots.forEach((s,i)=>{if(s.kind==='Arcane')return;if(s.kind!=='Mod'){n+=s.pol!==own[i].pol;return}const k=left.indexOf(s.pol);if(k<0)n++;else left.splice(k,1)});
  return n;
}
const samePols=(a,b)=>a.slots.every((s,i)=>s.kind==='Arcane'||s.pol===b.slots[i].pol);
// ask something about a config as if it were the open one
function asOpen(config,entry,ask){
  const keep=L.items.frame, was=[B,role];
  try{role='frame';B=config;L.items.frame={active:0,names:[],configs:[config],reactor:entry?.reactor,forma:entry?.forma,...(entry?.shards?{shards:entry.shards}:{})};return ask()}
  finally{[B,role]=was;if(keep)L.items.frame=keep;else delete L.items.frame}
}
function shotRoom(config,entry){ // [left, all of it], like the game
  return asOpen(config,entry,()=>{const cost=config.slots.map(drain), all=ownCapacity()-cost.reduce((n,d)=>n+Math.min(0,d),0);return [all-cost.reduce((n,d)=>n+Math.max(0,d),0),all]});
}
// the ability numbers this build gives without conditional bonuses, as the game's own panel lists them
function shotNumbers(config,entry){
  const cond=$('cond'), on=cond.checked;
  try{cond.checked=false;return asOpen(config,entry,()=>Object.fromEntries(results(config).r))}finally{cond.checked=on}
}
function shotPlaces(frame){ // where it can go: the open loadout, your saved ones with this Warframe, or a new one
  const out=[];
  if(L.items.frame&&build('frame').item===frame)out.push({key:'open',entry:L.items.frame,text:'The open loadout, "'+L.name+'"'});
  for(const b of saved){const e=b.items?.frame;if(b.shared||!e?.configs?.length||e.configs[e.active]?.item!==frame||(out[0]?.key==='open'&&b.name===L.name))continue;out.push({key:'saved:'+b.name,name:b.name,entry:e,text:'Your saved loadout "'+b.name+'"'})}
  const room=out.filter(p=>p.entry.configs.length<20);
  return [...room,{key:'new',text:'A new loadout'}];
}
function checkShot(cv,r){
  const d=el('div',null,'shotcheck'), head=el('div',null,'shothead'), grid=el('div',null,'shotgrid'), tip=el('p','Archon shards and abilities are not read.','dim shottip'), nums=el('div',null,'shotnums'), msg=el('p');msg.setAttribute('role','status');
  const frame=el('select'), name=el('input'), where=el('select'), forma=el('input'), others=el('label',null,'shotothers'), both=el('input');let places=[], counted=null;
  const field=(label,node)=>{const l=el('label',label);l.append(node);head.append(l)};
  frame.append(...pickable('Warframes').map(x=>new Option(x.name,x.name)));frame.value=r.frame;name.maxLength=30;name.value=r.name;name.placeholder='From screenshot';
  field('Warframe',frame);field('Config name',name);field('Add it to',where);field('Forma used',forma);
  forma.type='number';forma.min=0;forma.max=999;forma.title='The fewest forma that give these polarities. The game shows your real count next to the name.';forma.oninput=()=>{counted=forma.value};
  both.type='checkbox';both.checked=true;both.onchange=()=>count();others.append(both,el('span'));
  if(!r.frameSure){frame.classList.add('look');frame.title='The name was hard to read. Is this the right Warframe?'}
  const setPlaces=()=>{places=shotPlaces(r.frame);where.replaceChildren(...places.map(p=>new Option(p.text,p.key)))};
  const place=()=>places.find(p=>p.key===where.value)||places[0];
  const cell=(s,i)=>{
    const c=el('div',null,'shotcell'), cut=el('canvas'), pickm=el('select'), row=el('div',null,'ctl'), pol=el('select',null,'shotpol'), why=el('small');
    c.style.gridArea=s.kind==='Arcane'?(i-9)+'/5':(SHOTSLOTS[i][1]+1)+'/'+(SHOTSLOTS[i][0]+1);
    if(s.cut){const [x,y,w,h]=s.cut;cut.width=Math.round(w);cut.height=Math.round(h);cut.getContext('2d').drawImage(cv,x,y,w,h,0,0,cut.width,cut.height)}else{cut.width=300;cut.height=150}
    cut.setAttribute('role','img');cut.setAttribute('aria-label','From your screenshot');
    const label=s.kind==='Mod'?'Mod '+(i-1):s.kind==='Arcane'?'Arcane '+(i-9):s.kind, list=fitting(r.frame,s.kind), byId=new Map(list.map(m=>[m.uniqueName,m])), near=s.guess.filter(u=>byId.has(u));
    pickm.setAttribute('aria-label',label);
    const group=(t,ms)=>{const g=el('optgroup');g.label=t;g.append(...ms.map(m=>new Option(m.name,m.uniqueName)));return g};
    pickm.append(new Option('Empty',''),...(near.length?[group('Closest to the picture',near.map(u=>byId.get(u)))]:[]),group('All',list));pickm.value=s.id||'';
    const settle=()=>{if(s.picked||s.kind==='Arcane')return;const p=slotPol(s.seen,s.id&&byId.get(s.id));s.pol=p;s.polCheck=p===null||s.seen.sure===false};
    pol.setAttribute('aria-label',label+', polarity of the slot');pol.append(...POL.filter(p=>p!=='penjaga').map(p=>new Option(p==='universal'?'Omni':p?polTitle(p):'No polarity',p)));
    pol.onchange=()=>{s.pol=pol.value;s.picked=true;s.polCheck=false;paint();count()};
    const paint=()=>{const m=s.id&&byId.get(s.id), max=m?m.levelStats.length-1:0;settle();
      if(s.kind!=='Arcane'){pol.value=s.pol??shotConfig(r,place().entry).slots[i].pol;pol.classList.toggle('look',s.polCheck)}
      c.classList.toggle('look',!!(s.check||s.polCheck));why.textContent=s.check&&s.why?s.why:s.polCheck?'Check the polarity':'';
      const less=btn('\u2212',()=>{s.rank=Math.max(0,s.rank-1);s.check=false;paint();count()}), more=btn('+',()=>{s.rank=Math.min(max,s.rank+1);s.check=false;paint();count()});
      less.setAttribute('aria-label',label+', lower rank');more.setAttribute('aria-label',label+', higher rank');less.disabled=!s.rank;more.disabled=s.rank>=max;
      row.replaceChildren(...(m?[less,el('small','Rank '+s.rank+'/'+max),more]:[el('small',label+(s.check?'':', empty'),'dim')]),...(s.kind==='Arcane'?[]:[pol]))};
    pickm.onchange=()=>{s.id=pickm.value||null;s.rank=s.id?byId.get(s.id).levelStats.length-1:0;s.check=false;paint();count()};
    c.append(cut,pickm,row,why);paint();s.paint=paint;return c;
  };
  const twice=()=>{const ids=r.slots.map(s=>find(s.id)).filter(Boolean);return ids.find((m,i)=>ids.findIndex(x=>same(x,m))<i)};
  const add=btn('Add as a new config',()=>keep(),'primary');
  const count=()=>{
    const n=r.slots.filter(s=>s.check||s.polCheck).length+!r.frameSure, dup=twice(), p=place();add.disabled=!!dup;
    msg.className='shotmsg'+(n||dup?' warn':'');
    msg.textContent=dup?dup.name+' is there twice. A Warframe takes it once.':n?(n>1?n+' spots are outlined in gold. Check them':'One spot is outlined in gold. Check it')+' against your screenshot.':'Everything was read clearly. A quick look is still a good idea.';
    const c=shotConfig(r,p.entry), need=formaFor(c), rest=(p.entry?.configs||[]).filter(x=>!samePols(normalize(x),c));
    if(counted===null)forma.value=Math.max(need,p.entry?.forma||0);
    others.hidden=!rest.length;const over=rest.filter(x=>shotRoom({...normalize(x),slots:normalize(x).slots.map((s,i)=>({...s,pol:c.slots[i].pol}))},p.entry)[0]<0).length;
    others.lastChild.textContent='Put these polarities on the other '+(rest.length>1?rest.length+' configs':'config')+' there too. In the game all configs share them.'+(over?' '+(over>1?over+' of them go':rest.length>1?'One of them goes':'It goes')+' over capacity with these.':'');
    nums.replaceChildren();const keys=Object.keys(r.stats);if(!keys.length&&!r.room)return;
    const got=shotNumbers(c,p.entry), room=shotRoom(c,p.entry), t=el('table'), h=el('tr');h.append(el('th',''),el('th','Game'),el('th','Here'));t.append(h);let off=0;
    for(const k of keys){const tr=el('tr'), v=parseInt(got[k]), ok=Math.abs(v-r.stats[k])<=1;if(!ok)off++;tr.append(el('td',k.replace('Ability ','')),el('td',r.stats[k]+'%'),el('td',v+'%',ok?'buff':'nerf'));t.append(tr)}
    let wrong=false;if(r.room){wrong=room.some((v,i)=>v!==r.room[i]);const tr=el('tr');tr.append(el('td','Capacity'),el('td',r.room.join('/')),el('td',room.join('/'),wrong?'nerf':'buff'));t.append(tr)}
    if(wrong)nums.append(t,el('p','Capacity differs: check the polarities and ranks.'));else nums.append(t,el('p',off?r.room?'Capacity fits, so the difference is most likely Archon shards this build does not have yet.':'Different: a wrong rank, or Archon shards this build does not have yet.':'These match your screenshot.',off?'':'dim'));
  };
  const draw=()=>{grid.replaceChildren(msg,tip,nums,...r.slots.map(cell));count()};
  frame.onchange=()=>{r.frame=frame.value;frame.classList.remove('look');r.frameSure=true;for(const s of r.slots)if(s.id&&!fitting(r.frame,s.kind).some(m=>m.uniqueName===s.id)){s.id=null;s.rank=0;s.check=true;s.why='Does not fit this Warframe'}counted=null;setPlaces();draw()};
  where.onchange=()=>{r.slots.forEach(s=>s.paint());count()};
  const keep=async()=>{
    const p=place(), c=shotConfig(r,p.entry), title=name.value.trim().slice(0,30)||'From screenshot', used=Math.max(0,Math.min(999,Math.round(+forma.value)||0));add.disabled=true;
    // a forma is on the Warframe, so its other configs get the same polarities, unless you said no
    const put=e=>{if(both.checked&&!others.hidden)e.configs=e.configs.map(x=>{const n=normalize(x);n.slots.forEach((s,i)=>s.pol=c.slots[i].pol);return n});e.forma=used;e.names=Array.isArray(e.names)?e.names:[];e.configs.push(c);e.names[e.configs.length-1]=title;e.active=e.configs.length-1};
    try{
      if(p.key==='open'){ // saved straight away, unless that would also save other changes you have not kept yet
        const e=L.items.frame, clean=!dirty()&&!L.shared&&saved.some(b=>b.name===L.name);
        put(e);closeAct();openUpgrade('frame');
        if(clean){try{await post('/api/save',L);await loadSaved();markClean();say('Added "'+title+'" and saved '+L.name)}catch(x){say('Added "'+title+'", but it could not be saved: '+x.message)}}
        else say('Added "'+title+'". Click Save to keep it');
        return;
      }
      let done;
      if(p.key==='new')done=await post('/api/add',{name:r.frame,focus:'',items:{frame:{active:0,names:[title],configs:[c],forma:used}}});
      else{const b=structuredClone(saved.find(b=>b.name===p.name)), e=b.items.frame;put(e);done=await post('/api/save',b)}
      const busy=dirty();await loadSaved();closeAct();
      if(!busy){open_(saved.find(b=>b.name===done.name));markClean();remember(done.name);openUpgrade('frame')}
      say('Added "'+title+'" to '+done.name+(busy?'. Your open loadout has unsaved changes, so it stays open. Pick '+done.name+' from Load saved':''));
    }catch(e){msg.className='shotmsg bad';msg.textContent='Could not add it: '+e.message;add.disabled=false}
  };
  d.append(head,others,grid);setPlaces();
  screen('Check your build','',d,[btn('Cancel',closeAct),add]);$('act').classList.add('shotwin');draw();typedIn.add($('act')); // a stray click outside does not throw the reading away
}
