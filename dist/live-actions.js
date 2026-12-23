// Connect a question about the current choice to the engine projection. This
// module never handles wagers. It explains a price or a hypothetical opponent.
import {evaluate} from './cards.js'
import {scenarios} from './hypotheses.js'
import {personas} from './bots.js'
import {shorthand,ranks} from './art.js'

const plan=(text,key='call',page=3,visual=null,topic='choice')=>({
 text,key,tool:page==null?null:{type:'study',page},visual,liveTopic:topic
})
const nextRound=['the first three shared cards','','','the fourth shared card','the final shared card','a comparison of the remaining hands']
const money=v=>v.free?'You can check and stay for free.':'You can call by adding '+v.call+' chips'+(v.call===v.players[0].stack?', all you have left.':'.')
const increase=v=>v.current?'raise':'bet'
function size(v,n){
 const verb=increase(v)
 if(!v.canRaise)return plan('You cannot '+verb+' here. '+money(v)+' Folding gives up this hand.','raise',null)
 const amount=Number.isSafeInteger(n)?n:v.min
 const limits=v.min===v.max?'The only available total is '+v.max+', all your chips for this round.':
  'Choose a total from '+v.min+' to '+v.max+' for this round.'
 if(amount<v.min||amount>v.max)return plan('You cannot '+verb+' to '+amount+' here. '+limits,'raise',null)
 const extra=amount-v.players[0].bet
 const lead=v.min===v.max?'':Number.isInteger(n)?'For that total, ':'For the smallest '+verb+', '
 return plan(limits+' '+lead+(lead?'put':'Put')+' in '+extra+' more to reach '+amount+'. That puts '+(v.pot+extra)+' in the middle before any responses. Unmatched chips come back.','raise',null)
}
function rivals(v,t){
 const index=personas.findIndex(p=>t.split(' ').includes(p.name.toLowerCase()))
 const name=index<0?'A rival':personas[index].name
 if(index>=0&&!v.players[index+1])return plan(name+' is not at this table. Whose cards do you mean?','range',null)
 if(index>=0&&v.players[index+1].folded)return plan(name+' folded, so those cards stay hidden. Only players still in can win.','range',null)
 const options=scenarios({players:[{cards:v.mine}],board:v.board})
 const example=options.find(item=>item.result==='lose')||options[0]
 if(!example)return plan('Their cards are hidden. We can only explore possibilities.','range',1)
 const row=(cards,label)=>{
  const hand=evaluate([...cards,...v.board])
  return {label:label+' · '+hand.name,cards:hand.best,highlight:hand.best.flatMap((c,i)=>cards.includes(c)?[i]:[])}
 }
 const label=example.result==='lose'?'That would put them ahead right now.':example.result==='tie'?'You would be tied on these cards.':'You would lead on the cards shown.'
 return plan('Their cards are hidden. '+name+' could hold '+example.cards.map(shorthand).join(' ')+'. '+label+' '+example.reason,
 'range',1,{title:'Hypothetical opponent',rows:[row(v.mine,'You'),row(example.cards,'Example')],note:'Highlighted cards come from each private hand.'},'opponent')
}
export function liveQuestion({t,f,q,v,prev,showdown}){
 if(q||showdown||v?.call==null||f.rejected||f.cards.length||/\b(yesterday|last hand|last decision|had i|if i had|what if id|earlier|won|lost|wouldve|would have|replay|recommend\w*|practi[cs]e|test me)\b/.test(t))return
 const before=prev?.liveTopic
 if(before==='choice'&&/^(?:why|explain that|what do you mean|how so|i still dont get it)$/.test(t)){
  return plan(v.free?'You already match the bet. Checking lets you wait without risking another chip.':
   'Look at the gap. The highest bet is '+v.current+'. You have '+v.players[0].bet+' in this round. '+money(v)+' Which is worth more to you here, keeping those chips or staying in?')
 }
 const options=/\b(my options|choices|legal (?:moves|actions)|what (?:else )?can i do|what are my moves|what now|what next|what do i do|what .*meant to do|what .*supposed to do|whose turn|how do i play this|what buttons?|which buttons?|my turn|brand new)\b/.test(t)
 if(/\bhow (?:can|do|could|would) i win\b/.test(t)&&!f.hands.length&&!f.suits.length&&!f.actions.length){
  const best=evaluate([...v.mine,...v.board])
  return plan('You win if everyone else folds, or if you show the strongest five cards at the end. Tied hands share the pot. You have '+best.detail.toLowerCase()+' right now. '+money(v)+' Which stronger hands are possible?', 'five',1)
 }
 if(options&&!f.hands.length&&!f.suits.length&&!f.colors.length&&!f.actions.length){
  const round=v.board.length?'There are '+v.board.length+' shared cards. ':'Your two cards are private. '
  return plan('It’s your turn. '+round+'The pot holds '+v.pot+' chips. '+money(v)+' Fold to leave this hand.'+
   (v.canRaise?' You can also '+increase(v)+' to '+v.min+(v.min===v.max?' (all-in).':' or more, up to '+v.max+'.'):' No raise is available.')+' You can ask what each choice means.')
 }
 if(/\b(?:cards?|both|which two)\b.*\b(?:keep|throw|discard|swap|give back)\b/.test(t)&&!/\b(if|imagine|instead|different|example)\b/.test(t))
  return plan('Keep both private cards. In Texas Hold’em there is no discard. By the end you can use both, one or neither to make your strongest five with the shared cards.','five',0)
 if((/\b(?:maya|theo|jules|nico|ivy)\b/.test(t)&&/\b(cards?|hand|holding|show|have|has|hold)\b/.test(t))||
   /\b(?:possible|example|sample|imagine|hypothetical)\b.*\b(?:opponent|other player|rival|them|her|him)\b/.test(t))return rivals(v,t)
 const named=t.match(/\bpair of (five|six|seven|eight|nine|ten|jack|queen|king|ace)\b/)?.[1]
 const myPair=!named||v.mine.some(c=>ranks[c[0]]?.toLowerCase()===named)
 if(myPair&&/\bpair\b/.test(t)&&/\b(?:i think|ive got|i have|good|strong|my|here|these)\b/.test(t)&&!f.compare&&f.hands.length===1){
  const h=evaluate([...v.mine,...v.board])
  const match=h.best.filter(c=>h.best.some(b=>c!==b&&c[0]===b[0]))
  if(named&&match.filter(c=>ranks[c[0]]?.toLowerCase()===named).length<2)return
  const text=h.rank===1?'The matching ranks are '+match.map(shorthand).join(' and ')+'. A pair beats high card. Another player could still have a stronger pattern or pair.':h.rank>1?'Your best pattern is stronger than one pair.':'No two ranks match yet.'
  return plan(h.detail+'. '+text+(v.board.length<5?' More cards can change that.':''),'pair',0,
   {title:'Your cards now',rows:[{label:h.name,cards:h.best,highlight:h.best.flatMap((c,i)=>match.includes(c)?[i]:[])}]},'pair')
 }
 const prospect=/\b(?:if i|could i|can i|when i|what happens|what about|how about|would i|what would|am i allowed|and if|how much (?:to|can i)|instead|what (?:does|will) .*cost)\b/.test(t)||
  before==='choice'&&/^(?:and |or )?(?:raise|fold|call|check|bet)(?: \d+)?$/.test(t)
 if(!prospect||!f.actions.length||/\b(pass|free|someone|opponent|another player|they|if he|if she|if everyone|without paying)\b/.test(t)&&!f.actions.includes('check')||f.compare||/\b(odds|probability|chance|bluff|left|already|better|should|sunk|win|why|what if everyone|explain|instead of|does .*mean)\b/.test(t))return
 if(f.actions.includes('call')&&f.actions.includes('raise')&&/\b(later|then|still|again|after|next)\b/.test(t)){
  const all=v.call===v.players[0].stack
  return plan(v.free?'There’s nothing to call. You can check. If someone bets behind you, you may get a chance to raise.':all?'This call would use your last '+v.call+' chips. You would be all-in and could not raise later.':
   'Calling matches the current price. You cannot raise on that same turn. A full raise behind you could reopen betting. A short all-in may not. '+(v.board.length<5?'A new round starts with the next shared cards if players can still bet.':'This is the final round.'))
 }
 if(f.actions.length!==1)return
 const action=f.actions[0]
 if(action==='call'){
  if(v.free)return plan('There’s nothing to call. Checking lets you stay in for free.')
  return plan('Calling adds '+v.call+' chips to the '+v.pot+' already in the pot. You would have '+(v.players[0].stack-v.call)+' left, with '+(v.pot+v.call)+' in the middle.'+
   (v.players[0].stack===v.call?' You would be all-in.':' If nobody adds more, play moves to '+nextRound[v.board.length]+'.'))
 }
 if(action==='check')return plan(v.free?'Yes. Checking is free. If someone bets after you, you can decide again.':
  'You cannot check. You still owe chips to match the current bet. '+money(v)+' Or fold to leave the hand.')
 if(action==='fold')return plan('Folding costs no more. You keep '+v.players[0].stack+' chips and give up your chance at this pot.'+(v.free?' You could also check for free and stay in.':''),'call',null)
 const n=t.match(/\b(?:raise|bet)(?: to)? (\d+)\b/)
 if(/\b(?:half|double|by|pot|times|percent)\b/.test(t))return
 return size(v,n?Number(n[1]):undefined)
}
