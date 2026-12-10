import { useEffect, useState } from 'react'
import { assertDay, localDay } from '../../src/v2/learning'
import { developmentRecords, writeDevelopmentRecord } from '../../src/v2/fixture-storage'
import type { RealLifeUse } from '../../src/v2/fixture-storage'

const empty = (utterance = '') => ({id:'',day:localDay(),situation:'',utterance,note:''})
type Records = Awaited<ReturnType<typeof developmentRecords>>

function Playback({ audio }: { audio: Blob }) {
  const [url,setUrl] = useState('')
  useEffect(()=>{
    const next = URL.createObjectURL(audio)
    setUrl(next)
    return ()=>URL.revokeObjectURL(next)
  },[audio])
  return url && <audio controls src={url} />
}

export function ActivityLog({db, expression}: {db: IDBDatabase; expression: string}) {
  const [records,setRecords] = useState<Records>({logs:[],recordings:[],legacyOranges:0})
  const [form,setForm] = useState<RealLifeUse>(()=>empty(expression))
  const [query,setQuery] = useState('')
  const [playing,setPlaying] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  useEffect(()=>{
    let live = true
    developmentRecords(db).then(data=>{if(live)setRecords(data)})
      .catch(()=>{if(live)setError('로컬 기록을 읽지 못했습니다.')})
    return ()=>{live=false}
  },[db])
  async function change(action:()=>Promise<void>) {
    setBusy(true)
    setError('')
    try { await action();setRecords(await developmentRecords(db)) }
    catch { setError('로컬 기록을 저장하지 못했습니다.') }
    finally { setBusy(false) }
  }
  const visible = records.logs.filter(log=>[log.day,log.situation,log.utterance,log.note].join(' ')
    .toLowerCase().includes(query.trim().toLowerCase())).sort((a,b)=>b.day.localeCompare(a.day))
  return <section aria-label="로컬 활동 기록">
    <h2>실생활 사용 기록</h2>
    <p>직접 작성한 기록은 개발 저장소에만 보관되며 보상에 반영되지 않습니다.</p>
    <form onSubmit={event=>{
      event.preventDefault()
      void change(async()=>{
        assertDay(form.day)
        const situation = form.situation.trim(), utterance = form.utterance.trim()
        if (!situation||!utterance) throw new Error('Incomplete use')
        const id = form.id || crypto.randomUUID()
        await writeDevelopmentRecord(db,'realLifeUses',id,{...form,id,situation,utterance,note:form.note.trim()})
        setForm(empty())
      })
    }}>
      <label>사용 날짜 <input type="date" required value={form.day} onChange={e=>setForm({...form,day:e.target.value})}/></label>
      <label>상황 <input required maxLength={1200} value={form.situation} onChange={e=>setForm({...form,situation:e.target.value})}/></label>
      <label>실제 발화 <textarea required maxLength={1200} value={form.utterance} onChange={e=>setForm({...form,utterance:e.target.value})}/></label>
      <label>메모 <textarea maxLength={1200} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label>
      <button disabled={busy}>{form.id ? '수정 저장' : '사용 기록 저장'}</button>
      {form.id && <button type="button" disabled={busy} onClick={()=>setForm(empty())}>편집 취소</button>}
    </form>
    {error && <p role="alert">{error}</p>}
    <label>사용 기록 검색 <input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <p role="status">사용 기록 {visible.length}개</p>
    <ul>{visible.map(log=><li key={log.id}>
      <p>{log.day} · {log.situation}</p><p lang="en">{log.utterance}</p>{log.note && <p>{log.note}</p>}
      <button disabled={busy} onClick={()=>setForm(log)}>편집</button>
      <button disabled={busy} onClick={()=>void change(async()=>{
        await writeDevelopmentRecord(db,'realLifeUses',log.id)
        if (form.id===log.id) setForm(empty())
      })}>사용 기록 삭제</button>
    </li>)}</ul>
    <h2>개발 저장소의 녹음 이력</h2>
    <p>녹음 {records.recordings.length}개 · 보존된 V1 오렌지 {records.legacyOranges}개</p>
    <ul>{records.recordings.map(r=><li key={r.id}>
      <span>{r.cardId ?? '607'} · {r.id}</span>{' '}
      <button aria-expanded={playing===r.id} onClick={()=>setPlaying(playing===r.id?'':r.id)}>녹음 재생 열기</button>
      {playing===r.id && <Playback audio={r.audio}/>}
      <button disabled={busy} onClick={()=>void change(()=>writeDevelopmentRecord(db,'recordings',r.id))}>녹음 삭제</button>
    </li>)}</ul>
  </section>
}
