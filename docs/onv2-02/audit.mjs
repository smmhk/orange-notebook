import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
const [phasePath,sourcePath]=process.argv.slice(2)
const dir=new URL('./',import.meta.url)
const cardsPath='src/data/cards.json'
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'))
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex')
const phase=read(phasePath), cards=read(cardsPath)
const save=(name,data)=>fs.writeFileSync(new URL(name,dir),JSON.stringify(data,null,2)+'\n')
const normalize=s=>s.trim().replace(/\s+/gu,' ')
const byPage=Map.groupBy(phase.entries,e=>e.source_page)
const notes={
 ON00003:'다음 블록 ON00004에 대응하는 한국어 원문. 단독 발화에서 제외.',
 ON00004:'living alone을 포함한 전체 문장과 V1의 축약 expression은 범위가 다르다. ON00003의 뜻은 전체 문장에 연결.',
 ON00005:'And what else?는 추가 내용을 묻는 표현. 또 뭐 있더라는 혼잣말로도 읽혀 상황 검토 필요.',
 ON00006:'동사와 명사를 함께 적은 어휘 주석. 회화 문장과 분리.',
 ON00007:'a good one은 사진을 가리키는 문맥이 필요하다. 한국어의 사진이라는 정보를 상황에 보존.',
 ON00008:'never recover의 지속성을 담은 뜻. something like that의 지시 대상은 상황에 의존.',
 ON00009:'On with the show와 Go on with the show를 개별 후보로 분리하고 명령의 강도와 용례 검토.',
 ON00012:'talk to me는 특정 정보를 말해 주기와 대화 자체를 거부하기로 읽힐 수 있어 문맥 확인.'
}
const groupNotes={
 G01:'space out과 zone out은 주의가 흐트러지는 문맥에서 가까우나 somewhere else는 물리적 장소도 뜻한다. ON04729의 zooned는 철자 검토. 일괄 동의어 처리 보류.',
 G02:'공통 목표는 You are not yourself. 복합 발화의 Are you okay?와 What got into you?는 각각 안부·놀람을 나타내므로 별도 정답 처리.',
 G03:'How should I put this?는 표현 선택을 망설이는 질문이다. 설명하기 어렵다는 진술과 관련 용법으로만 연결.',
 G04:'Let me put it this way는 재설명을 예고하고 In other words는 바꾸어 말한 내용을 도입한다. 같은 정답으로 합치지 않는다.'
}
const rows=cards.map(c=>{
 const s=c.sources[0], entries=byPage.get(s.page)||[]
 const lines=s.text.split(/\r?\n/).map(normalize).filter(Boolean)
 const hits=lines.map(line=>entries.filter(e=>normalize(e.raw_text)===line).map(e=>e.id))
 const ids=[...new Set(hits.flat())]
 const status=hits.length&&hits.every(h=>h.length===1)?'unique_source_lines':ids.length?'partial_or_multiple':'unmatched'
 return {legacyId:c.id,page:s.page,line:s.line,original:c.original,originalGloss:c.meaning,sourceCandidates:ids,lineMatches:hits,status,canonicalId:null}
})
const links=Map.groupBy(rows.flatMap(r=>r.sourceCandidates.map(id=>({id,legacy:r.legacyId}))),r=>r.id)
const ambiguous=rows.filter(r=>r.status!=='unique_source_lines'||r.sourceCandidates.some(id=>links.get(id).length>1))
save('legacy-map.json',rows)
save('ambiguous.json',ambiguous.map(r=>({legacyId:r.legacyId,status:r.status,sourceCandidates:r.sourceCandidates,sharedWith:[...new Set(r.sourceCandidates.flatMap(id=>links.get(id).map(x=>x.legacy)))].filter(id=>id!==r.legacyId)})))
save('entries.json',phase.entries.map(e=>({id:e.id,page:e.source_page,rawText:e.raw_text,existingGlossLink:e.existing_gloss_link,flags:e.phase4_flags,sourceStatus:e.phase4_status,legacyCandidates:(links.get(e.id)||[]).map(x=>x.legacy),review:notes[e.id]||null,approvedForQuiz:false})))
save('groups.json',phase.groups.map(g=>({id:g.id,label:g.label,type:g.type,members:g.members,sourceReview:g.phase4_review,review:groupNotes[g.id]||null,approvedForQuiz:false})))
const counts=Object.fromEntries([...Map.groupBy(rows,r=>r.status)].map(([k,v])=>[k,v.length]))
const manifest={hashes:{phase4:hash(phasePath),originalMarkdown:hash(sourcePath),catalog:hash(cardsPath)},cards:rows.length,entries:phase.entries.length,groups:phase.groups.length,counts,ambiguous:ambiguous.length,reviewedEntries:Object.keys(notes).length,reviewedGroups:Object.keys(groupNotes).length,approvedCards:0,approvedGroups:0,releaseBlocked:true}
save('manifest.json',manifest)
console.log(manifest)
