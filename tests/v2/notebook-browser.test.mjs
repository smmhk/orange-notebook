import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const chrome = process.env.ORANGE_TEST_CHROME
if (!chrome) throw new Error('Set ORANGE_TEST_CHROME to your Chrome executable path')
import {setTimeout as delay} from 'node:timers/promises'
const profile = await mkdtemp(join(tmpdir(),'orange-baseline-'))
const port = process.env.ORANGE_NOTEBOOK_TEST_PORT ?? '4206'
const debugPort = process.env.ORANGE_NOTEBOOK_DEBUG_PORT ?? '4207'
const origin = 'http://127.0.0.1:'+port
const server = spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',port,'--strictPort'],{cwd:fileURLToPath(new URL('../../',import.meta.url)),stdio:'inherit',env:{...process.env,ORANGE_V2_ORIGIN:origin,ORANGE_V2_ACCESS_TOKEN:'synthetic-access-code-only',ORANGE_V2_PROVIDER_BUDGET_CONFIRMED:'1',OPENAI_API_KEY:'',GEMINI_API_KEY:''}}); const child = spawn(chrome,['--headless','--disable-background-networking','--no-first-run','--no-default-browser-check','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--remote-debugging-port='+debugPort,'--user-data-dir='+profile,'about:blank'],{windowsHide:true})
const eventually=async fn=>{for(let i=0;i<100;i++){try{const result=await fn();if(result)return result}catch{}await delay(150)}throw Error('Timed out: '+fn)}
let ws
try{
await eventually(async()=> (await fetch(origin)).ok)
console.log('API no key / method', (await fetch(origin+'/api/feedback',{method:'POST'})).status, (await fetch(origin+'/api/transcribe')).status); const target=await eventually(async()=> (await (await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json()).find(x=>x.type==='page'))
ws=new WebSocket(target.webSocketDebuggerUrl)
await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail})
let sequence=0
const pending=new Map()
ws.onmessage=e=>{const x=JSON.parse(e.data);if(pending.has(x.id)){pending.get(x.id)(x);pending.delete(x.id)}}
const cdp=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++sequence
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('Chrome timed out: '+method))},20000)
  pending.set(id, response=>{
    clearTimeout(timer)
    if(response.error) reject(Error(JSON.stringify(response.error)))
    else resolve(response)
  })
  ws.send(JSON.stringify({id,method,params}))
})
const js=async expression=>{const x=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(x.error||x.result.exceptionDetails)throw Error(JSON.stringify(x));return x.result.result.value}
const has=s=>js('document.body.innerText.includes('+JSON.stringify(s)+')')
const wait=async s=>{try{return await eventually(()=>has(s))}catch(error){throw Error(s+' | '+await js('document.body.innerText'),{cause:error})}}
const click=async s=>assert.equal(await js('Array.from(document.querySelectorAll("button")).find(e=>e.textContent.trim()==='+JSON.stringify(s)+')?.click() ?? Array.from(document.querySelectorAll("button")).some(e=>e.textContent.trim()==='+JSON.stringify(s)+')'),true)

const before = process.env.ORANGE_NOTEBOOK_BASELINE === '1'
const screenshots = before || process.env.ORANGE_NOTEBOOK_SCREENSHOTS === '1'
const output = new URL('../../docs/design/ui-04/'+(before?'before/':'after/'),import.meta.url)
if(screenshots)await mkdir(output,{recursive:true})
await cdp('Network.enable')
await cdp('Network.setBlockedURLs',{urls:['https://fonts.googleapis.com/*','https://fonts.gstatic.com/*']})
await cdp('Page.enable')
await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`{
 const original = window.fetch;
 window.fetch = (url,options) => url==='/api/v2?action=coach'
   ? Promise.resolve(Response.json({meaning:'good',naturalness:'good',target:'good',uncertain:true,feedback:'The meaning comes through clearly in this example.',alternative:'That sounds good to me.',korean:'이 예시는 뜻이 잘 전달됩니다.'}))
   : original(url,options);
}`})
await cdp('Page.navigate',{url:origin+'/?v2=1'})
await wait('오늘의 영어 학습')
if(!before)assert.equal(await js('Boolean(document.querySelector(".notebook-sidebar"))'),true)
await js(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('orange-notebook-v2');
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{try {
  const db=request.result, tx=db.transaction(['learning','rewards','realLifeUses','recordings'],'readwrite');
  tx.objectStore('learning').put({state:'known',stage:0,nextReview:'2000-01-01',revision:1},'ON00608-review-1');
  tx.objectStore('rewards').put({id:'ON00608-review-1:speak:first',cardId:'ON00608-review-1',day:'2026-12-10',kind:'speak'},'ON00608-review-1:speak:first');
  tx.objectStore('realLifeUses').put({id:'ui-04',day:'2026-12-10',situation:'친구와 약속',utterance:'That works for me.',note:'합성 기록'},'ui-04');
  const wave = new Uint8Array(844);
  const header = new DataView(wave.buffer);
  for (const [offset, id] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']]) wave.set(new TextEncoder().encode(id),offset);
  header.setUint32(4,836,true);header.setUint32(16,16,true);
  header.setUint16(20,1,true);header.setUint16(22,1,true);header.setUint32(24,8000,true);header.setUint32(28,8000,true);
  header.setUint16(32,1,true);header.setUint16(34,8,true);header.setUint32(40,800,true);
  wave.fill(128,44);
  tx.objectStore('recordings').put({id:'synthetic-recording',cardId:'ON00608-review-1',audio:new Blob([wave],{type:'audio/wav'})});
  tx.oncomplete=()=>{db.close();resolve(true)};
  tx.onabort=()=>reject(tx.error);
 } catch (error) {reject(error)}
 };
})`)
await js('location.reload()')
await wait('오늘의 영어 학습')
const first=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()')
const reveal=label=>js(`(()=>{const summary=[...document.querySelectorAll('summary')].find(e=>e.textContent.trim()===${JSON.stringify(label)});if(!summary)throw Error('Missing disclosure');summary.parentElement.open=true;})()`)
const input=async(selector,value)=>js(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`)
const secondary=async label=>{if(!before)await reveal('더 보기');await click(label)}
const metrics=async width=>cdp('Emulation.setDeviceMetricsOverride',{width,height:width>=768?950:844,deviceScaleFactor:1,mobile:width<768})
const shot=async (name,width)=>{
 await delay(85)
 if(!before){
  assert.deepEqual(await js(`[innerWidth,document.documentElement.scrollWidth<=document.documentElement.clientWidth,document.querySelectorAll('main h1').length,[...document.querySelectorAll('.v2-shell button,.v2-shell summary,.v2-shell nav a')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<44).map(e=>e.textContent)]`),[width,true,1,[]],name)
 }
 if(screenshots&&(width===390||width===1440)){
  const {result:{data}}=await cdp('Page.captureScreenshot',{format:'png',fromSurface:true})
  await writeFile(new URL(name+'-'+width+'.png',output),Buffer.from(data,'base64'))
 }
}
const focusCheck=async()=>{
 await js('document.querySelector(".notebook-skip").focus()')
 await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
 await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
 assert.equal(await js('document.activeElement.id'),'notebook-main')
 await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9})
 await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9})
 assert.equal(await js('document.activeElement.tagName==="BUTTON"&&getComputedStyle(document.activeElement).outlineStyle==="solid"'),true)
}
for(const width of before?[1440,390]:[1440,1024,768,390,320]){
 await metrics(width)
 if(!before){await focusCheck();await js('document.activeElement.blur()')}
 await shot('home',width)
 await click('Learn')
 await wait(before?'학습 카드 64개':'학습 카드 4510개')
 await shot('learn',width)
 await click('Done')
 await wait('완료 카드 1개')
 await shot('done',width)
 await click(before?'승인 퀴즈 (65)':'Speak')
 await wait('한국어 뜻으로 영어 말하기')
 await shot('quiz',width)
 await first('main section[aria-label="승인 퀴즈"] button')
 await wait('확인한 영어 전사')
 await shot('speak',width)
 await input('textarea','That sounds good to me.')
 await click('피드백 받기')
 await wait('The meaning comes through clearly')
 await click('한국어 설명')
 await wait('이 예시는 뜻이 잘 전달됩니다.')
 await js(`[...document.querySelectorAll('main p')].find(p=>p.textContent.startsWith('The meaning comes through')).closest(${JSON.stringify(before?'div':'.notebook-feedback')}).scrollIntoView({block:'start'})`)
 if(!before)await wait('확신이 낮아 진도와 보상을 유지했습니다.')
 await shot('feedback',width)
 await click('학습 화면으로')
 await click(before?'복습 (1)':'Review')
 await wait('단계 1')
 await shot('review',width)
 await secondary('학습 통계')
 await wait('그룹별 진도')
 await shot('progress',width)
 await reveal('오렌지 지급 이력')
 await js('document.querySelector(\'details summary\') && [...document.querySelectorAll("summary")].find(e=>e.textContent==="오렌지 지급 이력").scrollIntoView({block:"center"})')
 await shot('rewards',width)
 await secondary('활동 기록')
 await wait('실생활 사용 기록')
 await wait('That works for me.')
 await shot('real-life',width)
 await js(`[...document.querySelectorAll('h2')].find(e=>e.textContent.includes('녹음 이력')).scrollIntoView({block:'start'})`)
 await click('녹음 재생 열기')
 await wait('synthetic-recording')
 assert.equal(await js('Boolean(document.querySelector("audio[src^=blob]"))'),true)
 await shot('recordings',width)
 await secondary('설정')
 await wait('AI 이용 코드')
 await shot('settings',width)
 await reveal(before?'개발 데이터 백업 및 복원':'백업 및 복원')
 await js(`document.querySelector('details[aria-label="백업 및 복원"]').scrollIntoView({block:'start'})`)
 await shot('backup',width)
 await click('홈')
 await wait('오늘의 영어 학습')
}
if(!before){
 await secondary('활동 기록')
 await wait('synthetic-recording')
 await click('녹음 삭제')
 await wait('이 녹음을 삭제할까요?')
 await click('취소')
 await wait('synthetic-recording')
 await click('사용 기록 삭제')
 await wait('친구와 약속 기록을 삭제할까요?')
 await click('취소')
 await wait('That works for me.')
 assert.equal(await js('document.querySelector("[aria-label=\'녹음 삭제 확인\']")===null'),true)
 await click('녹음 삭제')
 await click('삭제 확인')
 await wait('녹음을 삭제했습니다.')
 assert.equal(await has('synthetic-recording'),false)
 await click('사용 기록 삭제')
 await click('삭제 확인')
 await wait('사용 기록을 삭제했습니다.')
 await wait('먼저 사용 기록을 작성해 보세요.')
 await click('Learn')
 await input('input[type=search]','impossible-ui-test-query-0104')
 await wait('조건에 맞는 표현이 없습니다.')
 await click('검색 및 필터 지우기')
 await wait(before?'학습 카드 64개':'학습 카드 4510개')
 const contrast=await js(`(()=>{
   const styles=getComputedStyle(document.querySelector('.notebook'));
   const luminance=name=>styles.getPropertyValue('--notebook-'+name).trim().slice(1).match(/../g).map(n=>parseInt(n,16)/255).reduce((sum,v,i)=>sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0);
   return [['ink','paper',4.5],['ink','sheet',4.5],['ink','index',4.5],['muted','paper',4.5],['muted','sheet',4.5],['on-primary','primary',4.5],['error','paper',4.5],['control','paper',3],['control','sheet',3],['focus','paper',3],['focus','sheet',3],['focus','index',3]].map(([a,b,min])=>{
     const [low,high]=[luminance(a),luminance(b)].sort((x,y)=>x-y);
     return {a,b,min,ratio:(high+.05)/(low+.05)};
   });
 })()`)
 assert.ok(contrast.every(pair=>pair.ratio>=pair.min),JSON.stringify(contrast))
 console.log('PASS 12 rendered-token contrast pairs, search recovery, existing recording playback and deletion confirmations')
}
console.log(before?'PASS 26 baseline screenshots':'PASS 65 screen/width checks, keyboard skip and focus, mock feedback'+(screenshots?', 26 screenshots':''))
} finally {ws?.close();child.kill();server.kill()}
