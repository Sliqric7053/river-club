import test from 'node:test'
import assert from 'node:assert/strict'
import {inventory,changeSuits} from '../dist/suit-state.js'
import {countDiagram} from '../dist/scenarios.js'
import {reply} from '../dist/converse.js'
import {create,view} from '../dist/engine.js'
import {evaluate} from '../dist/cards.js'

function thread(props={}){
 const history=[]
 return async(text,changes={})=>{
  const result=await reply({text,...props,...changes,history})
  history.push({role:'user',text},{role:'assistant',...result})
  if(history.length>12)history.splice(0,2)
  if(result.counts){
   const html=countDiagram(result)
   const shown=[...html.matchAll(/aria-label="(clubs|diamonds|spades|hearts|Unspecified suit)/g)].map(m=>m[1][0].replace('U','?'))
   assert.deepEqual(shown,[...(result.priorCounts?.slots||[]),...result.counts.slots])
   assert.ok(!result.counts.cards)
  }
  return result
 }
}

test('A learner count, an optional illustration and an actual deal stay separate throughout edits',async()=>{
 const v=view(create({stacks:[600,600,600,600],dealer:1}),0)
 const snapshot=structuredClone(v)
 const ask=thread({view:v})
 assert.deepEqual((await ask('Do three clubs and two spades make a flush?')).counts.slots,[...'cccss'])
 const edit=await ask('If I change just one of my two spades to a club, would I have it then?')
 assert.equal(edit.counts.flush,false)
 assert.match(edit.text,/four clubs and one spade/i)
 assert.doesNotMatch(edit.text,/five clubs|7♠/i)
 assert.match((await ask('Are you sure? I changed just one!')).text,/4 \+ 1 = 5/)
 assert.match((await ask('It should be three clubs and three spades, right?')).text,/four clubs and one spade/i)
 const depth=await ask('I still don’t understand')
 assert.notEqual((await ask('I still don’t understand')).text,depth.text)
 for(let i=0;i<7;i++)await ask('What does fold mean?')
 assert.equal((await ask('Back to my earlier suit example')).counts.counts.c,4)
 assert.equal((await ask('Turn the remaining spade into a club')).counts.flush,true)
 assert.equal((await ask('Compare with the original')).priorCounts.counts.c,3)
 assert.equal((await ask('Undo that')).counts.counts.c,4)
 assert.equal((await ask('Restore the original')).counts.counts.s,2)
 assert.deepEqual(v,snapshot)
 const updated=structuredClone(v);updated.pot+=12
 assert.equal((await ask('Undo that',{view:updated})).counts,undefined)
})

test('All 329 inventories, every legal suit substitution, exhaustive inverse and evaluator checks',()=>{
 const ids=[...'cdhs'],held=['2','4','7','9','T','K','A']
 let groups=0,n=0
 for(let c=0;c<=7;c++)for(let d=0;d<=7-c;d++)for(let h=0;h<=7-c-d;h++)for(let s=0;s<=7-c-d-h;s++){
  if(c+d+h+s===0)continue
  const slots=[...('c'.repeat(c)+'d'.repeat(d)+'h'.repeat(h)+'s'.repeat(s))]
  const inv=inventory(slots)
  assert.equal(inv.flush,Math.max(c,d,h,s)>=5)
  groups++
  for(const from of ids)for(const to of ids)for(let k=1;k<=inv.counts[from];k++){
   if(to===from)continue
   const op={type:'replace',from,to,count:k}
   const updated=changeSuits(inv,op).state
   assert.equal(updated.total,slots.length)
   assert.equal(updated.counts[from],inv.counts[from]-k)
   assert.equal(updated.counts[to],inv.counts[to]+k)
   const undo=changeSuits(updated,{...op,to:from,from:to}).state
   assert.deepEqual(undo.counts,inv.counts)
   if(slots.length>=5){
    const value=evaluate(updated.slots.map((v,i)=>held[i]+v))
    assert.equal(updated.flush,[5,8].includes(value.rank))
   }
   n++
  }
  assert.deepEqual(inv.slots,slots)
 }
 assert.equal(groups,329)
 console.log('Exhaustive suit changes',n)
})

test('English operations preserve the total across every ordered suit pair and size',async()=>{
 const names=['clubs','hearts','spades','diamonds']
 const name=(s,n)=>n===1?s.slice(0,-1):s
 for(let n=5;n<=7;n++)for(const a of names)for(const b of names)if(a!==b)for(let i=1;i<n;i++){
  const ask=thread()
  const before=await ask('Do '+i+' '+name(a,i)+' and '+(n-i)+' '+name(b,n-i)+' make a flush?')
  const after=await ask('Swap one '+name(a,1)+' for a '+name(b,1))
  assert.equal(before.counts.total,n)
  assert.equal(after.counts.total,n)
  assert.equal(after.counts.counts[b[0]],n-i+1)
  assert.equal(after.counts.flush,Math.max(i-1,n-i+1)>=5)
  assert.deepEqual((await ask('Undo the swap')).counts,before.counts)
 }
})

test('No accidental scoring, invented ranks, illegal changes or silently completed ambiguities',async()=>{
 const ask=thread()
 await ask('Start with 2 diamonds, 2 hearts and 1 spade')
 const confused=await ask('Change one to a heart.')
 assert.equal(confused.unclear,true)
 assert.equal(confused.counts.counts.h,2)
 assert.equal((await ask('a spade')).counts.counts.h,3)
 assert.equal((await ask('remove a club')).unclear,true)
 assert.equal((await ask('do not add a spade')).counts.total,5)
 assert.equal((await ask('Remove two diamonds')).counts.total,3)
 assert.equal((await ask('Add two clubs')).counts.total,5)
 assert.equal((await ask('change one of my three clubs to a heart')).unclear,true)
 assert.equal((await ask('Add three hearts')).unclear,true)
 assert.match((await ask('Is it a straight?')).text,/rank/i)
 assert.equal((await ask('Start with five cards including four spades')).counts.flush,null)
 assert.equal((await ask('I have three hearts and two spades. What if I change a spade to a heart?')).counts.counts.h,4)
 assert.equal((await ask('Undo')).counts.counts.h,3)
})

test('Malformed counts cannot create a usable transition or diagram',()=>{
 for(const bad of [false,null,{},[],[1],['<i>'],Array(8).fill('c')]){
  assert.equal(inventory(bad),null)
  assert.equal(countDiagram({counts:{slots:bad}}),'')
  assert.ok(changeSuits({slots:bad},{type:'add',to:'c',count:1}).error)
 }
})

