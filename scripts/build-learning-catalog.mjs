import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const sourceRoot = new URL('../docs/onv2-02/', import.meta.url)
const outputRoot = new URL('../src/v2/catalog/', import.meta.url)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const inputNames = ['integrated-learning','quiz-approved','quiz-approval-log','preview-groups','integrated-legacy-map']
const inputs = await Promise.all(inputNames.map(async name => {
  const bytes = await readFile(new URL(name + '.json', sourceRoot))
  const text = bytes.toString('utf8').replace(/\r\n/g,'\n')
  return { data: JSON.parse(text), sha256: hash(text) }
}))
const [learning, quiz, log, membership, mappings] = inputs.map(input => input.data)
const byId = rows => {
  const map = new Map(rows.map(row => [row.id,row]))
  assert.equal(map.size, rows.length, 'Duplicate ID in catalog input')
  return map
}
const learningById = byId(learning.cards)
const quizById = byId(quiz)
const decisions = byId(log.decisions)
const groups = learning.groups.filter(group => /^G\d+$/.test(group.id))
  .map(({id,labelKo}) => ({id,labelKo}))
const groupIds = byId(groups)

assert.equal(learningById.size,4511)
assert.equal(quizById.size,65)
assert.equal(log.approvedCount,65)
assert.equal(decisions.size,72)
assert.equal(groupIds.size,129)
assert.equal(learning.groups.length - groups.length,168)
assert.equal(learning.references.length,206)
assert.deepEqual(learning.quizHolds.map(card=>card.id),['ON00071-01'])
assert(!learningById.has('ON00071-01') && !quizById.has('ON00071-01'))
assert.equal(mappings.length,4976)
assert.equal(new Set(mappings.map(row=>row.legacyId)).size,4976)
assert(!mappings.some(row=>row.migrationApproved !== false))
assert.equal(mappings.filter(row=>row.status==='prior_candidate').length,1282)

const revised = [], held = []
for (const [id, decision] of decisions) {
  const source = learningById.get(id)
  const approved = quizById.get(id)
  assert(source, 'Unknown decision ID: '+id)
  assert.deepEqual(decision.sourceIds,source.sourceIds)
  assert.equal(decision.english,source.expression)
  if (decision.recommendation === 'hold') {
    assert(!approved && !decision.applied && !decision.approvedForQuiz)
    held.push(id)
    continue
  }
  assert(decision.applied === true && decision.approvedForQuiz === true && approved?.approvedForQuiz === true && approved.approval === 'approved')
  assert.equal(approved.meaning,decision.korean)
  assert.equal(source.meaning,decision.previousKorean)
  for (const field of ['expression','original','originalGloss','sourceIds','lessons']) assert.deepEqual(approved[field],source[field])
  if (decision.recommendation === 'recommend_after_revision') {
    assert.notEqual(approved.meaning,source.meaning)
    revised.push(id)
  } else {
    assert.equal(decision.recommendation,'recommend_approval')
    assert.equal(approved.meaning,source.meaning)
  }
}
assert.equal(revised.length,6)
assert.equal(held.length,7)
assert.deepEqual(log.counts,{recommend_approval:59,recommend_after_revision:6,hold:7})
assert(quiz.every(card=>decisions.get(card.id)?.applied === true))
assert(groups.every(group=>group.labelKo.trim()))
for (const [id, refs] of Object.entries(membership)) {
  assert(learningById.has(id) && refs.length && new Set(refs).size === refs.length && refs.every(group=>groupIds.has(group)), 'Invalid group membership: '+id)
}

const heldIds = new Set(held)
const cards = learning.cards.map(source => {
  const { id, expression, original, originalEnglish, originalGloss, sourceIds, lessons } = source
  const approved = quizById.get(id)
  const meaning = approved?.meaning ?? source.meaning
  assert(/^ON\d{5}-[\w-]+$/.test(id) && !source.fixtureOnly && source.approval==='pending' && source.approvedForQuiz===false, 'Invalid learning ID: '+id)
  assert([expression,meaning,original].every(value=>typeof value === 'string' && value.trim()))
  assert(sourceIds.length && sourceIds.every(ref=>/^ON\d{5}$/.test(ref)))
  assert(lessons.length && lessons.every(lesson=>typeof lesson==='string' && lesson.trim()))
  return {
    id, expression, meaning, original, sourceIds, lessons, primaryGroupId:null,
    ...(originalEnglish && originalEnglish !== expression && {originalEnglish}),
    ...(originalGloss && originalGloss !== meaning && {originalGloss}),
    ...(source.meaning !== meaning && {priorMeaning:source.meaning}),
    ...(heldIds.has(id) && {quizHold:true}),
    ...(approved ? {approval:'approved'} : {approval:'pending',studyOnly:true}),
  }
})

const catalog = '{\n"cards":[\n'+cards.map(card=>JSON.stringify(card)).join(',\n')+'\n],\n"groups":'+JSON.stringify(groups)+',\n"membership":'+JSON.stringify(membership)+'\n}\n'
const manifest = JSON.stringify({
  schemaVersion:1, catalogVersion:'reviewed-v2-4511',
  counts:{learning:cards.length, assessment:quiz.length, studyOnly:cards.length-quiz.length, groups:groups.length,
    duplicateCandidates:168, references:learning.references.length, quizHolds:held.length, separateHolds:learning.quizHolds.length,
    revised:revised.length, legacyKeys:mappings.length, autoApprovedMappings:0, priorMappingCandidates:1282},
  assessmentIds:quiz.map(card=>card.id), revisedIds:revised, quizHoldIds:held, separateHoldIds:['ON00071-01'],
  catalogSha256:hash(catalog),
  sources:Object.fromEntries(inputNames.map((name,i)=>[name+'.json',inputs[i].sha256]))
},null,2)+'\n'
const artifacts = {'learning-catalog.json':catalog,'catalog-manifest.json':manifest}
const verify = process.argv.includes('--check')
if (!verify) await mkdir(outputRoot,{recursive:true})
for (const [name,text] of Object.entries(artifacts)) {
  const path = new URL(name,outputRoot)
  if (verify) assert.equal((await readFile(path,'utf8')).replace(/\r\n/g,'\n')===text,true,name+' is stale; run node scripts/build-learning-catalog.mjs')
  else await writeFile(path,text)
}
console.log((verify?'Verified':'Generated')+' 4,511 learning cards, 65 approved, 6 approved revisions, 7 quiz holds, 129 groups and 4,976 untouched legacy keys.')
