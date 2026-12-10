import { handleCoaching } from './v2-coaching.ts'
import type { ServerEnv } from './api.ts'
import prepared from '../docs/onv2-02/integrated-learning.json' with { type: 'json' }
import approvedQuiz from '../docs/onv2-02/quiz-approved.json' with { type: 'json' }
import fixture from '../tests/v2/fixture.json' with { type: 'json' }

const quizCards = new Map(approvedQuiz.filter(card=>card.approvedForQuiz).map(card=>[card.id,card]))
const cards = new Map([...prepared.cards, ...fixture.cards.filter(card=>card.fixtureEligible)].map(card=>[card.id,card]))


export function handleDevelopmentCoaching(request: Request, env: ServerEnv) {
  const action = new URL(request.url).pathname.split('/').at(-1) ?? ''
  return handleCoaching(request,env,cards,quizCards,action,'development')
}
