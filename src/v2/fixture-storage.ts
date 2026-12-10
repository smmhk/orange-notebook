import approvedQuiz from '../../docs/onv2-02/quiz-approved.json'
import { applyAttempt, localDay } from './learning'
import type { Attempt, Card, Progress, Reward } from './learning'

export type DevelopmentDatabaseName = 'orange-notebook-v2-fixture' | 'orange-notebook-v2-preview' | 'orange-notebook-v2'

function assertDevelopmentName(name: string): asserts name is DevelopmentDatabaseName {
  if (name !== 'orange-notebook-v2-fixture' && name !== 'orange-notebook-v2-preview' && name !== 'orange-notebook-v2') {
    throw new Error('Unsupported development database')
  }
}

export function openFixtureDatabase(name: DevelopmentDatabaseName) {
  assertDevelopmentName(name)
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 4)
    request.onupgradeneeded = event => {
      const db = request.result
      if (event.oldVersion < 1) {
        db.createObjectStore('recordings', { keyPath: 'id' })
        db.createObjectStore('progress')
      }
      if (event.oldVersion < 2) db.createObjectStore('learning')
      if (event.oldVersion < 3) {
        db.createObjectStore('attempts')
        db.createObjectStore('rewards')
      }
      if (event.oldVersion < 4) {
        db.createObjectStore('realLifeUses')
        db.createObjectStore('scenarios')
      }
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Close other fixture tabs'))
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
  })
}

export async function fixtureProgress(db: IDBDatabase) {
  assertDevelopmentName(db.name)
  const tx = db.transaction('learning')
  const store = tx.objectStore('learning')
  const keys = store.getAllKeys()
  const values = store.getAll()
  await completed(tx)
  return Object.fromEntries(keys.result.map((key, i) => [String(key), values.result[i] as Progress]))
}

function completed(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('Fixture transaction aborted'))
  })
}

export function saveFixtureProgress(db: IDBDatabase, id: string, value: Progress, expectedRevision: number) {
  assertDevelopmentName(db.name)
  const tx = db.transaction('learning', 'readwrite')
  const store = tx.objectStore('learning')
  const current = store.get(id)
  current.onsuccess = () => {
    if ((current.result?.revision ?? 0) !== expectedRevision) tx.abort()
    else store.put(value, id)
  }
  return completed(tx)
}

const stores = ['recordings', 'progress', 'learning', 'attempts', 'rewards', 'realLifeUses', 'scenarios'] as const
type Snapshot = Record<typeof stores[number], { key: IDBValidKey; value: unknown }[]>

export async function backupFixture(db: IDBDatabase): Promise<Snapshot> {
  assertDevelopmentName(db.name)
  const tx = db.transaction([...stores])
  const requests = stores.map(name => {
    const store = tx.objectStore(name)
    return { name, keys: store.getAllKeys(), values: store.getAll() }
  })
  await completed(tx)
  return Object.fromEntries(requests.map(({ name, keys, values }) =>
    [name, keys.result.map((key, index) => ({ key, value: values.result[index] }))])) as Snapshot
}

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve,reject)=>{
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function sameValue(left: unknown, right: unknown): Promise<boolean> {
  if (Object.is(left,right)) return true
  if (left instanceof Blob && right instanceof Blob) {
    if (left.size !== right.size || left.type !== right.type) return false
    const [a,b] = await Promise.all([left.arrayBuffer(),right.arrayBuffer()])
    const bytes = new Uint8Array(b)
    return new Uint8Array(a).every((value,index)=>value===bytes[index])
  }
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' ||
      Object.getPrototypeOf(left) !== Object.getPrototypeOf(right) ||
      ![Object.prototype,Array.prototype].includes(Object.getPrototypeOf(left))) return false
  const a = Object.entries(left), b = Object.keys(right)
  if (a.length !== b.length) return false
  const other = right as Record<string,unknown>
  for (const [key,value] of a) {
    if (!Object.hasOwn(other,key) || !await sameValue(value,other[key])) return false
  }
  return true
}

export async function restoreFixture(db: IDBDatabase, snapshot: Partial<Snapshot>, legacyFallback?: { nextReview: string | null; practiceStep: string; reviewRound: number; earned: boolean }) {
  assertDevelopmentName(db.name)
  const tx = db.transaction([...stores], 'readwrite'), done = completed(tx)
  let running = true
  let pending: (()=>void) | undefined
  // Each queued operation starts in an IndexedDB callback, even after Blob I/O.
  function keepAlive() {
    if (!running) return
    const next = pending
    pending = undefined
    next?.()
    tx.objectStore('recordings').getKey('__backup_compare__').onsuccess = keepAlive
  }
  function enqueue<T>(operation: ()=>IDBRequest<T>) {
    const result = new Promise<T>((resolve,reject)=>{
      pending = ()=>{
        try { requestResult(operation()).then(resolve,reject) }
        catch (failure) { reject(failure) }
      }
    })
    return Promise.race([result,done.then(()=>{throw new Error('Backup transaction closed early')})])
  }
  let inserted = 0, unchanged = 0
  try {
    keepAlive()
    for (const name of stores) {
      const store = tx.objectStore(name)
      for (const { key, value } of snapshot[name] ?? []) {
        if (name === 'recordings' && (!value || typeof value !== 'object' || !('id' in value) || value.id !== key)) {
          throw new Error('Invalid development recording key')
        }
        const existing = await enqueue(()=>store.get(key))
        if (existing !== undefined) {
          if (!await sameValue(existing,value)) throw new Error('Backup conflicts with an existing record')
          unchanged++
          continue
        }
        await enqueue(()=>name === 'recordings' ? store.add(value) : store.add(value,key))
        inserted++
      }
    }
    if (legacyFallback) {
      const progress = tx.objectStore('progress')
      if (await enqueue(()=>progress.getKey('607'))===undefined) {
        await enqueue(()=>progress.add(legacyFallback,'607'))
        inserted++
      } else unchanged++
    }
  } catch (failure) {
    try { tx.abort() } catch { /* Already aborted by IndexedDB. */ }
    await done.catch(()=>undefined)
    throw failure
  } finally {
    running = false
  }
  await done
  return { inserted, unchanged }
}

export function stageLegacyFixture(db: IDBDatabase, v1: Pick<Snapshot,'recordings'|'progress'>,
                                   legacy607?: { step?: number; earned?: boolean; nextReview?: string | null }) {
  if (db.name !== 'orange-notebook-v2-fixture') throw new Error('Fixture database required')
  const original = {recordings:v1.recordings,progress:v1.progress}
  if (legacy607 && !v1.progress.some(row=>row.key==='607')) {
    const nextReview = legacy607.nextReview ?? null
    if (nextReview !== null && !/^\d{4}-\d{2}-\d{2}$/u.test(nextReview)) throw new Error('Invalid legacy 607 date')
    return restoreFixture(db,original,{nextReview,practiceStep:legacy607.step===2?'transfer':'practice',
      reviewRound:0,earned:legacy607.earned===true})
  }
  return restoreFixture(db,original)
}

export type RealLifeUse = { id: string; day: string; situation: string; utterance: string; note: string }
export type SavedScenario = { id: string; scenario: string; token: string }

function hasEarnedOrange(value: unknown) {
  return !!value && typeof value==='object' && 'earned' in value && value.earned===true
}

export async function developmentRecords(db: IDBDatabase) {
  const snapshot = await backupFixture(db)
  return { logs: snapshot.realLifeUses.map(row=>row.value as RealLifeUse),
    recordings: snapshot.recordings.map(row=>row.value).filter((record): record is {id:string;cardId?:string;audio:Blob} =>
      !!record && typeof record==='object' && 'id' in record && typeof record.id==='string' &&
      'audio' in record && record.audio instanceof Blob),
    legacyOranges: snapshot.progress.filter(row=>hasEarnedOrange(row.value)).length }
}

export async function writeDevelopmentRecord(db: IDBDatabase, store: 'realLifeUses'|'recordings'|'scenarios',
                                             key: string, value?: RealLifeUse | SavedScenario) {
  assertDevelopmentName(db.name)
  const tx = db.transaction(store,'readwrite')
  const table = tx.objectStore(store)
  if (value && store === 'recordings') { tx.abort(); throw new Error('Use the recording handler') }
  if (value) table.put(value,key)
  else table.delete(key)
  await completed(tx)
}

export async function readDevelopmentScenario(db: IDBDatabase, key: string) {
  assertDevelopmentName(db.name)
  return requestResult<SavedScenario|undefined>(db.transaction('scenarios').objectStore('scenarios').get(key))
}
export async function saveDevelopmentRecording(db: IDBDatabase, value: {id: string; cardId: string; audio: Blob}) {
  assertDevelopmentName(db.name)
  const tx = db.transaction('recordings', 'readwrite')
  tx.objectStore('recordings').add(value)
  await completed(tx)
}

export async function developmentHistory(db: IDBDatabase) {
  assertDevelopmentName(db.name)
  const tx = db.transaction(['attempts','rewards','progress'])
  const attempts = tx.objectStore('attempts').getAll()
  const rewards = tx.objectStore('rewards').getAll()
  const legacy = tx.objectStore('progress')
  const keys = legacy.getAllKeys(), values = legacy.getAll()
  await completed(tx)
  return { attempts: attempts.result as Attempt[], rewards: rewards.result as Reward[],
    legacyRewardKeys: keys.result.flatMap((key,i)=>hasEarnedOrange(values.result[i])?[String(key)]:[]) }
}

const approvedQuizIds = new Set(approvedQuiz.filter(card=>card.approvedForQuiz).map(card=>card.id))

export async function saveDevelopmentAttempt(db: IDBDatabase, card: Card, shown: Progress, attempt: Attempt) {
  assertDevelopmentName(db.name)
  const fixture = db.name === 'orange-notebook-v2-fixture'
  if (fixture ? !card.fixtureOnly : card.fixtureOnly || !approvedQuizIds.has(card.id)) {
    throw new Error('Card is not approved for this quiz store')
  }
  if (attempt.outcome !== 'evaluated') throw new Error('Only evaluated attempts can be saved')
  const tx = db.transaction(['learning','attempts','rewards'],'readwrite')
  const done = completed(tx)
  const learning = tx.objectStore('learning'), attempts = tx.objectStore('attempts'), rewards = tx.objectStore('rewards')
  const current = learning.get(card.id), recorded = attempts.getKey(attempt.id)
  const rewarded = rewards.getAllKeys()
  let result: ReturnType<typeof applyAttempt> | undefined
  rewarded.onsuccess = () => {
    try {
      result = applyAttempt(card, current.result ?? shown, attempt, localDay(),
        new Set(recorded.result ? [String(recorded.result)] : []), new Set(rewarded.result.map(String)), fixture)
      if (!result.accepted) return
      attempts.add(attempt, attempt.id)
      if (result.progress !== (current.result ?? shown)) learning.put(result.progress, card.id)
      if (result.reward) rewards.add(result.reward, result.reward.id)
    } catch {
      tx.abort()
    }
  }
  await done
  if (!result) throw new Error('Attempt could not be saved')
  return result
}
