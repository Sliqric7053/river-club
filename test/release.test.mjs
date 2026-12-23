import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,begin} from '../dist/session.js'
import {table} from '../dist/table.js'
import {actionDraft} from '../dist/ui.js'

function setup(n=4){
 const data=initial()
 begin(data,'guided',n)
 data.session.g.actor=0
 return data.session
}

test('Fractional presets keep their original price and disable targets outside the legal range',()=>{
 const {g}=setup()
 Object.assign(g.players[0],{bet:0,stack:30})
 Object.assign(g,{current:10,pot:15,lastRaise:10})
 const draft=()=>actionDraft(g,'raise',30,1)
 assert.match(draft(),/size:35" disabled>Pot</)
 assert.match(draft(),/size:23" >½ pot</)
 assert.match(draft(),/size:20" >Min</)
 assert.match(draft(),/size:30" >All-in</)
 g.players[0].stack=35
 assert.match(draft(),/size:35" >Pot</)
 Object.assign(g,{current:0,pot:15})
 assert.match(draft(),/size:8" disabled>½ pot</)
 g.pot=20
 assert.match(draft(),/size:10" >½ pot</)
})

test('Poker Night keeps numeric totals without a sizing lesson',()=>{
 const {g}=setup()
 const html=actionDraft(g,'raise',30,0)
 assert.doesNotMatch(html,/class="portion"/)
 assert.match(html,/970 left/)
 assert.match(html,/Pot 45/)
 assert.match(actionDraft(g,'raise',30,1),/class="portion"/)
})

test('Showdown lights just the first main winner’s five without changing payouts',()=>{
 const s=setup(),g=s.g
 g.board=['9d','4c','2h','7s','Kd']
 g.street='done'
 g.actor=-1
 const best=['Qs','Qh','Kd','9d','7s']
 g.result={showdown:true,pots:[{winners:[0,1]},{winners:[2]}],payouts:[50,50,100,0],
  evaluations:[{best},{best:['4c']},{best:['2h']},null]}
 const {cards,svg}=table(s,{},390,580)
 assert.deepEqual(cards.filter(c=>c.lit).map(c=>c.c).sort(),best.sort())
 assert.equal((svg.match(/Paper illuminated/g)||[]).length,5)
 assert.deepEqual(g.result.payouts,[50,50,100,0])
})

test('Six seats give the active player label a dark backing',()=>{
 assert.match(table(setup(6),{},375,550).svg,/#071219[^>]*\/><text[^>]*>Your turn</)
})
