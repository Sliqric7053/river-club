import {deck,evaluate} from './cards.js'
import {act,advance,legal} from './engine.js'
import {mini,teach} from './ui.js'

const amount=n=>Number.isSafeInteger(n)&&n>=0
const names={preflop:'Before the flop',flop:'Flop',turn:'Turn',river:'River'}

// Copy the minimum public fields into a new scenario. In particular we never
// get opponents' cards, the shoe, future board, actual result or session seed.
export function publicState(v){
 if(v?.actor!==0||!Array.isArray(v.players)||v.players.length<2||v.players.length>6||
    !Array.isArray(v.board)||({preflop:0,flop:3,turn:4,river:5})[v.street]!==v.board.length||
    ![v.pot,v.current,v.lastRaise,v.dealer].every(amount)||v.dealer>=v.players.length||
    v.players[0]?.cards?.length!==2)throw Error('Decision unavailable')
 const mine=[...v.players[0].cards]
 evaluate([...mine,...v.board])
 const players=v.players.map(({stack,bet,total,folded,acted},i)=>{
  if(![stack,bet,total].every(amount)||bet>total)throw Error('Invalid chips')
  return {stack,bet,total,folded:!!folded,acted:!!acted,cards:i?[]:mine}
 })
 if(!players[0].stack||players[0].folded||players[0].bet>v.current||
    players.filter(p=>!p.folded).length<2||players.reduce((s,p)=>s+p.total,0)!==v.pot)throw Error('Invalid decision')
 return {players,actor:0,board:[...v.board],dealer:v.dealer,street:v.street,
  pot:v.pot,current:v.current,lastRaise:v.lastRaise,history:[]}
}

// Same possible deals for each action. Never seed from real private information.
// With only one other player on the river, enumerate all 45 choose 2 holdings.
function* possibilities(g,others){
 const own=g.players[0].cards
 const remaining=deck().filter(c=>!own.includes(c)&&!g.board.includes(c))
 if(others===1&&g.street==='river'){
  for(let i=0;i<remaining.length;i++)for(let j=i+1;j<remaining.length;j++)yield [remaining[i],remaining[j]]
  return
 }
 let seed=1275395
 for(const c of own.join('')+g.board.join(''))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0
 const n=2*others+5-g.board.length
 // Partial Fisher-Yates. Fixed sample allows a repeatable comparison.
 for(let trial=0;trial<600;trial++){
  const pool=remaining.slice()
  for(let i=0;i<n;i++){
   seed=seed+0x6D2B79F5|0
   let z=Math.imul(seed^(seed>>>15),1|seed)
   z^=z+Math.imul(z^(z>>>7),61|z)
   const j=i+Math.floor(((z^(z>>>14))>>>0)/4294967296*(pool.length-i))
   ;[pool[i],pool[j]]=[pool[j],pool[i]]
  }
  yield pool
 }
}

function callThrough(g,a){
 const h=publicState(g)
 act(h,a)
 while(h.actor!==-1)act(h,{type:legal(h).call?'call':'check'})
 return {state:h,action:a,cost:g.players[0].stack-h.players[0].stack,up:0,flat:0,down:0,net:0}
}

// Models a single, explicit response policy, never a forecast of the real
// opponents. Active players call/check and everyone checks on later streets.
// The engine resolves side pots, split pots and odd chips on every completion.
export function compareLines(v,a={}){
 const g=publicState(v)
 const l=legal(g)
 const options=[callThrough(g,{type:l.check?'check':'call'})]
 if(l.canRaise){
  const to=['bet','raise'].includes(a?.type)&&Number.isSafeInteger(a.to)&&a.to>=l.min&&a.to<=l.max?a.to:l.min
  options.push(callThrough(g,{type:'raise',to}))
 }
 const others=g.players.filter(p=>!p.folded).length-1
 let trials=0
 for(const pool of possibilities(g,others)){
  const board=[...g.board,...pool.slice(2*others,2*others+5-g.board.length)]
  for(const branch of options){
   let i=0
   const players=branch.state.players.map((p,j)=>{
    if(!j||p.folded)return {...p}
    const cards=pool.slice(i,i+2)
    i+=2
    return {...p,cards}
   })
   const h={...branch.state,players,board,street:'river'}
   advance(h)
   const gain=h.players[0].stack-g.players[0].stack
   branch.net+=gain
   if(gain>0)branch.up++
   else if(gain<0)branch.down++
   else branch.flat++
  }
  trials++
 }
 return {trials,others,exact:others===1&&g.street==='river',lines:options.map(({state,action,cost,up,down,flat,net})=>
  ({action,cost,up,down,flat,net,pot:state.pot}))}
}

const escaped=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pct=(n,total)=>Number((n*100/total).toFixed(1))+'%'
const choice=(g,a)=>a.type==='raise'?(g.current?'Raise to ':'Bet ')+a.to:a.type==='call'?'Call '+legal(g).call:'Check'
export function reflection(v,action,label){
 try{
  const g=publicState(v),mine=g.players[0],l=legal(g)
  const {trials,others,exact,lines}=compareLines(g,action)
  const ready=lines[0],price=ready.cost
  const atRisk=price&&ready.pot===g.pot+price&&g.players.every(p=>p.total<=mine.total+price)
  const fee=atRisk?' If nobody adds more, you need an average share of '+price+' out of '+ready.pot+' ('+pct(price,ready.pot)+') to break even.':''
  const stake=l.check?'Checking also costs zero and keeps you in.':('Calling adds '+l.call+' to stay in.'+fee)
  const pressure=lines[1]?(g.players.slice(1).every(p=>p.folded||p.stack>0)?
   'If everyone folds to your bet, you pick up the existing '+g.pot+'. What weaker hand would pay you? What stronger hand might fold?':
   'Someone is already all-in. You cannot make them fold. Which other players could still call?'):'No further raise is available.'
  const namesOfActions={sb:'small blind',bb:'big blind',call:'call',check:'check',fold:'fold',bet:'bet',raise:'raise',refund:'refund'}
  const history=Array.isArray(v.history)?v.history.filter(e=>e.street===v.street&&Object.hasOwn(namesOfActions,e.type)&&amount(e.seat)&&e.seat<g.players.length&&amount(e.amount)):[]
  const lead=history.map(e=>'<div class="line"><span>'+(e.seat?'Seat '+(e.seat+1):'You')+'</span><span>'+teach(namesOfActions[e.type])+(e.amount?' · '+e.amount+' chips':'')+'</span></div>').join('')
  const movement=o=>{
   const requested=o.action.type==='raise'?o.action.to-mine.bet:o.cost
   const refund=requested-o.cost
   const paid=refund>0?'Put in '+requested+'. Unmatched '+refund+' comes back, so '+o.cost+' is at risk.':
    requested?'Add '+requested+' chips.':'No more chips needed.'
   return teach(paid+' The pot reaches '+o.pot+' if everyone stays.')
  }
  const show=lines.map(o=>'<div class="note"><strong>'+choice(g,o.action)+'</strong>'+movement(o)+
   '<div class="line">Gain '+pct(o.up,trials)+' · Even '+pct(o.flat,trials)+' · Lose '+pct(o.down,trials)+'</div><small>Average chip change '+(o.net>0?'+':'')+(o.net/trials).toFixed(1)+'</small></div>').join('')
  return '<small>'+names[g.street]+' · You chose '+escaped(label)+'</small>'+
   '<h4>What you knew</h4>'+mini(mine.cards)+(g.board.length?'<small>Shared cards</small>'+mini(g.board):'')+
   '<p>'+teach(evaluate([...mine.cards,...g.board]).detail+'. '+others+(others===1?' opponent':' opponents')+' left. You held '+mine.stack+' chips. The pot was '+g.pot+'. '+(l.check?'':stake))+'</p>'+
   (lead?'<details><summary>Chips moved this round</summary>'+lead+'</details>':'')+
   '<h4>What if?</h4><p>'+teach(l.check?'Folding costs zero more. '+stake+' Folding gives up this pot.':'Folding costs zero more. You give up a chance at the pot. Earlier chips stay in it.')+'</p>'+
   '<p>'+teach(pressure)+'</p><h4>Hypothetical outcomes</h4>'+
   '<p>'+teach(exact?'All '+trials+' possible hands for one opponent, each equally likely.':trials+' sample deals with random opposing cards'+(g.street==='river'?'.':' and random remaining shared cards.'))+
   ' '+teach('Everyone still in calls or checks. No more bets follow.')+'</p>'+
   show+'<small>Gain, even and lose compare your ending stack to the chips you had at this decision. Ties and separate pots count. Percentages are rounded.</small>'+
   '<p>Real opponents can fold, raise or keep only stronger hands. A higher average in this example depends on these assumptions. One result cannot tell you which choice was best.</p>'
 }catch{return '<p>The public decision record is incomplete. No comparison was made.</p>'}
}

// A prompt about the stated reason is not evidence of a recurring weakness.
// Unknown text remains a note. No scoring or outcome input belongs here.
export function reasoning(v,action,text){
 try{
  const g=publicState(v),l=legal(g)
  const s=String(text||'').toLowerCase().replace(/[’']/g,'').slice(0,600)
  if(/\b(won|lost|winning|losing|i win|i lose)\b/.test(s))return 'Set the result aside. What price and possible opposing hands did you see before you acted?'
  if(/\b(already|committed|invested|put in|spent|my money|my chips back)\b/.test(s))
   return 'Chips already in the pot belong to the pot. '+(l.check?'How does checking for free change your choice?':'Would you pay '+l.call+' now if someone else had put those earlier chips in?')
  if(/\b(draw|next card|improve|outs|hit my|another card)\b/.test(s))
   return g.street==='river'?'All five shared cards are out. Which hands can your current five beat?':'Getting a better hand and winning are different. Could that same card help another player more?'
  if(/\b(bluff|bluffing|folds|make them fold)\b/.test(s))
   return action?.type==='raise'?'Which stronger hand might fold to your size, and which might call?':'What previous action makes a bluff plausible? Which strong hand might act the same way?'
  if(/\b(position|last to act|go first)\b/.test(s))return 'Who still has chips and can act after you? Would you choose differently if everyone had acted?'
  if(/\b(price|pot odds|cost|cheap|expensive|odds|afford)\b/.test(s))return l.check?'Checking costs nothing here. Which weaker hand might pay a bet?':'You considered the price. It was '+l.call+' to call with '+g.pot+' in the pot. Could someone raise after you?'
  if(/\b(pair|ahead|strong|best hand|strongest|high card)\b/.test(s))return 'Name one hand that could beat yours and one weaker hand that could continue. Does that change the price you would pay?'
 }catch{}
 return ''
}
// A response to a learner's stated reason, separate from the action and pot.
// Restrict feedback to observable evidence. No inference of long-term mistakes.
export function examineReason(v,action,text){
 const fallback={reflection:'unclear',skill:'reads',feedback:'I saved your reason. Which cards or chip amounts made the difference for you?'}
 try{
  const g=publicState(v)
  const l=legal(g),p=g.players[0]
  const words=String(text||'').toLowerCase().replace(/[’']/g,'').slice(0,600)
  const reply=(skill,feedback,reflection='unclear')=>({skill,feedback,reflection})
  const risk=feedback=>reply('call',feedback,'revisit')
  if(!words.trim()||/\b(unsure|no idea|i don?t know|guessing|idk)\b/.test(words))
   return reply('call',l.check?'Start with the free option. You can check and stay in. What would betting achieve?':'Start with the price. It costs '+l.call+' to stay in. What might make paying it worthwhile?')
  if(action.type==='call'&&!/\b(not|dont|doesnt|never|isnt)\b/.test(words)){
   const stated=words.match(/\b(?:i (?:need to |must |have to )?call|the call is|i owe) (\d{1,8})\b/)
   const potClaim=/\b(?:match|call|pay) (?:the |this |whole |entire )*pot\b(?! odds)/.test(words)
   if(potClaim||stated&&Number(stated[1])===g.pot&&g.pot!==l.call){
    const limit=l.call<g.current-p.bet?' Your remaining stack caps the call at '+l.call+'.':''
    const price=g.players.some(player=>player.bet===g.current)?'The biggest bet this round is ':'The required amount this round is '
    return risk('The pot holds '+g.pot+' from everyone. '+price+g.current+' and you have put in '+p.bet+'.'+
      ' The gap is '+(g.current-p.bet)+'.'+limit+' Which amount do you still need to add?')
   }
   if(stated&&Number(stated[1])!==l.call)return risk('It costs '+l.call+' to call here. Check your contribution this round against the highest bet. How much is left to match?')
  }
  const spent=/\b(already|committed|invested|put in|spent|my money|chips back|too much in|sunk)\b/.test(words)
  if(spent&&/\b(ignore|irrelevant|doesnt matter|shouldnt matter|wont chase|cant get|not because|dont count|forget)\b/.test(words))
   return reply('call','You separated earlier chips from this choice. '+(l.check?'Checking now costs nothing.':'Compare the new cost of '+l.call+' with the '+g.pot+' already in the pot.'),'considered')
  if(spent&&action.type==='call'&&!/\b(price|odds|cheap|pot size|worth)\b/.test(words))
   return risk('Earlier chips stay in the pot either way. Imagine someone else put them in. Would you still pay '+l.call+' to see what happens?')
  if(action.type==='fold'&&l.check)return risk('You can check and stay in for free. What risk would folding avoid right now?')
  if(/\b(guarantee\w*|always wins?|cant lose|must win)\b/.test(words)){
   return reply('reads','Before treating it as certain, try to build a hand that could tie or beat yours. Which cards can you rule out?','revisit')
  }
  if(/\b(draw|next card|another card|outs?|hit my|improve)\b/.test(words)&&g.street==='river')
   return reply('streets','The river is already down. No more cards are coming. Which hands can your five beat now?','revisit')
  const price=words.match(/\b(?:price is|call(?:ing)? costs?|costs? me|pay|call for|costs?)\s+(\d{1,8})\b|\b(\d{1,8})\s+(?:chips? )?to call\b/)
  if(price&&action.type==='call'&&Number(price[1]||price[2])!==l.call)
   return risk('Check the amount. The highest bet is '+g.current+' and you have put in '+p.bet+' this round. Matching it costs you '+l.call+(l.call<g.current-p.bet?' because that is all you have left.':'.'))
  if(/\b(pot odds|price|cost|cheap|expensive|odds|worth it|to call|afford)\b/.test(words)){
   const known=price&&Number(price[1]||price[2])===l.call
   const compare=known||/\b(against|compared|relative|versus|vs|pot odds|into|because)\b/.test(words)
   return reply('odds',l.check?'Checking costs nothing. What would you gain from a bet?':
    (known?'You got the call price right. ':'')+'It was '+l.call+' to call with '+g.pot+' in the pot. '+(g.players.some((q,i)=>i&&!q.folded&&q.stack&&(!q.acted||q.bet<g.current))?'Could someone behind you raise?':'Which opposing hands would make that price worthwhile?'),compare?'considered':'unclear')
  }
  if(/\b(weaker|worse|smaller)\b/.test(words)&&/\b(call|pay|stay)\b/.test(words)&&action.type==='raise')
   return reply('reads','You thought about who might pay. Name a weaker hand that could call '+action.to+' and a stronger one that might raise.','considered')
  const clue=reasoning(v,action,words)
  if(!clue)return fallback
  const key=/\b(draw|outs?|improve|next card)\b/.test(words)?'outs':/\b(position|last to act|go first)\b/.test(words)?'position':'reads'
  return reply(key,clue)
 }catch{return fallback}
}
