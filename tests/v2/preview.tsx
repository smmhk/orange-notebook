import { createRoot } from 'react-dom/client'
import type { Attempt, Card, Catalog, Progress, ProgressMap, Reward, State } from '../../src/v2/learning'
import { fixtureProgress, openFixtureDatabase } from '../../src/v2/fixture-storage'
import fixture from './fixture.json'
import reviewCatalog from '../../docs/onv2-02/integrated-learning.json'
import groupContext from '../../docs/onv2-02/preview-groups.json'
import approvedQuiz from '../../docs/onv2-02/quiz-approved.json'
import '../../src/style.css'
import { StudyApp } from '../../src/v2/StudyApp'

const fixtureCatalog: Catalog = {
  groups: fixture.groups.map(group => ({ ...group, approved: true })),
  cards: fixture.cards.map(card => ({
    ...card, meaning: card.meaning ?? '', original: card.expression,
    sourceIds: ['test:' + card.id], lessons: ['test'],
    approval: card.fixtureEligible ? 'approved' : 'pending', fixtureOnly: true
  }))
}
const initial: ProgressMap = Object.fromEntries(Object.entries(fixture.initialProgress).map(([id, value]) => {
  const { state } = value
  if (state !== 'new' && state !== 'learning' && state !== 'known') throw new Error('Invalid fixture progress')
  return [id, { state, stage: value.reviewStage, nextReview: value.nextReviewDate, revision: 0 }]
}))
const real = new URLSearchParams(location.search).get('catalog') === 'real'
const groups = reviewCatalog.groups.filter(group => group.id.startsWith('G'))
const membership: Readonly<Record<string, readonly string[]>> = groupContext
const catalog: Catalog = real ? {
  cards: reviewCatalog.cards.map(card => ({ ...card, approval: 'pending', studyOnly:true })),
  groups: []
} : fixtureCatalog
const startingProgress = real ? {} : initial
const assessmentCatalog: Catalog = real ? {groups:[],cards:approvedQuiz.filter(card=>card.approvedForQuiz).map(card=>({...card,approval:'approved'}))} : fixtureCatalog

if (import.meta.env.DEV) {
  const root = createRoot(document.getElementById('root')!)
  openFixtureDatabase(real ? 'orange-notebook-v2-preview' : 'orange-notebook-v2-fixture')
    .then(async db => root.render(<StudyApp db={db} saved={await fixtureProgress(db)} variant={real?'preview':'fixture'} catalog={catalog} assessmentCatalog={assessmentCatalog}
      groups={real?groups:fixtureCatalog.groups} membership={membership} startingProgress={startingProgress}
      reviewCardsSource={reviewCatalog.cards.map(card=>({...card,approval:'pending'}))} />))
    .catch(() => root.render(<p role="alert">테스트 저장소를 열 수 없습니다.</p>))
}
