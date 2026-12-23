// A study is disposable. Only the player's public information crosses this
// boundary. The lesson never advances the deal, changes a bet, or awards XP.
import {scenarios} from './hypotheses.js'
import {decisionLesson} from './decision.js'
import {lesson} from './visual-coach.js'
import {legal} from './engine.js'
import {deck,evaluate,improvements} from './cards.js'
import {shorthand,cardName} from './art.js'

export function pricing(v,to){
 const l=legal(v),p=v.players[0],call=l.call
 const capped=call<v.current-p.bet
 const covered=capped?v.players.reduce((n,q)=>n+Math.min(q.total,p.total+call),0):v.pot
 const after=covered+call
 const extra=to==null?0:to-v.current
 const cost=call+extra
 return {pot:v.pot,call,after,extra,cost,left:p.stack-cost,total:after+extra,capped,to}
}
// A separately labelled worked example, available even if this hand checks through.
const worked={current:88,pot:308,lastRaise:88,actor:0,players:[{bet:0,stack:910},{bet:88,stack:822}]}
export function costView(t){
 const v=t.sample?worked:t.v
 const l=legal(v),p=pricing(v),half=v.current+Math.round(p.after/2),pot=v.current+p.after
 const choices=[{name:l.call?'Call':'Check',to:null},{name:'½ pot',to:half},{name:'Pot',to:pot}]
 const targets=choices.filter(a=>a.to===null||l.canRaise&&a.to>=l.min&&a.to<=l.max)
 if(l.canRaise&&targets.length<3&&!targets.some(a=>a.to===l.max))targets.push({name:'All-in',to:l.max})
 return {targets,...pricing(v,targets[t.size]?.to)}
}
export function study(v){
 const base=lesson({g:v}),hands=scenarios(v)
 const seen=[...v.players[0].cards,...v.board]
 const d=seen.length===5||seen.length===6?improvements(seen):null
 return {...base,v,read:decisionLesson(v),hands,index:0,answers:{},seen:new Set(),quiz:Math.floor(Math.random()*hands.length),size:0,topic:0,
  draw:d?.outs.length?{...d,all:deck().filter(c=>!seen.includes(c)),choice:0}:null,sample:false}
}
export function projection(ui){
 const t=ui.teaching,k=ui.page
 if(!t)return {}
 const h=t.hands[t.index],answer=t.answers[t.index]
 if(k===1||k===2){
  const guess=k===2&&!answer
  return {h,guess,answer,selected:guess?null:[...h.hero,...h.board],links:guess?[]:h.links}
 }
 if(k===3)return {price:costView(t)}
 if(k===4&&t.draw){
  const {choice,outs}=t.draw
  const next=outs[choice]
  const hand=evaluate([...t.v.board,...t.v.players[0].cards,next])
  return {next,selected:hand.best,hand}
 }
 if(k===5)return {topic:t.topic}
 return {selected:[...t.focus,...t.board]}
}
export function turnPage(ui,k){
 const t=ui.teaching
 if(k===4&&!t.draw)k=0
 if(k===1)t.index=Math.max(0,t.hands.findIndex(h=>h.result==='lose'))
 if(k===2){
  const n=t.hands.length
  const indices=Array.from({length:n},(_,i)=>(i+t.quiz)%n)
  t.index=indices.find(i=>!t.seen.has(i))??t.quiz
  t.quiz=(t.index+1)%n
 }
 if(k===3){t.size=0;t.sample=false}
 ui.page=k
}
export function studyCopy(ui){
 const t=ui.teaching,k=ui.page,{h,guess,answer,price,hand,next}=projection(ui)
 if(h){
  const final=t.v.board.length===5
  const title=guess?'Which hand ranks higher now?':h.result==='tie'?(final?'Split pot':'Level for now'):h.result==='win'?(final?'You win':'You lead'):(final?'They win':'They lead')
  const reaction=k===2&&answer&&answer!=='shown'?(answer===h.result?'Correct. ':'Look again. '):''
  return [reaction+title,guess?'Compare your cards with '+h.cards.map(shorthand).join(' ')+'. Use only the cards you see.':h.reason]
 }
 if(price){
  const {call,after,cost,extra,left,total}=price
  const basis=t.sample?'Maya bet 88 into 220.':t.read.read+' '+t.read.price
  if(!extra)return [t.sample?'Worked example':'Your price',basis+(t.sample?' Calling makes 396. You need 22.2% to break even if this ends the betting.':'')]
  const ratio=extra*2===after?'half':extra===after?'all':(100*extra/after).toFixed(1)+'%'
  return [(price.to>price.extra?'Raise to ':'Bet ')+price.to+' · '+(price.to===cost?left+' left':cost+' more'),(call?'Match '+call+', then add ':'Add ')+extra+' ('+ratio+' of '+after+'). The pot becomes '+total+'.']
 }
 if(hand){
  const d=t.draw
  if(d.hypothetical)return ['Possible next card',shorthand(next)+' would give you '+hand.detail.toLowerCase()+'. This is one possibility, not a prediction.']
  return [d.outs.length+' of '+d.all.length+' · '+(d.next*100).toFixed(1)+'%',shorthand(next)+' gives you '+hand.detail.toLowerCase()+'. These cards improve your hand category next. They can help others too.']
 }
 if(k===5)return [['Position','Possible hands','Bluffing'][t.topic],[t.read.position,t.read.ranges,t.read.bluff][t.topic]]
 return [t.title,t.body]
}

export function reference(ui){
 const t=ui.teaching,{h,price,next}=projection(ui)
 let prefix=''
 if(h)prefix='Hypothetical hand. '+h.cards.map(cardName).join(' and ')+'. '
 if(price)prefix=(t.sample?'Worked example. ':'Preview. ')+'Current pot '+price.pot+'. '+(price.call?'After calling '+price.call+', '+price.after+(price.capped?' eligible':'')+'. ':'')
 if(next)prefix='Possible next card. '+cardName(next)+'. '
 return prefix+studyCopy(ui).join('. ')+(price&&price.to!==price.cost?' '+price.left+' left.':'')
}
export function studyDock(ui,btn){
 const t=ui.teaching,k=ui.page,{h,guess,price}=projection(ui)
 const [title,copy]=studyCopy(ui)
 const key=(a,name,on=false,attr='')=>btn(a,name,'step'+(on?' isOn':''),'aria-pressed="'+on+'" '+attr)
 const nav=(i,label)=>key('teach:'+i,label,i===k)
 const strip=html=>'<div class="steps">'+html+'</div>'
 const end=btn('teach:off','Done','step done')
 let action='',tabs=''
 if(h){
  action=guess?['win','tie','lose'].map((res,i)=>btn('guess:'+res,['Me','Tie','Them'][i],'step')).join('')+btn('reveal','Show me','step'):
   t.hands.map((hand,i)=>key('case:'+i,hand.cards.map(shorthand).join(''),i===t.index,'aria-label="'+hand.cards.map(cardName).join(' and ')+'"')).join('')
  tabs=nav(0,'My hand')+nav(1,'Threats')+(guess?btn('ranks','Rankings','step'):nav(2,'Example'))+end
 }else if(price){
  action=price.targets.map(({name},i)=>key('math:'+i,name,t.size===i)).join('')+key('sample',t.sample?'Live price':'88 example',t.sample)
  tabs=nav(0,'My hand')+nav(5,'Strategy')+btn('coach','More','step')+end
 }else if(k===4){
  const d=t.draw
  action=btn('out:-1','Previous','step',d.outs.length<2?'disabled':'')+btn('hand','All odds','step')+btn('out:1','Next card','step',d.outs.length<2?'disabled':'')
  tabs=nav(0,'My hand')+nav(1,'Threats')+nav(3,'Price')+end
 }else if(k===5){
  action=['Position','Range','Bluff'].map((a,i)=>key('topicStudy:'+i,a,t.topic===i)).join('')
  tabs=nav(0,'My hand')+nav(1,'Threats')+nav(3,'Price')+end
 }else{
  action=nav(0,'My hand')+nav(1,'Threats')+nav(3,'My price')
  tabs=btn('talk','Ask coach','step')+btn('moreStudy','More','step')+end
 }
 return '<div class="teaching lab"><div class="tip"><b>'+title+'</b> '+copy+'</div>'+strip(action)+strip(tabs)+'</div>'
}
