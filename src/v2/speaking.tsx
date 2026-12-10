import { useEffect, useRef, useState } from 'react'
import { createRecorder, maxSeconds, openMicrophone } from '../recorder'
import { audioLimitMessage, maxAudioBytes } from '../audioFormat'
import { fallbackScenario, isCoaching } from './coaching'
import type { Coaching } from './coaching'
import { localDay } from './learning'
import type { Card, Mode, Progress } from './learning'
import type { SavedScenario } from './fixture-storage'
import { readDevelopmentScenario, saveDevelopmentRecording, saveDevelopmentAttempt, writeDevelopmentRecord } from './fixture-storage'

async function api(path: string, body: BodyInit, contentType: string, access?: string) {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': contentType, ...(access?{'X-Orange-Access':access}:{}) }, body })
  const data = await response.json()
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Service unavailable')
  return data
}

const clean = (text: string) => text.toLowerCase().replace(/[’]/gu, "'").replace(/[.!?]+$/u, '').trim()

const ratingText = {good:'좋음', polish:'다듬기', retry:'다시 연습'}

export function Speaking({
  db, card, progress, review, fixture, quiz, release, access, onSaved
}: { db: IDBDatabase; card: Card; progress: Progress; review: boolean; fixture: boolean; quiz: boolean; release:boolean; access:string; onSaved: (failedReview: boolean) => void }) {
  const endpoint = (action:string) => import.meta.env.DEV && !release?'/api/dev-v2/'+action:'/api/v2?action='+action
  const json = (action:string, data:object) => api(endpoint(action), JSON.stringify(data), 'application/json', release?access:undefined)
  const [mode, setMode] = useState<Mode>(review ? 'target' : 'free')
  const scenarioKey = card.id + (quiz ? ':quiz' : ':practice')
  const [snapshot, setSnapshot] = useState<SavedScenario>()
  const scenario = snapshot?.scenario ?? fallbackScenario(card.meaning)
  const [text, setText] = useState('')
  const [audio, setAudio] = useState<Blob>()
  const [audioUrl, setAudioUrl] = useState('')
  const [feedback, setFeedback] = useState<Coaching>()
  const [korean, setKorean] = useState(false)
  const [hinted, setHinted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [demo, setDemo] = useState(false)
  const active = useRef(false)
  const feedbackHeading = useRef<HTMLHeadingElement>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      clearTimeout(timer.current)
      const current = recorder.current
      if (current && current.state !== 'inactive') current.stop()
      current?.stream.getTracks().forEach(track => track.stop())
    }
  }, [])
  useEffect(() => {
    let live = true
    readDevelopmentScenario(db,scenarioKey).then(value=>{if(live) setSnapshot(value)})
      .catch(()=>{if(live)setError('저장된 상황을 불러오지 못했습니다.')})
    return ()=>{live=false}
  },[db,scenarioKey])
  useEffect(() => {
    if (!audio) return
    const url = URL.createObjectURL(audio)
    setAudioUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [audio])

  useEffect(() => {
    if (!recording) return
    const started = Date.now()
    const interval = setInterval(() => setRecordingSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => clearInterval(interval)
  }, [recording])

  useEffect(() => {
    if (feedback) feedbackHeading.current?.focus()
  }, [feedback])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try { await action() }
    catch (failure) { if (active.current) setError(failure instanceof Error ? failure.message : '작업에 실패했습니다.') }
    finally { if (active.current) setBusy(false) }
  }

  async function record() {
    const stream = await openMicrophone()
    if (!active.current) {
      stream.getTracks().forEach(track => track.stop())
      return
    }
    try {
      const current = createRecorder(stream)
      const chunks: Blob[] = []
      let failed = false
      const cleanup = () => {
        clearTimeout(timer.current)
        stream.getTracks().forEach(track => track.stop())
        if (recorder.current === current) recorder.current = null
        if (active.current) setRecording(false)
      }
      current.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      current.onerror = () => {
        failed = true
        cleanup()
        if (active.current) setError('녹음에 실패했습니다.')
      }
      current.onstop = () => {
        cleanup()
        if (!active.current || failed) return
        const blob = new Blob(chunks, { type: current.mimeType })
        if (!blob.size) { setError('녹음된 오디오가 없습니다.'); return }
        setAudio(blob)
        setText('')
        setFeedback(undefined)
        setNotice('')
        void run(() => saveDevelopmentRecording(db, {id: crypto.randomUUID(), cardId: card.id, audio: blob}))
      }
      current.start()
      recorder.current = current
      setRecordingSeconds(0)
      setRecording(true)
      timer.current = setTimeout(() => { if (current.state !== 'inactive') current.stop() }, maxSeconds * 1000)
    } catch (failure) {
      stream.getTracks().forEach(track => track.stop())
      throw failure
    }
  }

  async function coach() {
    const answer = text.trim()
    if (!/[a-z]/i.test(answer)) throw new Error('확인한 영어 전사를 입력하세요.')
    let result: unknown
    if (import.meta.env.DEV && fixture && demo) {
      const target = clean(answer) === clean(card.expression)
      const meaning = target || card.id === 'FIX-C05' && clean(answer) === 'we really clicked'
      result = { meaning: meaning ? 'good' : 'retry', naturalness: meaning ? 'good' : 'retry', target: target ? 'good' : 'retry',
        feedback: meaning ? 'The practice response communicates the intended idea.' : 'Try conveying the same idea again.',
        korean: meaning ? '연습 답변이 의도한 의미를 전달합니다.' : '같은 뜻을 다시 전달해 보세요.',
        alternative: card.id === 'FIX-C05' ? 'We really clicked.' : card.expression, uncertain: false }
    } else {
      result = await json('coach', { cardId: card.id, mode, transcript: answer, scenarioToken:snapshot?.token, quiz })
    }
    if (!active.current) return
    if (!isCoaching(result)) throw new Error('피드백 형식이 올바르지 않습니다.')
    if (result.uncertain) {
      setFeedback(result)
      setNotice('확신이 낮아 진도와 보상을 유지했습니다.')
      return
    }
    if (fixture || quiz) {
      const saved = await saveDevelopmentAttempt(db, card, progress, {
        id: crypto.randomUUID(), cardId:card.id, kind:review?'review':'speak', mode, day:localDay(),
        hinted, scenarioId:snapshot?.id, outcome:'evaluated', meaning:result.meaning, naturalness:result.naturalness,
        target:result.target, expectedRevision:progress.revision
      })
      setNotice(!saved.accepted ? '학습 상태가 바뀌었습니다. 다시 열어 주세요.' :
        hinted ? '힌트를 본 연습은 일정과 보상을 유지합니다.' :
        saved.reward ? '오렌지 +1' : saved.passed ? '성공' : '다시 연습하세요.')
      onSaved(saved.accepted && review && !saved.passed && !hinted)
    }
    setFeedback(result)
  }

  return <section aria-label="말하기 연습">
    <h1 className="notebook-title" tabIndex={-1}>{review ? '단계별 복습' : quiz ? '승인 카드 퀴즈' : '말하기 연습'}</h1>
    <div className="notebook-session-grid"><div className="notebook-rule notebook-prompt"><h2>말하기 상황</h2>
    {!fixture && !quiz && <p>실제 카드 코칭입니다. 채점과 보상은 승인 카드 퀴즈에서 적용됩니다.</p>}
    {quiz && <p>한국어 뜻 · {card.meaning}</p>}
    <label>방식 <select value={mode} disabled={busy || recording} onChange={event => {
      setMode(event.target.value === 'target' ? 'target' : 'free')
      setFeedback(undefined); setNotice('')
    }}><option value="free">자유 말하기</option><option value="target">목표 표현</option></select></label>
    <p>{scenario}</p>
    <button disabled={busy || recording} onClick={() => void run(async () => {
      const result = await json('scenario', {cardId:card.id, mode, quiz})
      if (typeof result.id!=='string' || typeof result.scenario!=='string' || typeof result.token!=='string') {
        throw new Error('상황 응답 형식이 올바르지 않습니다.')
      }
      const saved = {id:result.id,scenario:result.scenario,token:result.token}
      if (active.current) {
        await writeDevelopmentRecord(db,'scenarios',scenarioKey,saved)
        setSnapshot(saved);setFeedback(undefined);setNotice('')
      }
    })}>AI 상황 만들기</button>
    {snapshot && <button disabled={busy || recording} onClick={() => void run(async()=>{
      await writeDevelopmentRecord(db,'scenarios',scenarioKey)
      setSnapshot(undefined);setFeedback(undefined);setNotice('')
    })}>기본 상황 사용</button>}
    {!review && !quiz && mode === 'target' && <p lang="en">{card.expression}</p>}
    {(review || quiz) && <button disabled={busy || recording} onClick={() => setHinted(true)}>목표 표현 힌트</button>}
    {(review || quiz) && hinted && <p lang="en">{card.expression}</p>}
    </div><div className="notebook-sheet notebook-recorder" aria-busy={busy}>
    <h2>녹음 및 전사</h2>
    {recording && <p className="notebook-recording"><span className="notebook-orange" aria-hidden="true" /> <span role="status">녹음 중</span> <span className="notebook-time" aria-label="경과 초">{recordingSeconds}초</span></p>}
    {busy && <p role="status">말하기 작업 중…</p>}
    {recording
      ? <button onClick={() => recorder.current?.stop()}>녹음 중지</button>
      : <button disabled={busy} onClick={() => void run(record)}>녹음 시작</button>}
    {audio && audioUrl && <audio controls aria-label="녹음 재생" src={audioUrl} />}
    {audio && <button disabled={busy || recording} onClick={() => void run(async () => {
      if (audio.size > maxAudioBytes) throw new Error(audioLimitMessage)
      const result = await api(endpoint('transcribe'), audio, audio.type, release?access:undefined)
      if (active.current) { setText(result.text); setFeedback(undefined); setNotice('') }
    })}>음성 텍스트 변환</button>}
    <label>확인한 영어 전사 <textarea value={text} maxLength={3000} disabled={busy || recording} onChange={event => {
      setText(event.target.value);setFeedback(undefined);setNotice('')
    }} /></label>
    {import.meta.env.DEV && fixture && <label><input type="checkbox" checked={demo} disabled={busy || recording}
      onChange={event => setDemo(event.target.checked)} /> API 없이 합성 답변 테스트</label>}
    <button className="notebook-primary" disabled={busy || recording || !text.trim() || review && !!feedback && !feedback.uncertain}
      onClick={() => void run(coach)}>피드백 받기</button>
    {error && <p className="notebook-alert" role="alert">{error} 녹음이 어려우면 확인한 영어 전사를 직접 입력할 수 있습니다.</p>}
    </div></div>
    {feedback && <section className="notebook-rule notebook-feedback" aria-label="AI 피드백">
      <h2 ref={feedbackHeading} tabIndex={-1}>AI 피드백</h2>
      <div className="notebook-session-grid">
        <div className="notebook-sheet">
          <p lang="en">{feedback.feedback}</p>
          {quiz && <p>검토 표현 <span lang="en">{card.expression}</span></p>}
          <dl className="notebook-ratings">
            <div><dt>의미 전달</dt><dd>{ratingText[feedback.meaning]}</dd></div>
            <div><dt>자연스러움</dt><dd>{ratingText[feedback.naturalness]}</dd></div>
            {mode === 'target' && <div><dt>목표 표현</dt><dd>{ratingText[feedback.target]}</dd></div>}
          </dl>
          <h3>북미식 대체 표현</h3><p lang="en">{feedback.alternative}</p>
          <button aria-expanded={korean} aria-controls="notebook-korean" onClick={() => setKorean(!korean)}>한국어 설명</button>
          <p id="notebook-korean" lang="ko" hidden={!korean}>{feedback.korean}</p>
        </div>
        <aside className="notebook-feedback-response"><h3>확인한 전사</h3><p lang="en">{text}</p></aside>
      </div>
    </section>}
    {notice && <p className="notebook-status" role="status">{notice === '오렌지 +1' && <span className="notebook-orange" aria-hidden="true" />} {notice}</p>}
  </section>
}
