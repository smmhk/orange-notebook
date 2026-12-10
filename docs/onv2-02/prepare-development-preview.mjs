import assert from 'node:assert/strict'
import fs from 'node:fs'

const dir = new URL('./',import.meta.url)
const load = name => JSON.parse(fs.readFileSync(new URL(name,dir),'utf8'))
const save = (name,value) => fs.writeFileSync(new URL(name,dir),JSON.stringify(value,null,2)+'\n')
const catalog = load('integrated-learning.json')
const legacy = JSON.parse(fs.readFileSync('src/data/cards.json','utf8'))
const cards = new Map(catalog.cards.map(card=>[card.id,card]))
assert.equal(cards.size,4511)
assert.ok(catalog.cards.every(card=>card.approval==='pending' && card.approvedForQuiz===false))
const semanticGroups = catalog.groups.filter(group=>group.id.startsWith('G'))
const memberGroups = new Map()
for (const group of semanticGroups) {
  for (const member of group.members) {
    const ids = memberGroups.get(member.id) ?? new Set()
    ids.add(group.id)
    memberGroups.set(member.id,ids)
  }
}
assert.equal(semanticGroups.length,129)
const pending = load('integrated-legacy-map.json')
const mapping = pending.map(row => {
  if (row.status !== 'prior_candidate_review_hold') return row
  const {canonicalId, ...record} = row
  return {...record,canonicalId:null,heldCandidateId:row.heldCandidateId??canonicalId}
})
const knownIds = new Set(legacy.map(c=>c.id))
assert.equal(knownIds.size,4976)
assert.equal(new Set(mapping.map(row=>row.legacyId)).size,knownIds.size)
const held = mapping.find(row=>row.legacyId==='p002-064')
assert.equal(held.heldCandidateId,'ON00071-01')
assert.equal(held.canonicalId,null)
assert.ok(!cards.has(held.heldCandidateId))
assert.ok(mapping.every(row=>knownIds.has(row.legacyKey) && row.legacyKey===row.legacyId &&
  row.migrationApproved===false && (!row.canonicalId||cards.has(row.canonicalId))))
assert.ok(mapping.filter(row=>row.status==='prior_candidate_review_hold').every(row=>row.heldCandidateId && !row.canonicalId))
const quiz = catalog.quiz.map(row=>{
  const card = cards.get(row.id)
  assert.ok(card && row.approvedForQuiz===false && card.approvedForQuiz===false)
  assert.deepEqual(row.sourceIds,card.sourceIds)
  assert.ok(row.reviewNote.trim() && card.expression.trim() && card.meaning.trim())
  return {...row,english:card.expression,korean:card.meaning,sourceLessons:card.lessons,
    original:card.original,originalGloss:card.originalGloss,approval:'pending'}
})
assert.equal(quiz.length,72)
assert.equal(new Set(quiz.map(row=>row.id)).size,72)
assert.ok(!quiz.some(row=>row.id===held.heldCandidateId))
const sources = new Map(load('block-review.json').map(row=>[row.id,row.rawText]))
const grouping = Object.fromEntries(catalog.cards.flatMap(card => {
  assert.ok(card.sourceIds.every(id=>sources.has(id)))
  const originalSourceIds = card.sourceIds.filter(id=>sources.get(id)===card.original)
  assert.ok(originalSourceIds.length, card.id)
  const ids = [...new Set([...(card.groupCandidates??[]),...originalSourceIds.flatMap(id=>[...(memberGroups.get(id)??[])])])]
  return ids.length ? [[card.id,ids]] : []
}))
assert.ok(Object.values(grouping).flat().every(id=>semanticGroups.some(group=>group.id===id)))
save('preview-groups.json',grouping)
const releaseCards = load('quiz-approved.json')
assert.equal(new Set(releaseCards.map(card=>card.id)).size,65)
assert.ok(releaseCards.every(card=>card.approvedForQuiz && cards.has(card.id)))
const releaseMembership = Object.fromEntries(releaseCards.filter(card=>grouping[card.id]).map(card=>[card.id,grouping[card.id]]))
const releaseGroupIds = new Set(Object.values(releaseMembership).flat())
save('release-groups.json',{membership:releaseMembership,
  groups:semanticGroups.filter(group=>releaseGroupIds.has(group.id)).map(({id,labelKo})=>({id,labelKo}))})
save('quiz-final-approval-review.json',quiz)
fs.writeFileSync(new URL('integrated-legacy-map.json',dir),JSON.stringify(mapping)+'\n')
console.log({cards:cards.size, legacyIds:knownIds.size, activeMigrationMappings:0,
  heldReferences:mapping.filter(row=>row.heldCandidateId).length, groups:semanticGroups.length,
  cardsWithGroupContext:Object.keys(grouping).length, quizCandidates:quiz.length, approvedQuiz:0})
