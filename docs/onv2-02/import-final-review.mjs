import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'

const [zipPath, directory, originalPath] = process.argv.slice(2)
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'))
const input = name => read(path.join(directory, name))
const sha = value => createHash('sha256').update(value).digest('hex')
const zip = fs.readFileSync(zipPath)
const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
assert.ok(end >= 0)
const zipNames = new Set()
let offset = zip.readUInt32LE(end + 16)
for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
  assert.equal(zip.readUInt32LE(offset), 0x02014b50)
  const size = zip.readUInt16LE(offset + 28)
  const name = zip.toString('utf8', offset + 46, offset + 46 + size)
  assert.ok(!zipNames.has(name) && !name.includes('..') && !path.isAbsolute(name))
  zipNames.add(name)
  const bytes = fs.readFileSync(path.join(directory, name))
  assert.equal(bytes.length, zip.readUInt32LE(offset + 24), name)
  assert.equal(crc32(bytes), zip.readUInt32LE(offset + 16), name)
  offset += 46 + size + zip.readUInt16LE(offset + 30) + zip.readUInt16LE(offset + 32)
}
assert.equal(offset, end)

const manifest = input('MANIFEST.json')
const sourceFile = 'source/ORANGE_NOTE_PHASE4_v0.3.json'
const sourceBytes = fs.readFileSync(path.join(directory, sourceFile))
const old = read(new URL('manifest.json', import.meta.url))
assert.equal(sha(sourceBytes), old.hashes.phase4)
assert.equal(sha(sourceBytes), manifest.sourceSha256)
assert.equal(sha(fs.readFileSync('src/data/cards.json')), old.hashes.catalog)
if (originalPath) assert.equal(sha(fs.readFileSync(originalPath)), old.hashes.originalMarkdown)
const source = input(sourceFile)
const final = input('REVIEW_FINAL.json')
const holds = input('REVIEW_HOLD.json')
const reconciled = input('METADATA_RECONCILIATION.json')
const index = (rows, key = 'id') => {
  const map = new Map(rows.map(row => [row[key], row]))
  assert.equal(map.size, rows.length)
  return map
}
const entries = index(source.entries), checked = index(final.entries), hold = index(holds.entries)
assert.equal(entries.size, manifest.sourceEntries)
assert.equal(entries.size, 5081)
assert.equal(final.sourceEntryCount, entries.size)
assert.equal(holds.count, 93)
assert.equal(reconciled.count, 71)
assert.equal(checked.size, entries.size)
assert.equal(hold.size, 93)
assert.equal(reconciled.entries.length, 71)
assert.equal(final.sourceSha256, manifest.sourceSha256)
const changes = new Map(reconciled.entries.map(row => [row.id + ':' + row.field, row]))
assert.equal(changes.size, 71)
const batches = [...zipNames].filter(n => /^reviewed_batches\/.*\.json$/.test(n)).sort().map(input)
assert.equal(batches.length, 41)
assert.ok(batches.every(batch => batch.sourceSha256 === manifest.sourceSha256))
const batchRows = index(batches.flatMap(b => b.entries))
assert.equal(batchRows.size, entries.size)
const groupSources = index(source.groups)
const usage = index([...batches.flatMap(b => b.groups ?? []), ...input('group_review/remaining_group_usage_notes.json').groups])
const repeats = index(input('group_review/duplicate_candidates_structural_check.json').groups)
assert.equal(usage.size, 129)
assert.equal(repeats.size, 168)
assert.equal(usage.size + repeats.size, groupSources.size)
for (const group of groupSources.values()) {
  const review = usage.get(group.id) ?? repeats.get(group.id)
  assert.equal(review.approvedForQuiz, false)
  if (repeats.has(group.id)) assert.equal(review.mergeApproved, false)
  assert.deepEqual([...new Set(review.members.map(m => m.id))].sort(), [...new Set(group.members.map(m => m.id))].sort())
  for (const m of group.members) assert.ok(entries.get(m.id).group_ids.includes(group.id))
}
for (const row of source.entries) {
  const r = checked.get(row.id), batch = batchRows.get(row.id)
  assert.equal(r.originalRawText, row.raw_text, row.id)
  assert.equal(r.sourceSha256, sha(row.raw_text), row.id)
  assert.equal(r.sourcePage, row.source_page)
  assert.equal(r.sourceLesson, row.source_lesson)
  assert.equal(r.originalLinkedGloss, row.existing_gloss_link ?? null)
  assert.equal(r.previousTranslationDraft, row.translation_draft ?? null)
  assert.deepEqual(r.previousPartialTranslationDraft, row.partial_translation_draft ?? null)
  assert.equal(r.approvedForQuiz, false)
  for (const id of [...r.sourceRefs, r.canonicalReviewId, r.proposedGlossLink, r.originalLinkedGloss].filter(Boolean)) {
    assert.ok(entries.has(id), row.id + ': ' + id)
  }
  for (const id of row.group_ids) assert.ok(groupSources.get(id).members.some(m => m.id === row.id))
  for (const field of new Set([...Object.keys(r), ...Object.keys(batch)])) {
    if (JSON.stringify(r[field]) === JSON.stringify(batch[field])) continue
    if (field === 'previousPartialTranslationDraft' && batch[field] === undefined && r[field] === null) continue
    const change = changes.get(row.id + ':' + field)
    assert.ok(change, row.id + ': ' + field)
    assert.deepEqual(batch[field] ?? null, change.legacyValue ?? null)
    assert.deepEqual(r[field], change.sourceValue)
    changes.delete(row.id + ':' + field)
  }
  if (hold.has(row.id)) assert.deepEqual(hold.get(row.id), r)
  if (r.decision === 'context_hold') assert.ok(hold.has(row.id))
}
assert.equal(changes.size, 0)
for (const id of ['ON02502', 'ON00237', 'ON00779']) assert.ok(hold.has(id))

const clean = s => s.trim().replace(/\s+/gu, ' ')
const core = s => clean(s).replace(/^[*●@=\s]+/u, '').replace(/^\d+\)\s*/u, '')
const en = /[a-z]/i, ko = /[가-힣]/
const parts = value => value?.split(/\s*\|\|\s*/u).map(s => s.trim()) ?? []
const notes = new Map()
const cards = []
for (const r of checked.values()) {
  const row = entries.get(r.id)
  if (['metadata', 'linked_source'].includes(r.decision)) continue
  const original = core(row.raw_text)
  const linked = r.originalLinkedGloss ? entries.get(r.originalLinkedGloss) : undefined
  // A link or a simple Korean-prefix/English-suffix line has explicit field boundaries.
  const boundary = original.search(en)
  const inline = boundary > 0 && ko.test(original.slice(0, boundary)) && !ko.test(original.slice(boundary))
  const originalEnglish = inline ? original.slice(boundary) : en.test(original) && !ko.test(original) ? original : null
  const originalGloss = linked?.raw_text ?? (inline ? original.slice(0, boundary).trim() : null)
  const english = parts(r.proposedEnglish ?? originalEnglish)
  const korean = parts(r.proposedKorean ?? originalGloss ?? r.previousTranslationDraft)
  const reasons = []
  if (hold.has(r.id)) reasons.push('explicit_hold')
  if ([...r.sourceRefs, r.originalLinkedGloss].some(id => id !== r.id && hold.has(id))) reasons.push('held_source_reference')
  if (row.phase4_flags.some(flag => ['invalid_gloss_link', 'context_or_transcription', 'original_gloss_issue'].includes(flag))) reasons.push('source_flag')
  if (r.decision === 'vocabulary') reasons.push('vocabulary_boundary')
  if (r.decision === 'duplicate' || r.decision === 'duplicate_candidate') reasons.push('duplicate_context')
  if (english.length !== korean.length || !english.length ||
      english.some(s => !en.test(s) || ko.test(s)) || korean.some(s => !ko.test(s))) reasons.push('pair_boundary')
  if (r.decision === 'split' && english.length < 2) reasons.push('split_boundary')
  if (reasons.length) {
    notes.set(r.id, { id:r.id, reasons, raw:row.raw_text, proposedEnglish:r.proposedEnglish,
      proposedKorean:r.proposedKorean, originalGloss, linkedGlossId:r.originalLinkedGloss,
      proposedGlossLink:r.proposedGlossLink ?? null, note:r.reviewNote, approvedForQuiz:false })
    continue
  }
  const sourceIds = [...new Set([r.id, ...r.sourceRefs, r.originalLinkedGloss].filter(Boolean))]
  for (let i = 0; i < english.length; i++) {
    const id = r.id + '-' + String(i + 1).padStart(2, '0')
    cards.push({
      id, expression:english[i], meaning:korean[i], original:row.raw_text, originalEnglish, originalGloss,
      proposedEnglish:parts(r.proposedEnglish)[i] ?? null, proposedKorean:parts(r.proposedKorean)[i] ?? null,
      sourceIds, sourceRefs:sourceIds.map(id => ({id, page:entries.get(id).source_page})),
      lessons:row.source_lesson ? [row.source_lesson] : [], primaryGroupId:null, approval:'pending', approvedForQuiz:false,
      reviewDecision:r.decision, reviewNote:r.reviewNote,
      groupCandidates:row.group_ids.filter(id => usage.has(id)),
      duplicateCandidates:row.group_ids.filter(id => repeats.has(id))
    })
  }
}
assert.equal(index(cards).size, cards.length)
assert.ok(cards.every(c => !c.approvedForQuiz && !c.primaryGroupId &&
  c.sourceIds.every(id => entries.has(id) && !hold.has(id)) &&
  c.original === entries.get(c.sourceIds[0]).raw_text &&
  [...c.groupCandidates, ...c.duplicateCandidates].every(id => groupSources.has(id))))
const groups = [...usage.values(), ...repeats.values()].map(g => ({
  ...g, labelKo:g.proposedLabel ?? g.originalLabel ?? g.label, approved:false, mergeApproved:false
}))
const bySource = Map.groupBy(cards, c => c.sourceIds[0])
const existing = read(new URL('mapping-status.json', import.meta.url))
const legacy = read('src/data/cards.json')
const oldMap = index(existing, 'legacyId')
const anchors = index(read(new URL('legacy-map.json', import.meta.url)), 'legacyId')
const matches = legacy.map(c => {
  const prior = oldMap.get(c.id)
  const sourceCandidates = [...new Set([...(anchors.get(c.id)?.sourceCandidates ?? []), ...(prior?.candidateIds ?? [])])]
  const candidates = sourceCandidates.flatMap(id => bySource.get(id) ?? [])
    .filter(candidate => clean(candidate.expression) === clean(c.original) && clean(candidate.meaning) === clean(c.meaning))
  return { legacyId:c.id, legacyKey:c.id, candidateId:candidates.length === 1 ? candidates[0].id : null, sourceCandidates }
})
const destinations = Map.groupBy(matches.filter(m => m.candidateId), m => m.candidateId)
const mappings = matches.map(({candidateId, ...m}) => ({
  ...m, canonicalId:candidateId && destinations.get(candidateId).length === 1 ? candidateId : null,
  reason:!candidateId ? 'exact_bilingual_pair_not_unique_or_missing' : destinations.get(candidateId).length > 1 ? 'many_to_one_held' : 'exact_bilingual_pair_and_source',
  migrationApproved:false
}))
assert.equal(index(mappings, 'legacyId').size, legacy.length)
const mapped = mappings.filter(m => m.canonicalId)
assert.equal(new Set(mapped.map(m => m.canonicalId)).size, mapped.length)
const quizCandidates = cards.filter(c => c.reviewDecision === 'match' && c.originalEnglish &&
  c.originalGloss && !entries.get(c.sourceIds[0]).phase4_flags.length).map(c => ({
    id:c.id, evidence:'reviewed_match_with_separable_english_and_original_gloss', sourceIds:c.sourceIds, approvedForQuiz:false
  }))
const report = {zipEntries:zipNames.size, source:entries.size, batches:batches.length, reconciled:71,
  usageGroups:usage.size, repeatGroups:repeats.size, explicitHolds:hold.size, additionalLanguageReview:[...notes.keys()].filter(id => !hold.has(id)).length,
  cards:cards.length, quizCandidates:quizCandidates.length, approvedQuiz:0, mapped:mapped.length, unmapped:legacy.length-mapped.length,
  originalMarkdownHashChecked:Boolean(originalPath), sourceSha256:manifest.sourceSha256}
const dir = new URL('./', import.meta.url)
for (const [name, result] of Object.entries({
  'learning-staging.json':{cards, groups, quizCandidates},
  'legacy-learning-map.json':mappings,
  'additional-review.json':{explicitHolds:holds.entries, additional:[...notes.values()].filter(row => !hold.has(row.id))},
  'final-import-report.json':report
})) fs.writeFileSync(new URL(name, dir), JSON.stringify(result)+'\n')
console.log(report)
