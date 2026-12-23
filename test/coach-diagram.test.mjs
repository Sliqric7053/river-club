import test from 'node:test'
import assert from 'node:assert/strict'
import {diagram,describeDiagram,inspectDiagram,inspectedCard} from '../dist/coach-diagram.js'
import {talkPanel,handleTalk,afterTalk,stopTalk} from '../dist/talk.js'
import {exercise} from '../dist/course.js'
import {keys} from '../dist/learning.js'
import {initMemory} from '../dist/memory.js'
import {act,advance,create,legal,view} from '../dist/engine.js'
import {contrast,publicShowdown} from '../dist/showdown.js'

function panel(t,extra={}){
 t.after(stopTalk)
 const game=create({stacks:[600,600],order:'8h Ac 7d 9c Js 8d Kd 4s 3d 2d 9d 3h'.split(' ')})
 const calls=[]
 const ctx={s:{num:8},data:{prefs:{}},m:initMemory(),view:view(game,0),ui:{},tool:v=>calls.push(v),...extra}
 const html=()=>talkPanel(ctx)
 ctx.refresh=()=>{html();afterTalk(ctx)}
 ctx.refresh()
 const click=key=>handleTalk(ctx,key)
 const ask=async text=>{
  ctx.ui.talk.draft=text
  await click('send')
  return html()
 }
 return {ctx,click,ask,html,calls,game}
}
const displayed=html=>[...html.matchAll(/data-card="([2-9TJQKA][cdhs])"/g)].map(m=>m[1])

test('Comparison deck uses unique SVG IDs, accessible names and only the single changed spot in each row',()=>{
 const visual=contrast('flush'),html=diagram(visual)
 assert.deepEqual(displayed(html),'2h 5h 7d Jh Kh 2h 5h 7h Jh Kh'.split(' '))
 assert.equal(html.split('rcInspect lit').length-1,2)
 const names=[...html.matchAll(/aria-label="Highlighted · ([^"]+)"/g)].map(m=>m[1])
 assert.deepEqual(names,['7 of diamonds','7 of hearts'])
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1])
 assert.ok(ids.length>20)
 assert.equal(new Set(ids).size,ids.length)
 assert.match(describeDiagram(visual),/7 of diamonds.*7 of hearts/)
})

test('All legal contrasts render and malformed visual input fails closed, without markup interpolation',()=>{
 for(const kind of ['pair','flush','house','straight','straight-flush','wheel','kicker']){
  for(let i=0;i<24;i++)assert.equal(displayed(diagram(contrast(kind,i))).length,10,kind+' #'+i)
 }
 const v=contrast('pair')
 for(const invalid of [{cards:['Ac','Ac']},{cards:['12h']},{cards:[{}]},{highlight:[-1]},{dim:[5]},{label:{}}]){
  const broken={...v,rows:[{...v.rows[0],...invalid}]}
  assert.equal(diagram(broken),'')
  assert.equal(describeDiagram(broken),'')
 }
 const raw='<img src="x" onerror="boom()">'
 v.rows[1].label=v.note=v.title=raw
 assert.doesNotMatch(diagram(v),/<img/)
 assert.match(diagram(v),/&lt;img/)
})

test('Card inspection is reversible, ignores stale indices, and does not change the teaching example',()=>{
 const diagramData=contrast('flush')
 const original=structuredClone(diagramData)
 const make=card=>({dataset:{card},setAttribute(key,state){this.pressed=state}})
 const a=make('7d'),b=make('7h'),info={}
 a.dataset.do='talk:card0-2';b.dataset.do='talk:card1-2'
 const el={querySelector:q=>q==='#rcCardInfo'?info:q.includes('aria-pressed')?[a,b].find(item=>item.pressed==='true'):q.includes('card0-2')?a:b}
 const click=x=>inspectDiagram(el,diagramData,x)
 click('card0-2')
 assert.match(info.textContent,/Rank 7 · Suit ♦ diamonds · Red/)
 click('card1-2')
 assert.match(info.textContent,/Rank 7 · Suit ♥ hearts · Red/)
 assert.equal(a.pressed,'false')
 assert.equal(b.pressed,'true')
 assert.deepEqual(inspectedCard(el,diagramData),{row:1,index:2,card:'7h'})
 assert.equal(inspectedCard(el,contrast('pair')),undefined)
 click('card1-4')
 click('card5-3')
 click('card-hack')
 assert.equal(b.pressed,'true')
 click('card1-2')
 assert.match(info.textContent,/Tap a card/)
 assert.equal(inspectedCard(el,diagramData),undefined)
 assert.deepEqual(diagramData,original)
})

test('Opening Ask from any introductory example or demonstration leaves no instructions to use missing answer controls',t=>{
 const {ctx,html}=panel(t)
 for(const key of keys){
  for(const i of [0,1,7]){
   ctx.q=exercise(key,i)
   for(const phase of ['intro','demo']){
    ctx.phase=phase
    ctx.simple=['straight','flush','sequence'].includes(key)&&(phase==='intro'||i===0)
    const out=html()
    assert.ok(out.includes(ctx.q.observe.replaceAll('&','&amp;')),key)
    assert.doesNotMatch(out,/\b(tap|select|drag|choose|pick|click)\b/i,key)
    assert.match(out,/What should I notice/)
    assert.doesNotMatch(out,/class="rcCurrent"/)
   }
  }
 }
})

test('Earlier review and changed lesson state cannot silently reuse the current answer or its draft',async t=>{
 const {ctx,ask,html}=panel(t,{handNumber:5})
 assert.match(html(),/Hand 5 ·/)
 await ask('What is a pair?')
 assert.equal(ctx.ui.talk.history.length,2)
 ctx.handNumber=6;ctx.refresh()
 assert.equal(ctx.ui.talk.history.length,0)
 ctx.q=exercise('straight',0);ctx.phase='test';ctx.refresh()
 ctx.ui.talk.draft='Is this replacement correct?'
 ctx.answered=true;ctx.selected=[ctx.q.answer[0]];ctx.refresh()
 assert.equal(ctx.ui.talk.draft,'')
 assert.match(html(),/Your replacement/)
 assert.equal(displayed(html())[ctx.q.rows[0].focus[0]],ctx.q.options[ctx.selected[0]])
})

test('Saving draft reasoning is distinct from asking a question or choosing a poker action',async t=>{
 let saved=''
 const {ctx,game,html,click,calls}=panel(t,{reason:value=>saved=value})
 const before=structuredClone(game)
 assert.match(html(),/Save as my reasoning/)
 click('reason')
 assert.match(html(),/Type or dictate/)
 ctx.ui.talk.draft='The price is small. A better hand could still beat me.'
 click('reason')
 assert.match(saved,/price is small/)
 assert.equal(ctx.ui.talk.history.length,0)
 assert.equal(ctx.ui.talk.draft,'')
 assert.deepEqual(calls,[])
 assert.deepEqual(game,before)
})

test('A mixed-suit question directly displays the checked comparison without applying the offered command',async t=>{
 const {ctx,game,calls,ask}=panel(t)
 const before=structuredClone(game)
 const out=await ask('Would five red cards count as a flush if some are hearts and some are diamonds?')
 assert.match(out,/No flush/)
 assert.doesNotMatch(out,/class="rcCurrent"/)
 assert.deepEqual(displayed(out),'2h 5h 7d Jh Kh 2h 5h 7h Jh Kh'.split(' '))
 assert.match(out,/Tap a card/)
 assert.match(out,/talk:go/)
 assert.equal(ctx.ui.talk.history.at(-1).source,'guide')
 assert.deepEqual(calls,[])
 assert.deepEqual(game,before)
})

test('Public result prompts and a four-turn what-if preserve facts, change visuals and leave live play alone',async t=>{
 const {ctx,game,html,ask,click,calls}=panel(t)
 while(!game.result){
  if(game.actor<0)advance(game)
  else act(game,{type:legal(game).call?'call':'check'})
 }
 const before=structuredClone(game)
 ctx.view=view(game,0)
 ctx.showdown=publicShowdown(game)
 ctx.refresh()
 assert.match(html(),/Who won and why/)
 assert.match(html(),/Which cards count/)
 await click('ask0')
 assert.equal(displayed(html()).length,10)
 await ask('But I had an ace.')
 const next=await ask('What if it was a king instead?')
 assert.match(next,/Earlier turns/)
 assert.ok(displayed(next).includes('Kc'))
 const simpler=await ask('I still don’t get it.')
 assert.deepEqual(displayed(simpler),displayed(next))
 assert.equal(ctx.ui.talk.history.length,8)
 assert.deepEqual(calls,[])
 assert.deepEqual(game,before)
})

test('Folded cards remain hidden and there is no misleading river prompt',t=>{
 const {ctx,game,html}=panel(t)
 act(game,{type:'fold'});advance(game)
 ctx.view=view(game,0)
 ctx.showdown=publicShowdown(game)
 ctx.refresh()
 assert.match(html(),/Can I win without showing/)
 assert.doesNotMatch(html(),/What if the river|8 of hearts|7 of diamonds/)
})

test('Starter questions distinguish a worked example from the exercise across every topic',async t=>{
 const {ctx,click,html}=panel(t)
 for(const key of keys){
  ctx.q=exercise(key,0)
  ctx.phase='demo'
  ctx.simple=['straight','flush','sequence'].includes(key)
  ctx.refresh()
  await click('ask0')
  const demo=ctx.ui.talk.history.at(-1).text
  assert.doesNotMatch(demo,/\b(tap|click|select|drag)\b/i,key)
  assert.ok(!demo.includes(ctx.q.prompt),key)
  ctx.phase='guided'
  ctx.simple=false
  ctx.refresh()
  await click('ask0')
  const guided=ctx.ui.talk.history.at(-1)
  assert.match(guided.text,/Back in the lesson/i,key)
  assert.doesNotMatch(guided.text,/answer below|suit below|rank below/i,key)
  assert.equal(guided.tool.type,'hint',key)
  assert.match(html(),/Back to practice with a hint/,key)
 }
})

test('Guidance changes and deferred practice require explicit confirmation and never run from old transcript entries',async t=>{
 const {ctx,click,ask,calls}=panel(t)
 let out=await ask('Give me less guidance')
 assert.match(out,/data-do="talk:go"[^>]*>Less guidance/)
 assert.deepEqual(calls,[])
 click('go')
 assert.deepEqual(calls,[{type:'guidance',value:'less'}])
 out=await ask('Test me on pot odds later')
 assert.match(out,/Review tomorrow/)
 assert.equal(calls.length,1)
 click('go')
 assert.deepEqual(calls.at(-1),{type:'later',key:'odds'})
 ctx.ui.talk.history.at(-1).tool={type:'later',key:'<script>'}
 click('go')
 assert.equal(calls.length,2)
})

test('A tap grounds “it” in the current comparison and cannot edit the live game',async t=>{
 const {ask,click,game}=panel(t)
 const before=structuredClone(game)
 const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
 const button={dataset:{do:'talk:card0-2',card:'7d'},setAttribute(key,state){this.pressed=state}}
 const el={querySelector(q){
  if(q==='#rcCardInfo')return {}
  if(q.includes('aria-pressed'))return button.pressed==='true'?button:null
  return q.includes('talk:card0-2')?button:null
 }}
 const doc={querySelector:q=>q==='.rcDiagram'?el:null}
 Object.defineProperty(globalThis,'document',{value:doc,configurable:true})
 t.after(()=>{if(prior)Object.defineProperty(globalThis,'document',prior);else delete globalThis.document})
 await ask('Would five red cards count as a flush if some are hearts and some are diamonds?')
 click('card0-2')
 assert.equal(button.pressed,'true')
 const out=await ask('What if I replaced it with 7♥?')
 assert.deepEqual(displayed(out),'2h 5h 7h Jh Kh'.split(' '))
 assert.deepEqual(game,before)
})
