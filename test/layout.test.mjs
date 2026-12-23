import test from 'node:test'
import assert from 'node:assert/strict'
import {table} from '../dist/table.js'
import {initial,begin,play,tick} from '../dist/session.js'
import {explain} from '../dist/coach.js'
import {view} from '../dist/engine.js'

test('Table targets stay inside the surface and separate at 2–6 seats across 450 configurations',()=>{
 for(let n=2;n<=6;n++){
  const data=initial()
  begin(data,'guided',n)
  data.session.g.players.forEach(p=>p.last='Raise 1,000')
  for(const w of [320,375,390,430,515,575,768,1024,1110]){
   for(const h of [422,435,475,488,527,542,574,662,750,890]){
    const {bounds,svg,hits}=table(data.session,{},w,h)
    assert.equal(bounds.length,(hits.match(/<button/g)||[]).length)
    assert.equal((svg.match(/data-card=/g)||[]).length,2)
    assert.doesNotMatch(svg,/undefined|NaN|Infinity/)
    bounds.forEach((a,i)=>{
     assert.ok(a.x>=0&&a.x+a.w<=w&&a.y>=0&&a.y+a.h<=h,a.key+' in bounds')
     for(const b of bounds.slice(0,i)){
      const dx=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)
      const dy=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)
      assert.ok(dx<=0||dy<=0,[n,w,h,a.key,b.key,dx,dy].join(' '))
     }
    })
   }
  }
 }
})
test('Mobile table shows public cards only, with five highlighted when requested',()=>{
 for(const [w,h] of [[375,812],[390,844],[430,932]]){
  const d=initial()
  begin(d)
  const s=d.session
  while(!s.g.result){
   const g=s.g
   const {svg}=table(s,{peek:true},w,h-270)
   const visible=Array.from(svg.matchAll(/data-card="(..)"/g),m=>m[1])
   assert.deepEqual(visible,[...g.board,...g.players[0].cards])
   assert.equal((svg.match(/class="card lit"/g)||[]).length,Math.min(5,visible.length))
   if(g.actor===0)play(d,s,explain(view(g,0)).suggested)
   else tick(d,s)
  }
  const {svg}=table(s,{},w,h-270)
  assert.equal((svg.match(/data-card=/g)||[]).length,7+2*s.g.players.slice(1).filter(p=>!p.folded).length)
 }
})
