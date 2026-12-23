// The mentor can suggest a view. Only local code determines cards and amounts.
// The inputs here are the public projection from converse.js, never a full deal.
import {evaluate,deck} from './cards.js'
import {lensScene} from './lens.js'
import {shorthand} from './art.js'

export const modes9={
 adaptive:['Adaptive','Start with help, then practise on your own as you improve.'],
 guided:['Teach me','Explain the cards and price before I choose.'],
 think:['Think with me','Ask me about my plan. Let me reason it out before giving feedback.'],
 quiet:['Watch me','Keep play quiet. Save observations for the review.']
}
const ranks='23456789TJQKA'
const words='two three four five six seven eight nine ten jack queen king ace'.split(' ')
const face=s=>ranks[words.indexOf(s)]||(s==='10'?'T':/^[2-9tjqka]$/.test(s)?s.toUpperCase():null)
const suits={clubs:'c',spades:'s',diamonds:'d',hearts:'h','♦':'d','♥':'h','♣':'c','♠':'s'}
const rankRE='\\b(10|[2-9tjqk]|a(?=[♣♦♥♠])|'+words.join('|')+')(?:\\s*(?:of )?(clubs|hearts|diamonds|spades|[♣♦♥♠]))?(?![a-z0-9])'
const command=/\b(what if|instead|in place of|rather than|swap|change|replace|imagine|suppose|remove|changed|different|switch|substitute)\b/
export function editBoard(v,raw){
 if(!v||!v.board?.length||!v.mine||raw.length>600)return
 const t=raw.toLowerCase().replace(/'/g,'')
 if(!command.test(t)||/\b(my|private|hole|his|her|pocket|bet|raise|call|chips|pot)\b/.test(t))return
 const marks=[...t.matchAll(new RegExp(rankRE,'g'))]
 if(marks.length<1||marks.length>2)return
 const between=t.slice(marks[0].index+marks[0][0].length,marks.at(-1).index)
 if(marks.length===2&&/\b(?:and|or)\b/.test(between))return
 const reverse=/\b(?:instead of|in place of|rather than)\b/.test(between)||
  /\bsubstitute\b/.test(t)&&/\bfor\b/.test(between)
 const [from,to]=reverse?[marks.at(-1),marks[0]]:[marks[0],marks.at(-1)]
 const source=marks.length===2?face(from[1]):null
 const target=face(to[1])
 const suit=suits[to[2]]
 const index=v.board.length-1
 const next=!source&&v.board.length<5&&(/\b(next|comes|lands|falls)\b/.test(t)||v.board.length===3&&/\bturn\b/.test(t)||v.board.length===4&&/\briver\b/.test(t))
 const positions=source?v.board.flatMap((card,i)=>card[0]===source&&(!from[2]||card[1]===suits[from[2]])?[i]:[]):[]
 if(source&&positions.length!==1||!source&&!next&&!/\b(river|turn|last card)\b/.test(t))return
 const i=next?index+1:source?positions[0]:t.includes('turn')?3:index
 if(!next&&(!v.board[i]||!source&&t.includes('river')&&i!==4))return
 const old=v.board[i]
 const available=deck().filter(c=>c[0]===target&&(!suit||c[1]===suit)&&!v.mine.includes(c)&&!v.board.includes(c))
 if(!available.length)return
 const initial=lensScene({players:[{cards:v.mine}],board:v.board})
 const compatible=available.filter(c=>!initial.rival.includes(c))
 const card=compatible.find(c=>c[1]===old?.[1])||compatible[0]||available[0]
 const after=v.board.slice()
 after[i]=card
 const made=evaluate([...v.mine,...after]).detail
 const before=evaluate([...v.mine,...v.board]).detail
 const scene=lensScene({players:[{cards:v.mine}],board:v.board},{index:i,card})
 const rival=scene.rival.map(shorthand).join(' ')
 const likely=scene.result>0?'your hand leads':scene.result<0?'the example rival leads':'the hands tie'
 const difference=made===before?'Your hand stays the same ('+made.toLowerCase()+').':before+' becomes '+made.toLowerCase()+'.'
 const changedRival=initial.rival.includes(card)?' This card requires a new example rival.':''
 const text='Hypothetical · '+(next?'Deal '+shorthand(card):'Replace '+shorthand(old)+' with '+shorthand(card))+'. '+difference+changedRival+' Against an example '+rival+', '+likely+'. '+scene.why+' '+(suit?'':'This is one possible suit. ')+'Your real hand stays as it was.'
 return {text,display:'edit',change:{index:i,card}}
}
const direct=/\b(?:thinking (?:about|of)|considering|leaning (?:towards?|to)|i (?:want to|might|would|should|could|plan to)|id|ill|im going to|let me) (?:a )?(raise|rais(?:e|ing)|bet(?:ting)?|fold(?:ing)?|call(?:ing)?|check(?:ing)?)\b/
const activity=t=>t.startsWith('rais')?'raise':t.startsWith('bet')?'bet':t.startsWith('call')?'call':t.startsWith('check')?'check':'fold'
export function thinkPlan(ctx,raw){
 const {v,t,prev,q,m}=ctx
 if(q||!v||ctx.showdown)return
 const edit=editBoard(v,raw)
 if(edit)return {...edit,key:'five'}
 if(!v.players)return
 if(prev?.change&&/^(?:why|why is that|show me that again|again|explain that|how come|what changed)$/.test(t)){
  const scene=lensScene({players:[{cards:v.mine}],board:v.board},prev.change)
  if(scene?.edited)return {key:'five',display:'edit',change:prev.change,
   text:'Hypothetical · With '+scene.board.map(shorthand).join(' ')+', your '+scene.you.detail.toLowerCase()+' faces '+scene.them.detail.toLowerCase()+' from the example '+scene.rival.map(shorthand).join(' ')+'. '+scene.why}
 }
 const move=direct.exec(t)
 const proposal=move?activity(move[1]):null
 if(proposal){
  const legal=proposal==='check'?v.free:proposal==='call'?!v.free:proposal==='bet'||proposal==='raise'?v.canRaise:true
  const wording=legal&&proposal==='raise'&&!v.current?'The first chips in this round are a bet. ':
   legal&&proposal==='bet'&&v.current?'Someone has already put chips in this round. Increasing that amount is a raise. ':''
  const target=t.match(/\b(?:raising|raise|betting|bet)(?: to)? (\d{1,8})\b/)
  if(legal&&target&&(Number(target[1])<v.min||Number(target[1])>v.max)){
   return {key:'raise',text:wording+'That total is outside the legal range. '+(v.min===v.max?'The only available total is '+v.min+'.':'You can choose a total from '+v.min+' to '+v.max+'.')+' What do you hope the extra chips will achieve?',display:'lines'}
  }
  const prompt=!legal?(v.free?'You can check for free here. What would putting chips in achieve?':'That option isn’t available. It costs '+v.call+' more to stay. What makes that price worthwhile?'):
   proposal==='raise'||proposal==='bet'?'What would you like that bet to do? Would a weaker hand call, or a stronger hand fold?':
   proposal==='call'?'It costs '+v.call+' to stay in. Which opposing hand do you think you can beat?':
   proposal==='fold'?(v.free?'You can stay in for free. Why give up the hand?':'Which opposing hand worries you most at this price?'):
   'Checking keeps you in for free. What will you do if someone bets?'
  return {key:proposal==='call'?'call':'reads',text:wording+prompt,proposal,display:'lines'}
 }
 if(['raise','bet'].includes(prev?.proposal)&&/\b(?:weaker|worse|smaller)\b/.test(t)&&/\b(?:call|pay|stay|value)\b/.test(t)){
  return {key:'reads',display:'compare',text:'When a weaker hand might pay, that is called betting for value. What weaker hand could call your chosen amount? Think of a stronger one that could call too.'}
 }
 if(prev?.proposal&&/^(?:because|i (?:think|have|got|feel|can)|my |they |to |so |im |a pair|two |not sure|no idea)/.test(t)){
  const h=evaluate([...v.mine,...v.board])
  const high=v.board.filter(c=>ranks.indexOf(c[0])>ranks.indexOf(h.best[0][0])).sort((a,b)=>ranks.indexOf(b[0])-ranks.indexOf(a[0]))[0]
  const core=v.board.length<3?'There are no shared cards yet. Which higher pair could start ahead, if any?':
    h.rank===1&&high?'The '+shorthand(high)+' is higher than your pair. What if someone pairs it?':
    'What could another player make using these same shared cards?'
  const sunk=/\b(already|invested|committed|spent)\b/.test(t)&&v.call
  return {key:sunk?'call':'reads',text:sunk?'Those chips stay in the pot either way. Would you still pay '+v.call+' if someone else had put them in?':
   'Your hand is '+(h.rank===1?'a ':'')+h.detail.toLowerCase()+'. '+core,display:sunk?'lines':'compare'}
 }
 if(m.preferences.intensity==='think'&&/^(?:what should i (?:consider|do)|what do i do|what to (?:do|so)|help me decide)(?: next| here)?$/.test(t)){
  return {key:'reads',text:v.free?'You can check for free. What would you hope to gain by betting?':'There are '+v.pot+' chips in the pot. Calling costs '+v.call+' more. What do you think you’re paying to find out?',display:'lines'}
 }
}
export function localDisplay(text){
 const t=text.toLowerCase()
 if(/\b(?:what|who|hands?) (?:could|can|would|might) beat|compare (?:my|our) hands?|show me (?:a )?(?:rival|opponent)/.test(t))return 'compare'
 if(/\b(?:odds of winning|distribution|simulate|chances of winning|how often|how likely|outs)\b/.test(t))return 'odds'
 if(/\b(?:compare|different|alternative) (?:my |the )?(?:actions|choices|bets|lines|options)\b/.test(t))return 'lines'
 if(/\b(?:replace|change|swap) (?:a |the )?(?:river|turn|card)\b/.test(t))return 'edit'
 return 'none'
}
