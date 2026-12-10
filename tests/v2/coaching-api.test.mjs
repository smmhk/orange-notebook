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

test('release API fails closed, checks origin, token and approved cards', async () => {
  const {handleReleaseCoaching} = await import('../../server/release-coaching.ts')
  const origin = 'https://orange.example.test'
  const token = 'synthetic-release-access-code'
  const env = {ORANGE_V2_ORIGIN:origin,ORANGE_V2_ACCESS_TOKEN:token,ORANGE_V2_PROVIDER_BUDGET_CONFIRMED:'1',GEMINI_API_KEY:'mock-key'}
  const request = ({cardId='ON00608-review-1',access=token,from=origin,action='coach'}={})=>new Request(origin+'/api/v2?action='+action,{
    method:'POST',headers:{Origin:from,'Content-Type':'application/json','X-Orange-Access':access},
    body:JSON.stringify({cardId,mode:'free',transcript:'I can hardly wait for the bell.'})
  })
  assert.equal((await handleReleaseCoaching(request(),{})).status,503)
  assert.equal((await handleReleaseCoaching(request({from:'https://wrong.example.test'}),env)).status,403)
  assert.equal((await handleReleaseCoaching(request({access:'wrong'}),env)).status,401)
  assert.equal((await handleReleaseCoaching(request({cardId:'FIX-C01'}),env)).status,400)
  assert.equal((await handleReleaseCoaching(request({cardId:'ON00069-review-1'}),env)).status,400)
  for (const action of ['coach','scenario']) {
    assert.equal((await handleReleaseCoaching(request({cardId:'ON00005-01',action}),env)).status,400)
  }
  const original = globalThis.fetch
  try {
    globalThis.fetch = async (_,init) => {
      const {contents} = JSON.parse(init.body)
      assert.equal(JSON.parse(contents[0].parts[0].text).gloss,'쉬는 시간을 알리는 종소리를 얼마나 간절히 기다리는지 몰라.')
      const feedback = {meaning:'good',naturalness:'good',target:'retry',feedback:'Valid paraphrase.',
        korean:'같은 뜻을 전달했어요.',alternative:'I can hardly wait for the bell.',uncertain:false}
      return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(feedback)}]}}]})
    }
    const response = await handleReleaseCoaching(request(),env)
    assert.equal(response.status,200)
    assert.equal((await response.json()).meaning,'good')
  } finally { globalThis.fetch = original }
})

test('Vercel V2 uses its own provider secrets without enabling V1 endpoints', async t => {
  const {default: v2} = await import('../../api/v2.ts')
  const {default: v1} = await import('../../api/transcribe.ts')
  const origin = 'https://orange-preview.example.test'
  const token = 'synthetic-v2-access-code-only'
  const env = {
    OPENAI_API_KEY:'mock-v1-openai', GEMINI_API_KEY:'mock-v1-gemini',
    ORANGE_V2_OPENAI_API_KEY:undefined, ORANGE_V2_GEMINI_API_KEY:undefined,
    ORANGE_V2_ORIGIN:origin, ORANGE_V2_ACCESS_TOKEN:token, ORANGE_V2_PROVIDER_BUDGET_CONFIRMED:'1',
  }
  const previous = Object.fromEntries(Object.keys(env).map(name=>[name,process.env[name]]))
  const setEnv = entries => {
    for (const [key,value] of Object.entries(entries)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
  const request = (path, action='transcribe') => new Request(origin+path,{
    method:'POST',
    headers:{Origin:origin,'X-Orange-Access':token,'Content-Type':action==='transcribe'?'audio/webm':'application/json'},
    body:action==='transcribe'?new Uint8Array([1]):JSON.stringify({cardId:'ON00608-review-1',mode:'free',transcript:'I can hardly wait for the bell.'}),
  })
  const fetchMock = t.mock.method(globalThis,'fetch',async (url,init)=>{
    if (url.startsWith('https://api.openai.com/')) {
      assert.equal(init.headers.Authorization,'Bearer mock-v2-openai')
      return Response.json({text:'I can hardly wait for the bell.'})
    }
    assert.equal(init.headers['x-goog-api-key'],'mock-v2-gemini')
    const result = {meaning:'good',naturalness:'good',target:'retry',feedback:'Clear.',korean:'명확해요.',alternative:'I can hardly wait.',uncertain:false}
    return Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(result)}]}}]})
  })
  try {
    setEnv(env)
    assert.equal((await v2.fetch(request('/api/v2?action=transcribe'))).status,503)
    assert.equal((await v2.fetch(request('/api/v2?action=coach','coach'))).status,503)
    assert.equal(fetchMock.mock.callCount(),0)
    setEnv({
      OPENAI_API_KEY:undefined, GEMINI_API_KEY:undefined,
      ORANGE_V2_OPENAI_API_KEY:'mock-v2-openai', ORANGE_V2_GEMINI_API_KEY:'mock-v2-gemini',
    })
    assert.equal((await v1.fetch(request('/api/transcribe'))).status,503)
    assert.equal((await v2.fetch(request('/api/v2?action=transcribe'))).status,200)
    assert.equal((await v2.fetch(request('/api/v2?action=coach','coach'))).status,200)
    assert.equal(fetchMock.mock.callCount(),2)
  } finally { setEnv(previous) }
})
