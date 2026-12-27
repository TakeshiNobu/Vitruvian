// A weapon's Incarnon evolution tree from a screenshot. No text reader: the picks are told by their icons.
// evoicons.json has a 32 x 32 outline of every perk's icon and which weapon has which (made from the wiki's copies of the game's icons). It is only loaded for a tree.
// The tree is a ring: the form in a diamond on top, then a pale disc for every evolution, clockwise. All sizes are in distances from the middle of the ring to a disc's.
const TREEICON=[.48,.5,.52,.54,.56], ring8=r=>[0,1,2,3,4,5,6,7].map(i=>[r*Math.sin((i+.5)*Math.PI/4),r*Math.cos((i+.5)*Math.PI/4)]), TREEIN=ring8(.285), TREEOUT=ring8(.5);
const TREETOP=[[.15,.15],[-.15,.15],[.15,-.15],[-.15,-.15]], TREEAIR=[[0,-.52],[.36,-.36],[-.36,-.36],[-.52,0]];
const treeSpot=(t,k)=>[t.x+t.r*Math.sin(k/t.n*2*Math.PI),t.y-t.r*Math.cos(k/t.n*2*Math.PI)];
function findTree(cv){
  const f=Math.min(1,900/cv.width), c=el('canvas');c.width=Math.round(cv.width*f);c.height=Math.round(cv.height*f);
  const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(cv,0,0,c.width,c.height);
  const {width:W,height:H}=c, d=g.getImageData(0,0,W,H).data, v=new Uint8Array(W*H);for(let i=0;i<v.length;i++)v[i]=.3*d[i*4]+.6*d[i*4+1]+.1*d[i*4+2];
  const near=(x,y,r,pts)=>{let n=0;for(const [a,b] of pts){const i=Math.round(x+a*r), j=Math.round(y+b*r);if(i>=0&&j>=0&&i<W&&j<H)n+=v[j*W+i]}return n/pts.length};
  const score=(t,least)=>{let low=999, sum=0;for(let k=t.n-1;k>=0;k--){const [x,y]=treeSpot(t,k), n=k?near(x,y,t.r,TREEIN)-near(x,y,t.r,TREEOUT):near(x,y,t.r,TREETOP)-near(x,y,t.r,TREEAIR);if(n<least)return 0;low=Math.min(low,n);sum+=n}return low+sum/t.n/5};
  let best={s:0};
  for(const n of [5,4])for(let r=20;r<Math.min(W,H)*.42;r*=1.05)for(let y=1.3*r;y<H-1.1*r;y+=.07*r)for(let x=1.3*r;x<W-1.3*r;x+=.07*r){const t={n,r,x,y}, s=score(t,40);if(s>best.s)best={...t,s}}
  if(!best.s)return null;
  for(const step of [.03,.012])for(const o=best,ks=[-1,0,1],as=[-2,-1,0,1,2];;){for(const k of ks)for(const a of as)for(const b of as){const t={n:o.n,r:o.r*(1+k*step),x:o.x+a*step*o.r,y:o.y+b*step*o.r}, s=score(t,40);if(s>best.s)best={...t,s}}break}
  return {n:best.n,r:best.r/f,x:best.x/f,y:best.y/f,s:best.s};
}
let evoArt=null;
async function treeArt(){
  if(evoArt)return evoArt;
  const j=await(await fetch('/evoicons.json')).json(), c=el('canvas');c.width=c.height=32;const g=c.getContext('2d');
  const icons=j.icons.map(s=>{const bits=atob(s), m=new Float32Array(1024), o=new Float32Array(1024);for(let i=0;i<1024;i++)m[i]=bits.charCodeAt(i>>3)>>(7-i%8)&1;
    for(let y=0;y<32;y++)for(let x=0;x<32;x++){let n=0, w=0;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const p=x+a, q=y+b, k=(a?.35:1)*(b?.35:1);w+=k;if(p>=0&&q>=0&&p<32&&q<32)n+=k*m[q*32+p]}o[y*32+x]=n/w} // edges as soft as in a picture
    return flat(o)});
  return evoArt={icons,weapons:j.weapons};
}
function flat(v){let m=0, s=0;for(const x of v)m+=x;m/=v.length;for(const x of v)s+=(x-m)**2;s=Math.sqrt(s)||1;return v.map(x=>(x-m)/s)}
// how well each icon fits each disc: a list per evolution
async function readTree(cv,t){
  const {icons,weapons}=await treeArt(), c=el('canvas');c.width=c.height=32;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';
  const half=el('canvas'), k=Math.min(1,80/(t.r*.54)), side=Math.ceil(t.r*.8*k);half.width=half.height=side;const h=half.getContext('2d');h.imageSmoothingQuality='high'; // a very large picture is made smaller first
  const discs=[], sizes=TREEICON.map(()=>0);
  for(let n=1;n<t.n;n++){const [x,y]=treeSpot(t,n), each=TREEICON.map(()=>new Float32Array(icons.length).fill(-1));h.clearRect(0,0,side,side);h.drawImage(cv,x-.4*t.r,y-.4*t.r,.8*t.r,.8*t.r,0,0,side,side);
    for(const [z,size] of TREEICON.entries())for(const a of [-.025,-.012,0,.012,.025])for(const b of [-.025,-.012,0,.012,.025]){const at=o=>(.4+o-size/2)/.8*side, w=size/.8*side;g.drawImage(half,at(a),at(b),w,w,0,0,32,32);
      const d=g.getImageData(0,0,32,32).data, v=new Float32Array(1024);for(let i=0;i<1024;i++)v[i]=-(.3*d[i*4]+.6*d[i*4+1]+.1*d[i*4+2]);const q=flat(v);
      icons.forEach((m,j)=>{let s=0;for(let i=0;i<1024;i++)s+=q[i]*m[i];if(s>each[z][j])each[z][j]=s})}
    each.forEach((f,z)=>sizes[z]+=Math.max(...f));discs.push({each,cut:[x-.42*t.r,y-.42*t.r,.84*t.r,.84*t.r]})}
  const z=sizes.indexOf(Math.max(...sizes));for(const q of discs)q.fit=q.each[z]; // one size for the whole tree
  const fits=Object.entries(weapons).filter(([,w])=>w.length===discs.length).map(([name,w])=>({name,n:w.reduce((s,row,i)=>s+Math.max(0,...row.map(j=>j<0?0:discs[i].fit[j])),0)/w.length})).sort((a,b)=>b.n-a.n);
  return fits[0]?.n>.42?{discs,fits,weapons}:null;
}
// the pick in one evolution of this weapon: {perk, same, check}
function treePick(r,weapon,i){
  const row=r.weapons[weapon][i], perks=EVOS[weapon].t[i+1], all=perks.map((p,j)=>({perk:p[0],icon:row[j],n:row[j]<0?0:r.discs[i].fit[row[j]]})).sort((a,b)=>b.n-a.n), [a]=all;
  if(a.n<.4)return {perk:'',same:[],check:true};
  const same=all.filter(x=>x.icon===a.icon).map(x=>x.perk), next=all.find(x=>x.icon!==a.icon);
  return {perk:a.perk,same,check:same.length>1||a.n<.5||a.n-(next?.n||0)<.04};
}
function checkTree(cv,r){
  const d=el('div',null,'shotcheck'), head=el('div',null,'shothead two'), grid=el('div',null,'geargrid'), msg=el('p',null,'shotmsg'), where=el('select'), places=[];msg.setAttribute('role','status');
  const fit=name=>r.fits.find(x=>x.name===name)?.n||0, top=r.fits[0].n, near=n=>fit(n)>top-.02;
  const scan=items=>{for(const [role,e] of Object.entries(items||{})){const c=e?.configs?.[e.active];if(c&&evoData(c)&&okBuild(c)&&r.weapons[c.item]?.length===r.discs.length)places.push({role,item:c.item,entry:e,text:c.item+', in the open loadout'})}};
  scan(L.items);
  // the weapons you have that are not in the open loadout: evolutions are on the weapon, so no loadout matters
  for(const [k,e] of SETS){const c=e.configs[0];if(evoData(c)&&r.weapons[c.item]?.length===r.discs.length&&!places.some(p=>p.item===c.item))places.push({role:setRole(k,Object.keys(ROLES).find(x=>ROLES[x][1].includes(c.cat))),name:k,item:c.item,entry:e,text:c.item+', your configs'})}
  if(!places.length){const names=r.fits.filter(x=>near(x.name)).map(x=>x.name);return askShot('That is an Incarnon evolution tree'+(names.length<5?', most likely of the '+names.join(' or the '):'')+'. Put the weapon in your loadout first, then paste the picture again.')}
  places.sort((a,b)=>near(b.item)-near(a.item)||!!a.name-!!b.name);
  where.append(...places.map((p,i)=>new Option(p.text,i)));const label=el('label','Which weapon is it?');label.append(where);head.append(label);
  const place=()=>places[where.value]||places[0];let picks=[];
  const count=()=>{const n=picks.filter(p=>p.check).length, off=!near(place().item);msg.className='shotmsg'+(n||off?' warn':'');
    msg.textContent=(off?'These icons do not look like the ones of the '+place().item+'. ':'')+(n?(n>1?n+' picks are':'One pick is')+' outlined in gold. Check '+(n>1?'them':'it')+' against your screenshot.':off?'':'Every pick was read clearly.')};
  const paint=()=>{const {item}=place();picks=r.discs.map((_,i)=>treePick(r,item,i));grid.replaceChildren(...r.discs.map((q,i)=>{
    const p=picks[i], c=el('div',null,'shotcell'), cut=el('canvas'), pick=el('select'), note=el('small'), [x,y,w,h]=q.cut, perks=EVOS[item].t[i+1];
    cut.width=Math.round(w);cut.height=Math.round(h);cut.getContext('2d').drawImage(cv,x,y,w,h,0,0,cut.width,cut.height);cut.setAttribute('role','img');cut.setAttribute('aria-label','From your screenshot');
    pick.setAttribute('aria-label','Evolution '+ROMAN[i+1]);pick.append(new Option('Nothing picked',''),...perks.map(k=>new Option(k[0],k[0])));pick.value=p.perk;
    const show=()=>{c.classList.toggle('look',p.check);note.textContent=p.check&&p.same.length>1?'The game uses this icon for '+p.same.join(' and ')+'. Pick yours.':perks.find(k=>k[0]===p.perk)?.[1].map(l=>l[0]).join(' ')||''};
    pick.onchange=()=>{p.perk=pick.value;p.check=false;show();count()};c.append(el('small','Evolution '+ROMAN[i+1],'dim'),cut,pick,note);show();return c}));count()};
  where.onchange=paint;paint();
  const add=btn('Use these picks',async()=>{
    add.disabled=true;const p=place(), clean=!dirty()&&!L.shared&&saved.some(b=>b.name===L.name), change={on:true};picks.forEach((x,i)=>change[i+2]=x.perk);
    try{
      if(!p.name){setEvo(p.role,change);closeAct();if(!$('incarnon').hidden)renderEvo();else if(!$('upgrade').hidden)render();else renderArsenal();
        if(clean){await saveOpen();markClean();say('Evolutions saved on '+p.item)}else say('Evolutions are set on '+p.item+'. Click Save to keep them');return}
      const e=setEntry(p.role,p.entry.configs[0].cat,p.item);for(const c of e.configs)c.evo={...(c.evo&&typeof c.evo==='object'?c.evo:{}),...change};
      await saveSet(p.role,e,true);await loadSaved();closeAct();say('Evolutions saved on '+p.item);
    }catch(e){if($('act').open){msg.className='shotmsg bad';msg.textContent='Could not save them: '+e.message;add.disabled=false}else say('The evolutions are set, but could not be saved: '+e.message)}
  },'primary');
  d.append(head,msg,grid,el('p','Evolutions belong to the weapon, so every config of it gets them.','dim'));
  screen('Check your evolutions','',d,[btn('Cancel',closeAct),add]);$('act').classList.add('shotwin');typedIn.add($('act'));
}
