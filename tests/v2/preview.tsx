import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { browse, classify, initialProgress, localDay } from '../../src/v2/learning'
import type { Card, Catalog, Progress, ProgressMap, State } from '../../src/v2/learning'
import { fixtureProgress, openFixtureDatabase, saveFixtureProgress } from '../../src/v2/fixture-storage'
import fixture from './fixture.json'
import reviewCatalog from '../../docs/onv2-02/integrated-learning.json'
import groupContext from '../../docs/onv2-02/preview-groups.json'
import '../../src/style.css'
import { downloadFixtureBackup, readFixtureBackup, restoreFixture } from './backup-file'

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
  cards: reviewCatalog.cards.map(card => ({ ...card, approval: 'pending' })),
  groups: []
} : fixtureCatalog
const startingProgress = real ? {} : initial
const lessons = [...new Set(catalog.cards.flatMap(card => card.lessons))]

function Preview({ db, saved }: { db: IDBDatabase; saved: ProgressMap }) {
  const [progress, setProgress] = useState<ProgressMap>({ ...startingProgress, ...saved })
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
  const groupCards = real && group ? catalog.cards.filter(card => membership[card.id]?.includes(group)) : catalog.cards
  const buckets = browse({ ...catalog, cards: groupCards }, progress, { tab: tab === 'done' ? 'done' : 'learn', query, lesson: lesson || undefined, state: tab === 'learn' && state ? state : undefined, fixture: !real, preview: real })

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
    void persist(card.id, classify(card, previous, state, localDay(), !real, real), previous)
  }

  const shown = real ? buckets.slice(0, limit) : buckets
  return <main style={{ maxWidth: '64rem', margin: '2rem auto', padding: '0 1rem' }}>
    <h1>{real ? 'Orange Note V2 학습 미리보기' : 'Orange Note V2 테스트 전용'}</h1>
    <p><a href='/'>기존 Orange Note</a> · <a href={real ? '/tests/v2/index.html' : '?catalog=real'}>{real ? 'fixture 테스트' : '실제 카드 미리보기'}</a></p>
    {real && <p>개발용 학습 상태는 별도 저장됩니다. 카드와 의미 그룹은 승인 검토용입니다.</p>}
    <nav aria-label="학습 상태">
      <button aria-pressed={tab === 'learn'} onClick={() => {setTab('learn');setLimit(20)}}>Learn</button>
      <button aria-pressed={tab === 'done'} onClick={() => {setTab('done');setLimit(20)}}>Done</button>
      <button aria-pressed={tab === 'review'} onClick={() => setTab('review')}>검수 자료</button>
    </nav>
    <details aria-label="개발 데이터 백업">
      <summary>개발 데이터 백업 및 복원</summary>
      <p>파일에 개발 저장소의 녹음, 기존 형식 진도, Learn/Done 상태가 포함됩니다.</p>
      <button disabled={busy} onClick={() => void backupAction(() => downloadFixtureBackup(db))}>테스트 백업 다운로드</button>
      <label>테스트 복원 파일 <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        setPendingRestore(undefined)
        if (file) void backupAction(async () => setPendingRestore(await readFixtureBackup(file, db.name)))
      }} /></label>
      {pendingRestore && <div>
        <p>녹음 {pendingRestore.recordings.length}개 · 기존 진도 {pendingRestore.progress.length}개 · 학습 상태 {pendingRestore.learning.length}개</p>
        <button disabled={busy} onClick={() => void backupAction(async () => {
          await restoreFixture(db, pendingRestore)
          setProgress({ ...startingProgress, ...await fixtureProgress(db) })
          setPendingRestore(undefined)
          setUndo(undefined)
          setMessage('테스트 백업을 복원했습니다.')
        })}>테스트 복원 적용</button>
        <button disabled={busy} onClick={() => setPendingRestore(undefined)}>취소</button>
      </div>}
      {message && <p role="status">{message}</p>}
    </details>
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
    {real && tab !== 'review' && <label>의미 그룹 <select value={group} onChange={event => {setGroup(event.target.value);setLimit(20)}}>
      <option value="">전체</option>
      {groups.map(item => <option key={item.id} value={item.id}>{item.labelKo}</option>)}
    </select></label>}
    {tab !== 'review' && <label>강의 <select value={lesson} onChange={event => {setLesson(event.target.value);setLimit(20)}}>
      <option value="">전체</option>{lessons.map(item => <option key={item}>{item}</option>)}
    </select></label>}
    {tab === 'learn' && <label>진도 <select value={state} onChange={event => {
      setLimit(20)
      const value = event.target.value
      setState(value === 'new' || value === 'learning' ? value : '')
    }}>
      <option value="">전체</option><option value="new">미학습</option><option value="learning">학습 중</option>
    </select></label>}
    {tab !== 'review' && undo && <button disabled={busy} onClick={() => void persist(undo.id, undo.value)}>실행 취소</button>}
    {error && <p role="alert">{error}</p>}
    {real && tab !== 'review' && <p role='status'>{tab === 'done' ? '완료' : '학습'} 카드 {buckets.length}개</p>}
    {tab !== 'review' && buckets.length === 0 && <p>표시할 카드가 없습니다.</p>}
    {tab !== 'review' && shown.map(bucket => <section key={bucket.key}>
      {!real && <h2>{bucket.label}</h2>}
      <ul>{bucket.cards.map(card => <li key={card.id}>
        <span lang="en">{card.expression}</span> · {card.meaning}{' '}
        {real && <details>
          <summary>원문 및 출처 · {card.id}</summary>
          <p>{card.original}</p>
          <p>{card.sourceIds.join(', ')} · {card.lessons.join(', ')}</p>
        </details>}
        {real && tab === 'learn' && (progress[card.id]?.state ?? 'new') === 'new' &&
          <button disabled={busy} onClick={() => change(card, 'learning')}>학습 시작</button>}
        <button disabled={busy} onClick={() => change(card, tab === 'learn' ? 'known' : 'learning')}>
          {tab === 'learn' ? '완료' : '다시 학습'}
        </button>
      </li>)}</ul>
    </section>)}
    {real && tab !== 'review' && buckets.length > limit && <button onClick={() => setLimit(limit + 20)}>카드 더 보기</button>}
  </main>
}

if (import.meta.env.DEV) {
  const root = createRoot(document.getElementById('root')!)
  openFixtureDatabase(real ? 'orange-notebook-v2-preview' : 'orange-notebook-v2-fixture')
    .then(async db => root.render(<Preview db={db} saved={await fixtureProgress(db)} />))
    .catch(() => root.render(<p role="alert">테스트 저장소를 열 수 없습니다.</p>))
}
