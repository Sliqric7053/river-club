import test from 'node:test'
import assert from 'node:assert/strict'
import {assess} from '../dist/coach.js'
import {create,view,act,advance} from '../dist/engine.js'
import {initial,begin} from '../dist/session.js'
import {compareLines,reasoning,reflection} from '../dist/reflection.js'

function river(facingBet=true){
 const g=create({stacks:[100,100]})
 act(g,{type:'call'})
 act(g,{type:'check'})
 for(let i=0;i<2;i++){
  advance(g)
  act(g,{type:'check'})
  act(g,{type:'check'})
 }
 advance(g)
 act(g,facingBet?{type:'raise',to:10}:{type:'check'})
 const v=view(g,0)
 v.players[0].cards=['As','Ks']
 v.board=['Qs','Js','Ts','3c','5d']
 return v
}
const raise={type:'raise',to:30}
test('600 hypothetical deals are paired, affordable, repeatable and isolated from real hidden cards',()=>{
 const d=initial()
 begin(d)
 const g=d.session.g,before=structuredClone(g)
 const clean=view(g,0)
 const expected=compareLines(clean,raise)
 assert.equal(expected.trials,600)
 assert.deepEqual(expected.lines.map(l=>[l.cost,l.pot]),[[10,40],[30,120]])
 assert.equal(expected.lines[0].up,expected.lines[1].up)
 for(const line of expected.lines)assert.equal(line.up+line.flat+line.down,600)
 assert.deepEqual(g,before)
 const deny=()=>{throw Error('Read private state')}
 for(const p of g.players.slice(1))Object.defineProperty(p,'cards',{get:deny})
 for(const key of ['deck','result','seed'])Object.defineProperty(g,key,{get:deny})
 assert.deepEqual(compareLines(g,raise),expected)
 const html=reflection(g,raise,'Raise <script>bad()</script>')
 assert.match(html,/600 sample deals/)
 assert.match(html,/Raise &lt;script&gt;/)
 assert.doesNotMatch(html,/<script>/)
})
test('Enumerates all 990 river hands and uses exact settlements for a lock and a board tie',()=>{
 const v=river(),win=compareLines(v,raise)
 assert.equal(win.exact,true)
 assert.equal(win.trials,990)
 assert.deepEqual(win.lines.map(l=>l.up),[990,990])
 assert.deepEqual(win.lines.map(l=>l.net),[990*30,990*50])
 v.players[0].cards=['2d','4c']
 v.board=['As','Ks','Qs','Js','Ts']
 const tie=compareLines(v,raise)
 assert.deepEqual(tie.lines.map(l=>l.net),[990*10,990*10])
 assert.match(reflection(v,raise,'Raise to 30'),/25%/)
})
test('Refunds, all-in caps, no raises into an empty side pot and free checks',()=>{
 const v=river()
 v.players[0].stack=5
 const short=compareLines(v,raise)
 assert.equal(short.lines.length,1)
 assert.equal(short.lines[0].cost,5)
 assert.equal(short.lines[0].pot,30)
 v.players[0].stack=90;v.players[1].stack=0
 assert.equal(compareLines(v,raise).lines.length,1)
 const free=compareLines(river(false),raise)
 assert.equal(free.lines[0].cost,0)
 assert.equal(free.lines[0].action.type,'check')
})
test('Reasoning depends on evidence at decision time even if a good choice loses or a poor choice wins',()=>{
 const v=river()
 v.players[0].cards=['7c','7h']
 const losing=structuredClone(v),winning=structuredClone(v)
 losing.result={payouts:[0,40]}
 winning.result={payouts:[40,0]}
 const review=(state,text)=>reasoning(state,{type:'call'},text)
 const sound='I considered the price'
 const weak='I already put chips in'
 assert.equal(review(winning,sound),review(losing,sound))
 assert.equal(review(winning,weak),review(losing,weak))
 assert.match(review(losing,sound),/considered the price/)
 assert.match(review(winning,weak),/already in the pot/)
 assert.match(review(v,'My draw might hit'),/All five shared/)
 assert.equal(review(v,'No idea'),'')
 assert.match(reflection({...v,actor:1},raise,'Raise'),/incomplete/)
})

test('Complete deals show an aces raise losing and an unsupported large shove winning',()=>{
 for(const strong of [true,false]){
  const own=strong?['As','Ah']:['7s','2d']
  const order=['9s',own[0],'9d',own[1],'8c',strong?'9h':'7h','2c','Qs','4d','3d','6s','Th']
  const g=create({stacks:[1000,1000],order})
  const before=view(g,0),action={type:'raise',to:strong?30:1000}
  const grade=assess(before,action)
  const thought=reasoning(before,action,strong?'I want weaker hands to call my pair':'I already invested in this pot')
  act(g,action);act(g,{type:'call'})
  while(!g.result){
   if(g.actor===-1)advance(g)
   else act(g,{type:'check'})
  }
  assert.equal(grade.good,strong)
  assert.equal(g.result.payouts[0],strong?0:2000)
  assert.match(thought,strong?/weaker hand/:/already in the pot/)
  assert.deepEqual(assess(before,action),grade)
 }
})

test('A covering shove displays amount posted, returned and at risk separately',()=>{
 const g=create({stacks:[1000,30],dealer:0,order:['Kc','As','Kh','Ad']})
 const html=reflection(view(g,0),{type:'raise',to:1000},'Raise to 1000')
 const words=html.replace(/<[^>]+>/g,'')
 assert.match(words,/Put in 995. Unmatched 970 comes back, so 25 is at risk/)
 assert.match(words,/pot reaches 60/)
 assert.doesNotMatch(words,/Add 25 chips/)
 assert.match(reflection(river(false),{type:'fold'},'Fold').replace(/<[^>]+>/g,''),/Checking also costs zero and keeps you in/)
})
