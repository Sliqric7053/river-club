// A teachable moment can only change a prompt, never a result or a grade.
// The live branch accepts a public view. The post-hand branch starts again
// from cards the engine has actually turned over.
import {evaluate,compare,deck} from './cards.js'
import {legal} from './engine.js'
import {publicState} from './reflection.js'
import {publicShowdown} from './showdown.js'
import {guidance,calibration} from './memory.js'
import {suits,symbol} from './art.js'

const rank=n=>['','','two','three','four','five','six','seven','eight','nine','ten','jack','queen','king','ace'][n]
const hasFlush = cards=>[5,8].includes(evaluate(cards).rank)
export function liveOpportunity(v){
 try{
  if(v.actor!==0||v.result||v.players[0].folded)return {}
  const cards=[...v.players[0].cards,...v.board]
  const best=evaluate(cards)
  const pattern=best.rank===5||best.rank===8?'flush':best.rank===4?'straight':null
  const shared=v.board.length===5&&compare(best,evaluate(v.board))===0
  // A fourth matching suit matters while there is still a card to come.
  const draw=[5,6].includes(cards.length)&&cards.find(c=>cards.filter(x=>x[1]===c[1]).length===4)?.[1]
  return {pattern,shared,draw,call:legal(v).call}
 }catch{return {}}
}

// A flush-specific question counts cards making that pattern, even when
// the player already has a straight. Winning the pot is a separate question.
export function flushDraw(v,key){
 const suit=liveOpportunity(v).draw
 if(!suit||!['outs','chance'].includes(key))return null
 const cards=[...v.players[0].cards,...v.board]
 const unseen=deck().filter(c=>!cards.includes(c))
 const hits=unseen.filter(c=>hasFlush([...cards,c]))
 if(hits.length!==9||!hits.every(c=>c[1]===suit))return null
 const title=symbol[suit]+' '+suits[suit],rate=Math.round(100*hits.length/unseen.length)
 const chance=key==='chance'
 const answer=chance?rate+'%':String(hits.length)
 const choices=chance?[answer,(rate-4)+'%',(rate+4)+'%']:[answer,'8','13']
 const prompt=chance?'What is the chance of completing a flush on the next card? Round to the nearest percent.':
  'How many unseen cards could complete a flush on the next card?'
 const why='You see four '+title+'. Of the 13 in the deck, 9 remain unseen. That’s 9 out of '+unseen.length+', about '+rate+'%. A flush can still lose.'
 return {prompt,answer,choices,why,clue:'Count the matching symbols, then subtract that count from 13.'+
  (chance?' Divide by the number of unseen cards.':''),focus:cards.filter(c=>c[1]===suit),variant:'flush-draw'}
}

function priority(m,key,now){
 const s=m?.skills?.[key]
 if(!s)return 0
 if(s.state==='reinforce'||s.misconceptions.some(x=>x.count>1&&!x.resolved))return 4
 if(calibration(m,key,now))return 2
 const stage=guidance(m,key,now)
 return !s.introduced?0:stage>=4?-2:1
}
function decisionMoment(hand,show){
 const decision=hand.decisions?.at(-1)
 if(!decision?.snapshot||!decision.action)return
 const v=publicState(decision.snapshot)
 if(v.actor!==0||v.result||v.players[0].folded||v.players[0].cards.join('/')!==show.holes[0].join('/')||
   v.board.some((card,i)=>show.board[i]!==card))return
 const price=legal(v).call
 // The reason belongs to a decision, the result belongs to a hand. Only
 // connect them with a question. Never infer why someone bet or folded.
 if(!show.shown&&!show.folded&&decision.action.type==='raise'&&decision.reason==='Make them fold'){
  return {key:'reads',invite:'Did the bet get the folds you wanted?',text:'You wanted folds and everyone folded. Their cards stayed hidden. Which stronger hand might fold to that size?'}
 }
 if(decision.action.type==='call'&&price>0){
  const gap='The call cost '+price+' with '+v.pot+' already in the pot. '
  if(decision.reflection==='revisit'&&decision.skill==='call'){
   return {key:'call',invite:'Check the price together?',text:gap+'The amount to match was '+v.current+'. You had '+v.players[0].bet+' in this round.'+
    (price<v.current-v.players[0].bet?' Only '+price+' chips remained in your stack.':' At a real table, ask “How much more is it to me?”')}
  }
  if(show.received>show.paid&&decision.good===false){
   return {key:'odds',invite:'Was the call worth it?',text:gap+'You won this time. What hands could have made the call too expensive before you saw the result?'}
  }
 }
 if(show.shown&&show.received>show.paid&&decision.good===false&&decision.action.type==='raise'){
  const target=decision.action.to,l=legal(v)
  if(l.canRaise&&Number.isSafeInteger(target)&&target>=l.min&&target<=l.max)
   return {key:'reads',invite:'Would a smaller bet work?',text:'You won after '+(v.current?'raising to ':'betting ')+target+'. Before seeing the outcome, which weaker hands would pay that much? Which stronger ones might fold?'}
 }
 if(!show.folded&&show.received<show.paid&&decision.good===true){
  return {key:price?'odds':'reads',invite:'Separate luck from the choice?',text:'You finished down, but the guide supported your last move at the time. Which hands could your opponent have had when you acted?'}
 }
}

export function reviewMoment(hand,m,now=Date.now()){
 try{
  if(!hand||hand.sim||hand.ended===false&&hand.mode==='night')return null
  const show=publicShowdown(hand.g)
  if(!show)return null
  const options=[]
  const decision=decisionMoment(hand,show)
  if(decision)options.push(decision)
  // Side pots have separate eligibility. Keep this brief prompt to single
  // pots, leaving multi-pot explanations to the detailed hand review.
  if(show.shown&&show.pots.length===1&&!show.folded){
   const pot=show.pots[0],best=i=>evaluate([...show.holes[i],...show.board])
   const hero=best(0),win=best(pot.winners[0])
   const rival=pot.eligible.filter(i=>i!==0).map(best).sort((a,b)=>compare(b,a))[0]
   if(!compare(evaluate(show.board),win)){
    options.push({key:'five',invite:'Why did the table tie?',text:'The five shared cards alone match the best hand. No private card improves them. What would a private card need to change?'})
   }else if(!compare(hero,rival)){
    options.push({key:'duel',invite:'Why did these hands tie?',text:'The two best fives match in value. Suits and a sixth card cannot break that tie.'})
   }else if(hero.rank===rival.rank&&[1,2,3,7].includes(hero.rank)){
    const first=hero.values.findIndex((n,i)=>n!==rival.values[i])
    if(first>=(hero.rank===2?2:1)){
     const a=hero.values[first],b=rival.values[first]
     options.push({key:'kicker',invite:'Which extra card decided it?',text:'The main ranks tied. The first different extra card, the kicker, decided it. Compare your '+rank(a)+' with the other hand’s '+rank(b)+'.'})
    }
   }
   if([5,8].includes(hero.rank)){
    const suit=hero.best[0][1]
    options.push({key:'flush',invite:'Which five symbols match?',text:'The five '+suits[suit]+' that count make '+(hero.rank===8?'a straight flush':'a flush')+'. Which came from the table?'})
   }
  }
  return options.map(x=>({...x,weight:priority(m,x.key,now)})).sort((a,b)=>b.weight-a.weight)[0]||null
 }catch{return null}
}

// Give one concrete point of reflection at the end of a session, including
// Poker Night. Prefer a relevant recent example to a generic tip.
export function sessionMoment(log,m,now=Date.now()){
 let pick=null
 for(const hand of (Array.isArray(log)?log:[]).slice(-8)){
  if(!Number.isSafeInteger(hand?.num)||hand.num<=0)continue
  const moment=reviewMoment(hand,m,now)
  if(moment&&(!pick||moment.weight>=pick.weight))pick={...moment,num:hand.num}
 }
 return pick
}
