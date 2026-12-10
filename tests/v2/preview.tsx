import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { browse, classify, initialProgress, localDay } from '../../src/v2/learning'
import type { Card, Catalog, Progress, ProgressMap, State } from '../../src/v2/learning'
import { fixtureProgress, openFixtureDatabase, saveFixtureProgress } from '../../src/v2/fixture-storage'
import fixture from './fixture.json'
import reviewCatalog from '../../docs/onv2-02/integrated-learning.json'
import { downloadFixtureBackup, readFixtureBackup, restoreFixture } from './backup-file'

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
  const [tab, setTab] = useState<'learn' | 'done' | 'review'>('learn')
  const [query, setQuery] = useState('')
  const [lesson, setLesson] = useState('')
  const [state, setState] = useState<State | ''>('')
  const [undo, setUndo] = useState<{ id: string; value: Progress }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [pendingRestore, setPendingRestore] = useState<Awaited<ReturnType<typeof readFixtureBackup>>>()
  const [group, setGroup] = useState('')
  const [limit, setLimit] = useState(20)
  const reviewCards = tab === 'review' ? reviewCatalog.cards.filter(card =>
    (!group || card.groupCandidates?.includes(group)) &&
    (card.expression + ' ' + card.meaning + ' ' + card.id).toLowerCase().includes(query.trim().toLowerCase())) : []
  const buckets = browse(catalog, progress, { tab: tab === 'done' ? 'done' : 'learn', query, lesson: lesson || undefined, state: tab === 'learn' && state ? state : undefined, fixture: true })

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

  async function backupAction(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch {
      setError('백업 작업을 완료하지 못했습니다. 형식과 저장소 충돌 여부를 확인하세요.')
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
      <button aria-pressed={tab === 'review'} onClick={() => setTab('review')}>검수 자료</button>
    </nav>
    <section aria-label="테스트 백업">
      <button disabled={busy} onClick={() => void backupAction(() => downloadFixtureBackup(db))}>테스트 백업 다운로드</button>
      <label>테스트 복원 파일 <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        setPendingRestore(undefined)
        if (file) void backupAction(async () => setPendingRestore(await readFixtureBackup(file)))
      }} /></label>
      {pendingRestore && <div>
        <p>녹음 {pendingRestore.recordings.length}개 · 기존 진도 {pendingRestore.progress.length}개 · 학습 상태 {pendingRestore.learning.length}개</p>
        <button disabled={busy} onClick={() => void backupAction(async () => {
          await restoreFixture(db, pendingRestore)
          setProgress({ ...initial, ...await fixtureProgress(db) })
          setPendingRestore(undefined)
          setUndo(undefined)
          setMessage('테스트 백업을 복원했습니다.')
        })}>테스트 복원 적용</button>
        <button disabled={busy} onClick={() => setPendingRestore(undefined)}>취소</button>
      </div>}
      {message && <p role="status">{message}</p>}
    </section>
    <label>검색 <input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(20) }} /></label>
    {tab === 'review' && <section aria-label="미승인 학습 준비 자료">
      <label>의미 그룹 <select value={group} onChange={event => {setGroup(event.target.value);setLimit(20)}}>
        <option value="">전체</option>
        {reviewCatalog.groups.filter(item => item.id.startsWith('G')).map(item =>
          <option key={item.id} value={item.id}>{item.labelKo}</option>)}
      </select></label>
      <p role="status">검수 자료 {reviewCards.length}개</p>
      <ul>{reviewCards.slice(0, limit).map(card => <li key={card.id}>
        <span lang="en">{card.expression}</span> · {card.meaning} <small>{card.id}</small>
      </li>)}</ul>
      {reviewCards.length > limit && <button onClick={() => setLimit(limit + 20)}>검수 자료 더 보기</button>}
    </section>}
    {tab !== 'review' && <label>강의 <select value={lesson} onChange={event => setLesson(event.target.value)}>
      <option value="">전체</option>{lessons.map(item => <option key={item}>{item}</option>)}
    </select></label>}
    {tab === 'learn' && <label>진도 <select value={state} onChange={event => {
      const value = event.target.value
      setState(value === 'new' || value === 'learning' ? value : '')
    }}>
      <option value="">전체</option><option value="new">미학습</option><option value="learning">학습 중</option>
    </select></label>}
    {tab !== 'review' && undo && <button disabled={busy} onClick={() => void persist(undo.id, undo.value)}>실행 취소</button>}
    {error && <p role="alert">{error}</p>}
    {tab !== 'review' && buckets.length === 0 && <p>표시할 카드가 없습니다.</p>}
    {tab !== 'review' && buckets.map(bucket => <section key={bucket.key}>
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
