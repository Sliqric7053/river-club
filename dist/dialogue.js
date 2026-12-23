// Route the parsed question using the active teaching context. The only
// evidence sources here are a public view, a validated question, an earlier
// public snapshot, and results the game has already made public.
import {liveQuestion} from './live-actions.js'
import { evaluate, deck } from './cards.js'
import { terms } from './reference.js'
import { visibleRows } from './course.js'
import { skills } from './memory.js'
import { shorthand, suits, cardName, symbol, ranks } from './art.js'
import { outcomeReply } from './showdown.js'
import { relations } from './relations.js'

const send=(text,key,tool=null,visual=null)=>({text,key,tool,visual})
const practice=key=>({type:'practice',key})
const study=page=>({type:'study',page})
const lessonCard=(cards,label,i)=>({title:'Look at the corner',rows:[{cards,label,highlight:[i]}]})
function commands({t,prev,key,q,focus,v,f,term}){
  if(f.rejected&&term&&terms[term])return send(terms[term],key)
  if(/\b(?:do not|dont|never|stop)\s+(?:quiz|test|teach|practice|show|remind|explain)\b/.test(t))return send('We can leave that here. What would help instead?',key)
  if(/\b(?:guidance|coach|coaching|hints?|help|prompts?|advice|talk|explanations?)\b/.test(t)&&!/\b(?:let me try|test|practice|practise|poker night|play without|give me a|quiz)\b/.test(t)){
    const value=/\b(adaptive|auto|automatic|normal|usual|back to)\b/.test(t)?'auto':
      /\b(less|fewer|reduce|quieter|back off|cut down)\b/.test(t)?'less':
      /\b(more|increase|extra|turn on|turn up|guide me|step by step)\b/.test(t)?'more':
      /\b(off|quiet|no|stop|mute|silent|disable)\b/.test(t)?'off':null
    if(value)return send('Use the button below to change how often I step in. You can still ask questions.',key,{type:'guidance',value})
  }
  if(/\b(later|tomorrow|next time|next session|another day|in a few days)\b/.test(t)&&/\b(revisit|review|recall|practi[cs]e|test|quiz|ask|schedule|remind|try|again|remember)\b/.test(t)){
    if(!prev&&!q&&!focus)return send('Which skill would you like to revisit?',key)
    return send('Save a short review of '+skills[key].title.toLowerCase()+' in the app. It will be due tomorrow, or sooner if already scheduled.',key,{type:'later',key})
  }
  if(/\b(?:how (?:do|can) i (?:start|play)|teach me to play)\b/.test(t)&&!f.hands.length&&!q||/\b(?:start|begin) (?:it |all |from |over )?(?:over|again|zero|scratch|the beginning)\b/.test(t)||/\b(?:back to (?:the )?basics|teach me poker|new to poker|beginner lesson)\b/.test(t)||
     !prev&&!q&&/\b(?:never (?:seen|used|touched|held|played)|eli5|like im|no idea|completely lost|explain .*from scratch)\b/.test(t)){
    return send('Start with one card. On 9♥ the number 9 is its rank. The ♥ symbol is its suit, hearts. You can watch before trying anything. Your progress stays saved.','suit',practice('suit'),lessonCard(['9h'],'Nine of hearts',0))
  }
  if(/\b(?:yes|sure|ok|okay|yeah|lets go|go on|i want to|try it)\b/.test(t)&&prev?.tool?.type==='practice'&&!focus&&t.split(' ').length<=4&&!f.simpler){
    return send('Try a fresh example of '+skills[prev.key].title.toLowerCase()+'. Help is available before you answer.',prev.key,prev.tool)
  }
  if(!prev&&!q&&(/\b(?:mean by that|about (?:this|that) one|what does (?:this|that|it) mean|which one|is it|are they)\b/.test(t)&&!focus&&!f.hands.length||/^(why|what|what about that|can you explain|show me that again)$/.test(t)))return send('Which part do you mean, the cards or a betting choice?',key)
}
function decisions({t,v,priorDeal,priorAdvice,f,q,prev}){
  const discussed=prev?.atDecision
  const reason=discussed&&/^(?:but |and |so )?(?:why\b|how come|what (?:do you|did you) mean|explain|what about|i still|what if i|how could i)/.test(t)
  const adviceQuestion=/\b(?:why|explain)\b.*\b(?:recommend\w*|advice|suggest\w*|tell me|say|did i|did you)\b.*\b(?:fold\w*|call\w*|rais\w*|check\w*|bet\w*)\b/.test(t)
  if(priorDeal&&!q&&(reason||adviceQuestion)&&!/river (?:was|were)|if the|change the|instead of the|her hand|his hand/.test(t)){
    const a=priorAdvice()
    if(a){
      const what={fold:'folding',raise:'raising the price',check:'checking',call:'calling'}[a.type]
      const text=reason?(discussed==='price'?a.threat+' '+a.reason:a.risk+' '+(a.type==='fold'?
         'Calling could still make sense if enough weaker hands would bet. Which weaker hand can you name?':
         'Would the price look different if you expected a raise behind you?')):
         'At that point the guide leaned toward '+what+'. '+a.reason+' A good decision can lose and a poor one can win. The price and possible hands matter before you see the result.'
      return {...send(text,'odds',{type:'replay'}),atDecision:reason&&discussed!=='price'?'price':'reason'}
    }
  }
  const retrospective=/\b(?:won|would have|wouldve|lost|losing|win|lose|lucky|unlucky|result|outcome|luck)\b/.test(t)&&
    /\b(?:worth|recommend\w*|played|right|wrong|good|bad|smart|decision|should|advice|mistake|poor|correct|fold\w*|call\w*|rais\w*|lucky|unlucky|luck)\b/.test(t)
  if(retrospective){
    const was=priorDeal
    const detail=was?.call==null?'I can’t rate that particular choice without the decision-time information. ':
      'When you decided, the pot held '+was.pot+'. '+(was.free?'You could check for free. ':'Calling cost '+was.call+' more. ')+
      'Your cards were '+was.mine.map(shorthand).join(' ')+(was.board.length?', with '+was.board.map(shorthand).join(' ')+' shared. ':'. ')
    const lesson='A good decision can lose and a poor one can win. Judge the price and the hands a rival could have held using only what you knew then.'
    return {...send(detail+lesson,'odds',was?{type:'replay'}:practice('odds')),atDecision:was?'summary':null}
  }
  if(/\b(?:without (?:showing|revealing|turning|a showdown|showdown)|(?:everyone|all|others|rivals|opponents)\b.{0,30}\bfolds?\b|win .*face down)\b/.test(t)){
    return send('If everyone else folds, you win the pot immediately without showing your cards. With two or more players still in after the last bet, compare their best five at showdown.','duel',practice('duel'))
  }
  if(/\b(?:pass|stay|call|continue|see .*card)\b.*\b(?:free|paying|no cost|zero)\b/.test(t)){
    return send('Checking costs nothing when you owe nothing. If someone bets more than you have put in, you cannot pass for free. Call to match the difference or fold to leave.'+(v?.call?' Here a call costs '+v.call+' more.':''),'call',v?study(3):practice('call'))
  }
  if(/\b(?:have to|need to|when|must)\b.*\b(?:reveal|show|turn over)\b.*\b(?:my |your )?cards?\b/.test(t))return send('Keep your cards face down while others play. At showdown, turn both cards face up to claim a pot at a live table. When everyone else folds, you win without showing.','etiquette',practice('etiquette'))
  if(f.actions.length>=2&&f.compare&&!/should i|would you/.test(t)){
    const roles={check:'Check to stay for free when there is nothing to match.',call:'Call to pay the gap up to the bet, or your remaining chips if those are fewer.',fold:'Fold to leave the hand and give up the pot.',bet:'Bet to put in the first voluntary chips on this round.',raise:'Raise to increase the price everyone else faces.'}
    const here=!v||v.call==null?'':v.free?' Here you can check.':' Here a call costs '+v.call+' more.'
    return send(f.actions.map(a=>roles[a]).join(' ')+here,'call',v?study(3):practice('call'))
  }
  if(q)return
  if(v?.call!=null&&/\b(call|calling)\b/.test(t)&&/\b(left|remain\w*|behind|after|end up|stack)\b/.test(t)){
    if(v.free)return send('There is no amount to call. Checking keeps all '+v.players[0].stack+' chips in your stack.','call',study(3))
    return send('Your stack is '+v.players[0].stack+'. A call costs '+v.call+', leaving '+(v.players[0].stack-v.call)+' chips. The pot immediately after the call would be '+(v.pot+v.call)+'. Other players may still act.','call',study(3))
  }
  if(v?.call!=null&&/\b(?:come from|pay|paying|worth (?:it|staying|calling)|help me decide|owe|price|cost to stay|where did|work out the call)\b/.test(t)&&!/define|what (?:does|is)|already|before|paid|invest/.test(t)){
    const n=Number(t.match(/\b\d+\b/)?.[0])
    if(n===v.pot&&n!==v.call)return send('The pot holds '+v.pot+' chips. That includes all the bets so far, even those from players who folded. '+(v.free?'You can check for free.':'Calling now costs '+v.call+' more.'),'pot',study(3))
    if(n&&n!==v.call&&n!==v.current)return send('Which amount do you mean? The pot is '+v.pot+' and the current price to continue is '+v.call+'.','call',study(3))
    const now=v.free?'You owe nothing. Checking is free.':'The current bet is '+v.current+'. You already have '+v.players[0].bet+' in this round.'+(v.players[0].stack<v.current-v.players[0].bet?' Only '+v.call+' chips remain in your stack.':' The gap is '+v.current+' − '+v.players[0].bet+' = '+v.call+'.')+' Calling costs '+v.call+' more.'
    return send(now+' The pot holds '+v.pot+'. What hands could a rival be playing at this price?','call',study(3))
  }
  if(/\b(?:already|before|sunk)\b/.test(t)&&/\b(?:put|spent|paid|invested|in the pot|committed|call|called)\b/.test(t)&&!/mean by|what is a/.test(t))return send('Chips paid earlier are already in the pot. Folding won’t return them.'+(v?.call?' The new cost is '+v.call+' chips.':'')+' Would the extra price make sense if someone else had put in those earlier chips?','call',v?study(3):practice('call'))
  if(/\bcheck\b/.test(t)&&/\b(why|cannot|can|allowed|when|could|permitted|disabled|option|available|here|button|unavailable)\b/.test(t)&&!/should i/.test(t)){
    const rule='You can check and stay for free only when there is nothing left to match.'
    const detail=v?.free?'You can check here. ':v?.call?'Checking isn’t available. A call would cost '+v.call+' more chips. ':''
    return send(detail+rule,'call',v?.call==null?practice('call'):study(3))
  }
  if(/\b(raise|bet)\b/.test(t)&&/\b(?:how (?:big|much)|can i|why cannot|allowed|minimum here|largest|smallest|maximum)\b/.test(t)&&v?.call!=null){
    const noun=v.current?'raise':'bet'
    const details=v.canRaise?('You can '+noun+(v.current?' to ':' ')+(v.min===v.max?v.min+' chips, all in.':'a total of '+v.min+' to '+v.max+' chips this round.')):'You cannot increase the price now. A raise needs chips beyond the call, another player able to respond and a reopened turn to raise.'
    return send(details+' '+(v.free?'Checking is free.':'Calling costs '+v.call+' more.'),'raise',study(3))
  }
  if(/\b(?:his|her|their|opponents?|rivals?|she|he|they)\b.*\b(?:card|cards|hold\w*|hid\w*|ha(?:ve|s|nd)|bluff\w*|got)\b|\b(?:see|know|guess|read|reveal|show)\b.*\b(?:her|his|their|opponents?|rivals?)\b/.test(t)&&!/\b(what is|define|what does|what are)\b/.test(t)){
    if(!v)return send('I can’t see private opponent cards. Which public cards or bets should we use as clues?', 'range', practice('range'))
  }
  if(/\b(?:how (?:likely|often)|odds|chance|probability|guarantee|certain|definitely)\b.*\b(?:win|winning|beat|ahead)\b|\bwho (?:will|is going to) win\b/.test(t)){
    return send('I can’t know who will win. A rival’s hidden cards matter. The chance of improving is different from the chance of winning. Do you want to count cards that help?', 'chance',v?.board?.length===3||v?.board?.length===4?study(4):practice('chance'))
  }
}
// Count a specific draw, not every category improvement. Enumerate the legal
// next cards and all two-card completions from the learner's information set.
// By-river pairs are unordered because either arrival order has the same value.
export function drawQuestion({v,q,f,t,showdown}){
  if(q||showdown||!/\b(?:outs|odds|chance\w*|probability|likely|likelihood|how often|how many|possibility)\b/.test(t))return
  const goal=f.hands.length===1&&f.hands[0]
  if(!['straight','flush','straight flush'].includes(goal)||/\bpot odds\b/.test(t))return
  const all=f.cards.length?f.cards:v?[...v.mine,...v.board]:[]
  if(![5,6].includes(all.length)){
    const info=all.length===7?'With all five shared cards out, there’s no next card.':'I need the two private cards and the three or four shared cards visible so far.'
    return send(info+' Would you like a separate example of a draw, a pattern one card could complete?', 'outs',practice('outs'))
  }
  if(new Set(all).size!==all.length)return send('An exact card cannot appear twice. Which duplicate did you mean to replace?','outs')
  const filled=cards=>{
    const hand=evaluate(cards)
    if(goal==='flush')return hand.rank===5||hand.rank===8
    if(goal==='straight flush')return hand.rank===8
    // A flush or full house can hide a separate straight. Check five-rank
    // subsets explicitly when the evaluator prefers a different pattern.
    if(hand.rank===4||hand.rank===8)return true
    if(hand.rank!==5)return false
    const distinct=new Set(cards.map(c=>c[0]))
    return Array.from({length:10},(_,i)=>'A23456789TJQKA'.slice(i,i+5)).some(run=>[...run].every(r=>distinct.has(r)))
  }
  if(filled(all))return send('These cards already include a '+goal+'. A completed pattern does not guarantee a win. What could a rival have?',goal==='straight flush'?'order':goal,practice('danger'))
  const unseen=deck().filter(c=>!all.includes(c))
  const outs=unseen.filter(c=>filled([...all,c]))
  const rate=(n,d)=>n+' of '+d+' ('+Number((100*n/d).toFixed(1))+'%)'
  let line='On the very next card, '+rate(outs.length,unseen.length)+' unseen cards produce a '+goal+'.'
  if(all.length===5&&!/next card only|just the next/.test(t)){
    let hits=0,pairs=0
    for(let i=0;i<unseen.length;i++)for(let j=i+1;j<unseen.length;j++){
      pairs++
      if(filled([...all,unseen[i],unseen[j]]))hits++
    }
    line+=' By the river, '+rate(hits,pairs)+' possible two-card finishes get there.'
  }
  const sample=outs[0]
  const visual=sample?{title:'One possible next card',rows:[{label:'Hypothetical · '+shorthand(sample),cards:[...all,sample],highlight:[all.length]}]}:null
  return send(line+' This assumes a fair deal. Completing the pattern is different from winning.', 'chance',practice('chance'),visual)
}


function lessonHelp(ctx){
  const {q,t,phase,changed,answered,feedback,f}=ctx
  if(!q)return
  const watching=phase==='intro'||phase==='demo'
  const first=visibleRows(q,ctx)[0]
  if(first?.cards?.length&&/(?:first|1st|left|highlighted|second|2nd|right|marked) (?:playing )?card\b/.test(t)&&!/\bwhat do i do\b/.test(t)){
    const cards=[...first.cards]
    const i=/second|2nd/.test(t)?1:/right/.test(t)?cards.length-1:/highlighted|marked/.test(t)?first.focus?.[0]??0:0
    const c=cards[i]
    if(!c)return send('I only see one card in that row. Which card do you mean?',q.key)
    return send(shorthand(c)+' is the '+cardName(c)+'. The number or letter is the rank. The '+symbol[c[1]]+' symbol gives its suit, '+suits[c[1]]+'.',q.key,null,lessonCard(cards,'Your example',i))
  }
  if(!/\b(?:do i do|do i answer|to answer|supposed|do here|how do i|what do you|notice|showing|point|which button|how can i|why these|what are you asking|help me|how to|nothing happens|cannot tap|tap|instructions?|what is the question|what now|what next|what should i|why|watch|hint|clue|repeat)\b/.test(t)&&!f.simpler)return
  if(answered&&!f.simpler)return send(feedback,q.key,{type:'demo',key:q.key,index:q.index})
  if(watching){
    const depth=ctx.prev?.key===q.key&&Number.isInteger(ctx.prev?.explanation)?ctx.prev.explanation:0
    if(f.simpler){
      const prerequisite=skills[q.key].requires[0]
      const base=prerequisite?skills[prerequisite]:skills[q.key]
      const pause=changed?'The changed example shows this. '+q.changeWhy:q.observe+' '+skills[q.key].intro
      const approaches=[
        skills[q.key].alternate,
        prerequisite?'Let’s take one step back. '+base.intro:q.hints[0]+' '+base.intro,
        pause
      ]
      const i=depth%approaches.length
      return {...send(approaches[i],q.key,i===1&&prerequisite?{type:'demo',key:prerequisite,index:0}:null),explanation:depth+1}
    }
    const lead=phase==='intro'?'This is an introduction. ':''
    const why=changed&&q.changeWhy||q.observe||q.intro
    const c=first?.cards?.[first?.focus?.[0]??0]
    const focus=c&&['suit','rank'].includes(q.key)?shorthand(c)+' is the '+cardName(c)+'. '+(q.key==='suit'?'Its '+symbol[c[1]]+' symbol means '+suits[c[1]]+'.':'Its rank is '+(ranks[c[0]]||c[0])+'.'):q.intro
    const extra=phase==='intro'?' You’ll see an example before practice.':' Answers become available in guided practice.'
    return send(lead+why+(why===focus||changed?'':' '+focus)+extra,q.key)
  }
  if(/how (could|would|can|should) i .*know/.test(t))return
  if(/hint|clue/.test(t)){
    const depth=ctx.prev?.key===q.key&&Number.isInteger(ctx.prev?.hintDepth)?ctx.prev.hintDepth:0
    const hint=q.hints[Math.min(depth,q.hints.length-1)]
    return {...send(hint,q.key,{type:'hint'}),hintDepth:depth+1}
  }
  if(!f.simpler&&!answered&&!changed){
    const direction=q.instruction||(q.type==='cards'?'Tap '+(q.count===1?'one card':q.count+' cards')+' in the exercise.':q.type==='sort'?'Order the hands from weakest to strongest.':q.type==='chips'?'Combine the chip piles.':'Choose an answer in the exercise.')
    return send('Back in the lesson, '+direction.slice(0,1).toLowerCase()+direction.slice(1).replace(/ below\./g,' from the answer options.')+' '+q.hints[0]+' '+q.intro,q.key,{type:'hint'})
  }
}
export function guide(ctx){
  const {f,t,v,q,term,prev,key,intent}=ctx
  const command=commands(ctx)
  if(command)return command
  const live=liveQuestion(ctx)
  if(live)return live
  if(['plan','weak','yesterday','night','restore','replay','practice','recall','begin'].includes(intent)&&!(f.simpler&&prev))return
  if(/\b(?:little d|letter d|d (?:symbol|mean|next|marker|button|by|on)|what is the d)\b/.test(t))return send('The D marker is the dealer button. It moves one seat clockwise each hand and sets the order for bets and blinds.','position',practice('position'))
  const draw=drawQuestion(ctx)
  if(draw)return draw
  const reasoning=decisions(ctx)
  if(reasoning)return reasoning
  const result=!q&&!/lost (?:my|the) (?:train|thread|track)|what is a |define /.test(t)&&outcomeReply({text:f.raw,history:ctx.turns,view:v,showdown:ctx.showdown,inspected:ctx.inspected})
  if(result)return result
  const inLesson=q&&!f.hands.length&&!f.suits.length&&!f.colors.length&&!f.cards.length&&(!ctx.focus||q.key===ctx.focus||/first|second|marked|highlighted|1st|2nd/.test(t))
  const help=inLesson&&lessonHelp(ctx)
  if(help)return help
  if(!q&&v&&/\b(?:which|what|show)\b.*\b(?:cards? .*count|best five|five (?:cards )?(?:matter|play)|cards? do i use)\b/.test(t)){
    const cards=[...v.mine,...v.board]
    const e=evaluate(cards)
    if(cards.length<5)return send('Only your two private cards are visible. The first three shared cards will complete your first five.','start',study(0))
    return send('Your best five are '+e.best.map(shorthand).join(' ')+'. '+e.detail+'. Only those five count.','five',study(0),{title:'Your best five',rows:[{label:e.name,cards:e.best,highlight:e.best.map((c,i)=>v.mine.includes(c)?i:-1).filter(i=>i>=0)}]})
  }
  if(/\b(ante|rake)\b/.test(t))return send(t.includes('ante')?'An ante is a forced starting bet. River Club uses blinds instead.':'Rake is a fee a venue can take from the pot. There is no rake here.','pot')
  const relational=relations(ctx)
  if(relational)return relational
  if(term&&terms[term]&&/\b(?:what is|what are|what does|what is the point|define|means?|definition|how does|what do people mean|who gets to)\b/.test(t)&&!['rank','suit','flush','straight'].includes(term)&&!['hand','rival','price','draw','whatif','reason'].includes(intent)){
    const standalone=['ante','rake','dirty out','side pot','sunk cost','pocket pair','top pair','all in','all-in','split pot','wheel','bluff','showdown'].includes(term)
    return send(terms[term],key,!ctx.focus||standalone?null:practice(key))
  }
  if(!q&&!prev&&f.simpler&&!ctx.focus)return send('Which part should we slow down, reading the cards or deciding what to do?',key)
  if(!q&&prev&&f.simpler&&prev.tool?.type==='study'&&v&&prev.tool.page===3){
    return send(v.free?'The price is zero. You can stay in by checking.':'Look at the gap. You need '+v.call+' more chips to stay in. Is the pot worth that price?',prev.key,prev.tool)
  }
}

