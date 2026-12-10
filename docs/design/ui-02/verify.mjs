import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const profile=await mkdtemp(tmpdir()+'/orange-ui02-');
const chrome=process.env.ORANGE_TEST_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const child=spawn(chrome,['--headless','--disable-background-networking','--no-first-run','--remote-debugging-port=4203','--user-data-dir='+profile,'about:blank'],{windowsHide:true});
const wait=async fn=>{
  for(let i=0;i<80;i++){
    try { const value=await fn(); if(value)return value; } catch {}
    await delay(100);
  }
  throw Error('Browser condition timed out: '+fn);
};
let socket;
try {
  const target=await wait(async()=> (await (await fetch('http://127.0.0.1:4203/json/list')).json()).find(item=>item.type==='page'));
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail;});
  let sequence=0;
  const pending=new Map();
  const errors=[],external=[];
  socket.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params);
    if(message.method==='Network.requestWillBeSent'&&/^https?:/.test(message.params.request.url))external.push(message.params.request.url);
    if(pending.has(message.id)){pending.get(message.id)(message);pending.delete(message.id);}
  };
  const cdp=(method,params={})=>new Promise(ok=>{
    const id=++sequence;
    pending.set(id,ok);
    socket.send(JSON.stringify({id,method,params}));
  }).then(result=>{assert.equal(result.error,undefined,JSON.stringify(result.error));return result.result;});
  const js=async expression=>{
    const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    assert.equal(result.exceptionDetails,undefined,JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const click=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()');
  const route=async hash=>{
    await js('location.hash='+JSON.stringify(hash));
    await wait(()=>js('document.querySelector(".tabs [aria-current]").getAttribute("href")==='+JSON.stringify('#'+hash)));
  };
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Runtime.enable');
  await cdp('Page.navigate',{url:new URL('index.html',import.meta.url).href});
  await wait(()=>js('!!document.querySelector("main")'));
  await mkdir(fileURLToPath(new URL('evidence/',import.meta.url)),{recursive:true});
  for(const width of [1440,390,320]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:width===1440?950:844,deviceScaleFactor:1,mobile:width!==1440});
    for(const concept of ['a','b','c']){
      for(const page of ['home','learn','speak','feedback']){
        await route(concept+'/'+page);
        assert.deepEqual(await js(`[innerWidth,document.documentElement.scrollWidth<=document.documentElement.clientWidth,document.querySelectorAll('main h1').length,document.querySelectorAll('nav [aria-current]').length,[...document.querySelectorAll('nav a,main a,main button')].filter(e=>e.getBoundingClientRect().height<44).map(e=>e.textContent)]`),[width,true,1,2,[]],concept+'/'+page);
        if(page==='home'&&width!==320){
          const {data}=await cdp('Page.captureScreenshot',{format:'png',fromSurface:true});
          await writeFile(new URL('evidence/'+concept+'-'+width+'.png',import.meta.url),Buffer.from(data,'base64'));
        }
      }
    }
  }
  for(const concept of ['a','b','c']){
    await route(concept+'/home');
    await click('.skip');
    assert.equal(await js('document.activeElement.id'),'main');
    await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    assert.equal(await js('document.activeElement===document.querySelector("main a.cta") && getComputedStyle(document.activeElement).outlineStyle==="solid"'),true);
    await click('main a.cta');
    await wait(()=>js('!!document.querySelector("[data-card]")'));
    await click('[data-card="1"]');
    assert.equal(await js('document.querySelector("article h2").textContent'),'Let me think about it.');
    await click('[data-action="known"]');
    assert.match(await js('document.querySelector("main [role=status]").textContent'),/Done/);
    await click('[data-action="known"]');
    await click('article a.cta');
    await wait(()=>js('!!document.querySelector("#speech")'));
    await click('[data-action="feedback"]');
    assert.equal(await js('document.activeElement.id'),'speech');
    await click('[data-mode="free"]');
    assert.equal(await js('document.querySelector("[data-mode=free]").getAttribute("aria-pressed")'),'true');
    await click('[data-action="record"]');
    await click('[data-action="feedback"]');
    assert.match(await js('document.querySelector("#speech-status").textContent'),/먼저/);
    await click('[data-action="record"]');
    assert.equal(await js('document.querySelector("#speech").value'),'Let me think about it.');
    await click('[data-action="feedback"]');
    await wait(()=>js('!!document.querySelector("#response")'));
    assert.match(await js('document.querySelector(".sample-english p").textContent'),/time to consider/);
    await click('[data-action="korean"]');
    assert.equal(await js('document.querySelector("#korean").hidden'),false);
    await click('[data-action="korean"]');
    assert.equal(await js('document.querySelector("#korean").hidden'),true);
  }
  await route('b/speak');
  await js('document.querySelector("#speech").value="<em>text only</em>";document.querySelector("#speech").dispatchEvent(new Event("input",{bubbles:true}));');
  await click('[data-action="feedback"]');
  await wait(()=>js('location.hash==="#b/feedback"'));
  assert.equal(await js('document.querySelector("#response").textContent'),'<em>text only</em>');
  assert.equal(await js('document.querySelector("#response em")===null'),true);
  await route('c/speak');
  await js('document.querySelector("#speech").value="x".repeat(512);document.querySelector("#speech").dispatchEvent(new Event("input",{bubbles:true}));');
  await click('[data-action="feedback"]');
  await wait(()=>js('location.hash==="#c/feedback"'));
  assert.equal(await js('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),true);
  assert.equal(await js('localStorage.length+sessionStorage.length'),0);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log('PASS 36 layouts, 3 click-through flows, 6 screenshots, no JS errors, HTTP requests or storage entries');
} finally {
  socket?.close();
  child.kill();
}
