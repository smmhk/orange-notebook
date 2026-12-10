import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handleDevelopmentCoaching } from '../../server/dev-coaching.ts'
import { handleApi } from '../../server/api.ts'

test('development coaching validates card, provider output, and scenario answer leakage', async () => {
  const original = globalThis.fetch
  try {
    const request = (path, data) => new Request('http://localhost'+path, {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
    })
    const env = {GEMINI_API_KEY:'mock-gemini', OPENAI_API_KEY:'mock-stt'}
    const body = {cardId:'FIX-C01', mode:'free', transcript:'I lost focus.', situation:'Talk to a friend.'}
    const path = '/api/dev-v2/coach'
    assert.equal((await handleDevelopmentCoaching(request(path, body), {})).status,503)
    assert.equal((await handleDevelopmentCoaching(request(path, {...body,cardId:'FIX-C06'}), env)).status,400)
    assert.equal((await handleApi(request(path, body), env)).status,404)
    assert.equal((await handleDevelopmentCoaching(request(path, {...body,quiz:true,cardId:'ON00071-01'}),env)).status,400)
    assert.equal((await handleDevelopmentCoaching(request(path, {...body,quiz:true,cardId:'ON00069-review-1'}),env)).status,400)
    assert.equal((await handleDevelopmentCoaching(request(path, {...body,quiz:true,cardId:'ON00608-review-1'}),{})).status,503)
    let result
    globalThis.fetch = async (url, init) => {
      assert.match(url,/^https:\/\/generativelanguage\.googleapis\.com\//u)
      assert.equal(init.headers['x-goog-api-key'],'mock-gemini')
      assert.match(init.body,/North American/u)
      return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(result)}]}}]})
    }
    result = {meaning:'good',naturalness:'good',target:'retry',feedback:'Clear and natural.',korean:'자연스럽습니다.',alternative:'I zoned out.',uncertain:false}
    assert.deepEqual(await (await handleDevelopmentCoaching(request(path,body),env)).json(),result)
    result = {...result, naturalness:'made-up'}
    assert.equal((await handleDevelopmentCoaching(request(path,body),env)).status,502)
    result = {scenario:'친구에게 왜 잠깐 집중을 놓쳤는지 이야기하세요.'}
    const signed = await (await handleDevelopmentCoaching(request('/api/dev-v2/scenario',body),env)).json()
    assert.ok(signed.id && signed.token)
    assert.equal(signed.scenario,result.scenario)
    const signedText = signed.scenario
    result = {meaning:'good',naturalness:'good',target:'retry',feedback:'Clear.',korean:'명확해요.',alternative:'I zoned out.',uncertain:false}
    const fakeProvider = globalThis.fetch
    globalThis.fetch = (url,init) => {
      const content = JSON.parse(JSON.parse(init.body).contents[0].parts[0].text)
      assert.equal(content.situation,signedText)
      return fakeProvider(url,init)
    }
    assert.equal((await handleDevelopmentCoaching(request(path,{...body,scenarioToken:signed.token}),env)).status,200)
    assert.equal((await handleDevelopmentCoaching(request(path,{...body,cardId:'FIX-C02',scenarioToken:signed.token}),env)).status,400)
    assert.equal((await handleDevelopmentCoaching(request(path,{...body,scenarioToken:signed.token+'A'}),env)).status,400)
    globalThis.fetch = fakeProvider
    result = {scenario:'Say I spaced out.'}
    assert.equal((await handleDevelopmentCoaching(request('/api/dev-v2/scenario',body),env)).status,502)
    const statuses = []
    for(let i=0;i<8;i++) statuses.push((await handleDevelopmentCoaching(request('/api/dev-v2/scenario',body),env)).status)
    assert.equal(statuses.filter(status=>status===429).length,2)
    globalThis.fetch = async () => new Response(null,{status:429})
    assert.equal((await handleDevelopmentCoaching(request(path,body),env)).status,429)
    globalThis.fetch = async () => { throw new DOMException('Timed out','TimeoutError') }
    assert.equal((await handleDevelopmentCoaching(request(path,body),env)).status,502)
    globalThis.fetch = async (url, init) => {
      assert.equal(url,'https://api.openai.com/v1/audio/transcriptions')
      assert.equal(init.headers.Authorization,'Bearer mock-stt')
      return Response.json({text:'I lost focus.'})
    }
    const audio = new Request('http://localhost/api/transcribe',{method:'POST',headers:{'Content-Type':'audio/webm'},body:new Uint8Array([1])})
    assert.deepEqual(await (await handleApi(audio,env)).json(),{text:'I lost focus.'})
  } finally {
    globalThis.fetch = original
  }
})
