import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir=new URL('./',import.meta.url)
const read=name=>JSON.parse(fs.readFileSync(new URL(name,dir)))
const entries=read('block-review.json'),groups=read('group-review.json'),mapping=read('mapping-decisions.json')
const notes=[
['문맥 한정','마감 시각 뒤에 붙이면 늦어도 그때까지라는 상한을 정확히 표시한다.'],
['분리 필요','early, mid, late는 서로 다른 연령 범위다. 하나의 답으로 묶으면 초반과 후반을 구분할 수 없다.'],
['뜻 확인 필요','mid 20’s는 이십 대 중반을 뜻한다. 이 원문 줄에는 한국어 대응 표현이 없다.'],
['일치','excitable은 쉽게 흥분하는 성향을 표현한다. 일시적으로 들뜬 상태와 구분한다.'],
['일치','the new me는 달라진 자기 모습을 소개하는 표현이다. Well은 말머리다.'],
['일치','the old me는 현재와 대비되는 과거의 자기 모습을 가리킨다.'],
['문맥 한정','평소와 다른 상태를 걱정하는 말에 맞는다. 너의 정체가 다르다는 뜻으로 쓰지 않는다.'],
['부분 일치','It’s not funny는 웃을 일이 아니라는 항의다. 난 심각해는 그 상황의 함의만 옮긴다.'],
['부분 일치','deliberately와 mine was empty의 핵심은 대응한다. God은 감탄사이고 두 번 등장하므로 갓이라는 음역과 발화 경계를 검토한다.'],
['분리 필요','be covered in은 상태를 나타내는 틀이고 눈에 덮였다는 구체적 예문이 뒤따른다.'],
['문맥 한정','성인의 유치한 행동을 나무랄 때 such a child가 맞는다. 실제 아이를 가리키는 용례도 있다.'],
['문맥 한정','klutz는 동작이 서툴러 물건을 떨어뜨리는 사람이다. 칠칠맞다는 표현의 극성과 행동 맥락을 명확히 해야 한다.'],
['일치','make it up to someone은 잘못이나 실망을 보상하겠다는 약속이다.'],
['문맥 확인 필요','said and done은 이미 말하고 행했다는 뜻이 가능하지만 일이 완전히 끝났다는 독립 표현으로 일반화하기 어렵다.'],
['분리 필요','pants는 영국·미국 용법이 달라 지역과 의복 종류를 함께 지정해야 한다.'],
['문맥 한정','좌절이나 불쾌한 일을 털어내라는 격려에 맞는다. 기억 자체를 지우라는 뜻은 아니다.'],
['부분 일치','Could do better는 현재 개선 여지가 있다는 평가도 가능하다. 과거의 아쉬움을 고정하면 could have done better와 혼동한다.'],
['어휘','naughty는 아이가 말을 안 듣거나 짓궂게 행동할 때 맞는 형용사다. 독립 발화는 아니다.'],
['일치','get off on the wrong foot는 관계나 일이 좋지 않게 시작됐다는 관용 표현이다.'],
['일치','get off to a good start는 순조롭게 시작했다는 뜻을 보존한다.'],
['부분 일치','put my foot down은 단호히 거절하거나 제한을 정한 행동이다. 단호한 입장이라는 뜻만으로는 행동이 빠진다.'],
['문맥 한정','two left feet는 특히 춤의 발동작이 서투름을 가리킨다. 모든 운동 능력으로 확대하기 어렵다.'],
['분리 필요','두 표현은 모두 상대를 질책한다. Shame on you는 짧은 감탄형이고 뒤 문장은 부끄러워해야 한다는 직접 판단이다.'],
['일치','terribly는 사과의 강도를 높여 정말 죄송하다는 정중한 사과에 맞는다.'],
['문맥 한정','상대의 행동을 제지하는 반문이면 자연스럽다. 양이 충분한지를 묻는 문자적 질문과 구분한다.'],
['분리 필요','긍정적 외모 변화, 부정적 변화, 여러 면에서라는 부사구가 섞였다. 좋은 쪽으로라는 뜻은 첫 발화에만 대응한다.'],
['문맥 한정','외모를 가리키는 답변 조각으로 자연스럽다. just의 범위와 생략된 술어는 앞 질문에 의존한다.']
]
const blockVerdicts=notes.map(([verdict,reason],i)=>({id:entries[12+i].id,verdict,reason}))
const groupVerdicts=[
['G05','부분 대체','out of nowhere는 사건의 돌연한 출현을 수식한다. catch someone off guard는 준비하지 못한 사람을 목적어로 요구한다. 후자의 사람만 바꾸는 두 예문은 같은 틀이다.'],
['G06','부분 대체','clicked와 hit it off는 첫 만남에서 잘 맞았다는 문맥에 호환된다. getting along은 지속되는 관계, in sync는 음악적 협응까지 포함한다. made a good chemistry는 어색한 결합이다.'],
['G07','목표 구간 대체 가능','다섯 블록의 We go way back은 모두 오래된 친분을 가리킨다. 체육 교사였다는 후속 설명까지 다른 답에 요구하지 않는다.'],
['G08','목표 구간 대체 가능','두 인물 예문에서 look up to는 존경의 의미다. 어휘 줄의 반대 표현은 look down on이 자연스럽고, 물리적으로 올려다보는 뜻은 별개다.'],
['G09','부분 대체','생존을 위해 의지한다는 depend on과 신뢰를 약속하는 bank on me는 문맥이 다르다. cute factor에 기대를 건다는 예문은 사람이 아닌 성공 요인을 목적어로 둔다.'],
['G11','일괄 대체 불가','shake it off는 영향을 털어내기, let it go는 집착 내려놓기, move on은 다음 단계로 넘어가기다. let me go는 목적어가 사람이라 별도다.'],
['G12','일괄 대체 불가','start over는 다시 시작하는 동작이고 a fresh start는 새로운 기회라는 명사구다. I wanted 뒤에 바꾸어 넣으려면 문장 구조도 달라진다.']
].map(([id,verdict,reason])=>({id,verdict,reason}))
const updates=[
['p004-007-v1','ON00120','stop sniffling은 코를 그만 훌쩍이라는 명령이다. 기존 뜻 멈춤에는 행동 대상이 빠졌다.'],
['p004-029-v1','ON00131','두 번째 영어 예문의 경계가 명확하다. 실수를 반성하는 문맥에서 스스로를 반영한다는 한국어는 오역이며 영어 결합도 검토 대상이다.'],
['p004-033-v1','ON00133','등호 뒤 under my name은 예약이 내 이름으로 되어 있다는 뜻이다. 이름 아래라는 공간 번역을 보류한다.'],
['p005-039-v1','ON00174','got a year off는 일 년간 쉴 수 있게 됐다는 의미다. 일 년을 얻었다는 기존 뜻은 휴학·휴직 문맥이 빠졌다.'],
['p005-039-v2','ON00174','had a year off는 일 년 동안 쉬었다는 상태다. 나는 일 년을 갔다는 한국어는 이동을 잘못 도입했다.']
]
for(const [id,sourceId,reason] of updates){
 const m=mapping.find(x=>x.legacyId===id),e=entries.find(x=>x.id===sourceId)
 assert.equal(m.canonicalId,null)
 assert.equal(e.markdownLines.length,1)
 assert.ok(e.rawText.includes(m.original))
 assert.ok(m.markdownCandidates.some(x=>x.id===sourceId))
 m.canonicalId='ONV2-'+id
 m.confirmedSourceId=sourceId
 m.reason=reason
 blockVerdicts.push({id:sourceId,span:m.original,verdict:'기존 카드 뜻 보류',reason})
}
for(const verdict of groupVerdicts)assert.ok(groups.some(g=>g.id===verdict.id))
assert.ok(mapping.every(x=>x.approvedForQuiz===false))
assert.equal(new Set(mapping.filter(x=>x.canonicalId).map(x=>x.canonicalId)).size,24)
fs.writeFileSync(new URL('current-mapping-decisions.json',dir),JSON.stringify(mapping.filter(x=>updates.some(([id])=>id===x.legacyId)),null,2)+'\n')
fs.writeFileSync(new URL('individual-verdicts.json',dir),JSON.stringify({approvedForQuiz:false,blockVerdicts,groupVerdicts},null,2)+'\n')
