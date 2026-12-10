import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const [attachment, phasePath, earlierPath, zipPath] = process.argv.slice(2)
const dir = new URL('./',import.meta.url)
const read = p => JSON.parse(fs.readFileSync(p,'utf8'))
const load = name => read(new URL(name,dir))
const save = (name,value) => fs.writeFileSync(new URL(name,dir),JSON.stringify(value)+'\n')
const sha = p => createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const index = (rows,key='id') => {
  const result = new Map(rows.map(r=>[r[key],r]))
  assert.equal(result.size,rows.length)
  return result
}
const tally = (rows,key) => Object.fromEntries([...Map.groupBy(rows,r=>r[key])].map(([k,v])=>[k,v.length]))
const payload = read(attachment)
const manifest = load('manifest.json')
const phase = index(read(phasePath).entries)
const earlier = index(read(earlierPath).entries)
assert.equal(phase.size,5081)
assert.equal(earlier.size,phase.size)
for (const [id,source] of phase) {
  const prior = earlier.get(id)
  assert.equal(prior.originalRawText,source.raw_text,id)
  assert.equal(prior.originalLinkedGloss,source.existing_gloss_link ?? null,id)
  assert.deepEqual(prior.previousTranslationDraft,source.translation_draft ?? null,id)
  assert.deepEqual(prior.previousPartialTranslationDraft,source.partial_translation_draft ?? null,id)
}
assert.equal(sha(phasePath),manifest.hashes.phase4)
assert.equal(payload.sourceSha256,manifest.hashes.phase4)
assert.equal(sha(zipPath),payload.sourceZipSha256)
assert.equal(payload.sourceCommit,'99c1fd815b9db9541421a4de73622bda82a219a9')
assert.equal(payload.status,'ADDITIONAL_TEXT_REVIEW_COMPLETE_NOT_RELEASE_READY')
function committed(name) {
  return JSON.parse(execFileSync('git',['show',payload.sourceCommit+':docs/onv2-02/'+name],{encoding:'utf8',maxBuffer:32*1024*1024}))
}
const target = index(committed('CHATGPT_LANGUAGE_REVIEW_REQUIRED.json'))
const quizTarget = index(committed('quiz-approval-candidates.json'))
assert.deepEqual([...index(payload.language).keys()].sort(),[...target.keys()].sort())
assert.deepEqual([...index(payload.quiz).keys()].sort(),[...quizTarget.keys()].sort())
assert.deepEqual(tally(payload.language,'decision'),{split:321,ready:112,pattern:98,reference:96,revise:52,hold:12})
assert.deepEqual(tally(payload.quiz,'quizDisposition'),{language_reviewed_pending_final_approval:23,requires_context:1})
assert.deepEqual(payload.quiz.filter(r=>r.quizDisposition==='requires_context').map(r=>r.id),['ON00071-01'])
assert.equal(payload.quizApproved,0)
assert.equal(payload.remainingLanguage,0)
assert.equal(payload.remainingQuiz,0)
for (const r of [...payload.language,...payload.quiz]) {
  const source = phase.get(r.sourceBlockId)
  const expected = target.get(r.id) ?? quizTarget.get(r.id)?.card
  assert.equal(source.raw_text,r.originalRawText,r.id)
  assert.equal(expected.originalRawText ?? expected.original,r.originalRawText,r.id)
  assert.equal(source.existing_gloss_link ?? null,r.originalLinkedGloss,r.id)
  assert.equal(phase.get(r.originalLinkedGloss)?.raw_text ?? null,r.originalLinkedGlossText,r.id)
  assert.deepEqual(earlier.get(r.sourceBlockId),r.priorReview,r.id)
  assert.ok(r.sourceIds.includes(r.sourceBlockId) && r.sourceIds.every(id=>phase.has(id)),r.id)
  assert.equal(r.approvedForQuiz,false)
  assert.equal(r.approval,'pending')
  assert.ok(Array.isArray(r.learningPairs) && r.learningPairs.every(p=>typeof p.english==='string' &&
    typeof p.korean==='string' && p.english.trim() && p.korean.trim()),r.id)
}
const sourceCards = load('learning-staging.json')
const triage = load('review-triage.json')
const contexts = new Set(triage.context.map(r=>r.id))
const blockedQuiz = new Set(payload.quiz.filter(r=>r.quizDisposition==='requires_context').map(r=>r.id))
const affected = new Set(payload.quiz.map(r=>r.id))
const preparedCards = triage.preparedCards.map(card => {
  const lesson = phase.get(card.sourceIds[0]).source_lesson
  return {...card,lessons:lesson?[lesson]:[]}
})
const cards = [...sourceCards.cards.filter(c=>!affected.has(c.id)),...preparedCards]
const refs = payload.language.filter(r=>['pattern','reference','hold'].includes(r.decision))
const allNew = []
function add(row) {
  const previous = quizTarget.get(row.id)?.card
  if (blockedQuiz.has(row.id)) return
  row.learningPairs.forEach((pair,i)=>{
    const id = previous ? (i===0 ? previous.id : previous.id+'-alt-'+(i+1)) : row.id+'-review-'+(i+1)
    const card = {
      ...previous,id,expression:pair.english,meaning:pair.korean,original:row.originalRawText,
      originalGloss:row.originalLinkedGlossText ?? target.get(row.id)?.originalGloss ?? previous?.originalGloss ?? null,
      previousTranslationDraft:row.priorReview.previousTranslationDraft,
      previousPartialTranslationDraft:row.priorReview.previousPartialTranslationDraft,
      proposedEnglish:pair.english,proposedKorean:pair.korean,sourceIds:row.sourceIds,
      lessons:row.priorReview.sourceLesson?[row.priorReview.sourceLesson]:[],primaryGroupId:null,
      groupCandidates:phase.get(row.sourceBlockId).group_ids.filter(id=>id.startsWith('G')),
      reviewDecision:row.decision,reviewNote:row.reviewNote,approval:'pending',approvedForQuiz:false
    }
    if (!card.sourceIds.some(id=>contexts.has(id))) {
      cards.push(card)
      allNew.push({card,row})
    }
  })
}
payload.language.filter(r=>['ready','revise','split'].includes(r.decision)).forEach(add)
payload.quiz.forEach(add)
const canonical = index(cards)
assert.ok(cards.every(c=>Array.isArray(c.lessons) && c.approval==='pending' && !c.approvedForQuiz && c.sourceIds.every(id=>phase.has(id)&&!contexts.has(id))))
const groupIds = index(sourceCards.groups)
assert.ok(cards.every(c=>(c.groupCandidates??[]).every(id=>groupIds.has(id))))
const normalize = s => s?.trim().replace(/\s+/gu,' ').replace(/[‘’]/gu,"'").replace(/^\.\s+/u,'').replace(/\.$/u,'') ?? ''
const unsafe = /[+|=~]|\b(?:sth|sb|verb|noun)\b|(?:영상|문맥|화자|대상).{0,18}(?:필요|미확인|확정하지|불명)/iu
const quiz = allNew.filter(({card,row})=>quizTarget.has(row.id) ? card.id===row.id :
  row.decision==='ready' && row.learningPairs.length===1 &&
  !unsafe.test(card.expression+' '+row.reviewNote) &&
  /^(?:I(?:\b|[’'])|You\b|We(?:\b|[’'])|They\b|She\b|He\b|It(?:\b|[’'])|Why\b|What\b|How\b|Do\b|Can\b)/iu.test(card.expression) &&
  /[.!?]$/u.test(card.expression) && !card.sourceIds.some(id=>phase.get(id).phase4_flags.some(f=>/invalid_gloss_link|context_or_transcription/u.test(f))))
  .map(({card,row})=>({id:card.id,sourceIds:card.sourceIds,reviewNote:row.reviewNote,
    evidence:quizTarget.has(row.id)?'prior_quiz_candidate_text_reviewed':'additional_ready_standalone_text_check',
    approvedForQuiz:false}))
assert.equal(quiz.filter(q=>quizTarget.has(q.id)).length,23)
assert.ok(quiz.every(q=>canonical.has(q.id) && !q.approvedForQuiz))
const old = load('legacy-learning-map.json')
const previousExtras = load('legacy-mapping-review.json').rows
const oldById = index(old,'legacyId')
const prev = new Map([...old,...previousExtras].map(r=>[r.legacyId,r]))
assert.equal(prev.size,4976)
assert.equal([...prev.values()].filter(r=>r.canonicalId).length,1301)
const previousCards = index([...sourceCards.cards,...preparedCards])
const occupied = new Set([...prev.values()].flatMap(r=>r.canonicalId?[r.canonicalId]:[]))
const newBySource = Map.groupBy(allNew.filter(x=>!quizTarget.has(x.row.id)&&x.row.decision!=='split'),x=>x.row.sourceBlockId)
const oldCards = read('src/data/cards.json')
assert.equal(sha('src/data/cards.json'),manifest.hashes.catalog)
const proposals = oldCards.map(c=>{
  const prior = prev.get(c.id)
  if (prior.canonicalId) {
    const priorCard = previousCards.get(prior.canonicalId), nextCard = canonical.get(prior.canonicalId)
    const unchanged = nextCard && priorCard && nextCard.expression === priorCard.expression && nextCard.meaning === priorCard.meaning
    return {...prior,legacyKey:c.id,canonicalId:unchanged?prior.canonicalId:null,
      ...(!unchanged?{heldCandidateId:prior.canonicalId}:{}),
      status:unchanged?'prior_candidate':'prior_candidate_review_hold',migrationApproved:false}
  }
  const refs = new Set([...(oldById.get(c.id)?.sourceCandidates??[]),...(prior.choices??[]).map(x=>x.sourceId)])
  const hits = [...refs].flatMap(id=>newBySource.get(id)??[]).filter(({card,row})=>
    row.learningPairs.length===1 && normalize(c.original)===normalize(card.expression) &&
    normalize(c.meaning)===normalize(card.meaning) && c.sources.some(s=>s.page===row.priorReview.sourcePage &&
      normalize(s.text).includes(normalize(row.originalRawText))))
  return {legacyId:c.id,legacyKey:c.id,canonicalId:null,migrationApproved:false,
    status:'retain_legacy',candidate:hits.length===1?hits[0].card.id:null}
})
const collisions = Map.groupBy(proposals.filter(r=>r.candidate),r=>r.candidate)
let additional = 0
for (const r of proposals) {
  if (r.candidate && !occupied.has(r.candidate) && collisions.get(r.candidate).length===1) {
    r.canonicalId=r.candidate
    r.status='exact_additional_pair_and_source'
    additional++
  }
  delete r.candidate
}
assert.equal(index(proposals,'legacyId').size,4976)
assert.equal(new Set(proposals.map(r=>r.canonicalId??r.heldCandidateId).filter(Boolean)).size,1301+additional)
const report = {attachmentSha256:sha(attachment),sourceSha256:payload.sourceSha256, sourceBlocks:phase.size,
  language:tally(payload.language,'decision'),quizReviewed:payload.quiz.length,cards:cards.length,
  integratedPairs:allNew.length,newQuizCandidates:quiz.length-23,quizCandidates:quiz.length,approvedForQuiz:0,
  contextBlocks:contexts.size,additionalHold:refs.filter(r=>r.decision==='hold').length,
  legacy:tally(proposals,'status'),additionalMappings:additional}
save('integrated-learning.json',{cards,groups:sourceCards.groups,quiz,
  references:refs,quizHolds:payload.quiz.filter(r=>blockedQuiz.has(r.id))})
save('integrated-legacy-map.json',proposals)
save('additional-integration-report.json',report)
console.log(report)
