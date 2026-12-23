import {create,legal,view,act,advance} from './engine.js'
import {decide,personas} from './bots.js'
import {assess,stage,record,initProgress} from './coach.js'
import {evaluate} from './cards.js'

export const modes={guided:'Guided Play',practice:'Practice Table',night:'Poker Night'}
export const names=['You',...personas.map(p=>p.name)]
export const streets={preflop:'Pre-flop',flop:'Flop',turn:'Turn',river:'River',done:'Showdown'}
export const copy=obj=>JSON.parse(JSON.stringify(obj))
export const uniqueSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
export function initial(){
 return {progress:initProgress(),prefs:{sound:false,slow:false,fast:false,level:0},training:0,indices:Array(13).fill(0),summaries:[]}
}
// Keep the first teaching deals reproducible for any seating arrangement.
// Only the dealer sees this input. The first hand starts on the student's turn.
const lessons=[
 [['Qs','Qh'],['9d','4c','2h','7s','Kd'],[['Ac','Jc'],['9c','Tc'],['7d','8d'],['6s','6h'],['5s','Ah']]],
 [['8s','9s'],['7s','2d','Ks','6c','Th'],[['Ad','Kc'],['2h','Ah'],['Ac','Qd'],['Qh','Jd'],['5d','8c']]],
 [['7c','2h'],['Jc','8s','5h','9d','Kd'],[['Qc','Qs'],['Ac','9c'],['Kh','Jh'],['4d','Ad'],['5s','6c']]]
]
export function trainingOrder(n,d,index){
 const [hero,board,bots]=lessons[index], players=[hero,...bots]
 const burnt=['3s','3d','3h']
 return [...Array.from({length:2*n},(_,i)=>players[(d+1+i)%n][+(i>=n)]),
   burnt[0],...board.slice(0,3),burnt[1],board[3],burnt[2],board[4]]
}
export function begin(data,mode='guided',n=4){
 data.session={started:Date.now(),mode,n,num:0,log:[],events:[],ended:false,decisions:[],refills:[],seed:0}
 deal(data)
}
export function deal(data){
 const s=data.session
 const i=s.mode==='guided'?data.training:Infinity
 const d=s.num?(s.g.dealer+1)%s.n:s.n===2?0:s.n-3
 const stacks=s.g?s.g.players.map(p=>p.stack||1000):Array(s.n).fill(1000)
 s.refills=s.g?s.g.players.map((p,j)=>!p.stack?names[j]:null).filter(Boolean):[]
 s.g=create({dealer:d,stacks,order:i<lessons.length?trainingOrder(s.n,d,i):[]})
 s.seed=i<lessons.length?[113,102,115][i]:uniqueSeed()
 s.training=i<lessons.length?i:null
 s.num++
 s.decisions=[]
 s.asked=false
 s.readTaken=false
 s.predict=null
}
export function level(data,s){
 if(s.mode==='night')return 0
 if(s.mode==='practice'&&data.prefs.level)return data.prefs.level
 return stage(data.progress)
}
export function label(g,a){
 if(a.type==='raise')return (g.current?'Raise to ':'Bet ')+a.to
 if(a.type==='call')return 'Call '+legal(g).call
 return a.type==='fold'?'Fold':'Check'
}
export function evidence(data,s,id,good){
 if(s.sim||typeof good!=='boolean')return
 record(data.progress,id,good)
 s.events.push({num:s.num,id,good})
}
export function play(data,s,action){
 const g=s.g
 if(g.actor!==0||g.result)throw Error('Not your turn')
 const visible=view(g,0), judgement=assess(visible,action)
 const move={snapshot:copy(g),label:label(g,action),action,...judgement}
 act(g,action)
 s.decisions.push(move)
 evidence(data,s,move.id,move.good)
 return move
}
export function tick(data,s){
 const g=s.g
 if(g.result||g.actor===0)throw Error('Awaiting input')
 if(g.actor===-1)advance(g)
 else {
  const seat=g.actor
  const action=decide(view(g,seat),(s.seed+Math.imul(g.history.length,65537)+seat)>>>0)
  act(g,action)
 }
 if(g.result&&!s.sim){
  if(s.mode==='guided')data.training++
  s.log.push(copy({g,seed:s.seed,num:s.num,decisions:s.decisions}))
  if(s.log.length>30)s.log.shift()
 }
}
export function rewind(hand,index){
 const g=copy(hand.decisions[index].snapshot)
 return {g,num:hand.num,seed:hand.seed,n:g.players.length,mode:'practice',sim:true,decisions:[],refills:[],original:hand,index}
}
export function outcome(g){
 const r=g.result
 const winners=r.payouts.flatMap((v,i)=>v?[i]:[])
 const title=winners.length===1?names[winners[0]]+(winners[0]?' wins ':' win ')+g.pot:
 r.pots.length===1?'Split pot · '+g.pot:'Pots awarded · '+g.pot
 const info=!r.showdown?'Everyone else folded. No cards need to be shown.':
   r.pots.length>1?r.pots.map((p,i)=>(i?'Side '+i:'Main')+' · '+p.winners.map(j=>names[j]).join(' & ')+' '+p.amount).join(' / '):
   (winners.length>1?winners.map(j=>names[j]).join(' & ')+' · ':'')+r.evaluations[winners[0]].detail
 return {title,info,winners}
}
export function handInfo(g){
 const all=[...g.board,...g.players[0].cards],h=evaluate(all)
 const unused=all.filter(c=>!h.best.includes(c))
 const shared=h.best.filter(c=>g.board.includes(c)).length
 const words={A:'ace',K:'king',Q:'queen',J:'jack',T:'ten',9:'nine',8:'eight',7:'seven',6:'six',5:'five',4:'four',3:'three',2:'two'}
 const extra=unused.map(c=>words[c[0]]).join(' and ')
 const remains=h.rank===1&&unused.every(c=>h.best.every(b=>b[0]!==c[0]))
 const explanation=g.result&&all.length<5?'Betting ended before the first three shared cards. A five-card hand wasn’t needed.':all.length<5?'These two cards are private. Three shared cards come next. Use any five by the end.':
 shared===5?'The shared cards already make your best hand. Neither private card can beat it.':
 !unused.length?'Exactly five cards are available. All five count for now.':
 remains?'Keep the pair and your three highest other cards. The '+extra+' '+(unused.length===1?'is':'are')+' too low to count.':
 'Only five count. The '+extra+' '+(unused.length===1?'is':'are')+' dimmed. They can’t make a better five.'
 return {...h,unused,explanation}
}
