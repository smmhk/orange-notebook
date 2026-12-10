import { assessmentIds, catalogVersion } from './catalog/catalog-manifest.json'
import { backupFixture, restoreFixture } from './fixture-storage'

const previousCatalogVersion = 'reviewed-v2-65'
const releaseFormat = 'orange-notebook-v2'
const approvedQuizIds = new Set(assessmentIds)

async function digest(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('')
}

type Snapshot = Awaited<ReturnType<typeof backupFixture>>

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export async function downloadFixtureBackup(db: IDBDatabase) {
  return downloadBackupSnapshot(await backupFixture(db),db.name)
}

async function downloadBackupSnapshot(snapshot: Snapshot, format: string) {
  downloadBackupFile(await createBackupFile(snapshot,format),format)
}

export async function createBackupFile(snapshot: Snapshot, format: string) {
  const recordings = await Promise.all(snapshot.recordings.map(async ({ key, value }) => {
    if (!object(value) || !(value.audio instanceof Blob)) throw new Error('Invalid fixture audio')
    const audio = value.audio
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(audio)
    })
    return { key, value: { ...value, audio: { type: audio.type, base64 } } }
  }))
  const payload = { ...snapshot, recordings }
  return new Blob([JSON.stringify({
    format, schemaVersion: 2, exportedAt: new Date().toISOString(),
    catalogVersion: format === releaseFormat ? catalogVersion : previousCatalogVersion, counts:Object.fromEntries(Object.entries(payload).map(([k,v])=>[k,v.length])),
    sha256:await digest(payload), snapshot:payload
  })], { type: 'application/json' })
}

export function downloadBackupFile(file: Blob, label: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = label + '-backup.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function readFixtureBackup(file: Blob, expectedFormat = 'orange-notebook-v2-fixture'): Promise<Snapshot> {
  const data: unknown = JSON.parse(await file.text())
  if (!object(data) || (data.format !== expectedFormat &&
      !(expectedFormat === 'orange-notebook-v2-fixture' && data.format === 'orange-note-v2-fixture')) || !(data.schemaVersion===1 || data.schemaVersion===2) || !object(data.snapshot)) {
    throw new Error('Unsupported fixture backup')
  }
  if (data.schemaVersion === 2 && (typeof data.sha256 !== 'string' || data.sha256 !== await digest(data.snapshot) ||
      !object(data.counts) || (data.catalogVersion !== previousCatalogVersion && !(expectedFormat === releaseFormat && data.catalogVersion === catalogVersion)))) throw new Error('Backup integrity verification failed')
  const snapshot: Snapshot = { recordings: [], progress: [], learning: [], attempts: [], rewards: [], realLifeUses: [], scenarios: [] }
  for (const name of ['recordings', 'progress', 'learning', 'attempts', 'rewards', 'realLifeUses', 'scenarios'] as const) {
    const rows = data.snapshot[name] ?? (data.schemaVersion === 1 && !['recordings','progress','learning'].includes(name) ? [] : undefined)
    if (!Array.isArray(rows) || data.schemaVersion === 2 && (!object(data.counts) || data.counts[name] !== rows.length)) throw new Error('Missing fixture store')
    const keys = new Set<string>()
    for (const row of rows) {
      if (!object(row) || typeof row.key !== 'string' || !row.key || keys.has(row.key) || !object(row.value)) {
        throw new Error('Invalid fixture record')
      }
      keys.add(row.key)
      const value = row.value
      if (name === 'recordings') {
        const audio = value.audio
        if (value.id !== row.key || !object(audio) || typeof audio.type !== 'string' ||
            typeof audio.base64 !== 'string' || btoa(atob(audio.base64)) !== audio.base64) {
          throw new Error('Invalid fixture audio')
        }
        const bytes = Uint8Array.from(atob(audio.base64), char => char.charCodeAt(0))
        snapshot[name].push({ key: row.key, value: { ...value, audio: new Blob([bytes], { type: audio.type }) } })
      } else {
        if (name === 'learning' && (!['new', 'learning', 'known'].includes(String(value.state)) ||
            !Number.isSafeInteger(value.stage) || !Number.isSafeInteger(value.revision) ||
            !(value.nextReview === null || typeof value.nextReview === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.nextReview)))) {
          throw new Error('Invalid fixture learning progress')
        }
        if ((name === 'attempts' || name === 'rewards') &&
            (value.id !== row.key || typeof value.cardId !== 'string' || !(expectedFormat === 'orange-notebook-v2-fixture' ? value.cardId.startsWith('FIX-') :
              approvedQuizIds.has(value.cardId)))) {
          throw new Error('Invalid fixture history')
        }
        if (name === 'realLifeUses' && (row.key!==value.id || typeof value.day!=='string' ||
            !/^\d{4}-\d{2}-\d{2}$/u.test(value.day) || [value.situation,value.utterance,value.note].some(x=>typeof x!=='string'||x.length>1200))) {
          throw new Error('Invalid use record')
        }
        if (name === 'scenarios' && [value.id,value.scenario,value.token].some(x=>typeof x!=='string'||!x||x.length>6000)) {
          throw new Error('Invalid scenario')
        }
        snapshot[name].push({ key: row.key, value })
      }
    }
  }
  return snapshot
}

export { restoreFixture }
