import {escapeText} from './coach-diagram.js'
import {studyDock,pricing} from './study.js'
import {sizingLesson} from './visual-coach.js'
import {piles} from './ceramic.js'
import {icon} from './icons.js'
import {card,logo,shorthand,chip} from './art.js'
import {table} from './table.js'
import {legal,view} from './engine.js'
import {linkTerms} from './reference.js'
import {explain,intentions} from './coach.js'
import {names,modes,handInfo,outcome,label} from './session.js'

export const fmt=n=>n.toLocaleString('en-US')
export const btn=(action,body,cls='',attrs='')=>`<button type="button" class="${cls}" data-do="${action}" ${attrs}>${body}</button>`
export const ib=(action,i,title,cls='')=>btn(action,icon(i),'round '+cls,'aria-label="'+title+'" title="'+title+'"')
export const row=(action,i,title,sub='',extra='')=>btn(action,`${i?icon(i):''}<span>${title}${sub?'<small>'+sub+'</small>':''}</span>${extra||icon('ChevronRight',18)}`,'row')
export const para=t=>'<p>'+teach(t)+'</p>'
export const mini=(arr,best)=>`<span class="minirow">${arr.map(c=>card(c,best?best.includes(c)?'lit':'dim':'',true)).join('')}</span>`
export function teach(str){return linkTerms(str)}
export function gameTable(s,ui,width=390,height=565){
 const {svg,hits}=table(s,ui,width,height)
 return svg+hits
}
export function top(s,prefs){
 return `<header>
  <div class="brand">${logo}<span>River Club</span></div>
  ${btn("modes",icon(s.sim?'RotateCcw':s.mode==='guided'?'GraduationCap':s.mode==='night'?'Users':'Spade',19)+(s.sim?'Simulation':modes[s.mode])+icon('ChevronDown',16),'mode')}
  <div class="nav">${ib('sound',prefs.sound?'Volume2':'VolumeX',prefs.sound?'Mute sound':'Enable sound')}${ib('menu','Menu','Table menu')}</div>
 </header>`
}
const wave=()=>'<span class="wave" aria-hidden="true">'+[7,13,22,28,18,11,6].map((h,i)=>'<i style="height:'+h+'px;animation-delay:-'+i*.19+'s"></i>').join('')+'</span>'
function guideMessage(s,ui,lev,copy){
 if(ui.teaching)return studyDock(ui,btn)
 return '<div class="whisper">'+btn('talk',wave(),'mic','aria-label="Ask the coach"')+
  '<div class="phrase">'+(lev===2?'<strong>Your read</strong> ':'')+teach(copy)+'</div>'+btn('teach',lev===1?'Why?':'Hint','why')+'</div>'
}
const bubble=(title,body,more='',action='coach',cls='',glyph='Sparkles')=>`<div class="bubble ${cls}">
 <div class="bubbleHead">${icon(glyph,18)}${title}${more?btn(action,more+icon('ChevronRight',15),'more'):''}</div>
 <div class="message">${body}</div></div>`
export function message(s,ui,lev){
 const g=s.g,r=g.result,night=s.mode==='night',me=g.players[0]
 if(ui.teaching&&!night)return guideMessage(s,ui,lev,'')
 if(ui.peek&&!night){
  const h=handInfo(g)
  return bubble(h.detail,teach((g.actor!==0&&!g.result?'Play paused. Tap Resume hand to continue. ':'')+h.explanation.replace(/[2-9TJQKA][chds]\b/g,shorthand)),'Explore','hand','','Eye')
 }
 if(ui.feedback&&!night)return bubble('Your decision',teach(ui.feedback),'Review','decision')
 if(r){
  const o=outcome(g)
  return bubble(o.title,night?o.info:teach(o.info),night?'Pot details':'Review','review','result','Spade')
 }
 if(g.actor!==0){
  const last=g.history.at(-1),waiting=g.actor===-1
  const head=waiting?'Dealing':names[g.actor]+' to act'
  const msg=me.folded?'You folded. Watch the others play out this hand.':!me.stack?'You’re all-in. No more decisions this hand.':
    !night&&lev===1&&last?.street!==g.street?explain(view(g,0)).event:
    (!night&&lev===1?({sb:'A small blind starts the pot.',bb:'Two automatic bets called blinds start the pot.',fold:'A fold gives up the hand.',call:'A call matches the bet.',check:'A check passes for free.',raise:'A raise increases the price to stay in.',bet:'A bet puts chips in. The rest can now call, raise or fold.',refund:'Unmatched chips go back to the player.'}[last?.type]):'')||'Waiting for play to reach you.'
  return bubble(head,night?msg:teach(msg),'Actions','history','quiet','History')
 }
 if(ui.welcome&&!night&&!ui.quiet)return '<div class="whisper">'+btn('talk',wave(),'mic','aria-label="Ask the coach"')+
 '<div class="phrase">'+ui.welcome+'</div>'+btn('learn:next','Review','why')+'</div>'
 if(night||lev===3)return `<div class="quietTurn">${night?'Hand '+s.num+' of 5':btn('teach','Why?','textBtn')+btn('coach',icon('Sparkles',17)+' Coach','textBtn')}<span>${legal(g).call?legal(g).call+' to call':'Free to check'}</span>${btn('history','Actions','textBtn')}</div>`
 if(ui.invitation)return '<div class="whisper">'+btn('talk',wave(),'mic','aria-label="Ask the coach"')+
 '<div class="phrase">'+escapeText(ui.invitation.invitation||'Try a question about this hand?')+'</div>'+btn('read','Try it','why')+'</div>'
 const a=explain(view(g,0))
 const text=lev===2?(ui.cue9||a.prompt):s.num===1&&s.training===0&&g.street==='preflop'&&!s.decisions.length?
  'A strong pair of queens. Try raising to 30. You can preview it first.':
  (g.street==='flop'?'Three shared cards make the flop. ':g.street==='turn'?'The turn. One card to come. ':g.street==='river'?'The river is the last card. ':'')+a.short
 const overpair=lev===1&&g.street==='flop'&&s.training===0&&g.players[0].cards.join('')==='QsQh'&&!g.current
 const summary=overpair?'Your queens outrank the flop. '+(g.pot%2===0?g.pot/2+' is half the pot.':'Tap Why? to compare.') : text
 if(ui.first&&g.street==='preflop'&&s.training===0&&!s.decisions.length&&lev===1)return '<div class="whisper">'+btn('talk',wave(),'mic','aria-label="Ask the coach"')+
 '<div class="phrase">'+teach('A strong pair of queens. ')+btn('learn:suit','New to poker? Start here','term')+'</div>'+btn('teach','Why?','why')+'</div>'
 return guideMessage(s,ui,lev,summary)
}
export function controls(s,ui,lev){
 const g=s.g,night=s.mode==='night'
 if(ui.teaching)return ''
 if(ui.feedback)return btn('continue','Continue','primary full')
 if(g.result){
  const end=night&&s.num>=5
  return '<div class="buttons end">'+(s.sim?btn('again','Rewind','secondary')+btn('return','Back to real hand','primary'):
  (night||!s.decisions.length?btn('history','Actions','secondary'):btn('rewind','What if?','secondary'))+btn(end?'end':'next',end?'Session review':'Next hand','primary'))+'</div>'
 }
 if(g.actor!==0&&ui.peek)return btn('peek','Resume hand','full primary')
 if(g.actor!==0)return '<div class="buttons end">'+btn('history','Table actions','secondary')+btn('skip','Skip ahead','secondary')+'</div>'
 const l=legal(g),p=g.players[0],guide=lev===1
 const action=(key,title,desc,cls,disable=false)=>btn('pick:'+key,'<b>'+title+'</b>'+(guide&&key==='raise'?'<small>'+desc+'</small>':''),'action '+cls,(disable?'disabled ':'')+'aria-label="'+title+' · '+desc+'"')
 return '<div class="buttons">'+action('fold','Fold','Give up','fold')+
 action(l.check?'check':'call',l.check?'Check':'Call '+fmt(l.call),l.check?'Pass for free':p.stack===l.call?'All-in':'Match bet','call')+
 action('raise',!l.canRaise?'Raise':l.min===l.max?'All-in':g.current?'Raise':'Bet',l.canRaise?'Set amount':'Unavailable','raise',!l.canRaise)+'</div>'
}
export function actionDraft(g,type,to,lev,why,ask=false,confidence=null,written=false){
 const l=legal(g),p=g.players[0],raise=type==='raise'
 const cost=raise?to-p.bet:type==='call'?l.call:0
 const all=cost===p.stack,move=label(g,{type,to})
 const title=all?'All-in · '+cost:move
 const say=all?'All-in':type==='call'?'Call':move
 const amount=raise?`<div class="sizer">
 <div class="sizeTop">${ib("less","Minus","One chip less")}<b id="amount">${title}</b>${ib("more","Plus","One chip more")}</div>
 <input aria-label="Bet or raise total" id="range" type="range" min="${l.min}" max="${l.max}" value="${to}" ${l.min===l.max?'disabled':''}>
 <div class="presets">${[['Min',l.min],['½ pot',g.current+Math.round((g.pot+l.call)/2)],['Pot',g.current+g.pot+l.call],['All-in',l.max]].map(([t,v])=>btn('size:'+v,t,'preset',v<l.min||v>l.max?'disabled':'')).join('')}</div>
 </div>`:''
 const thinking=lev===2||ask?'<div class="intention"><small>What’s your reason? · Optional</small><div class="presets">'+intentions(type).map((text,index)=>btn('reason:'+index,text,'preset '+(index===why?'selected':''),'aria-pressed="'+(index===why)+'"')).join('')+'</div>'+btn('talk',written?'Reason saved · Edit':'Explain in my own words','textBtn')+
 ((why!=null||written)&&ask?'<div class="confidence9"><small>How sure?</small>'+['low','high'].map((k,i)=>btn('confidence9:'+k,i?'Sure':'Unsure','preset'+(confidence===k?' selected':''),'aria-pressed="'+(confidence===k)+'"')).join('')+'</div>':'')+'</div>':''
 const measure=raise?sizingLesson(g,to):null
 const demo=raise&&lev!==0?'<span class="portion"><svg width="48" height="32" aria-hidden="true" viewBox="-45 -30 90 60">'+piles(cost,0,1,62,'offer')+'</svg><span>'+measure.body+'</span></span>':''
 const payable=type==='call'?pricing(g):null
 const potLabel=payable?.capped?'Eligible '+fmt(payable.after):'Pot '+fmt(g.pot+cost)
 const transfer=cost?'<span class="transfer"><span>'+chip()+' '+fmt(p.stack-cost)+' left</span><span class="meter"><i style="width:'+Math.min(100,100*(measure?measure.portion:cost/p.stack))+'%"></i></span><span>'+potLabel+'</span></span>':''
 const preview=type==='fold'?'Leave this hand. Keep '+fmt(p.stack)+' chips.':type==='check'?'Stay in for free. If someone bets, you can decide again.':
 'Put in '+fmt(cost)+' now.'
 return `<div class="draft">${amount}<div class="preview">${demo}${transfer}<span>${preview}</span>${lev===1?' <b>Say “'+say+'”.</b>':''}</div>
 ${thinking}<div class="buttons end">${btn('cancel','Cancel','secondary')}${btn('confirm',title,'primary')}</div></div>`
}
