import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
const chrome = process.env.ORANGE_TEST_CHROME
if (!chrome) throw new Error('Set ORANGE_TEST_CHROME to your Chrome executable path')
import {setTimeout as delay} from 'node:timers/promises'
const profile = await mkdtemp(join(tmpdir(),'orange-baseline-'))
const origin = 'http://127.0.0.1:4192'
const server = spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4192','--strictPort'],{cwd:fileURLToPath(new URL('../../',import.meta.url)),stdio:'inherit',env:{...process.env,ORANGE_V2_ORIGIN:origin,ORANGE_V2_ACCESS_TOKEN:'synthetic-access-code-only',ORANGE_V2_PROVIDER_BUDGET_CONFIRMED:'1',OPENAI_API_KEY:'',GEMINI_API_KEY:''}}); const child = spawn(chrome,['--headless','--disable-background-networking','--no-first-run','--no-default-browser-check','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--remote-debugging-port=4183','--user-data-dir='+profile,origin],{windowsHide:true})
const eventually=async fn=>{for(let i=0;i<100;i++){try{const result=await fn();if(result)return result}catch{}await delay(150)}throw Error('Timed out: '+fn)}
let ws
try{
await eventually(async()=> (await fetch(origin)).ok)
console.log('API no key / method', (await fetch(origin+'/api/feedback',{method:'POST'})).status, (await fetch(origin+'/api/transcribe')).status); const target=await eventually(async()=> (await (await fetch('http://127.0.0.1:4183/json/list')).json()).find(x=>x.url.startsWith(origin)))
ws=new WebSocket(target.webSocketDebuggerUrl)
await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail})
let sequence=0
const pending=new Map()
ws.onmessage=e=>{const x=JSON.parse(e.data);if(pending.has(x.id)){pending.get(x.id)(x);pending.delete(x.id)}}
const cdp=(method,params={})=>new Promise(ok=>{const id=++sequence;pending.set(id,ok);ws.send(JSON.stringify({id,method,params}))})
const js=async expression=>{const x=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(x.error||x.result.exceptionDetails)throw Error(JSON.stringify(x));return x.result.result.value}
const has=s=>js('document.body.innerText.includes('+JSON.stringify(s)+')')
const wait=async s=>{try{return await eventually(()=>has(s))}catch(error){throw Error(s+' | '+await js('document.body.innerText'),{cause:error})}}
const click=async s=>assert.equal(await js('Array.from(document.querySelectorAll("button")).find(e=>e.textContent.trim()==='+JSON.stringify(s)+')?.click() ?? Array.from(document.querySelectorAll("button")).some(e=>e.textContent.trim()==='+JSON.stringify(s)+')'),true)
const search=q=>js('(()=>{const e=document.querySelector("#card-search");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,'+JSON.stringify(q)+');e.dispatchEvent(new Event("input",{bubbles:true}));})()')
await js('location.reload()')
await wait('Find a card')
await click('Show more cards')
await eventually(()=>js('document.querySelectorAll(".catalog-list li").length===40'))
await click('Review')
await wait('No cards due today.')
await js(`new Promise((ok,fail)=>{
 const request=indexedDB.open('orange-notebook',1)
 request.onerror=()=>fail(request.error)
 request.onsuccess=()=>{
  const db=request.result,tx=db.transaction(['recordings','progress'],'readwrite')
  tx.objectStore('recordings').add({id:'r1',cardId:'p002-064',audio:new Blob(['original audio'],{type:'audio/webm'})})
  tx.objectStore('progress').add({earned:true,practiceStep:'transfer',reviewRound:2,nextReview:'2026-12-10'},'607')
  tx.objectStore('progress').add({earned:true,practiceStep:'practice',nextReview:null,reviewRound:0},'p002-064')
  tx.oncomplete=()=>{db.close();localStorage.setItem('orange-notebook:v1:607','{"step":1,"earned":false}');ok(true)}
  tx.onabort=()=>fail(tx.error)
 }
})`)
await js('location.href="/?v2=1"')
await wait('오늘의 영어 학습')
await wait('승인된 표현 65장')
await click('설정')
const rawCount=()=>js(`new Promise(ok=>{const r=indexedDB.open('orange-notebook-v2');r.onsuccess=()=>{const d=r.result,tx=d.transaction('progress');const n=tx.objectStore('progress').count();n.onsuccess=()=>{ok(n.result);d.close()}}})`)
assert.equal(await rawCount(),0)
await click('기존 기록 확인')
await wait('녹음 1개 · 진도 2개')
assert.equal(await rawCount(),0)
await js(`(()=>{const native=URL.createObjectURL.bind(URL);window.failDownload=true;URL.createObjectURL=blob=>{if(window.failDownload)throw Error('Synthetic backup failure');window.v1Backup=blob;return native(blob)};HTMLAnchorElement.prototype.click=function(){}})()`)
await click('V1 백업 다운로드')
await wait('백업 작업을 완료하지 못했습니다.')
assert.equal(await rawCount(),0)
assert.equal(await js(`document.querySelector("input[aria-label='다운로드한 V1 백업 검증']")===null`),true)
await js('window.failDownload=false')
await click('V1 백업 다운로드')
await eventually(()=>js('Boolean(window.v1Backup)'))
assert.deepEqual(await js(`window.v1Backup.text().then(text=>{const d=JSON.parse(text);return [d.counts.recordings,d.counts.progress,d.snapshot.progress.find(r=>r.key==='607').value.reviewRound]})`),[1,2,2])
const importLocked = ()=>js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="확인한 기존 기록 가져오기")?.disabled ?? true')
assert.equal(await importLocked(),true,'a download alone must not unlock import')
const selectLegacy=valid=>js(`(()=>{const input=document.querySelector('input[aria-label="다운로드한 V1 백업 검증"]'), transfer=new DataTransfer();
 transfer.items.add(new File([${valid?'window.v1Backup':'"bad file"'}],'v1.json',{type:'application/json'}));
 input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))
})()`)
await selectLegacy(false)
await wait('백업 작업을 완료하지 못했습니다.')
assert.equal(await importLocked(),true)
assert.equal(await rawCount(),0)
await selectLegacy(true)
await wait('V1 백업 파일 검증 완료')
await click('확인한 기존 기록 가져오기')
await wait('이전 전 0개 · 추가 3개 · 동일 0개 · 이전 후 3개')
await wait('오렌지 2개 · V1 2개 · V2 0개')
await js(`new Promise((ok,fail)=>{const r=indexedDB.open('orange-notebook-v2');r.onsuccess=()=>{
 const db=r.result,tx=db.transaction('rewards','readwrite'),store=tx.objectStore('rewards')
 store.add({id:'ON00608-review-1:speak:first',cardId:'ON00608-review-1',day:'2026-12-10',kind:'speak'},'ON00608-review-1:speak:first')
 tx.oncomplete=()=>{db.close();ok(true)};tx.onabort=()=>fail(tx.error)
}})`)
await js('location.reload()')
await wait('오렌지 3개 · V1 2개 · V2 1개')
await click('학습 통계')
await wait('누적 오렌지 3개 · V1 2개 · V2 1개')
await click('설정')
await click('기존 기록 확인')
await wait('녹음 1개 · 진도 2개')
assert.equal(await importLocked(),true)
await js(`(()=>{delete window.v1Backup;const native=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{window.v1Backup=blob;return native(blob)};HTMLAnchorElement.prototype.click=function(){}})()`)
await click('V1 백업 다운로드')
await eventually(()=>js('Boolean(window.v1Backup)'))
await selectLegacy(true)
await wait('V1 백업 파일 검증 완료')
await click('확인한 기존 기록 가져오기')
await wait('이전 전 3개 · 추가 0개 · 동일 3개 · 이전 후 3개')
await wait('오렌지 3개 · V1 2개 · V2 1개')
const sourceUnchanged = await js(`new Promise(ok=>{const r=indexedDB.open('orange-notebook');r.onsuccess=()=>{const d=r.result;
const tx=d.transaction('progress'),req=tx.objectStore('progress').get('607');req.onsuccess=()=>{ok([d.version,req.result.earned,req.result.reviewRound]);d.close()}}})`)
assert.deepEqual(sourceUnchanged,[1,true,2])
await js(`(()=>{document.querySelector('details[aria-label="백업 및 복원"]').open=true;const original=URL.createObjectURL.bind(URL);URL.createObjectURL=blob=>{window.releaseBackup=blob;return original(blob)};HTMLAnchorElement.prototype.click=function(){}})()`)
await click('백업 다운로드')
await eventually(()=>js('Boolean(window.releaseBackup)'))
assert.deepEqual(await js(`window.releaseBackup.text().then(text=>{const d=JSON.parse(text);return [d.schemaVersion,d.counts.recordings,d.counts.progress,d.snapshot.progress.find(r=>r.key==='607').value.earned,d.snapshot.recordings[0].value.audio.base64,Boolean(d.sha256)]})`),[2,1,2,true,btoa('original audio'),true])
const choose=backup=>js(`(async()=>{const input=document.querySelector('input[type=file]'),transfer=new DataTransfer();let file=window.releaseBackup;if(${JSON.stringify(backup)}){
  const obj=JSON.parse(await file.text());obj.snapshot.recordings.push({key:'abort',value:{id:'abort',audio:{type:'audio/webm',base64:'YQ=='}}});obj.snapshot.progress[0].value.earned=false;
  obj.counts.recordings++;obj.sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(obj.snapshot)))),b=>b.toString(16).padStart(2,'0')).join('');
  file=new Blob([JSON.stringify(obj)])
}transfer.items.add(new File([file],'release.json',{type:'application/json'}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))})()`)
await choose(false)
await wait('확인 후 복원')
await click('확인 후 복원')
await wait('추가 0개 · 동일 4개')
await choose(true)
await wait('확인 후 복원')
await click('확인 후 복원')
await wait('백업 작업을 완료하지 못했습니다.')
await wait('오렌지 3개 · V1 2개 · V2 1개')
const restored = await js(`new Promise(ok=>{const r=indexedDB.open('orange-notebook-v2');r.onsuccess=()=>{const d=r.result;const q=d.transaction('recordings').objectStore('recordings').count();q.onsuccess=()=>{ok(q.result);d.close()}}})`)
assert.equal(restored,1)
await click('Learn')
await wait('학습 카드 65개')
await click('완료')
await wait('학습 카드 64개')
await click('Done')
await wait('완료 카드 1개')
await click('Speak')
await wait('한국어 뜻으로 영어 말하기')
assert.equal(await js(`document.querySelectorAll('section[aria-label="승인 퀴즈"] li').length`),65)
assert.ok(!(await js('document.body.innerText')).includes('검수 자료'))
await click('학습 통계')
await wait('그룹별 진도')
await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'))
const check=await js(`(async()=>{const post=(url,access,cardId)=>fetch(url,{method:'POST',headers:{'content-type':'application/json','x-orange-access':access},body:JSON.stringify({cardId,mode:'free',transcript:'Hello there.'})});return [(await post('/api/dev-v2/coach','', 'FIX-C01')).status,(await post('/api/v2?action=coach','wrong','ON00608-review-1')).status,(await post('/api/v2?action=coach','synthetic-access-code-only','ON00069-review-1')).status,(await post('/api/v2?action=coach','synthetic-access-code-only','ON00608-review-1')).status]})()`)
assert.deepEqual(check,[404,401,400,503])
console.log('PASS production-built V1 regression, 65-card V2, phased legacy import/no-op, Blob backup, conflict rollback, groups, 390 px, gated AI and disabled fixture API')
} finally {ws?.close();child.kill();server.kill()}
