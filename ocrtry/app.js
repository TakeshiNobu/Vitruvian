// the real window: WebView2, the wf:// address, a picture on the Windows clipboard and Ctrl+V
const {chromium}=require('playwright'),{execSync}=require('child_process'),fs=require('fs');
(async()=>{
 const b=await chromium.connectOverCDP('http://127.0.0.1:9222');const p=b.contexts()[0].pages()[0];p.on('pageerror',e=>console.log('ERR',e.message));p.on('dialog',d=>d.accept());
 console.log('APP',p.url(),await p.evaluate(()=>navigator.userAgent));
 await p.waitForFunction(()=>typeof D==='object'&&D&&MODS.length&&!$('arsenal').hidden,null,{timeout:90000});
 for(const f of ['shot0.png','shot4.png']){
  execSync(`powershell -sta -command "Add-Type -A System.Windows.Forms,System.Drawing;[Windows.Forms.Clipboard]::SetImage([Drawing.Image]::FromFile((Resolve-Path ${f})))"`);
  await p.bringToFront();const c=await p.context().newCDPSession(p),t=Date.now();
  await c.send('Input.dispatchKeyEvent',{type:'keyDown',modifiers:2,key:'v',code:'KeyV',windowsVirtualKeyCode:86,commands:['Paste']});await c.send('Input.dispatchKeyEvent',{type:'keyUp',modifiers:2,key:'v',code:'KeyV',windowsVirtualKeyCode:86});
  await p.waitForSelector('.shotgrid,[role=alert]',{timeout:30000});
  console.log('APP',Date.now()-t,'ms',await p.evaluate(()=>$('actbody').querySelector('[role=alert]')?.textContent||[...document.querySelectorAll('.shotcell')].map(c=>c.querySelector('select').selectedOptions[0].text+' '+c.querySelector('.ctl').textContent).join(' | ')+' || '+$('actbody').querySelector('.shotmsg').textContent));
  await p.click('text=Add as a new config');await p.waitForTimeout(800);console.log('APP',await p.evaluate(()=>$('status').textContent+' '+B.item+' '+L.items.frame.names));
 }
 process.exit(0)})().catch(e=>{console.log('ERR',e);process.exit(1)});
