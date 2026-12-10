import approvedQuiz from '../../docs/onv2-02/quiz-approved.json'
import { applyAttempt, localDay } from './learning'
import type { Attempt, Card, Progress, Reward } from './learning'

export type DevelopmentDatabaseName = 'orange-notebook-v2-fixture' | 'orange-notebook-v2-preview'

function assertDevelopmentName(name: string): asserts name is DevelopmentDatabaseName {
  if (name !== 'orange-notebook-v2-fixture' && name !== 'orange-notebook-v2-preview') {
    throw new Error('Unsupported development database')
  }
}

export function openFixtureDatabase(name: DevelopmentDatabaseName) {
  assertDevelopmentName(name)
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 3)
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

const stores = ['recordings', 'progress', 'learning', 'attempts', 'rewards'] as const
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

export async function restoreFixture(db: IDBDatabase, snapshot: Snapshot) {
  assertDevelopmentName(db.name)
  const tx = db.transaction([...stores], 'readwrite')
  const done = completed(tx)
  try {
    for (const name of stores) {
      const store = tx.objectStore(name)
      for (const { key, value } of snapshot[name] ?? []) {
        if (name === 'recordings') {
          if (!value || typeof value !== 'object' || !('id' in value) || value.id !== key) {
            throw new Error('Invalid fixture recording key')
          }
          store.add(value)
        } else {
          store.add(value, key)
        }
      }
    }
  } catch (error) {
    tx.abort()
    await done.catch(() => undefined)
    throw error
  }
  await done
}

export async function saveDevelopmentRecording(db: IDBDatabase, value: {id: string; cardId: string; audio: Blob}) {
  assertDevelopmentName(db.name)
  const tx = db.transaction('recordings', 'readwrite')
  tx.objectStore('recordings').add(value)
  await completed(tx)
}

export async function developmentHistory(db: IDBDatabase) {
  assertDevelopmentName(db.name)
  const tx = db.transaction(['attempts','rewards'])
  const attempts = tx.objectStore('attempts').getAll()
  const rewards = tx.objectStore('rewards').getAll()
  await completed(tx)
  return { attempts: attempts.result as Attempt[], rewards: rewards.result as Reward[] }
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
