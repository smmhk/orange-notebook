import assert from 'node:assert/strict'
import fs from 'node:fs'
const dir=new URL('./',import.meta.url)
const read=file=>JSON.parse(fs.readFileSync(new URL(file,dir),'utf8'))
const rows=read('mapping-decisions.json')
const index=new Map(rows.map(r=>[r.legacyId,r]))
for(const file of ['current-mapping-decisions.json','additional-source-mappings.json','source-mappings-03.json']){
 for(const update of read(file)){
  const original=index.get(update.legacyId)
  assert.ok(original&&!original.canonicalId&&update.canonicalId)
  assert.equal(update.original,original.original)
  assert.equal(update.originalGloss,original.originalGloss)
  index.set(update.legacyId,{...original,...update})
 }
}
const out=[...index.values()].map(r=>({
 legacyId:r.legacyId,canonicalId:r.canonicalId,sourceId:r.confirmedSourceId??r.sourceId??null,
 candidateIds:r.markdownCandidates.map(c=>c.id),reason:r.reason,approvedForQuiz:false
}))
assert.equal(out.length,974)
assert.equal(out.filter(x=>!x.canonicalId).length,912)
assert.equal(new Set(out.filter(x=>x.canonicalId).map(x=>x.canonicalId)).size,62)
fs.writeFileSync(new URL('mapping-status.json',dir),JSON.stringify(out,null,2)+'\n')
