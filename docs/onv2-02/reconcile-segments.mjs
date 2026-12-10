import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir=new URL('./',import.meta.url)
const read=f=>JSON.parse(fs.readFileSync(new URL(f,dir)))
const save=(f,v)=>fs.writeFileSync(new URL(f,dir),JSON.stringify(v,null,2)+'\n')
const prior=new Map(read('current-mapping-decisions.json').map(x=>[x.legacyId,x]))
const rows=read('mapping-decisions.json').map(r=>prior.get(r.legacyId)??r)
const entries=new Map(read('block-review.json').map(e=>[e.id,e]))
const canonical=new Set(rows.map(r=>r.canonicalId).filter(Boolean))
const pending=rows.filter(r=>!r.canonicalId)
assert.equal(pending.length,950)
const norm=s=>s.trim().replace(/\s+/gu,' ')
const normEnd=s=>norm(s).replace(/[.!?]+$/u,'')
const cards=JSON.parse(fs.readFileSync('src/data/cards.json'))
const owners=Map.groupBy(cards,c=>normEnd(c.original).toLowerCase())
const reviewed=new Set([
 'I’m killing myself studying English','What do you want me to say to you','step out of your comfort zone','It’s up to me','they clicked','they hit it off','how is it going','I’m going crazy','The city gets to us all','Why don’t I ask you some questions','Everything is fine','Everything is going well','You’ve done some homework','You should know where to stop','Let’s go for a spin','I studied Statistics','I’m letting you go','It takes time and effort to learn English','no one would do that','It’s hard to live up to my father’s expectations','It will only get worse','Do you have hard feelings for me','she is my coworker','I don’t belong here','I can’t fit in here','What does that mean','It took him 15 years to buy a house','I teach English for a living','He is driving me crazy','Are we on the same page','I zoned out','Are you nuts','Are you out of your mind'
])
const changes=[]
for(const r of pending){
 const text=normEnd(r.original)
 if(!/^[A-Za-z]/.test(text)||!/[a-z]{2}/i.test(text)||/[가-힣/=]|[.!?]\s|\b[A-Z]\s+of\s+[A-Z]\b/.test(text))continue
 if(!reviewed.has(text))continue
 if(owners.get(text.toLowerCase()).length!==1)continue
 const found=r.markdownCandidates.filter(m=>{
  if(m.lines.length!==1)return false
  const parts=entries.get(m.id).rawText.split(/\s*(?:\/{2,}|=|à|→)\s*/u)
  return parts.length>1&&parts.slice(1).filter(p=>normEnd(p)===text).length===1
 })
 if(found.length!==1)continue
 const id='ONV2-'+r.legacyId
 assert.ok(!canonical.has(id))
 canonical.add(id)
 changes.push({legacyId:r.legacyId,canonicalId:id,sourceId:found[0].id,markdownLines:found[0].lines[0],original:r.original,originalGloss:r.originalGloss,reason:'원본 한 위치에서 구분자 뒤 독립 구간 전체와 대응하며 동일 V1 원문이 한 건이다. 문장부호 끝과 공백만 정규화했다.',approvedForQuiz:false})
}
save('additional-source-mappings.json',changes)
console.log(changes.length)

