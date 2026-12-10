import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
const root=new URL('./',import.meta.url)
const load=name=>JSON.parse(fs.readFileSync(new URL(name,root),'utf8'))
const save=(name,value)=>fs.writeFileSync(new URL(name,root),JSON.stringify(value,null,2)+'\n')
const [phasePath,originalPath]=process.argv.slice(2)
const manifest=load('manifest.json')
for(const [file,expected] of [[phasePath,manifest.hashes.phase4],[originalPath,manifest.hashes.originalMarkdown],['src/data/cards.json',manifest.hashes.catalog]])assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),expected)
const phase=JSON.parse(fs.readFileSync(phasePath)),cards=JSON.parse(fs.readFileSync('src/data/cards.json'))
const norm=s=>s.trim().replace(/\s+/gu,' ')
const pages=new Map()
let page=0
for(const [i,line] of fs.readFileSync(originalPath,'utf8').split(/\r?\n/).entries()){
 const heading=line.match(/^## PDF (\d+)쪽/)
 if(heading){page=Number(heading[1]);pages.set(page,[])}
 else if(page&&line.trim())pages.get(page).push({line:i+1,text:norm(line)})
}
const oldEntries=new Map(load('entries.json').map(e=>[e.id,e]))
const byId=new Map(phase.entries.map(e=>[e.id,e]))
const flags={mixed_block_sentence_review_pending:'영한 혼합 블록의 발화 경계와 뜻 대응 확인 필요',draft_semantic_review_pending:'추가 번역 초안의 의미·어조 검증 필요',gloss_pair_pending:'별도 한국어 줄과의 대응 미확정',original_gloss_issue:'기존 한국어 뜻의 정확성 재검토 필요',partial_translation_review_pending:'부분 번역의 미번역 범위 확인 필요',context_or_transcription:'맥락 또는 전사 확인 필요',invalid_gloss_link:'한국어 뜻 연결 오류 검토 필요'}
function locate(e){
 const target=norm(e.raw_text)
 if(!target)return []
 const lines=pages.get(e.source_page)||[],matches=[]
 for(let i=0;i<lines.length;i++){
  let span=''
  for(let j=i;j<lines.length;j++){
   span+=(j===i?'':' ')+lines[j].text
   if(span===target){matches.push([lines[i].line,lines[j].line]);break}
   if(!target.startsWith(span+' '))break
  }
 }
 return matches
}
const entries=phase.entries.map(e=>{
 const spans=locate(e),reasons=e.phase4_flags.map(f=>flags[f]||f)
 if(spans.length!==1)reasons.push(spans.length?'원본 위치 복수':'원본 페이지 내 동일한 전체 블록 위치 미확정')
 if(e.status==='non_dialogue')reasons.push('강의 표지·비대화 블록')
 if(e.existing_gloss_link)reasons.push('연결된 한국어 원문의 문장별 적용 범위 확인 필요')
 if(!reasons.length)reasons.push('원문과 뜻의 대응 및 발화 용례 승인 근거 없음')
 return {...oldEntries.get(e.id),markdownLines:spans,reviewReasons:reasons}
})
const oldGroups=load('groups.json')
const groups=oldGroups.map(g=>{
 const members=g.members.map(m=>byId.get(m.id))
 const duplicate=g.type==='동일 영어 구간 반복'
 const normEn=s=>norm(s).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 const matches=g.members.filter((m,i)=>m.matched_expression&&normEn(members[i].raw_text).includes(normEn(m.matched_expression))).length
 return {...g,memberEvidence:members.map(e=>({id:e.id,rawText:e.raw_text,glossLink:e.existing_gloss_link})),locationPages:[...new Set(members.map(e=>e.source_page))],matchedSegments:matches,decision:duplicate?'반복 구간 후보 유지':'관련 용법 후보 유지',reason:g.review||(duplicate?('멤버 '+members.length+'개 중 영어 구간 재확인 '+matches+'개. 반복 구간 밖의 발화와 뜻은 병합 보류.'):(g.label+' 주제로 연결된 '+members.length+'개 블록. 구성원의 개별 발화와 어조가 서로 대체 가능하다는 증거 미확정.'))}
})
const anchors=new Map(entries.map(e=>[e.id,e.markdownLines]))
const byPage=Map.groupBy(entries,e=>e.page)
const byCard=new Map(cards.map(c=>[c.id,c]))
const verified={
 'p001-043-v1':['it’s covered in snow.','눈에 덮인 상태를 설명하는 개별 예문'],
 'p001-069-v1':['You should be ashamed of yourself.','독립된 두 번째 질책 발화. V1 한국어 뜻에 오타가 있어 학습 승인 보류'],
 'p002-032-v1':['keep pointing out.','계속 지적하다에 대응하는 두 번째 구간'],
 'p002-058-v1':['I can’t imagine.','두 번째 대안 발화로 식별. 문맥상 대체 가능성은 별도 검수'],
 'p003-007-v1':['they are going out.','교제 문맥의 예문. V1 한국어 뜻은 외출 의미로 오해할 수 있어 보류'],
 'p003-041-v1':['I’m super busy.','바쁘다는 독립 발화. 기존 한국어 뜻의 슈퍼 바우처는 오역']
}
const byOriginal=Map.groupBy(cards,c=>norm(c.original))
function literalPair(card,entry){
 const english=norm(card.original),gloss=norm(card.meaning)
 if(!english||!/[가-힣]/u.test(gloss)||norm(card.expression)!==english)return false
 if(/[가-힣/=]/u.test(english)||!/[a-z]/i.test(english))return false
 if(/[.!?]\s+\S/u.test(english))return false
 const clean=s=>norm(s).replace(/^[*●•\s]+/u,'').replace(/^\d+\)\s*/u,'').replace(/[.:!?\s]+$/u,'')
 const raw=norm(entry.rawText),i=raw.indexOf(english)
 return i>=0&&raw.indexOf(english,i+1)<0&&clean(raw.slice(0,i))===clean(gloss)&&!raw.slice(i+english.length).trim()
}
const decisions=load('ambiguous.json').map(a=>{
 const c=byCard.get(a.legacyId),s=c.sources[0]
 const sourcePages=[...new Set([s.page,s.endPage??s.page])]
 const candidates=sourcePages.flatMap(p=>byPage.get(p)||[]).filter(e=>norm(e.rawText)&&norm(s.text).includes(norm(e.rawText))&&anchors.get(e.id).length)
 const check=verified[c.id]
 const evidence=check?candidates.filter(e=>e.rawText.includes(check[0])&&anchors.get(e.id).length===1):[]
 const manual=evidence.length===1&&norm(c.original)===norm(check[0])
 const paired=candidates.filter(e=>anchors.get(e.id).length===1&&literalPair(c,e))
 const literal=paired.length===1&&byOriginal.get(norm(c.original)).length===1
 const confirmed=manual||literal
 return {...a,original:c.original,originalGloss:c.meaning,source:s,markdownCandidates:candidates.map(e=>({id:e.id,lines:anchors.get(e.id)})),canonicalId:confirmed?'ONV2-'+c.id:null,reason:manual?check[1]:literal?"원본의 영어 전체 구간과 한국어 뜻이 단일 블록에서 직접 대응하고 V1 영어 원문도 고유함":a.sharedWith.length?'출처 공유. 각 카드의 문장 경계 및 뜻의 동일성 미확정':a.status==='unmatched'?'기존 출처 전체와 Phase 4 블록 경계 불일치. 부분 후보만으로 동일 문장 확정 불가':'출처 일부만 대응하거나 같은 원문 위치가 복수',approvedForQuiz:false}
})
assert.equal(decisions.length,974)
assert.equal(entries.length,5081)
assert.equal(groups.length,297)
assert.ok([...entries,...groups,...decisions].every(r=>r.approvedForQuiz===false))
save('block-review.json',entries)
save('group-review.json',groups)
save('mapping-decisions.json',decisions)
console.log({canonical:decisions.filter(x=>x.canonicalId).length,anchored:entries.filter(e=>e.markdownLines.length===1).length})


