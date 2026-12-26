const {chromium}=require('playwright');
const ART='https://raw.githubusercontent.com/WFCD/warframe-items/master/data/img/';
(async()=>{
 const b=await chromium.launch(process.platform==='win32'?{channel:'msedge'}:{});
 const p=await b.newPage({viewport:{width:1600,height:960}});p.on('pageerror',e=>console.log('ERR',e.message));
 await p.goto('http://127.0.0.1:8766/');await p.waitForFunction(()=>typeof D==='object'&&D&&MODS.length&&!$('arsenal').hidden,null,{timeout:90000});
 let bad=0,all=0,flag=0,quiet=0;
 const frames=['Mesa Prime','Nova Prime','Ash','Saryn Prime','Wisp','Rhino Prime','Excalibur Umbra','Volt'];
 const sizes=[[3440,1440,1],[1920,1080,.75],[2560,1440,1],[1600,900,.625]];
 for(let n=0;n<20;n++){const [w,h,sc]=sizes[n%4], dark=n%2===(Math.floor(n/4)%2?0:1);
  const want=await p.evaluate(([f,n])=>{let s=n*7919+13;const rnd=k=>{s=(s*1103515245+12345)%2147483648;return Math.floor(s/65536)%k};
   const used=[];return {f,slots:['Aura','Exilus',...Array(8).fill('Mod'),'Arcane','Arcane'].map(k=>{let l=fitting(f,k).filter(m=>!used.some(u=>same(u,m)));const m=l[rnd(l.length)];used.push(m);const max=m.levelStats.length-1;return {k,name:m.name,id:m.uniqueName,img:m.imageName,max,rank:rnd(3)?max:rnd(max+1),r:m.rarity}})}},[frames[n%8],n]);
  const q=await b.newPage({viewport:{width:w,height:h}});
  const P=326.3*sc, X=(w/2)-(1720-1322)*sc, Y=335*sc, R=.555*P;
  const ink=dark?'#e8e4d8':'#22332b', back=dark?'#10161c':'#d6e0e0';
  const at=(x,y,css,t)=>`<div style="position:absolute;left:${x}px;top:${y}px;${css}">${t}</div>`;
  const txt=(x,y,t,px,css='')=>at(x,y,`transform:translateY(-50%);white-space:nowrap;font-size:${px*sc}px;${css}`,t);
  const pos=[[1,0],[2,0],...[1,2].flatMap(r=>[0,1,2,3].map(c=>[c,r]))];
  const card=(x,y,m)=>at(x-150*sc,y-75*sc,`width:${300*sc}px;height:${135*sc}px;background:linear-gradient(#0009,#0009),url(${ART+encodeURIComponent(m.img||'')}) center 25%/cover #222;border:${4*sc}px solid #caa24a;box-sizing:border-box`,'')
    +at(x-122*sc,y,`width:${244*sc}px;transform:translateY(-50%);text-align:center;font-size:${29*sc}px;line-height:1.12;color:${m.r==='Common'?'#d99a6c':m.r==='Rare'?'#f3e3b0':'#fff'};text-shadow:${2*sc}px ${2*sc}px 0 #000`,m.name)
    +at(x+80*sc,y-60*sc,`font-size:${24*sc}px;color:#7bff00;background:#111;font-weight:700`,8)
    +at(x-120*sc,y+52*sc,`width:${240*sc}px;height:${20*sc}px;background:#14161c`,'')
    +Array.from({length:m.max},(_,i)=>at(x+(i-(m.max-1)/2)*16.1*sc-4*sc,y+62*sc-4*sc,`width:${8*sc}px;height:${8*sc}px;border-radius:50%;`+(i<m.rank?`background:#d9f3ff;box-shadow:0 0 ${5*sc}px ${3*sc}px #1fa8ff`:'background:#77797c;transform:scale(.8)'),'')).join('');
  let H=txt(130*sc+X-1322*sc+100*sc,72*sc,'UPGRADES/<span style="color:#c48a18">'+want.f.toUpperCase()+' [30]</span>',58,'letter-spacing:.18em;font-weight:300')
   +txt(X-2.48*P,Y-.553*P,'CAPACITY',26,'font-weight:500')+txt(X-1.02*P,Y-.553*P,'5/74',26,'font-weight:700')
   +['CONFIG A','Boss Killer','CONFIG C'].map((t,i)=>txt(X+(.2+i*.75)*P,Y-.553*P,t,28,i===1?`color:#c48a18;border-bottom:${4*sc}px solid #c48a18;padding:${8*sc}px 0`:'')).join('')
   +[['Duration',183],['Efficiency',45],['Range',100],['Strength',243]].map(([a,v],i)=>txt(X-2.47*P,Y+(.28+i*.09)*P,a,22)+txt(X-.98*P,Y+(.28+i*.09)*P,v+'%',22,'font-weight:700;color:#c48a18')).join('')
   +txt(X-2.47*P,Y+1.571*P,'SEARCH...',26)+txt(X+2.87*P,Y+1.571*P,'RANK',26)+txt(X+.92*P,Y+1.48*P,'ALL',26,'font-weight:700');
  want.slots.slice(0,10).forEach((m,i)=>{H+=card(X+pos[i][0]*P,Y+pos[i][1]*R,m)});
  want.slots.slice(10).forEach((m,i)=>{const x=X+3.993*P,y=Y+[.061,.959][i]*P, words=m.name.split(' '), two=m.name.length>19;
   const ls=two?[words[0],words.slice(1).join(' ')]:[m.name];
   H+=at(x-70*sc,y-105*sc,`width:${140*sc}px;height:${85*sc}px;border-radius:50% 50% 0 0;background:#a58a50`,'')+ls.map((t,j)=>at(x-170*sc,y+j*27*sc,`width:${340*sc}px;transform:translateY(-50%);text-align:center;font-weight:700;font-size:${25*sc}px`,t)).join('')
    +Array.from({length:m.max},(_,i)=>at(x+(i-(m.max-1)/2)*22.4*sc-6.3*sc,y+(ls.length-1)*27*sc+27.3*sc-6.3*sc,`width:${12.6*sc}px;height:${12.6*sc}px;box-sizing:border-box;transform:rotate(45deg);border:${Math.max(1,2*sc)}px solid ${ink};${i<m.rank?`background:linear-gradient(${ink},${ink}) center/50% 50% no-repeat`:'opacity:.25'}`,'')).join('')});
  const lib=await p.evaluate(()=>MODS.filter(m=>m.compatName==='WARFRAME').slice(0,40).map(m=>({name:m.name,img:m.imageName,max:5,rank:5,r:m.rarity})));
  for(let i=0;i<14;i++)H+=card(X-2.0*P+(i%7)*1.02*P,Y+(1.9+.555*(i>6))*P,lib[(i*3+n)%40]);
  await q.setContent(`<style>@import url(https://fonts.googleapis.com/css2?family=Roboto+Condensed:wght@300;400;500;700&display=block);body{margin:0;overflow:hidden;font-family:"Roboto Condensed";color:${ink};background:radial-gradient(circle at 30% 40%,${dark?'#1f2b35':'#f2f7f7'},${back})}</style>${H}`,{waitUntil:'networkidle'});
  await q.evaluate(()=>document.fonts.ready);
  const png=await q.screenshot();if(n===0||n===4)require('fs').writeFileSync('shot'+n+'.png',png);if(process.env.SAVE)require('fs').writeFileSync('/tmp/w/syn'+n+'.png',png);await q.close();
  const t=Date.now();const said=[];p.removeAllListeners('response');p.on('response',async r=>{if(r.url().endsWith('readshot'))said.push(...(await r.json().catch(()=>({}))).lines?.map(l=>l.text)||[])});
  const got=await p.evaluate(async s=>{try{const cv=await shotCanvas(await(await fetch('data:image/png;base64,'+s)).blob());const r=await readShot(cv);return {f:r.frame,fs:r.frameSure,n:r.name,st:r.stats,s:r.slots.map(s=>({id:s.id,name:find(s.id)?.name,rank:s.rank,check:s.check,sure:s.sure,why:s.why,cut:s.cut,lines:s.said,v:s.marks?.map(Math.round)}))}}catch(e){return {err:e.message}}},png.toString('base64'));
  console.log(`== ${n} ${w}x${h} ${dark?'dark':'light'} ${Date.now()-t} ms: want ${want.f}, got ${got.f} sure=${got.fs} name="${got.n}" ${JSON.stringify(got.st)} ${got.err||''}`);
  console.log('   '+said.filter(x=>/grad|effic|%|\[|0\/0/i.test(x)||/^\d+/.test(x)).join(' ; ').slice(0,300));let miss=0;
  for(const [i,m] of want.slots.entries()){all++;const g=got.s?.[i];if(g?.check)flag++;if(!g||g.id!==m.id||g.rank!==m.rank){bad++;miss=1;if(!g?.check)quiet++;console.log('   WRONG',m.k,m.name,m.rank+'/'+m.max,'->',g&&JSON.stringify(g))}}
  if(miss){const i=want.slots.findIndex((m,i)=>got.s?.[i]?.id!==m.id||got.s?.[i]?.rank!==m.rank);const c=await p.evaluate(async([s,i,cut])=>{const cv=await shotCanvas(await(await fetch('data:image/png;base64,'+s)).blob());const o=el('canvas');o.width=cut[2];o.height=cut[3];o.getContext('2d').drawImage(cv,-cut[0],-cut[1]);return o.toDataURL('image/webp',.9)},[png.toString('base64'),i,got.s[i].cut]);console.log('CUT'+n+' '+c)}
 }
 console.log(`${all-bad} of ${all} right, ${flag} flagged, ${quiet} wrong without a flag`);await b.close()})().catch(e=>{console.log(e);process.exit(1)});
