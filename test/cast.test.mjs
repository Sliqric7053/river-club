import test from 'node:test'
import assert from 'node:assert/strict'
import {portrait} from '../dist/portraits.js'
import {table} from '../dist/table.js'
import {begin, initial} from '../dist/session.js'

test('A seat and an open player panel never share gaze clips or gradient IDs',()=>{
 const used=new Set()
 for(const variant of ['table','panel']){
  for(let seat=1;seat<=5;seat++){
   const art=portrait(seat,variant)
   const ids=new Set()
   for(const [,id] of art.matchAll(/ id="([^"]+)"/g)){
    assert.ok(!used.has(id),id)
    used.add(id)
    ids.add(id)
   }
   for(const [,ref] of art.matchAll(/url\(#([^)]+)\)/g))assert.ok(ids.has(ref),ref)
   assert.match(art,/<clipPath[^>]+eyes"/)
   assert.equal((art.match(/class="rc-gaze"/g)||[]).length,1)
   assert.doesNotMatch(art,/NaN|undefined/)
  }
 }
})

test('Seated players can watch and think without access to any hidden cards',()=>{
 const data=initial()
 begin(data,'guided',6)
 const {session}=data
 const g=session.g
 const hidden={get(){throw Error('Table read a hidden card')}}
 for(const player of g.players.slice(1))Object.defineProperty(player,'cards',hidden)
 Object.defineProperty(g,'deck',hidden)
 for(let i=1;i<=5;i++){
  g.actor=i
  const {svg}=table(session,{},390,570)
  assert.equal((svg.match(/class="rc-model rc-model-/g)||[]).length,5)
  assert.equal((svg.match(/class="opponent[^"]*\bacting\b/g)||[]).length,1)
 }
})
