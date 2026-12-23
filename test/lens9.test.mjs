import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,view,act,advance} from '../dist/engine.js'
import {deck,evaluate,compare} from '../dist/cards.js'
import {lensScene,lensAction,lensPanel,lensBranches,lensDistribution} from '../dist/lens.js'

function spot(count=5){
 const v=view(create({dealer:1}),0)
 v.players[0].cards=['Qs','Qh']
 v.board=['9d','4c','2h','7s','Kd'].slice(0,count)
 v.street=({0:'preflop',3:'flop',4:'turn',5:'river'})[count]
 return v
}
test('A king can change the leader. A three reverses it for the same example rival.',()=>{
 const v=spot(),before=structuredClone(v),s={}
 const initial=lensScene(v,s)
 assert.equal(initial.result,-1)
 assert.equal(initial.them.detail,'Pair of kings')
 assert.equal(initial.you.detail,'Pair of queens')
 assert.equal((lensPanel(v,s).match(/lnGlow/g)||[]).length,10)
 assert.ok(lensAction(v,s,'edit4'))
 assert.match(lensPanel(v,s),/Replace K♦/)
 assert.ok(lensAction(v,s,'suits'))
 assert.equal(lensAction(v,s,'pickQs'),false)
 assert.equal(lensAction(v,s,'pick'+initial.rival[0]),false)
 assert.equal(lensAction(v,s,'pick9d'),false)
 assert.equal(lensAction(v,s,'pick3s'),true)
 const after=lensScene(v,s)
 assert.deepEqual(after.rival,initial.rival)
 assert.match(lensPanel(v,s),/K♦ replaced by 3♠.*rival was ahead/)
 assert.equal(after.result,1)
 assert.equal(after.you.detail,'Pair of queens')
 assert.deepEqual(lensScene(v,{index:4,card:'3s'}),after)
 assert.ok(lensAction(v,s,'reset'))
 assert.deepEqual(lensScene(v,s),initial)
 assert.deepEqual(v,before)
})
test('Starting cards can be followed by a fresh example flop, turn, river and scored prediction',()=>{
 const v=spot(0),s={}
 assert.ok(lensAction(v,s,'flop'))
 assert.equal(s.board.length,3)
 for(let i=3;i<5;i++){
  const prev=lensScene(v,s)
  const c=deck().find(x=>![...prev.board,...prev.hole,...prev.rival].includes(x))
  assert.ok(lensAction(v,s,'more'))
  assert.ok(lensAction(v,s,'pick'+c))
  assert.equal(s.board[i],c)
 }
 assert.equal(lensAction(v,s,'more'),false)
 assert.ok(lensAction(v,s,'predict'))
 assert.doesNotMatch(lensPanel(v,s),/lnGlow/)
 const result=lensScene(v,s).result
 assert.ok(lensAction(v,s,result>0?'win':result<0?'loss':'tie'))
 assert.match(lensPanel(v,s),/Correct\./)
 assert.equal(lensAction(v,s,'loss'),false)
 assert.equal(v.board.length,0)
})
test('The distribution sums to all deals and separates unseen draws from winning',()=>{
 const v=spot(),h=v.players[0].cards,b=v.board,other=['Ks','8s']
 assert.deepEqual(lensDistribution(h,b,1,other),{wins:0,ties:0,losses:1,total:1,exact:true})
 const t=lensDistribution(h,b.slice(0,4),1,other)
 assert.equal(t.total,44)
 const f=lensDistribution(h,b.slice(0,3),1,other)
 assert.equal(f.total,990)
 const random=lensDistribution(h,b)
 assert.equal(random.total,990)
 assert.ok(random.wins>random.losses)
 const v2=spot(3)
 assert.match(lensPanel(v2,{pane:'odds'}),/47 unseen cards/)
 for(const n of [1,3,5]){
  const sim=lensDistribution(h,[],n)
  assert.equal(sim.exact,false)
  assert.equal(sim.wins+sim.ties+sim.losses,2400)
  assert.deepEqual(sim,lensDistribution(h,[],n))
 }
 assert.throws(()=>lensDistribution(h,b,1,['Qs','Jd']))
})
test('An unbeatable shared board always ties, even after cycling examples',()=>{
 const v=spot(),s={}
 v.board=['Tc','Jc','Qc','Kc','Ac']
 const first=lensScene(v,s)
 assert.equal(first.result,0)
 assert.ok(lensAction(v,s,'rival'))
 assert.notDeepEqual(lensScene(v,s).rival,first.rival)
 assert.equal(lensScene(v,s).result,0)
 assert.equal(lensDistribution(first.hole,v.board).ties,990)
})
test('Try a move uses legal chip changes and cannot touch the live game or future',()=>{
 const g=create({dealer:1}),v=view(g,0),before=structuredClone(v)
 const items=lensBranches(v)
 assert.equal(items[0].cost,10)
 assert.equal(items[0].pot,25)
 assert.equal(items[1].remaining,1000)
 assert.equal(items[2].to,20)
 assert.equal(items[2].next.call,20)
 assert.deepEqual(v,before)
 const short=view(create({dealer:1,stacks:[7,1000,1000,1000]}),0)
 assert.equal(lensBranches(short).length,2)
 assert.equal(lensBranches(short)[0].cost,7)
 assert.equal(lensBranches(short)[0].eligible,19)
 act(g,{type:'call'})
 assert.deepEqual(lensBranches(view(g,0)),[])
 while(g.actor!==-1)act(g,{type:'fold'})
 advance(g)
 const ended=view(g,0)
 assert.doesNotMatch(lensPanel(ended,{pane:'lines'}),/Try a move/)
 assert.ok(lensScene(ended))
})
test('No hidden information is accessed on any pane or alternative state',()=>{
 const v=spot(),s={}
 const error=()=>{throw Error('Private')}
 for(const p of v.players.slice(1))Object.defineProperty(p,'cards',{get:error})
 for(const name of ['deck','result','seed'])Object.defineProperty(v,name,{get:error})
 for(const action of ['compare','rival','edit2','odds','fixed','random','lines','line2','reset']){
  assert.ok(lensAction(v,s,action))
  assert.match(lensPanel(v,s),/Hypothetical/)
 }
 for(const action of ['bogus','pick5z','edit9','call','fold','line999','__proto__'])assert.equal(lensAction(v,s,action),false)
 assert.equal(lensScene({players:[]}),null)
})
test('Every rival example is a unique legal pair evaluated with the same shared cards',()=>{
 for(const size of [0,3,4,5]){
  const v=spot(size),s={}
  for(let i=0;i<9;i++){
   const {hole,board,rival,result}=lensScene(v,s)
   assert.equal(new Set([...hole,...board,...rival]).size,size+4)
   assert.equal(result,Math.sign(compare(evaluate([...hole,...board]),evaluate([...rival,...board]))))
   lensAction(v,s,'rival')
  }
 }
})
