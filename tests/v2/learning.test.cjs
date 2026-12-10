const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const core = require(process.env.ORANGE_V2_CORE)
const f = JSON.parse(fs.readFileSync(__dirname + '/fixture.json', 'utf8'))
const catalog = {groups:f.groups.map(g=>({...g,approved:true})),cards:f.cards.map(c=>({...c,meaning:c.meaning??'',original:c.expression,sourceIds:['test:'+c.id],lessons:['test'],approval:c.fixtureEligible?'approved':'pending',fixtureOnly:true}))}
const p = Object.fromEntries(Object.entries(f.initialProgress).map(([id,v])=>[id,{state:v.state,stage:v.reviewStage,nextReview:v.nextReviewDate,revision:0}]))
const c = id => catalog.cards.find(x=>x.id===id)
const day = f.asOfLocalDate
const list = (progress,tab,extra={}) => core.browse(catalog,progress,{tab,fixture:true,...extra}).flatMap(b=>b.cards.map(c=>c.id)).sort()
const attempt = (card,p,extra={})=>({id:'attempt-1',cardId:card.id,kind:'speak',day,mode:'free',hinted:false,outcome:'evaluated',meaning:'good',naturalness:'good',target:'retry',expectedRevision:p.revision,...extra})
const apply = (card,p,a,today=day,seen=[],rewards=[])=>core.applyAttempt(card,p,a,today,new Set(seen),new Set(rewards),true)
test('AT01 initial grouping, learn/done, pending excluded',()=>{assert.deepEqual(list(p,'learn'),[...f.expected.initialLearn].sort());assert.deepEqual(list(p,'done'),f.expected.initialDone);const g=core.browse(catalog,p,{tab:'learn',fixture:true})[0];assert.equal(g.groupId,'FIX-G01');assert.equal(g.total,3);assert.equal(g.known,1)})
test('AT02 mark known and AT03 hide completed group',()=>{let q={...p,'FIX-C01':core.classify(c('FIX-C01'),p['FIX-C01'],'known',day,true)};assert.equal(q['FIX-C01'].nextReview,'2026-12-10');assert.deepEqual(list(q,'done'),['FIX-C01','FIX-C03']);q={...q,'FIX-C02':core.classify(c('FIX-C02'),q['FIX-C02'],'known',day,true)};assert.equal(core.browse(catalog,q,{tab:'learn',fixture:true}).some(b=>b.groupId==='FIX-G01'),false);assert.equal(core.browse(catalog,q,{tab:'done',fixture:true})[0].cards.length,3)})
test('search Korean English group and lesson; no result for other lesson',()=>{assert.deepEqual(list(p,'learn',{query:'멍때리다'}),['FIX-C01','FIX-C02']);assert.deepEqual(list(p,'learn',{query:'PICKED UP'}),['FIX-C04']);assert.deepEqual(list(p,'learn',{lesson:'missing'}),[]);assert.deepEqual(list(p,'learn',{state:'learning'}),['FIX-C02'])})
test('AT04 failed due review resets and returns to Learn',()=>{const card=c('FIX-C03'),old=p[card.id],r=apply(card,old,attempt(card,old,{kind:'review',meaning:'retry'}));assert.equal(r.progress.state,'learning');assert.equal(r.progress.stage,0);assert.equal(r.progress.nextReview,'2026-12-10');assert.equal(r.reward,undefined);assert.deepEqual(list({...p,[card.id]:r.progress},'done'),[])})
test('AT05 due known stays out of Learn',()=>{assert.deepEqual(core.dueCards(catalog,p,day,true).map(c=>c.id),['FIX-C03']);assert.ok(!list(p,'learn').includes('FIX-C03'))})
test('AT06/07 free versus target evaluation',()=>{const card=c('FIX-C05'),old=p[card.id];for(const fc of f.expected.feedbackCases){for(const mode of ['free','target']){const a=attempt(card,old,{mode,meaning:fc.meaningFit,target:fc.targetUse,naturalness:fc.naturalness});assert.equal(apply(card,old,a).passed,mode==='free'?fc.freeModeSuccess:fc.targetModeSuccess)}}})
test('AT08 speak reward once, replay and stale revision ignored',()=>{const card=c('FIX-C05'),old=p[card.id],a=attempt(card,old),r=apply(card,old,a);assert.equal(r.reward.id,f.expected.rewardIdempotency.eventKey);assert.equal(r.progress.state,'new');assert.equal(r.progress.nextReview,'2026-12-10');assert.equal(apply(card,r.progress,a,day,[a.id],[r.reward.id]).accepted,false);assert.equal(apply(card,r.progress,attempt(card,r.progress,{id:'attempt-2'}),day,[],[r.reward.id]).reward,undefined)})
test('AT09 all five review stages, final recurrence and reward replay',()=>{const card=c('FIX-C03');let q=p[card.id],d=day;const rewards=[];for(let i=0;i<6;i++){const a=attempt(card,q,{id:'r'+i,kind:'review',day:d});const r=apply(card,q,a,d,[],rewards);assert.equal(r.passed,true);assert.equal(r.progress.state,'known');assert.equal(r.progress.nextReview,core.addDays(d,[3,7,14,30,30,30][i]));if(i<5){assert.equal(r.reward.stage,i);rewards.push(r.reward.id)}else assert.equal(r.reward,undefined);q=r.progress;d=q.nextReview}assert.equal(rewards.length,5)})
test('AT10 hint, uncertainty, error, invalid rating and future due do not progress',()=>{const card=c('FIX-C03'),old=p[card.id];for(const extra of [{hinted:true},{outcome:'uncertain'},{outcome:'error'},{meaning:'not-a-rating'}]){const r=apply(card,old,attempt(card,old,{kind:'review',...extra}));assert.deepEqual(r.progress,old);assert.equal(r.reward,undefined)}const later={...old,nextReview:'2026-12-10'};assert.equal(apply(card,later,attempt(card,later,{kind:'review'})).accepted,false)})
test('AT13 release blocks empty, pending and fixture catalogs',()=>{assert.throws(()=>core.validateRelease({cards:[],groups:[]}));assert.throws(()=>core.validateRelease(catalog));assert.deepEqual(core.browse(catalog,p,{tab:'learn'}),[]);const approved={...c('FIX-C04'),fixtureOnly:false};assert.doesNotThrow(()=>core.validateRelease({cards:[approved],groups:[]}));assert.throws(()=>core.validateRelease({cards:[approved,approved],groups:[]}));assert.throws(()=>core.validateRelease({cards:[{...approved,primaryGroupId:'missing'}],groups:[]}))})
test('calendar arithmetic across DST, year and leap day',()=>{assert.equal(core.addDays('2026-03-07',2),'2026-03-09');assert.equal(core.addDays('2026-12-31',1),'2027-01-01');assert.equal(core.addDays('2028-02-28',1),'2028-02-29');assert.throws(()=>core.addDays('2026-02-30',1))})
test('statistics only eligible unique cards and valid attempts; no fake denominator',()=>{const card=c('FIX-C05'),old=p[card.id],a=attempt(card,old);const stats=core.statistics(catalog,p,[a,a,{...a,id:'err',outcome:'error'}],[],true);assert.equal(stats.total,5);assert.equal(stats.known,1);assert.equal(stats.speakingAttempts,1);assert.equal(stats.speakingSuccessRate,1);assert.equal(core.statistics(catalog,p,[],[]).completionRate,null)})

test('an unmarked pending card remains outside learning and assessment', () => {
  const card = { ...catalog.cards[0], approval: 'pending', fixtureOnly: false, primaryGroupId: null }
  const preview = { cards: [card], groups: [] }
  assert.equal(core.browse(preview, {}, { tab: 'learn' }).length, 0)
  assert.throws(() => core.classify(card, core.initialProgress(), 'known', day))
  assert.throws(() => core.validateRelease(preview))
})

test('activity summary excludes pending cards and counts review milestones and unique days', () => {
  const card = c('FIX-C01')
  const pending = { ...c('FIX-C02'), approval: 'pending' }
  const currentDay = '2026-12-10'
  const progress = { [card.id]: {...core.initialProgress(),state:'known',lastStudyDay:currentDay},
    [pending.id]: {...core.initialProgress(),state:'known'} }
  const scored = attempt(card,progress[card.id],{id:'r',kind:'review',day:'2026-12-09'})
  const reward = {id:'r',kind:'review',stage:2,cardId:card.id}
  const stats = core.activitySummary({cards:[card,pending],groups:[]},progress,
    [scored,scored,{...scored,id:'p',cardId:pending.id}],
    [reward,{...reward,id:'ignored',cardId:pending.id}],currentDay,true)
  assert.equal(stats.total,1)
  assert.equal(stats.known,1)
  assert.equal(stats.reviewAttempts,1)
  assert.equal(stats.reviewSuccesses,1)
  assert.equal(stats.longTerm,1)
  assert.equal(stats.streak,2)
  assert.equal(stats.oranges,1)
})

test('reviewed study-only cards save self-assessed state without any assessment effects', () => {
  const card = {...c('FIX-C02'), id:'ON-test', approval:'pending', fixtureOnly:false, primaryGroupId:null, studyOnly:true}
  const learning = { cards:[card], groups:[] }
  const fresh = core.initialProgress()
  assert.equal(core.browse(learning, {}, {tab:'learn', query:card.expression})[0]?.cards[0].id, card.id)
  const learned = core.classify(card, fresh, 'known', day)
  assert.deepEqual(learned, {...fresh,state:'known',revision:1,lastStudyDay:day})
  const progress = {[card.id]:learned}
  assert.equal(core.browse(learning, progress, {tab:'done', query:card.meaning}).length,1)
  assert.deepEqual(core.dueCards(learning, {[card.id]:{...learned,nextReview:day}},day),[])
  const result = core.applyAttempt(card, learned, attempt(card, learned), day, new Set(), new Set())
  assert.deepEqual(result,{progress:learned,accepted:false,passed:false})
  assert.equal(core.statistics(learning,progress,[],[]).total,0)
  assert.throws(()=>core.validateRelease(learning))
})
