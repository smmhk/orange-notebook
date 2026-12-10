import { useEffect, useMemo, useRef, useState } from 'react'
import { activitySummary, browse, canStudy, classify, dueCards, eligible, initialProgress, localDay } from './learning'
import type { Card, Catalog, Progress, ProgressMap, State } from './learning'
import { ActivityLog } from './activity-log'
import { Speaking } from './speaking'
import { downloadBackupFile, downloadFixtureBackup, readFixtureBackup, restoreFixture } from './backup-file'


import { developmentHistory, fixtureProgress, saveFixtureProgress } from './fixture-storage'
import { inspectLegacySource, importLegacySource, prepareLegacyBackup, verifyLegacyBackup } from './legacy-import'
import './notebook.css'

const titles = {
  home: '오늘의 영어 학습', learn: '표현 익히기', done: '완료한 표현', quiz: '한국어 뜻으로 영어 말하기',
  due: '오늘 복습', review: '검수 자료', activity: '활동 기록', settings: '설정', stats: '학습 통계',
} as const
type StudyTab = keyof typeof titles

export function StudyApp({db,saved,variant,catalog,assessmentCatalog,groups,membership,startingProgress,reviewCardsSource=catalog.cards}: {
  db:IDBDatabase; saved:ProgressMap; variant:'fixture'|'preview'|'release'; catalog:Catalog; assessmentCatalog:Catalog
  groups:readonly {id:string; labelKo:string}[]; membership:Readonly<Record<string,readonly string[]>>
  startingProgress:ProgressMap; reviewCardsSource?:readonly Card[]
}) {
  const real = variant!=='fixture', release = variant==='release'
  const studyCards = useMemo(() => catalog.cards.filter(card=>canStudy(card,!real)), [catalog,real])
  const lessons = useMemo(() => [...new Set(studyCards.flatMap(card=>card.lessons))], [studyCards])
  const assessmentIds = useMemo(() => new Set(assessmentCatalog.cards.map(card=>card.id)), [assessmentCatalog])
  const [progress, setProgress] = useState<ProgressMap>({ ...startingProgress, ...saved })
  const [tab, setTab] = useState<StudyTab>(release?'home':'learn')
  const main = useRef<HTMLElement>(null)
  const more = useRef<HTMLDetailsElement>(null)
  const expressionHeading = useRef<HTMLHeadingElement>(null)
  const focusScreen = useRef(false)
  const [selectedId, setSelectedId] = useState('')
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

  useEffect(() => {
    if (focusScreen.current) {
      focusScreen.current = false
      window.scrollTo(0, 0)
      main.current?.querySelector('h1')?.focus({preventScroll:true})
    }
  }, [tab, session])

  function navigate(next: StudyTab) {
    if (next === tab && !session) return
    focusScreen.current = true
    setSession(undefined)
    setTab(next)
    setSelectedId('')
    setLimit(20)
    setError('')
    setMessage('')
    if (more.current && window.matchMedia('(max-width: 720px)').matches) more.current.open = false
    if (next === 'activity') setUsedExpression('')
  }

  function openSession(card: Card, review: boolean, quiz = false) {
    if (!eligible(card,!real) || !assessmentIds.has(card.id)) return
    focusScreen.current = true
    setSession({card, review, quiz})
  }

  function clearFilters() {
    setQuery('')
    setGroup('')
    setLesson('')
    setState('')
    setLimit(20)
  }

  async function syncSession(failedReview: boolean) {
    try {
      const [saved, updated] = await Promise.all([fixtureProgress(db), developmentHistory(db)])
      setProgress({...startingProgress,...saved})
      setHistory(updated)
      setUndo(undefined)
      if (failedReview) {
        focusScreen.current = true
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
  const groupCards = useMemo(() => real && group ? studyCards.filter(card=>membership[card.id]?.includes(group)) : studyCards,
    [real,group,studyCards,membership])
  const learningTab = tab === 'done' ? 'done' : 'learn'
  const buckets = useMemo(() => showCards ? browse({ ...catalog, cards: groupCards }, progress, {
    tab:learningTab, query, lesson:lesson || undefined, state:learningTab === 'learn' && state ? state : undefined, fixture:!real,
  }) : [], [showCards,catalog,groupCards,progress,learningTab,query,lesson,state,real])
  const learningStats = useMemo(() => {
    let known = 0
    const groupCounts = new Map<string,{total:number; known:number; assessed:number; assessedKnown:number}>()
    for (const card of studyCards) {
      const done = Number(progress[card.id]?.state === 'known')
      known += done
      const id = membership[card.id]?.[0] ?? card.primaryGroupId
      if (!id) continue
      const counts = groupCounts.get(id) ?? {total:0,known:0,assessed:0,assessedKnown:0}
      counts.total++
      counts.known += done
      if (assessmentIds.has(card.id)) {
        counts.assessed++
        counts.assessedKnown += done
      }
      groupCounts.set(id,counts)
    }
    return {known,total:studyCards.length,groupCounts}
  }, [assessmentIds,membership,progress,studyCards])

  async function persist(id: string, value: Progress, previous?: Progress) {
    setBusy(true)
    setError('')
    try {
      const revision = progress[id]?.revision ?? 0
      const next = { ...value, revision: revision + 1 }
      await saveFixtureProgress(db, id, next, revision)
      setProgress(current => ({ ...current, [id]: next }))
      setUndo(previous ? { id, value: previous } : undefined)
      setMessage(value.state === 'known' ? '학습 완료' : 'Learn에 표시합니다.')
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
    void persist(card.id, classify(card, previous, state, localDay(), !real), previous)
  }

  const shown = real ? buckets.slice(0, limit) : buckets
  const visibleCards = shown.flatMap(bucket => bucket.cards)
  const visibleCount = buckets.reduce((total,bucket)=>total+bucket.cards.length,0)
  const selected = visibleCards.find(card => card.id === selectedId) ?? visibleCards[0]
  const todayCard = studyCards.find(card => progress[card.id]?.state !== 'known')
  const selectedCanAssess = selected && eligible(selected,!real) && assessmentIds.has(selected.id)
  const hasFilters = Boolean(query || group || lesson || state)
  const activeStudy = tab === 'learn' || tab === 'done'
  const tabButton = (target: StudyTab, label: string, pressed = tab === target) =>
    <button type="button" aria-pressed={session ? target === (session.review ? 'due' : session.quiz ? 'quiz' : 'learn') : pressed} onClick={() => navigate(target)}>{label}</button>

  return <div className="v2-shell notebook">
    <a className="notebook-skip" href="#notebook-main" onClick={event => { event.preventDefault(); main.current?.focus() }}>학습 내용으로 건너뛰기</a>
    <header className="notebook-sidebar">
      <div className="notebook-brand" lang="en" translate="no"><span className="notebook-orange" aria-hidden="true" />My English Notebook</div>
      <nav className="notebook-main-nav" aria-label="학습 메뉴">
        {tabButton('home', '홈')}
        {tabButton('learn', 'Learn', activeStudy)}
        {real ? tabButton('quiz', 'Speak') : <button type="button" disabled={!selected} aria-pressed={!!session && !session.review} onClick={() => { if (selected) openSession(selected, false) }}>Speak</button>}
        {tabButton('due', 'Review')}
      </nav>
      <details className="notebook-more" ref={more}>
        <summary>더 보기</summary>
        <nav aria-label="노트 메뉴">
          {tabButton('stats', '학습 통계')}
          {tabButton('activity', '활동 기록')}
          {release && tabButton('settings', '설정')}
          {import.meta.env.DEV && !release && tabButton('review', '검수 자료')}
          <a href="/">기존 Orange Note</a>
          {import.meta.env.DEV && !release && <a href={real ? '/tests/v2/index.html' : '?catalog=real'}>{real ? 'fixture 테스트' : '실제 카드 미리보기'}</a>}
        </nav>
      </details>
      <p className="notebook-balance"><span className="notebook-orange" aria-hidden="true" />{release ? rewardBreakdown : '오렌지 '+stats.oranges+'개'}</p>
    </header>
    <main id="notebook-main" className="notebook-frame" ref={main} tabIndex={-1}>
    {session ? <>
      <button className="notebook-back" onClick={() => { focusScreen.current = true; setSession(undefined) }}>학습 화면으로</button>
      {error && <p className="notebook-alert" role="alert">{error}</p>}
      <Speaking key={session.card.id} db={db} card={session.card} review={session.review} fixture={!real} quiz={!!session.quiz} release={release} access={access}
        progress={progress[session.card.id] ?? initialProgress()} onSaved={failed => void syncSession(failed)} />
    </> : <>
    {tab!=='home' && <h1 className="notebook-title" tabIndex={-1}>{titles[tab]}</h1>}
    {variant==='preview' && <p className="notebook-muted">개발용 학습 상태는 별도 저장됩니다. 카드와 의미 그룹은 승인 검토용입니다.</p>}
    {showCards && <nav className="notebook-tabs" aria-label="학습 상태">
      {tabButton('learn', 'Learn')}
      {tabButton('done', 'Done')}
    </nav>}
    {busy && <p role="status">{tab==='settings'?'백업 작업 중…':'학습 상태를 저장하는 중…'}</p>}
    {error && <p className="notebook-alert" role="alert">{error}</p>}
    {message && <p className="notebook-status" role="status">{message}</p>}
    {tab==='home' && <>
      <section className="notebook-sheet notebook-home">
        <h1 className="notebook-title" tabIndex={-1}>{titles.home}</h1>
        <p className="notebook-muted">자주 쓸 표현을 모아 두고 내 말로 연습해요.</p>
        {todayCard && <>
          <p className="notebook-expression" lang="en">{todayCard.expression}</p>
          <p className="notebook-meaning">{todayCard.meaning}</p>
        </>}
        <p className="notebook-muted">{real ? '승인된 표현 '+assessmentCatalog.cards.length+'장 · 학습 표현 '+learningStats.total+'장 · ' : ''}오늘 복습 {due.length}장</p>
        <button className="notebook-primary" onClick={()=>navigate(due.length?'due':'learn')}>{due.length?'오늘 복습하기':'학습 시작'}</button>
      </section>
      {real && <section className="notebook-rule"><h2>말하기</h2><p>한국어 뜻을 보고 영어로 말해 보세요.</p><button onClick={()=>navigate('quiz')}>말하기 퀴즈</button></section>}
    </>}
    {tab==='settings' && <section className="notebook-rule" aria-label="서비스 설정">
      <h2>AI 이용</h2>
      <label>AI 이용 코드 <input type="password" autoComplete="off" value={access} onChange={event=>setAccess(event.target.value)} /></label>
      <p>코드는 현재 화면을 닫을 때 지워집니다.</p>
      <h2>기존 Orange Note 기록 가져오기</h2><p>기존 기록 확인 → 백업 다운로드 → 파일 검증 → 가져오기</p>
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
          setMessage('내려받은 V1 백업 파일을 선택해 검증하세요.')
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
    {tab==='stats' && <section className="notebook-rule" aria-label="학습 통계">
        <h2>학습 진도</h2>
        <dl className="notebook-ratings">
          <div><dt>채점 대상 완료율</dt><dd>{stats.completionRate===null?'대상 없음':Math.round(stats.completionRate*100)+'% · '+stats.known+'/'+stats.total}</dd></div>
          <div><dt>전체 학습 완료율</dt><dd>{learningStats.total ? Math.round(learningStats.known/learningStats.total*100)+'% · '+learningStats.known+'/'+learningStats.total : '대상 없음'}</dd></div>
          <div><dt>연속 학습</dt><dd>{stats.streak}일</dd></div>
          <div><dt>장기 기억</dt><dd>{stats.longTerm}장</dd></div>
          <div><dt>말하기 성공률</dt><dd>{stats.speakingSuccessRate===null?'시도 없음':Math.round(stats.speakingSuccessRate*100)+'% · '+stats.speakingSuccesses+'/'+stats.speakingAttempts}</dd></div>
          <div><dt>복습 성공률</dt><dd>{stats.reviewAttempts?Math.round(stats.reviewSuccesses/stats.reviewAttempts*100)+'% · '+stats.reviewSuccesses+'/'+stats.reviewAttempts:'시도 없음'}</dd></div>
        </dl>
        <details>
          <summary>그룹별 진도</summary>
          <p>완료 수는 통계에서 카드마다 한 그룹에만 표시합니다.</p>
          <ul>{groups.map(group=>{
            const counts = learningStats.groupCounts.get(group.id)
            return <li key={group.id}>{group.labelKo} · 학습 {counts?.known ?? 0}/{counts?.total ?? 0} · 채점 대상 {counts?.assessedKnown ?? 0}/{counts?.assessed ?? 0}</li>
          })}</ul>
        </details>
        {release && <p><span className="notebook-orange" aria-hidden="true" /> 누적 {rewardBreakdown}</p>}
        <details className="notebook-rule"><summary>오렌지 지급 이력</summary>{!history.legacyRewardKeys.length && !v2Rewards.length && <p>아직 지급된 오렌지가 없습니다.</p>}<ul className="notebook-ledger">
          {release && history.legacyRewardKeys.map(key=><li key={'v1:'+key}>V1 지급 · {key}</li>)}
          {v2Rewards.map(reward=>
          <li key={reward.id}>{reward.day} · {reward.cardId} · {reward.kind==='review'?'복습 단계 '+((reward.stage??0)+1):'최초 말하기'}</li>)}</ul></details>
      </section>}
    {real && tab === 'quiz' && <section className="notebook-rule" aria-label="승인 퀴즈">
      <p>승인된 표현 {assessmentCatalog.cards.length}장 중 연습할 한국어 뜻을 선택하세요.</p>
      <ul className="notebook-index">{assessmentCatalog.cards.map(card=><li key={card.id}>
        <button onClick={() => openSession(card, false, true)}>{card.meaning}</button>
      </li>)}</ul>
    </section>}
    {tab === 'due' && <section className="notebook-rule" aria-label="오늘 복습">
      <p>복습 간격 · 1일 · 3일 · 7일 · 14일 · 30일</p>
      {due.length === 0 && <><p>오늘 복습할 카드가 없습니다.</p><button onClick={() => navigate('learn')}>Learn 열기</button></>}
      <ul className="notebook-index">{due.map(card=><li key={card.id}><button onClick={() => openSession(card, true, real)}>
        {card.meaning} <small>단계 {(progress[card.id]?.stage ?? 0) + 1}</small>
      </button></li>)}</ul>
    </section>}
    {(!release || tab==='settings') && <details className="notebook-rule" aria-label={release?'백업 및 복원':'개발 데이터 백업'}>
      <summary>{release?'백업 및 복원':'개발 데이터 백업 및 복원'}</summary>
      <p>파일에 녹음, 진도, 학습 상태와 보상 기록이 포함됩니다.</p>
      <button disabled={busy} onClick={() => void backupAction(async () => {await downloadFixtureBackup(db);setMessage('백업 파일 다운로드를 요청했습니다.')})}>{release?'백업 다운로드':'테스트 백업 다운로드'}</button>
      <label>{release?'복원 파일':'테스트 복원 파일'} <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        setPendingRestore(undefined)
        if (file) void backupAction(async () => {setPendingRestore(await readFixtureBackup(file, db.name));setMessage('백업 검증을 완료했습니다. 레코드 수를 확인하세요.')})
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

    {(showCards || tab==='review') && <div className="notebook-search"><label>검색 <input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(20) }} /></label></div>}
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
    {showCards && <details className="notebook-filters"><summary>필터{hasFilters ? " 적용 중" : ""}</summary><div className="notebook-fields">
    {real && <label>의미 그룹 <select value={group} onChange={event => {setGroup(event.target.value);setLimit(20)}}>
      <option value="">전체</option>
      {groups.map(item => <option key={item.id} value={item.id}>{item.labelKo}</option>)}
    </select></label>}
    <label>강의 <select value={lesson} onChange={event => {setLesson(event.target.value);setLimit(20)}}>
      <option value="">전체</option>{lessons.map(item => <option key={item}>{item}</option>)}
    </select></label>
    {tab === 'learn' && <label>진도 <select value={state} onChange={event => {
      setLimit(20)
      const value = event.target.value
      setState(value === 'new' || value === 'learning' ? value : '')
    }}>
      <option value="">전체</option><option value="new">미학습</option><option value="learning">학습 중</option>
    </select></label>}
    </div>{hasFilters && <button onClick={clearFilters}>검색 및 필터 지우기</button>}</details>}
    {showCards && undo && <button disabled={busy} onClick={() => void persist(undo.id, undo.value)}>실행 취소</button>}
    {showCards && <p role="status">{tab === 'done' ? '완료' : '학습'} 카드 {visibleCount}개</p>}
    {showCards && !selected && <section className="notebook-rule">
      <h2>{hasFilters ? '조건에 맞는 표현이 없습니다.' : tab === 'done' ? '아직 완료한 표현이 없습니다.' : '학습할 표현이 없습니다.'}</h2>
      {hasFilters ? <button onClick={clearFilters}>검색 및 필터 지우기</button> :
        <button onClick={() => navigate(tab === 'done' ? 'learn' : 'done')}>{tab === 'done' ? 'Learn 열기' : 'Done 열기'}</button>}
    </section>}
    {showCards && selected && <div className="notebook-study-grid">
      <article className="notebook-sheet" aria-label="선택한 표현">
        <h2 className="notebook-expression" ref={expressionHeading} tabIndex={-1} lang="en">{selected.expression}</h2>
        <p className="notebook-meaning">{selected.meaning}</p>
        {!selectedCanAssess && <p className="notebook-muted">학습 전용 · 퀴즈 미승인 표현은 AI 상황 생성, 자동 채점·복습, 오렌지 지급 대상에서 제외됩니다.</p>}
        {selected.quizHold && <p className="notebook-alert">퀴즈 보류 표현입니다. 의미와 쓰임은 문맥을 함께 확인하세요.</p>}
        <div className="notebook-actions">
          {selectedCanAssess && <button className="notebook-primary" disabled={busy} onClick={() => openSession(selected, false)}>말하기 연습</button>}
          {real && tab === 'learn' && (progress[selected.id]?.state ?? 'new') === 'new' &&
            <button disabled={busy} onClick={() => change(selected, 'learning')}>학습 시작</button>}
          <button className={!selectedCanAssess ? 'notebook-primary' : undefined} disabled={busy} onClick={() => change(selected, tab === 'learn' ? 'known' : 'learning')}>{tab === 'learn' ? '완료' : '다시 학습'}</button>
        </div>
        <details key={selected.id} className="notebook-rule">
          <summary>원문 및 출처 · {selected.id}</summary>
                    <p>{selected.original}</p>
          {selected.originalEnglish && <p lang="en">{selected.originalEnglish}</p>}
          {selected.originalGloss && <p>기존 한국어 뜻 · {selected.originalGloss}</p>}
          {selected.priorMeaning && <p>퀴즈 수정 전 학습 뜻 · {selected.priorMeaning}</p>}
          <p>{selected.sourceIds.join(', ')} · {selected.lessons.join(', ')}</p>
        </details>
        <button onClick={()=>{navigate('activity');setUsedExpression(selected.expression)}}>오늘 실제로 썼어요</button>
      </article>
      <section className="notebook-index-panel" aria-label="표현 목록">
        <h2>표현 목록</h2>
        <ul className="notebook-index">{visibleCards.map(card => <li key={card.id}>
          <button aria-pressed={selected.id===card.id} onClick={() => {setSelectedId(card.id);requestAnimationFrame(() => expressionHeading.current?.focus())}}>
            <span lang="en">{card.expression}</span><small>{card.meaning}</small>
          </button>
        </li>)}</ul>
        {real && buckets.length > limit && <button onClick={() => setLimit(limit + 20)}>카드 더 보기</button>}
      </section>
    </div>}
    </>}
    </main>
  </div>
}
