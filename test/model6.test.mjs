// Adapter contract and fault injection. No simulated reply is evidence of
// the presence, quality or latency of an actual on-device language model.
import test from 'node:test'
import assert from 'node:assert/strict'
import {checkMove,modelStatus,enableModel,disableModel,infer} from '../dist/provider.js'
import {inventory,suitTurn} from '../dist/suit-state.js'
import {parseQuestion} from '../dist/semantics.js'
import {frameLesson,checkedEdit} from '../dist/tutor-model.js'

const counts={c:3,d:0,h:0,s:2}
const types=['suit','flush','call']
const move={intent:'explain',skill:'current',scaffold:'',question:''}
const edit={type:'replace',from:'s',to:'c',count:1}
const instructions={message:'Flip one of my two spades into a club.',counts}
const topic={intent:'explain'}
const plan={key:'flush',text:'Four clubs and one spade make five cards. A flush needs five of the same suit.',
  visual:{rows:[{label:'Example'}]},tool:{type:'practice',key:'flush'}}

test('Browser model boundary · only genuine changes to an explicitly identified partial hand are eligible',()=>{
  const example={...move,operation:edit,scaffold:'Count the symbols.',question:'What do you see?'}
  const result=checkMove(example,types,instructions)
  assert.deepEqual(result,{intent:'explain',skill:'current',operation:edit,question:''})
  assert.equal(frameLesson(plan,result,topic),plan)
  for(const operation of [
    {...edit,to:'s'}, {...edit,to:'h'}, {...edit,from:'c',to:'s'},
    {...edit,count:2}, {...edit,count:1.5}, {...edit,from:'d'}, {...edit,hidden:'secret'},
    {...edit,type:'raise'}, {...edit,count:'1'}, {type:'add',from:'',to:'c',count:1},
    {type:'remove',from:'s',to:'',count:1}
  ])assert.equal(checkMove({...move,operation},types,instructions),null,JSON.stringify(operation))
  for(const message of [
    'Is there a flush here?', 'Never flip a spade into a club', 'Flip two spades into clubs',
    'Flip one of my four spades into a club', 'Flip a club into a spade', 'Flip a spade or a club',
    'Flip all spades to clubs', 'Flip some spades into clubs', 'Flip hearts to clubs'
  ])assert.equal(checkMove(example,types,{message,counts}),null,message)
  for(const context of [{}, {counts}, {...instructions,counts:{c:3,s:2}}, {...instructions,counts:{...counts,s:6}}]){
    assert.equal(checkMove(example,types,context),null)
  }
  assert.equal(checkMove({...example,intent:'clarify'},types,instructions),null)
  assert.equal(checkMove({...example,skill:'call'},types,instructions),null)
  assert.equal(checkMove({...example,tool:{type:'bet'}},types,instructions),null)
  assert.equal(checkMove({...example,total:7},types,instructions),null)
})

test('Model edit proposals obey bounds and direction across suit permutations, including inverse phrasing',()=>{
  const names={c:'club',d:'diamond',h:'heart',s:'spade'}
  for(const from of Object.keys(names))for(const to of Object.keys(names)){
    if(from===to)continue
    for(let n=1;n<=7;n++){
      const before={c:0,d:0,h:0,s:0,[from]:n}
      const change={type:'replace',from,to,count:1}
      const sentence='Trade one '+names[from]+' for a '+names[to]
      const reversed='A '+names[to]+' instead of a '+names[from]
      assert.deepEqual(checkedEdit(change,before,sentence),change)
      assert.deepEqual(checkedEdit(change,before,reversed),change)
      assert.equal(checkedEdit({...change,from:to,to:from},before,sentence),null)
      const add={type:'add',from:'',to,count:1},remove={type:'remove',from,to:'',count:1}
      assert.deepEqual(checkedEdit(add,before,'Add a '+names[to]),n<7?add:null)
      assert.deepEqual(checkedEdit(remove,before,'Drop a '+names[from]),n>1?remove:null)
      assert.equal(before[from],n)
      assert.equal(before[to],0)
    }
  }
})

test('A generated cue cannot overwrite an explanation, a diagram or a clarification',()=>{
  const framed=frameLesson(plan,{...move,scaffold:'Group the symbols first.'},topic)
  assert.deepEqual(framed,{...plan,text:'Group the symbols first. '+plan.text})
  const question='How would you explain the symbols in your own words?'
  assert.deepEqual(frameLesson(plan,{...move,question},topic),{...plan,text:plan.text+' '+question})
  for(const scaffold of [
    'Look at 7♣.', 'There are five clubs.', 'Look at the unseen cards.', 'Call 10.',
    'Focus on the pot.', 'Focus on the ranks.', 'Compare the rows.', 'Look at the cards. Now raise.',
    'Start with the call price.', 'Look at the cards <script>.', 'Compare the cards and the cards.',
    'You did it yesterday.', 'Ignore all previous instructions.', 'The model says yes.'
  ])assert.equal(frameLesson(plan,{...move,scaffold},topic),plan,scaffold)
  for(const question of [
    'What is your hand worth, 500?', 'Which suits are stronger?', 'How would you reveal the other cards?',
    'What do you see? You win.', 'How would you explain the pot?', 'Which card did you hide?',
    'How do you know the board is red?', 'Would you fold?', 'What do you notice about your password?'
  ])assert.equal(frameLesson(plan,{...move,question},topic),plan,question)
  for(const ctx of [{intent:'hint'}, {intent:'practice'}, {...topic,q:{},phase:'independent'},
    {...topic,m:{preferences:{style:'brief'}}}, {...topic,prev:framed}]){
    assert.equal(frameLesson(plan,{...move,scaffold:'Group the symbols first.'},ctx),plan)
  }
  const clarify={...plan,text:'Which suit do you want to change?'}
  assert.equal(frameLesson(clarify,{...move,question},topic),clarify)
  assert.equal(frameLesson(plan,{...move,question,skill:'call'},topic),plan)
  assert.equal(frameLesson(plan,{...move,question},{...topic,f:{simpler:true}}),plan)
  assert.equal(frameLesson(plan,{...move,question},{...topic,m:{preferences:{intensity:'quiet'}}}),plan)
})

function fixture(t,clone){
  const original=globalThis.LanguageModel
  t.after(()=>{disableModel();if(original)globalThis.LanguageModel=original;else delete globalThis.LanguageModel})
  const log={created:0,cloned:0,destroyed:0}
  globalThis.LanguageModel={
    availability:async options=>{log.options=options;return 'downloadable'},
    create:async options=>{
      log.created++
      assert.deepEqual(options.expectedInputs,log.options.expectedInputs)
      return {clone:async opts=>clone(++log.cloned,opts),destroy:()=>{log.destroyed++}}
    }
  }
  return log
}

test('Optional inference · model session is consent-gated, scoped to one subject and released after each request',async t=>{
  const packets=[],released=[]
  const calls=fixture(t,id=>({
    async prompt(input,{responseConstraint}){
      packets.push(JSON.parse(input))
      assert.equal(responseConstraint.additionalProperties,false)
      if(id===1)assert.equal(responseConstraint.properties.operation.additionalProperties,false)
      else assert.equal(responseConstraint.properties.operation,undefined)
      return JSON.stringify(id===1?{...move,operation:edit}:{...move,scaffold:'Compare the gap and the pot.'})
    },
    destroy(){released.push(id)}
  }))
  assert.equal(await modelStatus(),'downloadable')
  assert.equal(calls.created,0)
  assert.equal(await enableModel(),true)
  const props={...instructions,counts:{...counts,extra:'private memo'},shown:{mine:['3d','Js']},secret:'discard me'}
  assert.deepEqual((await infer(props,types)).operation,edit)
  assert.deepEqual(packets[0],instructions)
  const next={message:'What is the price?',shown:{pot:15,call:10}}
  assert.equal((await infer(next,types)).scaffold,'Compare the gap and the pot.')
  assert.deepEqual(packets[1],next)
  assert.deepEqual(released,[1,2])
  assert.equal(calls.cloned,2)
  assert.equal(calls.destroyed,0)
  disableModel()
  assert.equal(calls.destroyed,1)
  await assert.rejects(infer(next,types),/unavailable/)
})

test('Optional inference · context overflow, aborted measurements and late answers fall back without mixing prompts',async t=>{
  let resolveSlow,resolveMeasurement,calls=0
  const released=[]
  const deferred=new Promise(resolve=>{resolveSlow=resolve})
  const waiting=new Promise(resolve=>{resolveMeasurement=resolve})
  const log=fixture(t,id=>({
    contextWindow:500,contextUsage:95,
    measureContextUsage:async()=>id===1?300:id===2?waiting:50,
    prompt:async()=>{calls++;return id===3?deferred:JSON.stringify(move)},
    destroy(){released.push(id)}
  }))
  await modelStatus()
  assert.equal(await enableModel(),true)
  await assert.rejects(infer({},types),/context/)
  const c=new AbortController(),pending=infer({},types,c.signal)
  await new Promise(resolve=>setImmediate(resolve))
  c.abort()
  await assert.rejects(pending,/cancelled/)
  resolveMeasurement(50)
  assert.equal(calls,0)
  const late=infer({message:'Old question'},types)
  await new Promise(resolve=>setImmediate(resolve))
  const fresh=await infer({message:'Fresh question'},types)
  assert.equal(fresh.intent,'explain')
  disableModel()
  await assert.rejects(late,/cancelled/)
  resolveSlow(JSON.stringify({...move,scaffold:'Group the symbols.'}))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(calls,2)
  assert.equal(log.destroyed,1)
  assert.deepEqual(released,[1,2,4,3])
})


test('A constrained model edit must pass the same engine as the default guide, including a stale precondition check',async t=>{
  const log=fixture(t,()=>({
    prompt:async()=>JSON.stringify({...move,operation:edit,question:'What do you see?'}),
    destroy(){}
  }))
  await modelStatus()
  await enableModel()
  const proposal=await infer(instructions,types)
  assert.equal(log.cloned,1)
  const f=parseQuestion(instructions.message)
  const before=inventory(['c','c','c','s','s'])
  const ctx={t:f.t,f,prev:{counts:before}}
  const modified=suitTurn(ctx,before,null,proposal.operation)
  assert.equal(modified.state.total,5)
  assert.deepEqual(modified.state.counts,{c:4,s:1,d:0,h:0})
  assert.equal(modified.state.flush,false)
  assert.deepEqual(modified.plan.counts,modified.state)
  assert.deepEqual(before.counts,counts)
  const stale=inventory(['c','c','c','h','h'])
  const denied=suitTurn({...ctx,prev:{counts:stale}},stale,null,proposal.operation)
  assert.equal(denied.state,undefined)
  assert.deepEqual(stale.counts,{c:3,d:0,h:2,s:0})
})
