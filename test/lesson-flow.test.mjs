import test from 'node:test'
import assert from 'node:assert/strict'
import {classroom} from '../dist/classroom.js'
import {exercise,grade,validate,visibleRows} from '../dist/course.js'
import {initMemory,skills} from '../dist/memory.js'
import {prepare,advanceLesson,toggle,check} from '../dist/learning.js'
import {cardName} from '../dist/art.js'

const plain=html=>html.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()
const marks=html=>[...html.matchAll(/data-do="mark:(\d+)"/g)].map(a=>Number(a[1])).sort((a,b)=>a-b)
function passive(html,q,id) {
 const text=plain(html)
 assert.ok(!text.includes(q.instruction),id)
 assert.doesNotMatch(html,/data-do="(?:mark:|aid:check|certainty:)|draggable="true"/,id)
 assert.doesNotMatch(text,/\b(?:tap|drag|choose|select|click|press|arrange|pick)\b/i,id)
}

test('All 24 skills × 42 variants · the demonstration and reviewed answer never request a missing input',()=>{
 for(const key of Object.keys(skills))for(let index=0;index<42;index++){
  const m=initMemory(),id=key+' '+index
  const l=prepare(m,key,{index,phase:'intro'}),q=l.q
  const show=()=>classroom(l,m)[1]
  const intro=show()
  passive(intro,q,id)
  assert.ok(!plain(intro).includes(q.prompt),id)
  l.step='demo'
  const demo=show()
  passive(demo,q,id)
  assert.ok(plain(demo).includes(q.observe),id)
  assert.ok(!plain(demo).includes(q.prompt),id)
  assert.match(demo,/data-do="aid:change"/,id)
  assert.match(demo,/data-do="aid:guided"/,id)
  l.change=true
  const changed=show()
  passive(changed,q,id)
  assert.ok(plain(changed).includes(q.changeWhy),id)
  for(const c of q.changed.flatMap(r=>r.cards))assert.ok(changed.includes('data-card="'+c+'"'),id)
  assert.match(changed,/Restore the example/,id)
  l.change=false
  assert.equal(show()===demo,true,id)
  assert.equal(m.skills[key].attempts,0,id)
  for(const step of ['guided','test','transfer','recall']){
   l.step=step
   const active=show(),text=plain(active)
   assert.ok(text.includes(q.prompt)&&text.includes(q.instruction),id+' '+step)
   assert.match(active,/data-do="aid:check" disabled/,id)
   assert.match(active,/data-do="aid:menu"/,id)
   assert.deepEqual(marks(active),q.options.map((_,i)=>i),id)
  }
  for(const i of q.answer)toggle(l,i)
  assert.doesNotMatch(show(),/data-do="aid:check" disabled/,id)
  assert.ok(check(m,l)?.correct,id)
  const review=show()
  passive(review,q,id)
  assert.ok(plain(review).includes(q.why),id)
  assert.match(review,/Answer review/,id)
 }
})

test('First suit demonstration · a real reversible card button, then fresh guided choices',()=>{
 const m=initMemory(),l=prepare(m,'suit'),d=advanceLesson(m,l,'show')
 const demo=classroom(d,m)[1]
 assert.match(demo,/Watch what happens when we change the/)
 assert.match(demo,/<button[^>]*data-do="aid:change"[^>]*data-card="9h"/)
 assert.doesNotMatch(demo,/Tap its symbol|Which suit is on/)
 d.change=true
 assert.match(classroom(d,m)[1],/<button[^>]*data-do="aid:change"[^>]*data-card="9d"/)
 const g=advanceLesson(m,d,'guided'),html=classroom(g,m)[1]
 assert.match(html,/Tap the matching suit below\./)
 assert.deepEqual(marks(html),[0,1,2,3])
 assert.deepEqual(g.q.answer.map(i=>g.q.options[i]),['♦ Diamonds'])
 assert.doesNotMatch(html,/data-do="aid:change"/)
 assert.equal(m.skills.suit.attempts,0)
})

test('The review illuminates exactly the five accepted cards including an equivalent substitute',()=>{
 const m=initMemory(),l=prepare(m,'five',{index:7,phase:'guided'})
 const chosen=l.q.answer.map(i=>l.q.options[i]==='Jh'?l.q.options.indexOf('Jd'):i)
 for(const i of chosen)toggle(l,i)
 assert.equal(check(m,l).correct,true)
 const review=classroom(l,m)[1]
 assert.equal((review.match(/class="lessonCard[^"]* shines/g)||[]).length,5)
 for(const i of chosen)assert.ok(review.includes('aria-label="Correct · '+cardName(l.q.options[i])+'"'))
})

test('Changing the task, changing the controls or swapping the lesson key invalidates the question',()=>{
 const m=initMemory(),l=prepare(m,'suit',{phase:'test'})
 for(const field of ['instruction','observe','demo']){
  const q={...l.q,[field]:'Tap a card'}
  assert.equal(validate(q),false)
  assert.equal(classroom({...l,q},m)[0],'Example unavailable')
 }
 assert.equal(classroom({...l,key:'order'},m)[0],'Example unavailable')
 assert.equal(classroom({...l,step:'inert'},m)[0],'Example unavailable')
 assert.equal(classroom({...l,change:true},m)[0],'Example unavailable')
 assert.equal(m.skills.suit.attempts,0)
})

test('A missed rank and a third misplaced hand cannot be evidence of confusing runs and suits',()=>{
 for(const key of ['straight','sequence']){
  const q=exercise(key,2)
  assert.equal(grade(q,[q.answer[0]?0:1]).misconception,'Filling a rank gap')
 }
 const q=exercise('order',2)
 const [a,b,c]=q.answer
 assert.notEqual(grade(q,[c,a,b]).misconception,'Sequence versus suit')
 assert.equal(grade(q,[b,a,c]).misconception,'Sequence versus suit')
})

test('Demonstrated helping cards are among the actual options and repeated tasks keep their level',()=>{
 for(let i=0;i<120;i++){
  const q=exercise('outs',i)
  if(q.type==='cards')assert.ok(q.answer.map(j=>q.options[j]).includes(q.changed[1].cards.at(-1)))
  for(const [key,period] of Object.entries({pot:3,call:5,raise:2,odds:5,outs:6,chance:7,etiquette:8})){
   assert.equal(exercise(key,i).difficulty,exercise(key,i+period).difficulty)
  }
 }
})

test('Visible cards follow the learner’s order, groupings, change and replacement without editing the exercise',()=>{
 const m=initMemory()
 const verify=(l,context)=>{
  const shown=visibleRows(l.q,context)
  const codes=[...classroom(l,m)[1].matchAll(/data-card="([^"]+)"/g)].map(x=>x[1])
  assert.deepEqual(codes,shown.flatMap(r=>r.cards))
  assert.ok(validate(l.q))
  return shown
 }
 const l=prepare(m,'order',{phase:'test',index:2})
 toggle(l,2)
 const ranked=verify(l,{selected:[2]})
 assert.equal(ranked[0].label,l.q.rows[2].label)
 assert.deepEqual(marks(classroom(l,m)[1]),[0,1,2])
 const h=prepare(m,'house',{phase:'demo',index:1})
 h.organize=true
 const grouped=verify(h,{organized:true})[0]
 assert.equal(new Set(grouped.cards.slice(0,3).map(c=>c[0])).size,1)
 assert.equal(new Set(grouped.cards.slice(3).map(c=>c[0])).size,1)
 assert.deepEqual(grouped.light.map(i=>grouped.cards[i]),h.q.answer.map(i=>h.q.options[i]))
 h.change=true
 verify(h,{changed:true,organized:true})
 const r=prepare(m,'flush',{phase:'guided',index:1})
 toggle(r,r.q.answer[0])
 check(m,r)
 const replacement=verify(r,{selected:r.selected,answered:true})
 assert.equal(replacement[0].cards[r.q.rows[0].focus[0]],r.q.options[r.selected[0]])
 const first=prepare(m,'suit',{phase:'intro',index:0})
 assert.deepEqual(verify(first,{phase:'intro'})[0].focus,[0])
})
