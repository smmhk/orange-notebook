import { useEffect, useState } from 'react'
import { activitySummary, browse, classify, dueCards, initialProgress, localDay } from './learning'
import type { Card, Catalog, Progress, ProgressMap, State } from './learning'
import { ActivityLog } from './activity-log'
import { Speaking } from './speaking'
import approvedQuiz from '../../docs/onv2-02/quiz-approved.json'
import { downloadBackupFile, downloadFixtureBackup, readFixtureBackup, restoreFixture } from './backup-file'


import { developmentHistory, fixtureProgress, saveFixtureProgress } from './fixture-storage'
import { inspectLegacySource, importLegacySource, prepareLegacyBackup, verifyLegacyBackup } from './legacy-import'
export function StudyApp({db,saved,variant,catalog,groups,membership,startingProgress,reviewCardsSource=catalog.cards}: {
  db:IDBDatabase; saved:ProgressMap; variant:'fixture'|'preview'|'release'; catalog:Catalog
  groups:readonly {id:string; labelKo:string}[]; membership:Readonly<Record<string,readonly string[]>>
  startingProgress:ProgressMap; reviewCardsSource?:readonly Card[]
}) {
  const real = variant!=='fixture', release = variant==='release'
  const quizCatalog: Catalog = {
    groups: [],
    cards:approvedQuiz.filter(card=>card.approvedForQuiz).map(card=>({...card,approval:'approved'}))
  }
  const lessons = [...new Set(catalog.cards.flatMap(card=>card.lessons))]
  const [progress, setProgress] = useState<ProgressMap>({ ...startingProgress, ...saved })
  const [tab, setTab] = useState<'learn' | 'done' | 'review' | 'due' | 'quiz' | 'activity' | 'home' | 'settings' | 'stats'>(release?'home':'learn')
  const [access,setAccess] = useState('')
  const [legacy,setLegacy] = useState<Awaited<ReturnType<typeof inspectLegacySource>>>()
  const [preparedLegacy,setPreparedLegacy] = useState<Blob>()
  const [legacyVerified,setLegacyVerified] = useState(false)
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
  const [usedExpression,setUsedExpression] = useState('')
  const [session, setSession] = useState<{card: Card; review: boolean; quiz?: boolean}>()
  const [history, setHistory] = useState<Awaited<ReturnType<typeof developmentHistory>>>({attempts:[],rewards:[],legacyRewardKeys:[]})
  const assessmentCatalog = real ? quizCatalog : catalog
  const due = dueCards(assessmentCatalog, progress, localDay(), !real)
  const v2Rewards = history.rewards.filter(reward=>reward.kind!=='legacy')
  const stats = activitySummary(assessmentCatalog, progress, history.attempts, v2Rewards, localDay(), !real)
  const rewardBreakdown = '오렌지 '+(history.legacyRewardKeys.length+stats.oranges)+'개 · V1 '+history.legacyRewardKeys.length+'개 · V2 '+stats.oranges+'개'
  const showCards = tab === 'learn' || tab === 'done'
  useEffect(() => {
    let live = true
    developmentHistory(db).then(value=>{ if (live) setHistory(value) }).catch(()=>{
      if (live) setError('말하기 기록을 읽을 수 없습니다.')
    })
    return () => { live = false }
  }, [db])

  async function syncSession(failedReview: boolean) {
    try {
      const [saved, updated] = await Promise.all([fixtureProgress(db), developmentHistory(db)])
      setProgress({...startingProgress,...saved})
      setHistory(updated)
      setUndo(undefined)
      if (failedReview) {
        setSession(undefined)
        setTab('learn')
        setQuery('')
        setLesson('')
        setState('')
        setLimit(20)
        setMessage('복습 실패 카드가 Learn으로 이동했습니다.')
      }
    } catch {
      setError('말하기 결과를 다시 읽을 수 없습니다. 새로고침해 주세요.')
    }
  }
  const reviewCards = tab === 'review' ? reviewCardsSource.filter(card =>
    (!group || membership[card.id]?.includes(group)) &&
    (card.expression + ' ' + card.meaning + ' ' + card.id).toLowerCase().includes(query.trim().toLowerCase())) : []
  const groupCards = real && group ? catalog.cards.filter(card => membership[card.id]?.includes(group)) : catalog.cards
  const buckets = browse({ ...catalog, cards: groupCards }, progress, { tab: tab === 'done' ? 'done' : 'learn', query, lesson: lesson || undefined, state: tab === 'learn' && state ? state : undefined, fixture: !real, preview: variant==='preview' })

  async function persist(id: string, value: Progress, previous?: Progress) {
    setBusy(true)
    setError('')
    try {
      const revision = progress[id]?.revision ?? 0
      const next = { ...value, revision: revision + 1 }
      await saveFixtureProgress(db, id, next, revision)
      setProgress(current => ({ ...current, [id]: next }))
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
    void persist(card.id, classify(card, previous, state, localDay(), !real, variant==='preview'), previous)
  }

  const shown = real ? buckets.slice(0, limit) : buckets
  if (session) return <main style={{maxWidth:'64rem',margin:'2rem auto',padding:'0 1rem'}}>
    <button onClick={() => setSession(undefined)}>학습 화면으로</button>
    {error && <p role="alert">{error}</p>}
    <Speaking key={session.card.id} db={db} card={session.card} review={session.review} fixture={!real} quiz={!!session.quiz} release={release} access={access}
      progress={progress[session.card.id] ?? initialProgress()} onSaved={failed => void syncSession(failed)} />
  </main>
  return <main className='v2-shell' style={{ maxWidth: '64rem', margin: '2rem auto', padding: '0 1rem' }}>
    <h1 className="brand">{release ? 'Orange Note V2' : real ? 'Orange Note V2 학습 미리보기' : 'Orange Note V2 테스트 전용'}</h1>
    <p><a href='/'>기존 Orange Note</a>{import.meta.env.DEV && !release && <> · <a href={real ? '/tests/v2/index.html' : '?catalog=real'}>{real ? 'fixture 테스트' : '실제 카드 미리보기'}</a></>}</p>
    {variant==='preview' && <p>개발용 학습 상태는 별도 저장됩니다. 카드와 의미 그룹은 승인 검토용입니다.</p>}
    <nav className="v2-nav" aria-label="학습 상태">
      {release && <button aria-pressed={tab==='home'} onClick={()=>setTab('home')}>홈</button>}
      <button aria-pressed={tab === 'learn'} onClick={() => {setTab('learn');setLimit(20)}}>Learn</button>
      <button aria-pressed={tab === 'done'} onClick={() => {setTab('done');setLimit(20)}}>Done</button>
      {real && <button aria-pressed={tab === 'quiz'} onClick={() => setTab('quiz')}>승인 퀴즈 ({quizCatalog.cards.length})</button>}
      <button aria-pressed={tab === 'due'} onClick={() => {setTab('due');setMessage('')}}>복습 ({due.length})</button>
      {import.meta.env.DEV && !release && <button aria-pressed={tab === 'review'} onClick={() => setTab('review')}>검수 자료</button>}
      {release && <button aria-pressed={tab==='settings'} onClick={()=>setTab('settings')}>설정</button>}
      <button aria-pressed={tab==='activity'} onClick={()=>{setUsedExpression('');setTab('activity')}}>활동 기록</button>
      {release && <button aria-pressed={tab==='stats'} onClick={()=>setTab('stats')}>학습 통계</button>}
    </nav>
    {variant==='preview' && <p>개발 학습 완료 {catalog.cards.filter(card=>progress[card.id]?.state==='known').length}개</p>}
    <p>채점 대상 완료 {stats.known}/{stats.total} · 말하기 성공 {stats.speakingSuccesses}/{stats.speakingAttempts} · 복습 성공 {stats.reviewSuccesses}/{stats.reviewAttempts} · {release?rewardBreakdown:'오렌지 '+stats.oranges+'개'}</p>
    {tab==='home' && <section>
      <h2>오늘의 영어 학습</h2>
      <p>승인된 표현 {quizCatalog.cards.length}장 · 오늘 복습 {due.length}장</p>
      <button className='button primary' onClick={()=>setTab('learn')}>학습 시작</button>
      <button onClick={()=>setTab('quiz')}>말하기 퀴즈</button>
    </section>}
    {tab==='settings' && <section aria-label="서비스 설정">
      <h2>설정</h2>
      <label>AI 이용 코드 <input type="password" autoComplete="off" value={access} onChange={event=>setAccess(event.target.value)} /></label>
      <p>코드는 현재 화면을 닫을 때 지워집니다.</p>
      <h3>기존 Orange Note 기록 가져오기</h3>
      <button disabled={busy} onClick={()=>void backupAction(async()=>{
        setLegacy(undefined);setPreparedLegacy(undefined);setLegacyVerified(false)
        setLegacy(await inspectLegacySource())
      })}>기존 기록 확인</button>
      {legacy && <>
        <p>녹음 {legacy.recordings.length}개 · 진도 {legacy.progress.length}개 · 607 보조 기록 {legacy.legacy607?'있음':'없음'}</p>
        <button disabled={busy} onClick={()=>void backupAction(async()=>{
          setPreparedLegacy(undefined);setLegacyVerified(false)
          const backup = await prepareLegacyBackup(legacy)
          downloadBackupFile(backup,'orange-notebook-v1')
          setPreparedLegacy(backup)
        })}>V1 백업 다운로드</button>
        {preparedLegacy && <label>다운로드한 V1 백업 검증 <input type="file" aria-label="다운로드한 V1 백업 검증"
          accept=".json,application/json" disabled={busy} onChange={event=>{
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            setLegacyVerified(false)
            if (file) void backupAction(async()=>{
              await verifyLegacyBackup(preparedLegacy,file)
              setLegacyVerified(true)
              setMessage('V1 백업 파일 검증 완료')
            })
          }} /></label>}
        <button disabled={busy || !legacyVerified} onClick={()=>void backupAction(async()=>{
          if (!preparedLegacy || !legacyVerified) return
          setLegacyVerified(false)
          const result = await importLegacySource(db,preparedLegacy)
          setLegacy(undefined);setPreparedLegacy(undefined)
          setHistory(await developmentHistory(db))
          setMessage('이전 전 '+result.before+'개 · 추가 '+result.inserted+'개 · 동일 '+result.unchanged+'개 · 이전 후 '+result.after+'개')
        })}>확인한 기존 기록 가져오기</button>
        <button disabled={busy} onClick={()=>{setLegacy(undefined);setPreparedLegacy(undefined);setLegacyVerified(false)}}>가져오기 취소</button>
      </>}
    </section>}
    {tab==='activity' && <ActivityLog db={db} expression={usedExpression} />}
    {(tab==='stats' || !release && tab==='activity') && <section aria-label="학습 통계">
        <h2>학습 통계</h2>
        <p>채점 대상 완료율 {stats.completionRate===null?'—':Math.round(stats.completionRate*100)+'%'} · 연속 학습 {stats.streak}일 · 장기 기억 {stats.longTerm}장</p>
        <p>말하기 성공률 {stats.speakingSuccessRate===null?'—':Math.round(stats.speakingSuccessRate*100)+'%'} · 복습 성공률 {stats.reviewAttempts?Math.round(stats.reviewSuccesses/stats.reviewAttempts*100)+'%':'—'}</p>
        <details>
          <summary>그룹별 진도</summary>
          <p>완료 수는 통계에서 카드마다 한 그룹에만 표시합니다. 미승인 카드의 개발 진도는 별도로 표시합니다.</p>
          <ul>{groups.map(group=>{
            const members = catalog.cards.filter(card=>real?membership[card.id]?.[0]===group.id:card.primaryGroupId===group.id)
            const approved = assessmentCatalog.cards.filter(card=>members.some(member=>member.id===card.id) && card.approval==='approved')
            return <li key={group.id}>{group.labelKo} · 채점 대상 {approved.filter(card=>progress[card.id]?.state==='known').length}/{approved.length}
              {real && ' · 개발 진도 '+members.filter(card=>progress[card.id]?.state==='known').length+'/'+members.length}</li>
          })}</ul>
        </details>
        {release && <p>누적 {rewardBreakdown}</p>}
        <details><summary>오렌지 지급 이력</summary><ul>
          {release && history.legacyRewardKeys.map(key=><li key={'v1:'+key}>V1 지급 · {key}</li>)}
          {v2Rewards.map(reward=>
          <li key={reward.id}>{reward.day} · {reward.cardId} · {reward.kind==='review'?'복습 단계 '+((reward.stage??0)+1):'최초 말하기'}</li>)}</ul></details>
      </section>}
    {real && tab === 'quiz' && <section aria-label="승인 퀴즈">
      <h2>한국어 뜻으로 영어 말하기</h2>
      <ul>{quizCatalog.cards.map(card=><li key={card.id}>
        <button onClick={() => setSession({card,review:false,quiz:true})}>{card.meaning}</button>
      </li>)}</ul>
    </section>}
    {tab === 'due' && <section aria-label="오늘 복습">
      {due.length === 0 && <p>오늘 복습할 카드가 없습니다.</p>}
      {due.map(card=><button key={card.id} onClick={() => setSession({card,review:true,quiz:real})}>
        복습 {card.id} · 단계 {(progress[card.id]?.stage ?? 0) + 1}
      </button>)}
    </section>}
    {(!release || tab==='settings') && <details aria-label={release?'백업 및 복원':'개발 데이터 백업'}>
      <summary>개발 데이터 백업 및 복원</summary>
      <p>파일에 녹음, 진도, 학습 상태와 보상 기록이 포함됩니다.</p>
      <button disabled={busy} onClick={() => void backupAction(() => downloadFixtureBackup(db))}>{release?'백업 다운로드':'테스트 백업 다운로드'}</button>
      <label>{release?'복원 파일':'테스트 복원 파일'} <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        setPendingRestore(undefined)
        if (file) void backupAction(async () => setPendingRestore(await readFixtureBackup(file, db.name)))
      }} /></label>
      {pendingRestore && <div>
        <p>녹음 {pendingRestore.recordings.length}개 · 기존 진도 {pendingRestore.progress.length}개 · 학습 상태 {pendingRestore.learning.length}개 · 시도 {pendingRestore.attempts.length}개 · 보상 {pendingRestore.rewards.length}개 · 사용 기록 {pendingRestore.realLifeUses.length}개</p>
        <button disabled={busy} onClick={() => void backupAction(async () => {
          const restored = await restoreFixture(db, pendingRestore)
          setProgress({ ...startingProgress, ...await fixtureProgress(db) })
          setPendingRestore(undefined)
          setUndo(undefined)
          setHistory(await developmentHistory(db))
          setMessage((release?'백업을 복원했습니다. 추가 ':'테스트 백업을 복원했습니다. 추가 ') + restored.inserted + '개 · 동일 ' + restored.unchanged + '개')
        })}>{release?'확인 후 복원':'테스트 복원 적용'}</button>
        <button disabled={busy} onClick={() => setPendingRestore(undefined)}>취소</button>
      </div>}
    </details>}
    {message && <p role="status">{message}</p>}
    {(showCards || tab==='review') && <label>검색 <input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(20) }} /></label>}
    {import.meta.env.DEV && tab === 'review' && <section aria-label="미승인 학습 준비 자료">
      <label>의미 그룹 <select value={group} onChange={event => {setGroup(event.target.value);setLimit(20)}}>
        <option value="">전체</option>
        {groups.map(item =>
          <option key={item.id} value={item.id}>{item.labelKo}</option>)}
      </select></label>
      <p role="status">검수 자료 {reviewCards.length}개</p>
      <ul>{reviewCards.slice(0, limit).map(card => <li key={card.id}>
        <span lang="en">{card.expression}</span> · {card.meaning} <small>{card.id}</small>
      </li>)}</ul>
      {reviewCards.length > limit && <button onClick={() => setLimit(limit + 20)}>검수 자료 더 보기</button>}
    </section>}
    {real && showCards && <label>의미 그룹 <select value={group} onChange={event => {setGroup(event.target.value);setLimit(20)}}>
      <option value="">전체</option>
      {groups.map(item => <option key={item.id} value={item.id}>{item.labelKo}</option>)}
    </select></label>}
    {showCards && <label>강의 <select value={lesson} onChange={event => {setLesson(event.target.value);setLimit(20)}}>
      <option value="">전체</option>{lessons.map(item => <option key={item}>{item}</option>)}
    </select></label>}
    {tab === 'learn' && <label>진도 <select value={state} onChange={event => {
      setLimit(20)
      const value = event.target.value
      setState(value === 'new' || value === 'learning' ? value : '')
    }}>
      <option value="">전체</option><option value="new">미학습</option><option value="learning">학습 중</option>
    </select></label>}
    {showCards && undo && <button disabled={busy} onClick={() => void persist(undo.id, undo.value)}>실행 취소</button>}
    {error && <p role="alert">{error}</p>}
    {real && showCards && <p role='status'>{tab === 'done' ? '완료' : '학습'} 카드 {buckets.length}개</p>}
    {showCards && buckets.length === 0 && <p>표시할 카드가 없습니다.</p>}
    {showCards && shown.map(bucket => <section key={bucket.key}>
      {!real && <h2>{bucket.label}</h2>}
      <ul>{bucket.cards.map(card => <li key={card.id}>
        <span lang="en">{card.expression}</span> · {card.meaning}{' '}
        <button disabled={busy} onClick={() => setSession({card,review:false})}>말하기 연습</button>
        <button onClick={()=>{setUsedExpression(card.expression);setTab('activity')}}>오늘 실제로 썼어요</button>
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
    {real && showCards && buckets.length > limit && <button onClick={() => setLimit(limit + 20)}>카드 더 보기</button>}
  </main>
}
