import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { browse, classify, initialProgress, localDay } from '../../src/v2/learning'
import type { Card, Catalog, Progress, ProgressMap, State } from '../../src/v2/learning'
import { fixtureProgress, openFixtureDatabase, saveFixtureProgress } from '../../src/v2/fixture-storage'
import fixture from './fixture.json'

const catalog: Catalog = {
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
const lessons = [...new Set(catalog.cards.flatMap(card => card.lessons))]

function Preview({ db, saved }: { db: IDBDatabase; saved: ProgressMap }) {
  const [progress, setProgress] = useState<ProgressMap>({ ...initial, ...saved })
  const [tab, setTab] = useState<'learn' | 'done'>('learn')
  const [query, setQuery] = useState('')
  const [lesson, setLesson] = useState('')
  const [state, setState] = useState<State | ''>('')
  const [undo, setUndo] = useState<{ id: string; value: Progress }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const buckets = browse(catalog, progress, { tab, query, lesson: lesson || undefined, state: tab === 'learn' && state ? state : undefined, fixture: true })

  async function persist(id: string, value: Progress, previous?: Progress) {
    setBusy(true)
    setError('')
    try {
      await saveFixtureProgress(db, id, value)
      setProgress(current => ({ ...current, [id]: value }))
      setUndo(previous ? { id, value: previous } : undefined)
    } catch {
      setError('학습 상태를 저장하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  function change(card: Card, state: 'known' | 'learning') {
    const previous = progress[card.id] ?? initialProgress()
    void persist(card.id, classify(card, previous, state, localDay(), true), previous)
  }

  return <main>
    <h1>Orange Note V2 테스트 전용</h1>
    <nav aria-label="학습 상태">
      <button aria-pressed={tab === 'learn'} onClick={() => setTab('learn')}>Learn</button>
      <button aria-pressed={tab === 'done'} onClick={() => setTab('done')}>Done</button>
    </nav>
    <label>검색 <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    <label>강의 <select value={lesson} onChange={event => setLesson(event.target.value)}>
      <option value="">전체</option>{lessons.map(item => <option key={item}>{item}</option>)}
    </select></label>
    {tab === 'learn' && <label>진도 <select value={state} onChange={event => {
      const value = event.target.value
      setState(value === 'new' || value === 'learning' ? value : '')
    }}>
      <option value="">전체</option><option value="new">미학습</option><option value="learning">학습 중</option>
    </select></label>}
    {undo && <button disabled={busy} onClick={() => void persist(undo.id, undo.value)}>실행 취소</button>}
    {error && <p role="alert">{error}</p>}
    {buckets.length === 0 && <p>표시할 카드가 없습니다.</p>}
    {buckets.map(bucket => <section key={bucket.key}>
      <h2>{bucket.label}</h2>
      <ul>{bucket.cards.map(card => <li key={card.id}>
        <span lang="en">{card.expression}</span> · {card.meaning}{' '}
        <button disabled={busy} onClick={() => change(card, tab === 'learn' ? 'known' : 'learning')}>
          {tab === 'learn' ? '완료' : '다시 학습'}
        </button>
      </li>)}</ul>
    </section>)}
  </main>
}

if (import.meta.env.DEV) {
  const root = createRoot(document.getElementById('root')!)
  openFixtureDatabase('orange-notebook-v2-fixture')
    .then(async db => root.render(<Preview db={db} saved={await fixtureProgress(db)} />))
    .catch(() => root.render(<p role="alert">테스트 저장소를 열 수 없습니다.</p>))
}
