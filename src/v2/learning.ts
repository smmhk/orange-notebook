/** Orange Note V2 domain model. No browser or network side effects. */
export type State = 'new' | 'learning' | 'known'
export type Mode = 'free' | 'target'
export type Rating = 'good' | 'polish' | 'retry'
export type Day = string
export const INTERVALS = [1, 3, 7, 14, 30] as const
export type Card = {
  id: string; expression: string; meaning: string; original: string;
  sourceIds: readonly string[]; lessons: readonly string[]; primaryGroupId: string | null;
  number?: string; approval: 'approved' | 'pending'; fixtureOnly?: boolean; studyOnly?: boolean
  originalEnglish?: string; originalGloss?: string; priorMeaning?: string; quizHold?: boolean
}
export type Group = { id: string; labelKo: string; approved: boolean }
export type Catalog = { cards: readonly Card[]; groups: readonly Group[] }
export type Progress = { state: State; stage: number; nextReview: Day | null; revision: number; lastReview?: Day; lastStudyDay?: Day }
export type Reward = { id: string; cardId: string; day: Day; kind: 'speak' | 'review' | 'legacy'; stage?: number }
export type Attempt = {
  id: string; cardId: string; kind: 'speak' | 'review'; day: Day; mode: Mode;
  hinted: boolean; scenarioId?: string; outcome: 'evaluated' | 'uncertain' | 'error'; meaning?: Rating;
  naturalness?: Rating; target?: Rating; expectedRevision: number
}
export type Result = { progress: Progress; reward?: Reward; accepted: boolean; passed: boolean }
export const initialProgress = (): Progress => ({ state: 'new', stage: 0, nextReview: null, revision: 0 })
export function assertDay(day: Day): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('Invalid local day')
  const date = new Date(day + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) throw new Error('Invalid local day')
}
// Calendar-day arithmetic, independent of DST / UTC offsets. Caller supplies local date.
export function addDays(day: Day, count: number): Day {
  assertDay(day)
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid interval')
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}
export function localDay(date = new Date()): Day {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth()+1)}-${two(date.getDate())}`
}
export function eligible(card: Card, fixture = false): boolean {
  return card.approval === 'approved' && !card.studyOnly && (fixture || !card.fixtureOnly) && !!card.expression.trim() && !!card.meaning.trim()
}
/** Release gate: no pending or fixture cards, valid IDs and approved group references. */
export function validateRelease(catalog: Catalog): void {
  if (!catalog.cards.length) throw new Error('No approved cards; release blocked')
  const groupIds = new Set<string>(), cardIds = new Set<string>()
  for (const g of catalog.groups) {
    if (!g.id || groupIds.has(g.id) || !g.approved || !g.labelKo.trim()) throw new Error(`Invalid group ${g.id}`)
    groupIds.add(g.id)
  }
  for (const card of catalog.cards) {
    if (!card.id || cardIds.has(card.id) || !eligible(card) || !card.sourceIds.length || !card.original.trim()) throw new Error(`Invalid or unapproved card ${card.id}`)
    if (card.primaryGroupId !== null && !groupIds.has(card.primaryGroupId)) throw new Error(`Unknown group for ${card.id}`)
    cardIds.add(card.id)
  }
}
export type ProgressMap = Readonly<Record<string, Progress>>
export type BrowseFilter = { tab: 'learn' | 'done'; query?: string; lesson?: string; state?: State; fixture?: boolean }
export type Bucket = { key: string; groupId: string | null; label: string; cards: Card[]; known: number; total: number }
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").trim()
export function canStudy(card: Card, fixture = false) {
  return eligible(card, fixture) || card.studyOnly === true && card.approval === 'pending' &&
    !card.fixtureOnly && !!card.expression.trim() && !!card.meaning.trim()
}
export function browse(catalog: Catalog, progress: ProgressMap, filter: BrowseFilter): Bucket[] {
  const groups = new Map(catalog.groups.filter(g => g.approved).map(g => [g.id, g]))
  const all = new Map<string, Bucket>(), visible = new Map<string, Bucket>(), seen = new Set<string>()
  const term = normalize(filter.query ?? '')
  for (const card of catalog.cards) {
    if (!canStudy(card, filter.fixture) || seen.has(card.id)) continue
    seen.add(card.id)
    const g = card.primaryGroupId ? groups.get(card.primaryGroupId) : undefined
    const key = g ? `group:${g.id}` : `card:${card.id}`
    const state = progress[card.id]?.state ?? 'new'
    let bucket = all.get(key)
    if (!bucket) { bucket = { key, groupId: g?.id ?? null, label: g?.labelKo ?? card.meaning, cards: [], known: 0, total: 0 }; all.set(key, bucket) }
    bucket.total++; if (state === 'known') bucket.known++
    if ((filter.tab === 'done') !== (state === 'known') || (filter.state && filter.state !== state)) continue
    if (filter.lesson && !card.lessons.includes(filter.lesson)) continue
    if (term && ![card.expression, card.original, card.meaning, card.number ?? '', card.id, g?.labelKo ?? '', ...card.lessons].some(s => normalize(s).includes(term))) continue
    bucket.cards.push(card); visible.set(key, bucket)
  }
  return [...visible.values()].sort((a,b) => Number(b.groupId !== null) - Number(a.groupId !== null))
}
export function classify(card: Card, p: Progress, state: 'learning' | 'known', day: Day, fixture = false): Progress {
  if (!canStudy(card, fixture)) throw new Error('Card is not eligible')
  assertDay(day)
  if (p.state === state) return p
  if (state === 'known') return { ...p, state, revision: p.revision + 1, stage: 0, nextReview: eligible(card, fixture) ? addDays(day, INTERVALS[0]) : null, lastStudyDay: day }
  return { ...p, state, revision: p.revision + 1, stage: 0, nextReview: null, lastStudyDay: day }
}
export function dueCards(catalog: Catalog, progress: ProgressMap, day: Day, fixture = false): Card[] {
  assertDay(day)
  return catalog.cards.filter(c => { const p = progress[c.id]; return eligible(c, fixture) && !!p?.nextReview && p.nextReview <= day })
}
export function successful(a: Attempt): boolean {
  return a.outcome === 'evaluated' && a.meaning === 'good' && a.naturalness === 'good' && (a.mode === 'free' || a.target === 'good')
}
/** Pure transition; persistence layer must commit attempt, progress and reward atomically. */
export function applyAttempt(card: Card, p: Progress, a: Attempt, today: Day, recordedIds: ReadonlySet<string>, rewardIds: ReadonlySet<string>, fixture = false): Result {
  const ignored = { progress: p, accepted: false, passed: false }
  if (!eligible(card, fixture) || a.cardId !== card.id || !a.id || recordedIds.has(a.id) || a.expectedRevision !== p.revision || a.day !== today) return ignored
  assertDay(today)
  if (a.kind === 'review' && (!p.nextReview || p.nextReview > today)) return ignored
  const ratings = ['good', 'polish', 'retry']
  const valid = a.outcome === 'evaluated' && [a.meaning, a.naturalness, a.target].every(r => r !== undefined && ratings.includes(r))
  if (!valid || a.hinted) return { progress: p, accepted: true, passed: false }
  const passed = successful(a)
  if (!passed) {
    if (a.kind === 'review') return { progress: { ...p, state: 'learning', stage: 0, nextReview: addDays(today, 1), revision: p.revision + 1 }, accepted: true, passed: false }
    return { progress: p, accepted: true, passed: false }
  }
  const stage = Math.min(4, Math.max(0, p.stage))
  const rewardId = a.kind === 'speak' ? `${card.id}:speak:first` : `${card.id}:review:${stage}`
  const reward: Reward | undefined = rewardIds.has(rewardId) ? undefined : { id: rewardId, cardId: card.id, day: today, kind: a.kind, ...(a.kind === 'review' ? {stage} : {}) }
  const next: Progress = a.kind === 'review'
    ? { ...p, state: p.state, stage: Math.min(stage + 1, 4), nextReview: addDays(today, INTERVALS[Math.min(stage + 1, 4)]), lastReview: today, revision: p.revision + 1 }
    : { ...p, state: p.state, nextReview: p.nextReview ?? addDays(today, 1), revision: p.revision + 1 }
  return { progress: next, reward, accepted: true, passed: true }
}
export function statistics(catalog: Catalog, progress: ProgressMap, attempts: readonly Attempt[], rewards: readonly Reward[], fixture = false) {
  const ids = new Set(catalog.cards.filter(c => eligible(c, fixture)).map(c => c.id))
  const unique = new Map(attempts.filter(a => ids.has(a.cardId) && a.kind === 'speak' && a.outcome === 'evaluated' && !!a.meaning && !!a.naturalness && !!a.target).map(a => [a.id, a]))
  const known = [...ids].filter(id => progress[id]?.state === 'known').length
  const success = [...unique.values()].filter(a => !a.hinted && successful(a)).length
  return { total: ids.size, known, completionRate: ids.size ? known / ids.size : null, speakingAttempts: unique.size, speakingSuccesses: success, speakingSuccessRate: unique.size ? success / unique.size : null, oranges: new Set(rewards.map(r=>r.id)).size }
}

export function activitySummary(catalog: Catalog, progress: ProgressMap, attempts: readonly Attempt[],
                                rewards: readonly Reward[], today: Day, fixture = false) {
  const ids = new Set(catalog.cards.filter(card=>eligible(card,fixture)).map(card=>card.id))
  const validAttempts = [...new Map(attempts.filter(a=>ids.has(a.cardId) && a.outcome==='evaluated' &&
    [a.meaning,a.naturalness,a.target].every(r=>r==='good'||r==='polish'||r==='retry')).map(a=>[a.id,a])).values()]
  const review = validAttempts.filter(a=>a.kind==='review')
  const earned = rewards.filter(r=>ids.has(r.cardId))
  const days = new Set(validAttempts.map(a=>a.day))
  for (const id of ids) if (progress[id]?.lastStudyDay) days.add(progress[id].lastStudyDay!)
  let cursor = new Date(today+'T00:00:00Z')
  const previousDay = () => { cursor.setUTCDate(cursor.getUTCDate()-1); return cursor.toISOString().slice(0,10) }
  let day = today
  if (!days.has(day)) day = previousDay()
  let streak = 0
  while (days.has(day)) { streak++;day = previousDay() }
  return { ...statistics(catalog,progress,validAttempts,earned,fixture),
    reviewAttempts:review.length,reviewSuccesses:review.filter(a=>!a.hinted&&successful(a)).length,
    longTerm:new Set(earned.filter(r=>r.kind==='review'&&(r.stage??-1)>=2).map(r=>r.cardId)).size,streak }
}
