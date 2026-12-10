import approvedQuiz from '../docs/onv2-02/quiz-approved.json' with {type:'json'}
import type { ServerEnv } from './api.ts'
import { handleCoaching } from './v2-coaching.ts'

export interface ReleaseEnv extends ServerEnv {
  ORANGE_V2_ORIGIN?:string
  ORANGE_V2_ACCESS_TOKEN?:string
  ORANGE_V2_PROVIDER_BUDGET_CONFIRMED?:string
}
const allowed = new Map(approvedQuiz.filter(card=>card.approvedForQuiz).map(card=>[card.id,card]))
const encode = (value:string) => new TextEncoder().encode(value)
const digest = async (value:string) => new Uint8Array(await crypto.subtle.digest('SHA-256',encode(value)))

function deny(error:string,status:number) {
  return Response.json({error},{status,headers:{'Cache-Control':'no-store'}})
}

export async function handleReleaseCoaching(request:Request, env:ReleaseEnv) {
  const url = new URL(request.url), expected = env.ORANGE_V2_ORIGIN?.trim()
  const token = env.ORANGE_V2_ACCESS_TOKEN?.trim()
  if (env.ORANGE_V2_PROVIDER_BUDGET_CONFIRMED!=='1' || !expected || !token || token.length<24) {
    return deny('AI 서비스를 사용하려면 서버 접근 및 공급자 사용 한도를 설정하세요.',503)
  }
  if (request.method!=='POST') return deny('Use POST',405)
  if (url.origin!==expected || request.headers.get('origin')!==expected ||
      request.headers.get('sec-fetch-site')==='cross-site' ||
      (url.protocol!=='https:' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname))) return deny('Origin not allowed',403)
  const submitted = request.headers.get('x-orange-access')??''
  if (!submitted || submitted.length>128) return deny('AI 이용 코드를 확인하세요.',401)
  const [left,right] = await Promise.all([digest(token),digest(submitted)])
  let difference = 0
  for (let i=0;i<left.length;i++) difference |= left[i]^right[i]
  if (difference) return deny('AI 이용 코드를 확인하세요.',401)
  return handleCoaching(request,env,allowed,allowed,url.searchParams.get('action')??'','release')
}
