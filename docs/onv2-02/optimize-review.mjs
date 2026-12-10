import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'

const [finalPath, markdownPath, designPath] = process.argv.slice(2)
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'))
const dir = new URL('./', import.meta.url)
const load = name => read(new URL(name, dir))
const save = (name, value) => fs.writeFileSync(new URL(name, dir), JSON.stringify(value, null, 2) + '\n')
const manifest = load('manifest.json')
const markdown = fs.readFileSync(markdownPath)
assert.equal(sha(markdown), manifest.hashes.originalMarkdown)
const design = fs.readFileSync(designPath)
assert.match(design.toString('utf8'), /미확인 mapping은 orphan archive/)
assert.match(design.toString('utf8'), /미승인 자료는 별도의 원본\/검수 보기만 허용/)
const lines = markdown.toString('utf8').split(/\r?\n/u)
const clean = s => (s ?? '').trim().replace(/\s+/gu, ' ')
const withoutNumber = s => clean(s).replace(/^[*●=\s]+/u, '').replace(/^\d+\)\s*/u, '')
const normalize = s => withoutNumber(s).replace(/[‘’]/gu, "'").replace(/[“”]/gu, '"')
  .replace(/^\.\s+/u, '').replace(/\.$/u, '')
const en = /[a-z]/iu, ko = /[가-힣]/u
const reviewed = read(finalPath)
assert.equal(reviewed.sourceSha256, manifest.hashes.phase4)
const rows = new Map(reviewed.entries.map(r => [r.id,r]))
const anchors = new Map(load('block-review.json').map(r => [r.id,r]))
assert.equal(rows.size, 5081)
for (const [id, row] of rows) {
  const anchor = anchors.get(id)
  assert.equal(row.originalRawText, anchor.rawText, id)
  assert.equal(row.sourceSha256, sha(row.originalRawText))
  assert.equal(row.sourcePage, anchor.page)
  for (const [start,end] of anchor.markdownLines) {
    assert.equal(clean(lines.slice(start-1,end).join(' ')), clean(row.originalRawText))
  }
}
const { explicitHolds, additional } = load('additional-review.json')
const explicit = new Set(explicitHolds.map(r => r.id))
const reviewGroups = { structural:[], sourceComparison:[], language:[], context:[] }
const prepared = []
const videoDependency = /(?:영상|음성|원본 장면|앞뒤 문맥).{0,22}(?:필요|확인해야|대조 필요|확인 후|없이는)|(?:지시 대상|화자|청자).{0,20}(?:불명|확인 필요)/u
function pairedSegments(row) {
  if (row.decision !== 'split' || !/기존 (?:번역|초안)(?:이|은)? 적절/u.test(row.reviewNote) ||
      row.proposedEnglish || row.proposedKorean || row.originalLinkedGloss) return []
  const english = withoutNumber(row.originalRawText).split(/\s+\/\s+/u)
  const korean = clean(row.previousTranslationDraft).split(/\s+\/\s+/u)
  return english.length > 1 && english.length === korean.length &&
    english.every(s => en.test(s) && !ko.test(s)) && korean.every(s => ko.test(s))
    ? english.map((expression,i) => ({expression, meaning:korean[i]})) : []
}

for (const input of [...explicitHolds, ...additional]) {
  const row = rows.get(input.id)
  const {id} = row
  const reasons = input.reasons ?? ['explicit_hold']
  const linked = rows.get(row.originalLinkedGloss)
  const original = withoutNumber(row.originalRawText)
  const segment = original.match(/^([^가-힣]+?[.!?]["”’]?)\s+([가-힣][^a-z]*)$/iu)
  const prefix = original.match(/^([가-힣][^a-z]*?)\s+([a-z][^가-힣]*)$/iu)
  const english = segment?.[1] ?? prefix?.[2] ?? (en.test(original) && !ko.test(original) ? original : null)
  const gloss = linked?.originalRawText ?? input.originalGloss ?? segment?.[2] ?? prefix?.[1] ?? null
  const base = {
    id, englishOriginal:english, originalRawText:row.originalRawText, originalGloss:gloss,
    originalGlossLink:row.originalLinkedGloss,
    previousDraft:row.previousTranslationDraft, previousPartialDraft:row.previousPartialTranslationDraft,
    proposedEnglish:row.proposedEnglish, proposedKorean:row.proposedKorean,
    context:{page:row.sourcePage, lesson:row.sourceLesson, lines:anchors.get(id).markdownLines,
      related:[...new Set([...row.sourceRefs, row.originalLinkedGloss, row.proposedGlossLink])].filter(ref => ref && ref !== id)
        .map(ref=>({id:ref,text:rows.get(ref).originalRawText}))},
    reasons, previousReview:row.reviewNote, approvedForQuiz:false
  }
  const segments = pairedSegments(row)
  if (explicit.has(id) || reasons.includes('held_source_reference') || videoDependency.test(row.reviewNote)) {
    reviewGroups.context.push({...base, action:'retain_hold', question:'어떤 원본 발화, 화자, 지시 대상 또는 인접 문맥으로 이 판정을 확인할 수 있는가?'})
  } else if (!reasons.includes('source_flag') && row.decision === 'vocabulary') {
    reviewGroups.structural.push({...base, action:'retain_as_vocabulary_reference'})
  } else if (!reasons.includes('source_flag') && ['duplicate','duplicate_candidate'].includes(row.decision) &&
      !row.proposedEnglish && !row.proposedKorean) {
    reviewGroups.structural.push({...base, action:'retain_distinct_occurrences_without_merge'})
  } else if (!reasons.includes('source_flag') && /단독 회화 발화가 아니라 서술 조각/u.test(row.reviewNote)) {
    reviewGroups.sourceComparison.push({...base, action:'retain_as_context_reference'})
  } else if (!reasons.includes('source_flag') && (segments.length || (segment && row.decision === 'match' &&
      !row.proposedEnglish && !row.proposedKorean && !linked && !/[=\/]/u.test(original)))) {
    const pairs = segments.length ? segments : [{expression:english, meaning:gloss}]
    reviewGroups.sourceComparison.push({...base, action:'extract_explicit_bilingual_boundaries'})
    pairs.forEach((pair,i) => prepared.push({id:id+'-segment-'+(i+1),sourceIds:[id],original:row.originalRawText,
      originalGloss:gloss,...pair,primaryGroupId:null,approval:'pending',approvedForQuiz:false}))
  } else {
    const question = reasons.includes('split_boundary')
      ? '서로 다른 발화·대안·어휘 주석의 경계와 각 영어 구간에 대응하는 한국어 뜻은 무엇인가?'
      : reasons.includes('duplicate_context')
        ? '기존 검수에서 지적한 의미나 높임말 차이가 같은 카드로 합치는 것을 막는가?'
        : '현재 뜻이나 제안이 원문의 의미·화자·시제·어조에 맞는가? 필요한 최소 수정은 무엇인가?'
    reviewGroups.language.push({...base, question})
  }
}
const classified = Object.values(reviewGroups).flat()
assert.equal(classified.length, 1030)
assert.equal(new Set(classified.map(r => r.id)).size, 1030)
assert.ok([...explicit].every(id=>reviewGroups.context.some(r=>r.id===id)))
assert.ok(prepared.every(c=>!explicit.has(c.sourceIds[0]) && !c.approvedForQuiz))
assert.ok(reviewGroups.structural.some(r=>r.id==='ON00006'))
assert.equal(prepared.filter(c=>c.sourceIds[0]==='ON00569').length, 3)

const stage = load('learning-staging.json')
const allCards = [...stage.cards,...prepared]
assert.equal(new Set(allCards.map(c=>c.id)).size, allCards.length)
const cardsBySource = Map.groupBy(allCards, c=>c.sourceIds[0])
const quiz = stage.quizCandidates.map(candidate => {
  const card = stage.cards.find(c => c.id === candidate.id)
  assert.ok(card && !candidate.approvedForQuiz && !card.approvedForQuiz && card.sourceIds.every(id=>!explicit.has(id)))
  return {...candidate, card}
})
assert.equal(quiz.length,24)

const legacy = read('src/data/cards.json')
assert.equal(sha(fs.readFileSync('src/data/cards.json')), manifest.hashes.catalog)
const initial = new Map(load('legacy-learning-map.json').map(r=>[r.legacyId,r]))
const occupied = new Set([...initial.values()].map(r=>r.canonicalId).filter(Boolean))
const originsByPage = Map.groupBy([...rows.values()], r=>r.sourcePage)
const proposals = []
function hasOriginalSpan(source, phrase) {
  const piece = normalize(phrase)
  if (!piece) return false
  const haystack = normalize(source.originalRawText)
  const start = haystack.indexOf(piece)
  if (start < 0 || haystack.indexOf(piece,start+piece.length) >= 0) return false
  return !/[\p{L}\p{N}]/u.test(haystack[start-1] ?? '') &&
    !/[\p{L}\p{N}]/u.test(haystack[start+piece.length] ?? '')
}
for (const old of legacy) {
  const prior = initial.get(old.id)
  if (prior.canonicalId) continue
  const evidence = new Map()
  for (const ref of old.sources) {
    const sourceText = ' ' + clean(ref.text) + ' '
    for (const r of originsByPage.get(ref.page) ?? []) {
      const anchor = anchors.get(r.id)
      if (anchor.markdownLines.length !== 1 || explicit.has(r.id)) continue
      const block = clean(r.originalRawText)
      if (!block || !sourceText.includes(' '+block+' ')) continue
      if (!hasOriginalSpan(r,old.original)) continue
      for (const c of cardsBySource.get(r.id) ?? []) {
        const sameGloss = normalize(old.meaning) === normalize(c.meaning)
        const originalGloss = normalize(old.meaning) === normalize(c.originalGloss)
        const sameEnglish = normalize(old.original) === normalize(c.expression)
        const sourceEnglish = normalize(old.original) === normalize(c.originalEnglish)
        if (!sameEnglish && !sourceEnglish) continue
        evidence.set(c.id,{cardId:c.id,sourceId:r.id,lines:anchor.markdownLines[0],
          legacyPage:ref.page,legacyLine:ref.line,sameEnglish,sameGloss,sourceEnglish,originalGloss,
          split:r.decision==='split',revised:Boolean(c.proposedEnglish||c.proposedKorean)})
      }
    }
  }
  const options = [...evidence.values()]
  const strong = options.filter(e=>!e.split && (e.sameEnglish && (e.sameGloss || e.originalGloss) ||
      e.revised && e.sourceEnglish && e.originalGloss))
  proposals.push({legacyId:old.id,choices:options,candidate:options.length===1 && strong.length===1 ? strong[0].cardId:null})
}
const byTarget = Map.groupBy(proposals.filter(p=>p.candidate),p=>p.candidate)
const mapping = proposals.map(({candidate,...r})=>{
  const collision = candidate && (occupied.has(candidate)||byTarget.get(candidate).length>1)
  const canonicalId = candidate && !collision ? candidate:null
  return {...r,canonicalId,migrationApproved:false,
    status:canonicalId?'source_and_bilingual_exact':collision?'many_to_one_hold':
      r.choices.some(e=>e.split)?'split_hold':r.choices.length?'meaning_or_identity_hold':'retain_legacy_without_candidate'}
})
const mapped = mapping.filter(r=>r.canonicalId)
assert.equal(mapping.length,4570)
assert.equal(new Set([...occupied,...mapped.map(r=>r.canonicalId)]).size, occupied.size+mapped.length)
assert.ok(mapped.every(r=>r.choices.length===1))
const counts = Object.fromEntries(Object.entries(reviewGroups).map(([k,v])=>[k,v.length]))
const mapCounts = Object.fromEntries([...Map.groupBy(mapping,r=>r.status)].map(([k,v])=>[k,v.length]))
save('CHATGPT_LANGUAGE_REVIEW_REQUIRED.json',reviewGroups.language)
save('review-triage.json',{counts,structural:reviewGroups.structural,sourceComparison:reviewGroups.sourceComparison,
  context:reviewGroups.context,preparedCards:prepared})
save('quiz-approval-candidates.json',quiz)
save('legacy-mapping-review.json',{counts:mapCounts,rows:mapping})
const summary = {originalMarkdownSha256:sha(markdown),designSha256:sha(design),counts,preparedCards:prepared.length,
  quizCandidates:quiz.length,approvedQuiz:0,mapCounts,priorMappings:occupied.size,additionalMappings:mapped.length}
save('review-optimization-report.json',summary)
console.log(summary)
