import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'

const [phasePath, sourcePath, output] = process.argv.slice(2)
const hash = value => createHash('sha256').update(value).digest('hex')
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'))
const doc = name => read(new URL(name, import.meta.url))
const manifest = doc('manifest.json')
for (const [file, key] of [[phasePath, 'phase4'], [sourcePath, 'originalMarkdown'], ['src/data/cards.json', 'catalog']]) {
  assert.equal(hash(fs.readFileSync(file)), manifest.hashes[key])
}
const phase = read(phasePath)
const entries = new Map(phase.entries.map(e => [e.id, e]))
const groups = new Map(phase.groups.map(g => [g.id, g]))
assert.equal(entries.size, phase.entries.length)
assert.equal(groups.size, phase.groups.length)
for (const group of groups.values()) {
  for (const member of group.members) assert.ok(entries.get(member.id)?.group_ids.includes(group.id))
}
for (const entry of entries.values()) {
  for (const id of entry.group_ids) assert.ok(groups.get(id)?.members.some(m => m.id === entry.id))
  if (entry.existing_gloss_link) assert.ok(entries.has(entry.existing_gloss_link))
  assert.equal(entry.approved_for_quiz, false)
}
const anchors = new Map(doc('block-review.json').map(e => [e.id, e]))
const lines = fs.readFileSync(sourcePath, 'utf8').split(/\r?\n/)
const clean = s => s.trim().replace(/\s+/gu, ' ')
for (const entry of entries.values()) {
  assert.equal(anchors.get(entry.id).rawText, entry.raw_text)
  for (const [start, end] of anchors.get(entry.id).markdownLines) {
    assert.equal(clean(lines.slice(start - 1, end).join(' ')), clean(entry.raw_text))
  }
}

const drafts = fs.readFileSync(new URL('local-language-verdicts.jsonl', import.meta.url), 'utf8')
  .trim().split('\n').map(line => JSON.parse(line))
assert.equal(new Set(drafts.map(d => d.id)).size, drafts.length)
assert.ok(drafts.every(d => (entries.has(d.id) || groups.has(d.id)) && d.approvedForQuiz === false))
const draftById = new Map(drafts.map(d => [d.id, d]))
const linked = new Set(phase.entries.map(e => e.existing_gloss_link).filter(Boolean))
const queue = new Map()
const excluded = []
for (const entry of entries.values()) {
  const gloss = entries.get(entry.existing_gloss_link)
  if (!gloss && linked.has(entry.id)) continue
  const text = entry.raw_text
  if (!text.trim() || entry.status === 'non_dialogue' || entry.id === 'ON00001') {
    excluded.push({id: entry.id, text, reason: text.trim() ? 'non-learning metadata' : 'empty source'})
    continue
  }
  // Only merge identical evidence. Preserve the lesson boundary for context-dependent expressions.
  const key = hash(JSON.stringify([entry.source_lesson, clean(text), clean(gloss?.raw_text ?? ''),
    entry.translation_draft, entry.partial_translation_draft]))
  const job = queue.get(key) ?? {
    key, text, originalGloss: gloss?.raw_text ?? null, draft: entry.translation_draft,
    partialDraft: entry.partial_translation_draft, lesson: entry.source_lesson, sources: [], priorVerdicts: [], approvedForQuiz: false
  }
  for (const source of [entry, gloss].filter(Boolean)) {
    if (job.sources.some(s => s.id === source.id)) continue
    job.sources.push({id: source.id, page: source.source_page, lines: anchors.get(source.id).markdownLines})
    if (draftById.has(source.id)) job.priorVerdicts.push(draftById.get(source.id))
  }
  queue.set(key, job)
}
const sourceToJob = new Map()
for (const job of queue.values()) {
  job.conflictingDrafts = new Set(job.priorVerdicts.map(d => d.decision)).size > 1
  for (const source of job.sources) sourceToJob.set(source.id, job.key)
}
for (const [left, right] of [['ON00112','ON00113'], ['ON00121','ON00122']]) {
  assert.ok(sourceToJob.has(left))
  assert.equal(sourceToJob.get(left), sourceToJob.get(right))
}
assert.ok(excluded.some(e => e.id === 'ON00001'))

const cards = new Map(read('src/data/cards.json').map(c => [c.id, c]))
const decisions = new Map(doc('mapping-decisions.json').map(d => [d.legacyId, d]))
const mapping = doc('mapping-status.json')
assert.equal(new Set(mapping.map(m => m.legacyId)).size, 974)
assert.equal(new Set(mapping.filter(m => m.canonicalId).map(m => m.canonicalId)).size, 62)
const pending = []
for (const row of mapping) {
  const decision = decisions.get(row.legacyId), card = cards.get(row.legacyId)
  assert.equal(decision.original, card.original)
  assert.equal(decision.originalGloss, card.meaning)
  assert.equal(row.approvedForQuiz, false)
  assert.ok(row.candidateIds.every(id => anchors.has(id)))
  if (row.sourceId) assert.ok(row.candidateIds.includes(row.sourceId))
  if (!row.canonicalId) pending.push({ ...row, original: card.original, originalGloss: card.meaning,
    source: card.sources, candidates: row.candidateIds.map(id => ({
      id, text: anchors.get(id).rawText, lines: anchors.get(id).markdownLines, reviewKey: sourceToJob.get(id)
    })) })
}
fs.writeFileSync(output, JSON.stringify({
  scope: 'ChatGPT Project language review; review proposals only',
  inputHashes: manifest.hashes,
  language: [...queue.values()],
  groups: phase.groups.map(g => ({...g, members: g.members.map(m => ({...m,
    text: entries.get(m.id).raw_text, reviewKey: sourceToJob.get(m.id)
  })), approvedForQuiz: false})),
  excluded, ambiguousMappings: pending,
  priorityNotes: {ON00106: 'Evaluate natural conversational equivalence when the activity is known.',
    ON00001: 'Source heading. Earlier model verdict is retained as historical evidence only.'}
}, null, 2)+'\n')
console.log({language:queue.size, groups:groups.size, excluded:excluded.length,
  sourceIds:sourceToJob.size, ambiguousMappings:pending.length, historicalDrafts:drafts.length,
  conflictingJobs:[...queue.values()].filter(x=>x.conflictingDrafts).length})
