import type { Progress } from './learning'

export type DevelopmentDatabaseName = 'orange-notebook-v2-fixture' | 'orange-notebook-v2-preview'

function assertDevelopmentName(name: string): asserts name is DevelopmentDatabaseName {
  if (name !== 'orange-notebook-v2-fixture' && name !== 'orange-notebook-v2-preview') {
    throw new Error('Unsupported development database')
  }
}

export function openFixtureDatabase(name: DevelopmentDatabaseName) {
  assertDevelopmentName(name)
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 2)
    request.onupgradeneeded = event => {
      const db = request.result
      if (event.oldVersion < 1) {
        db.createObjectStore('recordings', { keyPath: 'id' })
        db.createObjectStore('progress')
      }
      db.createObjectStore('learning')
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

export function saveFixtureProgress(db: IDBDatabase, id: string, value: Progress) {
  assertDevelopmentName(db.name)
  const tx = db.transaction('learning', 'readwrite')
  tx.objectStore('learning').put(value, id)
  return completed(tx)
}

const stores = ['recordings', 'progress', 'learning'] as const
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
      for (const { key, value } of snapshot[name]) {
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
