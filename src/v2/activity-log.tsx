import { useEffect, useState } from 'react'
import { assertDay, localDay } from './learning'
import { developmentRecords, writeDevelopmentRecord } from './fixture-storage'
import type { RealLifeUse } from './fixture-storage'

const empty = (utterance = '') => ({id:'',day:localDay(),situation:'',utterance,note:''})
type Records = Awaited<ReturnType<typeof developmentRecords>>

function Playback({ audio }: { audio: Blob }) {
  const [url,setUrl] = useState('')
  useEffect(()=>{
    const next = URL.createObjectURL(audio)
    setUrl(next)
    return ()=>URL.revokeObjectURL(next)
  },[audio])
  return url && <audio controls aria-label="녹음 재생" src={url} />
}

export function ActivityLog({db, expression}: {db: IDBDatabase; expression: string}) {
  const [records,setRecords] = useState<Records>({logs:[],recordings:[],legacyOranges:0})
  const [form,setForm] = useState<RealLifeUse>(()=>empty(expression))
  const [query,setQuery] = useState('')
  const [playing,setPlaying] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [loading,setLoading] = useState(true)
  const [notice,setNotice] = useState('')
  const [deleting,setDeleting] = useState<{kind:'recording'|'use';id:string}>()
  useEffect(()=>{
    let live = true
    developmentRecords(db).then(data=>{if(live)setRecords(data)})
      .catch(()=>{if(live)setError('로컬 기록을 읽지 못했습니다.')}).finally(()=>{if(live)setLoading(false)})
    return ()=>{live=false}
  },[db])
  async function change(action:()=>Promise<void>, success: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try { await action();setRecords(await developmentRecords(db));setNotice(success) }
    catch { setError('로컬 기록을 저장하지 못했습니다.') }
    finally { setBusy(false) }
  }
  const visible = records.logs.filter(log=>[log.day,log.situation,log.utterance,log.note].join(' ')
    .toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>b.day.localeCompare(a.day))
  return <section aria-label="로컬 활동 기록" aria-busy={busy || loading}>
    <h2>실생활 사용 기록</h2>
    <p>이 기기에서 작성한 사용 기록은 오렌지 보상에 영향을 주지 않습니다.</p>
    {loading && <p role="status">활동 기록을 불러오는 중…</p>}
    {busy && <p role="status">활동 기록을 저장하는 중…</p>}
    {error && <p className="notebook-alert" role="alert">{error}</p>}
    {notice && <p className="notebook-status" role="status">{notice}</p>}
    <div className="notebook-activity-grid">
    <form className="notebook-sheet" onSubmit={event=>{
      event.preventDefault()
      void change(async()=>{
        assertDay(form.day)
        const situation = form.situation.trim(), utterance = form.utterance.trim()
        if (!situation||!utterance) throw new Error('Incomplete use')
        const id = form.id || crypto.randomUUID()
        await writeDevelopmentRecord(db,'realLifeUses',id,{...form,id,situation,utterance,note:form.note.trim()})
        setForm(empty())
      }, form.id ? '수정 사항을 저장했습니다.' : '사용 기록을 저장했습니다.')
    }}>
      <label>사용 날짜 <input type="date" required value={form.day} onChange={e=>setForm({...form,day:e.target.value})}/></label>
      <label>상황 <input required maxLength={1200} value={form.situation} onChange={e=>setForm({...form,situation:e.target.value})}/></label>
      <label>실제 발화 <textarea required maxLength={1200} value={form.utterance} onChange={e=>setForm({...form,utterance:e.target.value})}/></label>
      <label>메모 <textarea maxLength={1200} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label>
      <button className="notebook-primary" disabled={busy}>{form.id ? '수정 저장' : '사용 기록 저장'}</button>
      {form.id && <button type="button" disabled={busy} onClick={()=>setForm(empty())}>편집 취소</button>}
    </form>
    <section className="notebook-rule" aria-label="저장한 사용 기록">
    <label>사용 기록 검색 <input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <p role="status">사용 기록 {visible.length}개</p>
    {!loading && !visible.length && !error && <p>{query.trim() ? "검색 결과가 없습니다." : "먼저 사용 기록을 작성해 보세요."}</p>}
    <ul className="notebook-ledger">{visible.map(log=><li key={log.id}>
      <p>{log.day} · {log.situation}</p><p lang="en">{log.utterance}</p>{log.note && <p>{log.note}</p>}
      <button disabled={busy} onClick={()=>setForm(log)}>편집</button>
      {' '}
      <button className="notebook-danger" disabled={busy} onClick={()=>setDeleting({kind:'use',id:log.id})}>사용 기록 삭제</button>
      {deleting?.kind==='use' && deleting.id===log.id && <div className="notebook-confirm" role="group" aria-label="사용 기록 삭제 확인">
        <p>{log.situation} 기록을 삭제할까요?</p>
        <button className="notebook-danger" disabled={busy} onClick={()=>void change(async()=>{
          await writeDevelopmentRecord(db,'realLifeUses',log.id)
          if (form.id === log.id) setForm(empty())
          setDeleting(undefined)
        }, '사용 기록을 삭제했습니다.')}>삭제 확인</button>{' '}
        <button onClick={()=>setDeleting(undefined)}>취소</button>
      </div>}
    </li>)}</ul></section></div>
    <section className="notebook-rule" aria-label="녹음 이력">
    <h2>녹음 이력</h2>
    <p>녹음 {records.recordings.length}개 · 보존된 V1 오렌지 {records.legacyOranges}개</p>
    {!loading && !records.recordings.length && !error && <p>말하기 연습에서 저장한 녹음이 여기에 표시됩니다.</p>}
    <ul className="notebook-ledger">{records.recordings.map(r=><li key={r.id}>
      <p>{r.cardId ?? '607'} · {r.id}</p>
      <button aria-expanded={playing===r.id} onClick={()=>setPlaying(playing===r.id?'':r.id)}>{playing===r.id?'녹음 재생 닫기':'녹음 재생 열기'}</button>
      {playing===r.id && <Playback audio={r.audio}/>}
      {' '}<button className="notebook-danger" disabled={busy} onClick={()=>setDeleting({kind:'recording',id:r.id})}>녹음 삭제</button>
      {deleting?.kind==='recording' && deleting.id===r.id && <div className="notebook-confirm" role="group" aria-label="녹음 삭제 확인">
        <p>이 녹음을 삭제할까요?</p>
        <button className="notebook-danger" disabled={busy} onClick={()=>void change(async()=>{
          await writeDevelopmentRecord(db,'recordings',r.id)
          if (playing===r.id) setPlaying('')
          setDeleting(undefined)
        }, '녹음을 삭제했습니다.')}>삭제 확인</button>{' '}
        <button onClick={()=>setDeleting(undefined)}>취소</button>
      </div>}
    </li>)}</ul>
    </section>
  </section>
}
