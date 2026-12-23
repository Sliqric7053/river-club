// An invitation replaces a coaching sentence, never a poker action. The exercise
// is computed again on submission, from the same public decision point.
import {evaluate,compare,improvements,deck} from './cards.js'
import {legal} from './engine.js'
import {skills,recordTransfer,guidance,prerequisite,reviewAt,seenTransfer} from './memory.js'
import {liveOpportunity,flushDraw} from './moments.js'
import {shorthand} from './art.js'
import {mini,teach,btn} from './ui.js'

const suits={h:'♥ Hearts',d:'♦ Diamonds',s:'♠ Spades',c:'♣ Clubs'}
const rank=c=>({T:'10',A:'Ace',Q:'Queen',K:'King',J:'Jack'})[c[0]]||c[0]
const frequency=(cs,i,x)=>cs.filter(c=>c[i]===x).length
const seen=v=>[...v.players[0].cards,...v.board]
const same=(v,key)=>{
 const b=v.board,p=v.players[0]
 return [key,...p.cards,...b,...(['call','odds','raise'].includes(key)?[v.current,p.bet,v.pot,p.stack,v.lastRaise]:[])].join('/')
}
const numeric=(n,unit='',step=1)=>[n,n+step,n>step?n-step:n+2*step].map(x=>x+unit)
const nextName={flop:'turn',turn:'river'}
function task(v,key){
 const p=v.players[0],b=v.board,cs=seen(v),l=legal(v),h=evaluate(cs)
 const [a,d]=p.cards
 const yn=(test,prompt,clue,why,focus)=>({choices:['Yes','No'],answer:test?'Yes':'No',prompt,clue,why,focus})
 const number=(answer,prompt,clue,why,unit='',step=1)=>({answer:answer+unit,choices:numeric(answer,unit,step),prompt,clue,why})
 switch(key){
 case 'suit':return {answer:suits[d[1]],choices:Object.values(suits),prompt:'Which suit is on your second private card (right)?',clue:'Look at its shape. Colour alone leaves two possibilities.',why:shorthand(d)+' carries the '+suits[d[1]]+' symbol. '+shorthand(a)+' is the left card.',focus:[d],tested:'Suit symbols'}
 case 'rank':{
  const correct=rank(d)
  return {answer:correct,choices:[...new Set([correct,rank(a),'King','Ace','9'])].slice(0,3),prompt:'What is the rank of your right-hand private card?',clue:'Read its number or letter. Ignore the suit.',why:shorthand(d)+' has the rank '+correct+'. Its symbol tells you the suit.',focus:[d],tested:'Reading a single rank'}
 }
 case 'pair':{
  const matches=cs.filter(c=>c[0]===a[0])
  return yn(matches.length>=2,'Does your left private card share its rank with any other visible card here?','Read the numbers or letters. Ignore the symbols.',matches.length>1?matches.map(shorthand).join(' and ')+' share a rank. Two of them make a pair.':shorthand(a)+' is the only '+rank(a)+' here.',matches)
 }
 case 'streets':if(b.length)return {answer:({3:'Flop',4:'Turn',5:'River'})[b.length],choices:['Flop','Turn','River'],prompt:'Which round are we playing?',clue:'Count just the shared cards. Three appeared together, then one at a time.',why:'There are '+b.length+' shared cards. Three means flop, four means turn and five means river.'};break
 case 'call':if(l.call&&l.call===v.current-p.bet&&v.players.some(player=>player.bet===v.current)){
  const n=number(l.call,'How many more chips would match the bet?','Subtract what you already put in this round from the biggest bet.',
   'The biggest bet is '+v.current+' and you have put in '+p.bet+'. The gap is '+l.call+' chips. The pot includes everyone’s contributions.','',Math.min(p.bet||l.call,l.call))
  if(v.pot!==l.call&&v.pot>0&&!n.choices.includes(String(v.pot)))n.choices[2]=String(v.pot)
  return {...n,tested:'Pot versus call'}
 }break
 case 'raise':if(l.canRaise&&l.min<l.max&&v.current)return number(l.min,'What is the smallest total you can raise to?','Add the last full increase to the current bet.','The price is '+v.current+'. The last full increase was '+v.lastRaise+', so you can raise to '+l.min+'.','',v.lastRaise);break
 case 'odds':if(l.call&&l.call<p.stack&&v.players.every(q=>q.total<=p.total+l.call&&(!q.total||q.stack||q.folded))){
  const total=v.pot+l.call,needed=Math.round(100*l.call/total)
  return number(needed,'If your call ends all betting, what share of the final pot pays for the call? Round to the nearest percent.','Divide the call by the pot including that call.','You add '+l.call+' to '+v.pot+'. Recovering '+l.call+' from '+total+' covers the call, about '+needed+'%. This is a price, not your chance of winning.','%',5)
 }break
 case 'five':if(b.length===5){
  const board=evaluate(b),better=compare(h,board)>0
  return yn(better,'Can your two private cards, used together or separately, improve on the shared five?','Compare the best five available to you with the middle row alone.','The board makes '+board.detail.toLowerCase()+'. '+(better?'Using '+h.best.filter(c=>p.cards.includes(c)).map(shorthand).join(' and ')+' gives you '+h.detail.toLowerCase()+'.':'You can play the board. No private card improves it.'),better?h.best:b)
 }break
 case 'order':if(cs.length>=5){
  const names=['High card','One pair','Two pair','Three of a kind','Straight','Flush','Full house','Four of a kind','Straight flush','Royal flush']
  const start=Math.max(0,Math.min(names.length-3,names.indexOf(h.name)-1))
  return {answer:h.name,choices:names.slice(start,start+3),prompt:'What is your strongest five-card pattern right now?',clue:'Check repeated ranks, then runs and matching suits. Count only five cards.',why:h.best.map(shorthand).join(' ')+' make '+h.detail.toLowerCase()+'. Only these five are needed.',focus:h.best}
 }break
 case 'flush':if(cs.length>=5){
  const suit=Object.keys(suits).sort((x,y)=>frequency(cs,1,y)-frequency(cs,1,x))[0]
  const matches=cs.filter(c=>c[1]===suit)
  return yn(matches.length>=5,'Can you pick five cards of one suit right now?','Count each symbol separately. You need five of the same symbol.','The largest group has '+matches.length+' cards of one suit ('+suits[suit]+'). '+(matches.length>=5?'That is enough.':'You need five.'),matches)
 }break
 case 'straight':if(cs.length>=5){
  // Looking for any run, including one hidden by a stronger category.
  const sorted=[...'A23456789TJQKA'],runs=sorted.slice(0,10).map((_,i)=>sorted.slice(i,i+5).map(r=>cs.find(c=>c[0]===r)))
  const best=runs.reverse().sort((x,y)=>y.filter(Boolean).length-x.filter(Boolean).length)[0].filter(Boolean)
  return yn(best.length===5,'Can you make five consecutive ranks right now?','Count an ace at either end. Skip repeated ranks.',best.map(shorthand).join(' ')+(best.length<5?' give you only '+best.length+' ranks in the closest run of five.':' form an unbroken run.'),best)
 }break
 case 'outs':case 'chance':if(nextName[v.street]){
  const n=deck().length-cs.length,better=improvements(cs).outs.length
  const why=better+' of the '+n+' unseen cards move you above '+h.name.toLowerCase()+'. That is about '+Math.round(100*better/n)+'%. You can improve and still lose.'
  return key==='chance'?number(Math.round(100*better/n),'What is the chance of a higher hand category on the '+nextName[v.street]+'? Round to the nearest percent.',better+' cards move you up a category. Divide by '+n+' unseen cards.',why,'%',4):number(better,'How many unseen cards move you to a stronger hand category on the very next card?','Count cards that improve the pattern. Ignore changes to just a kicker.',why)
 }break
 }
 return null
}

export function readTask(v,key,variant){
 try{
  if(v.actor!==0||v.result||v.players[0].folded||v.players[0].cards.length!==2||
    ({preflop:0,flop:3,turn:4,river:5})[v.street]!==v.board.length||!Object.hasOwn(skills,key))return null
  if(['odds','call','raise'].includes(key)&&(![v.pot,v.current,v.lastRaise,...v.players.flatMap(p=>[p.total,p.stack,p.bet])].every(x=>Number.isSafeInteger(x)&&x>=0)||v.players.reduce((n,p)=>n+p.total,0)!==v.pot))return null
  if(variant!=null&&variant!=='flush-draw')return null
  const t=variant?flushDraw(v,key):task(v,key)
  if(!t||!t.choices.includes(t.answer)||new Set(t.choices).size!==t.choices.length)return null
  const id=same(v,key),cut=[...id].reduce((n,c)=>n*31+c.charCodeAt(0)>>>0,7)%t.choices.length
  return {...t,id,key,choices:[...t.choices.slice(cut),...t.choices.slice(0,cut)]}
 }catch{return null}
}
// Continuing play declines the invitation without creating learner evidence.
// Keep the guide available on later streets, especially facing a new bet.
export function finishInvitation(s){
 if(s.sim||s.mode==='night')return
 s.readTaken=true
 s.lastReadHand=s.num
}
export function inviteRead(s,v,m,level,now=Date.now()){
 // Even think-first hands already have the original prediction prompt.
 if(![1,2].includes(level)||level===2&&s.num%2===0||s.ended||s.sim||s.mode==='night'||s.readTaken||v.actor!==0||v.result||
    m.preferences.intensity==='quiet'||s.num%3===0||s.num-s.lastReadHand<3)return null
 const last=m.events.findLast(e=>e.live||e.context?.startsWith('Live hand '))
 if(last&&now-last.at<90000)return null
 const spot=liveOpportunity(v)
 const costReview=m.events.findLast(e=>e.kind==='reason'&&e.key==='call'&&e.reflection)
 const askedAboutPrice=costReview?.reflection==='revisit'&&costReview.at>m.skills.call.lastSuccess&&now-costReview.at<86400000
 const order=['five','odds','raise','call','order','straight','flush','outs','chance','pair','streets','suit','rank']
 const candidates=order.filter(k=>{
  const a=m.skills[k]
  if(!a.introduced||!a.attempts||prerequisite(m,k)||guidance(m,k,now)>=4)return false
  if(k==='call'&&!v.players[0].bet&&a.state!=='reinforce'&&!askedAboutPrice)return false
  return v.board.length||['call','raise','odds'].includes(k)
 })
 const weight=k=>{
  const a=m.skills[k]
  const near=spot.pattern===k||k==='five'&&spot.shared||spot.draw&&['outs','chance'].includes(k)
  const timely=k==='call'&&spot.call&&(a.state==='reinforce'||askedAboutPrice)
  return (timely?16:near?6:0)+(reviewAt(a)&&reviewAt(a)<=now?10:0)+(a.state==='reinforce'?4:0)+(a.transferAttempts?0:2)-a.transferAttempts*.25
 }
 for(const key of candidates.sort((a,b)=>weight(b)-weight(a))){
  const draw=spot.draw&&['outs','chance'].includes(key)
  const t=readTask(v,key,draw?'flush-draw':undefined)
  if(t&&!seenTransfer(m,key,t.id)){
   const invitation=draw?'What could the next card change?':
    key==='call'?'Want to check the price here?':
    key==='five'?'Which five would you keep?':
    key==='flush'||key==='straight'?'Can you spot the pattern here?':
    m.skills[key].state==='reinforce'?'Try a fresh example here?':null
   return invitation?{...t,invitation}:t
  }
 }
 return null
}
export function answerRead(s,m,r,v,index,now=Date.now()){
 if(!r||s.sim||s.mode==='night'||s.ended||r.result||!Number.isInteger(index))return
 const t=readTask(v,r.key,r.variant)
 if(!t||t.id!==r.id||JSON.stringify(t.choices)!==JSON.stringify(r.choices)||!t.choices[index]||
   ['prompt','answer','clue','why'].some(k=>t[k]!==r[k])||seenTransfer(m,t.key,t.id))return
 const correct=t.choices[index]===t.answer
 r.result={correct,choice:t.choices[index]}
 const mistake=!correct&&t.key==='call'&&r.result.choice===String(v.pot)?'Pot versus call':
  !correct&&t.key==='suit'&&(/♥|♦/.test(t.answer)===/♥|♦/.test(r.result.choice))?'Suit versus colour':null
 recordTransfer(m,t.key,{id:t.id,valid:true,correct,assistance:r.help||0,confidence:r.confidence,
  tested:t.tested,misconception:mistake,context:'Live hand '+s.num+' · '+v.street+' · '+t.prompt},now)
}
export function readPanel(r,v){
 const done=r.result,spot=['suit','rank'].includes(r.key),chips=['call','raise','odds'].includes(r.key)
 const used=done||spot?r.focus:null
 const hand=chips||r.key==='streets'?'':'<h4>Your cards</h4>'+mini(v.players[0].cards,used)
 const board=v.board.length&&!spot&&!chips?'<h4>Shared cards</h4>'+mini(v.board,used):''
 const numbers=chips?
  '<p>'+teach('Pot '+v.pot+' · Your bet so far this round '+v.players[0].bet+' · Biggest bet '+v.current+' · You have '+v.players[0].stack+' left.'+(r.key==='raise'?' Last full increase '+v.lastRaise+'.':''))+'</p>':''
 const choose='<div class="lessonLinks">'+(r.help?'':btn('read:hint','Hint','textBtn'))+btn('read:show','Show me how','textBtn')+'</div>'
 const answers='<div class="lesson lessonOptions">'+r.choices.map((x,i)=>btn('read:'+i,x,'secondary option')).join('')+'</div>'
 const certainty=!done&&r.askConfidence?'<div class="segment">'+['low','high'].map((level,i)=>btn('read:'+level,i?'Confident':'Unsure',r.confidence===level?'selected':'','aria-pressed="'+(level===r.confidence)+'"')).join('')+'</div><small>Optional · How sure are you?</small>':''
 const result=done?'<p>'+teach(done.correct?'You picked '+r.answer+'.':done.choice?'You chose '+done.choice+'. Here it’s '+r.answer+'.':'Here it’s '+r.answer+'.')+'</p><p>'+teach(r.why)+'</p>':
  (r.help?'<p>'+teach(r.clue)+'</p>':'')+answers+choose
 return ['Your hand · Paused','<small>Optional practice · No chips move</small><h3>'+teach(r.prompt)+'</h3>'+hand+board+numbers+certainty+result+btn('close','Back to the table','primary full')]
}

