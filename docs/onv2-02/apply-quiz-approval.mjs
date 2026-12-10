import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const hash = input => createHash('sha256').update(input).digest('hex')
const bytes = fs.readFileSync(process.argv[2])
const attachmentSha256 = hash(bytes)
assert.equal(attachmentSha256,'a761e1f5d1a95dbd6605c350acd8b4e574dd6f79d28a14758d3fe3f85414e84c')
const manifest = JSON.parse(bytes)
const base = '2bdd75374447d4ac1bf3291c498018d8e087c0bc'
assert.equal(manifest.sourceCommit,base)
assert.equal(manifest.repository,'smmhk/orange-notebook')
const dir = new URL('./',import.meta.url)
const read = name => JSON.parse(fs.readFileSync(new URL(name,dir),'utf8'))
const index = rows => {
  const m = new Map(rows.map(row=>[row.id,row]))
  assert.equal(m.size,rows.length)
  return m
}
const before = index(JSON.parse(execFileSync('git',['show',base+':'+manifest.sourcePath],{encoding:'utf8',maxBuffer:16e6})))
const baselineCards = index(JSON.parse(execFileSync('git',['show',base+':docs/onv2-02/integrated-learning.json'],
  {encoding:'utf8',maxBuffer:16e6})).cards)
const current = index(read('quiz-final-approval-review.json'))
const integrated = read('integrated-learning.json')
const cards = index(integrated.cards)
const sources = index(read('block-review.json'))
assert.equal(cards.size,4511)
assert.ok(cards.has('ON00069-review-1') && !cards.has('ON00071-01'))
assert.deepEqual([...index(manifest.entries).keys()].sort(),[...before.keys()].sort())
assert.equal(current.size,72)
assert.equal(before.size,72)
const revisions = new Set(['ON00608-review-1','ON01182-review-1','ON01305-review-1','ON02960-review-1','ON00053-01','ON00113-01'])
const approved = [], audit = []
for (const r of manifest.entries) {
  const card = cards.get(r.id)
  const baseline = before.get(r.id)
  const approvedSource = r.sourceCandidate
  const originalCard = baselineCards.get(r.id)
  assert.ok(originalCard && baseline)
  for (const field of ['english','korean','original','originalGloss','reviewNote','approval','approvedForQuiz']) {
    assert.deepEqual(approvedSource[field],baseline[field],r.id+' '+field)
  }
  assert.equal(originalCard.reviewDecision,r.priorReviewDecision)
  assert.deepEqual(baseline.sourceIds,r.sourceIds,r.id)
  assert.deepEqual(originalCard.sourceIds,baseline.sourceIds)
  assert.deepEqual(originalCard.lessons,r.sourceLessons)
  assert.deepEqual(r.sourceEvidence.map(e=>e.id).sort(),[...r.sourceIds].sort())
  for (const e of r.sourceEvidence) {
    assert.equal(sources.get(e.id).rawText,e.rawText)
    assert.equal(sources.get(e.id).page,e.page)
    assert.equal(hash(e.rawText),e.sha256)
  }
  assert.equal(r.approval,'pending')
  assert.equal(r.approvedForQuiz,false)
  assert.equal(r.requiresMandyApproval,true)
  assert.ok(['recommend_approval','recommend_after_revision','hold'].includes(r.recommendation) && r.reviewNote.trim())
  assert.equal(r.recommendation==='recommend_after_revision',revisions.has(r.id))
  if (r.recommendation==='recommend_after_revision') assert.ok(r.proposedKorean?.trim() && r.proposedEnglish===null)
  if (r.recommendation==='recommend_approval') assert.equal(r.proposedKorean,null)
  const unchanged = !!card && JSON.stringify(baseline)===JSON.stringify(current.get(r.id)) &&
    JSON.stringify(card.sourceIds)===JSON.stringify(originalCard.sourceIds) &&
    JSON.stringify(card.lessons)===JSON.stringify(originalCard.lessons) &&
    card.reviewDecision===originalCard.reviewDecision && card.expression===baseline.english &&
    card.meaning===baseline.korean && card.original===baseline.original && card.originalGloss===baseline.originalGloss &&
    card.reviewNote===baseline.reviewNote && card.approval==='pending' && !card.approvedForQuiz
  const enabled = unchanged && r.recommendation!=='hold'
  const meaning = enabled && revisions.has(r.id) ? r.proposedKorean : baseline.korean
  audit.push({id:r.id,recommendation:r.recommendation,applied:enabled,
    reason:!unchanged?'source_changed':r.recommendation==='hold'?'language_hold':'mandy_approved',
    previousKorean:baseline.korean,korean:meaning,english:baseline.english,sourceIds:r.sourceIds,
    reviewNote:r.reviewNote,usageOrHoldNote:r.usageOrHoldNote,approvedForQuiz:enabled})
  if (enabled) approved.push({...card, meaning, approval:'approved',approvedForQuiz:true})
}
const counts = Object.fromEntries([...Map.groupBy(audit,r=>r.recommendation)].map(([k,v])=>[k,v.length]))
assert.deepEqual(counts,{recommend_approval:59,recommend_after_revision:6,hold:7})
assert.ok(!approved.some(card=>card.id==='ON00071-01'))
assert.equal(new Set(approved.map(card=>card.id)).size,approved.length)
fs.writeFileSync(new URL('quiz-approved.json',dir),JSON.stringify(approved,null,2)+'\n')
fs.writeFileSync(new URL('quiz-approval-log.json',dir),JSON.stringify({attachmentSha256,base,scope:'development_quiz_only',
  approver:'Mandy',counts,approvedCount:approved.length,decisions:audit},null,2)+'\n')
console.log({counts,approved:approved.length,changed:audit.filter(x=>x.reason==='source_changed').map(x=>x.id)})
assert.equal(approved.length,65)
