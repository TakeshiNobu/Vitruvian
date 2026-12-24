// In-game style ability panels. Formulas come from stats.json (see LICENSE-wiki-ability-data.txt).
let STATS={}, abTab=0, abOpen=null;
const statKey=n=>STATS[n]?n:Object.keys(STATS).find(k=>k.toLowerCase()===n.toLowerCase());

// The formulas are postfix ("STR 350 %of"). Anything unknown gives null and the row is left out.
const OPS={'%of':[2,(a,b)=>a*b/100],'+':[2,(a,b)=>a+b],'-':[2,(a,b)=>a-b],'*':[2,(a,b)=>a*b],'/':[2,(a,b)=>a/b],'//':[2,(a,b)=>Math.floor(a/b)],
  '^':[2,Math.pow],min:[2,Math.min],max:[2,Math.max],'>':[2,(a,b)=>+(a>b)],'=':[2,(a,b)=>+(a===b)],and:[2,(a,b)=>+(!!a&&!!b)],or:[2,(a,b)=>+(!!a||!!b)],
  not:[1,a=>+!a],'as%':[1,a=>a/100],ceil:[1,Math.ceil],floor:[1,Math.floor],round:[1,Math.round],sqrt:[1,Math.sqrt],tan:[1,Math.tan],atan:[1,Math.atan],
  if:[3,(a,b,c)=>c?a:b],clamp:[3,(a,lo,hi)=>Math.min(hi,Math.max(lo,a))]};
function formula(expr,env){
  const s=[];
  for(const t of expr.split(' ')){
    if(t==='dupe'){s.push(s[s.length-1]);continue}
    const op=OPS[t];
    if(op){if(s.length<op[0])return null;s.push(op[1](...s.splice(-op[0])));continue}
    const v=t==='PI'?Math.PI:t==='Inf'?Infinity:t==='EPSILON'?1e-9:t in env?env[t]:Number(t);
    if(v===null||Number.isNaN(v))return null;s.push(v);
  }
  return s.length===1&&Number.isFinite(s[0])?s[0]:null;
}
function runAbility(data,stats,inputs){
  const env={...inputs,...stats};
  env.COST=Math.max(200-env.EFF,25)/100;
  env.DRAIN=Math.max((200-env.EFF)/env.DUR,.25);
  return data.o.map(([label,expr,suff,fmt,name])=>{const v=formula(expr,env);if(name&&v!==null)env[name]=v;return {label,v,suff,fmt}});
}
function abilityInputs(data,a,augments,armor){
  const env={}, assumed=[];
  for(const [name,type,def,label] of data.i||[]){
    if(type==='checkbox'){env[name]=+(name.endsWith('_INFUSED')?!!a.replaced:augments.some(x=>label.includes(x)));continue}
    env[name]=/armor/i.test(label)&&armor?armor:Number(def)||0;
    if(!/_MOD$/.test(name)&&env[name])assumed.push(label+' '+env[name]);
  }
  return {env,assumed};
}

// Screens that are split into tabs in game. Each entry is [tab, label test]; rows matching no tab show on all of them.
const byStart=(...names)=>names.map(n=>[n,new RegExp('^'+n,'i')]);
const STAT_TABS={'Reservoirs':byStart('Vitality','Haste','Shock'),'Elemental Ward':byStart('Heat','Cold','Electricity','Toxin'),
  'Quiver':byStart('Cloak','Dashwire','Noise','Sleep'),'Mend & Maim':byStart('Mend','Maim'),'Pacify & Provoke':byStart('Pacify','Provoke'),
  'Metamorphosis':byStart('Day to Night','Night to Day'),'Minelayer':byStart('Tether','Flechette','Vector')};

// Copied from the in-game Final Verse panel: [label, source row, new suffix] or [label, fixed value, suffix].
const VERSE=[
  ['Triumph',[['Duration','Triumph, Wordwarden and Pageflight duration'],['Radius','Triumph, Tragedy and Wordwarden radius'],['Overguard','Triumph Overguard on cast'],['Overguard cap','Overguard cap'],['Overguard per second','Triumph Overguard on kill/assist',''],['Regeneration duration',2,'s']]],
  ['Tragedy',[['Radius','Triumph, Tragedy and Wordwarden radius'],['Damage','Tragedy Slash damage','',"slash"],['Damage multiplier','Tragedy Status Effect damage multiplier','x']]],
  ['Wordwarden',[['Duration','Triumph, Wordwarden and Pageflight duration'],['Radius','Triumph, Tragedy and Wordwarden radius'],['Damage',50,'%']]],
  ['Pageflight',[['Duration','Triumph, Wordwarden and Pageflight duration'],['Paragrimms',3,''],['Damage','Pageflight Slash damage','',"slash"],['Status damage increase','Pageflight Status Chance and Status Damage vulnerability'],['Status vulnerability','Pageflight Status Chance and Status Damage vulnerability'],['Vulnerability duration','Pageflight debuff duration']]]];

const ENERGY='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#14395c" stroke="#6fc3ff" stroke-width="2"/><path d="M13.5 4 7 13h4l-1 7 7-10h-4.5z" fill="#9fdcff"/></svg>';
const showNum=(v,fmt)=>+v.toFixed(fmt==='1dec'?1:fmt==='3dec'?3:2)+'';
const LOWER_IS_BETTER=/cost|drain|decay|shrink/i;
function statRow(label,mod,base,suff,icon){
  const tr=el('tr'), name=el('td',label), val=el('td'), costs=LOWER_IS_BETTER.test(label);
  const types=icon?[icon]:Object.keys(TYPE).filter(k=>new RegExp('\\b'+k+'\\b','i').test(label));
  for(const k of types)name.prepend(glyph(k));
  if(costs&&/energy|drain/i.test(label)){const i=el('span',null,'en');i.title='Energy';i.innerHTML=ENERGY;val.append(i)}
  val.append(showNum(mod.v,mod.fmt)+suff);
  const diff=base===null?0:+showNum(mod.v,mod.fmt)-+showNum(base,mod.fmt);
  if(diff){val.className=(diff>0)!==costs?'buff':'nerf';val.title='Base '+showNum(base,mod.fmt)+suff}
  tr.append(name,val);return tr;
}
function costLabel(label,all){
  if(/^energy drain$/i.test(label))return 'Drain per second';
  if(/^energy cost$/i.test(label)&&!all.some(r=>/^energy drain$/i.test(r.label)))return 'Drain';
  return label;
}
// Returns {tabs:[names], body(i)} or null when there are no formulas for this ability.
function abilityPanel(a,stats,augments,armor){
  const key=statKey(a.name), data=key&&STATS[key];if(!data||!data.o.length)return null;
  const {env,assumed}=abilityInputs(data,a,augments,armor);
  const mod=runAbility(data,stats,env), base=runAbility(data,{STR:100,DUR:100,RNG:100,EFF:100},env);
  const rows=mod.map((r,i)=>({...r,base:base[i].v})).filter(r=>r.v!==null&&(r.v||r.base));
  rows.sort((x,y)=>/energy (cost|drain)/i.test(y.label)-/energy (cost|drain)/i.test(x.label)); // game lists drain first
  const table=list=>{const t=el('table');for(const r of list)t.append(r);return t};
  const row=r=>statRow(costLabel(r.label,rows),r,r.base,r.suff);
  if(key==='Final Verse'){
    const cost=rows.find(r=>/^energy cost$/i.test(r.label));
    const part=i=>(STATS[key].d||'').split('|')[i]||'';
    return {tabs:VERSE.map(v=>v[0]),assumed,desc:part,body:i=>table([cost&&statRow('Drain',cost,cost.base,''),...VERSE[i][1].map(([label,src,suff,icon])=>{
      if(typeof src==='number')return statRow(label,{v:src},null,suff);
      const r=rows.find(x=>x.label===src);return r&&statRow(label,r,r.base,suff??r.suff,icon)})].filter(Boolean))};
  }
  const tabs=(STAT_TABS[key]||[]).filter(([,re])=>rows.some(r=>re.test(r.label)));
  if(tabs.length<2)return {tabs:[],assumed,body:()=>table(rows.map(row))};
  const common=rows.filter(r=>!tabs.some(([,re])=>re.test(r.label)));
  return {tabs:tabs.map(t=>t[0]),assumed,body:i=>table([...common,...rows.filter(r=>tabs[i][1].test(r.label))].map(row))};
}
// Tab cycles the screens of the pop-up under the mouse, as in game.
addEventListener('keydown',e=>{
  if(e.key!=='Tab'||!abOpen||$('pop').hidden||!abOpen.node.isConnected||!abOpen.node.matches(':hover'))return;
  e.preventDefault();abTab=(abTab+(e.shiftKey?abOpen.count-1:1))%abOpen.count;abOpen.draw();
},true);
