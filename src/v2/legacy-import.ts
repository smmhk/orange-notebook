import { backupFixture, restoreFixture } from './fixture-storage'

type Snapshot = Awaited<ReturnType<typeof backupFixture>>
type LegacySource = Pick<Snapshot,'recordings'|'progress'> & {
  legacy607?: {nextReview:string|null;practiceStep:'practice'|'transfer';reviewRound:number;earned:boolean}
}

export const releaseDatabaseName = 'orange-notebook-v2'

export async function inspectLegacySource(): Promise<LegacySource> {
  const source: LegacySource = {recordings:[],progress:[]}
  const fallback = localStorage.getItem('orange-notebook:v1:607')
  if (fallback !== null) {
    const value = JSON.parse(fallback)
    if (value !== null && typeof value === 'object') {
      source.legacy607 = {
        nextReview:typeof value.nextReview==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value.nextReview)?value.nextReview:null,
        practiceStep:value.step===2?'transfer':'practice', reviewRound:0, earned:value.earned===true
      }
    }
  }
  const db = await new Promise<IDBDatabase|null>((resolve,reject)=>{
    const request = indexedDB.open('orange-notebook')
    let missing = false
    request.onupgradeneeded = () => { missing = true;request.transaction?.abort() }
    request.onerror = () => missing?resolve(null):reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  if (!db) return source
  try {
    if (db.version!==1) throw new Error('지원하지 않는 V1 저장소 버전입니다.')
    const tx = db.transaction(['recordings','progress'],'readonly')
    await new Promise<void>((resolve,reject)=>{
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      for (const name of ['recordings','progress'] as const) {
        const store = tx.objectStore(name), keys = store.getAllKeys(), values = store.getAll()
        values.onsuccess = () => {
          source[name] = keys.result.map((key,i)=>({key,value:values.result[i]}))
        }
      }
    })
    return source
  } finally {
    db.close()
  }
}

export async function importLegacySource(db: IDBDatabase, source: LegacySource) {
  if (db.name!==releaseDatabaseName) throw new Error('V2 service database required')
  const count = ({ recordings, progress }: Pick<Snapshot,'recordings'|'progress'>)=>recordings.length+progress.length
  const before = count(await backupFixture(db))
  // No migration mappings are approved. Keep V1 records under their original keys.
  const fallback = source.progress.some(row=>row.key==='607') ? undefined : source.legacy607
  const result = await restoreFixture(db,{recordings:source.recordings,progress:source.progress},fallback)
  return { ...result,before,after:count(await backupFixture(db)) }
}

export function legacyBackupSnapshot(source: LegacySource): Snapshot {
  const progress = [...source.progress]
  if (source.legacy607 && !progress.some(row=>row.key==='607')) {
    progress.push({key:'607',value:source.legacy607})
  }
  return {recordings:source.recordings,progress,learning:[],attempts:[],rewards:[],realLifeUses:[],scenarios:[]}
}