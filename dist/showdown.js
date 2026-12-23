// The engine checks results locally. The bridge from a complete deal reads the
// same cards that the table has turned face up. Never use this for advice on
// an earlier decision, which has its own, much smaller, public snapshot.
import { evaluate, compare, deck } from './cards.js'
import { advance } from './engine.js'
import { shorthand, suits } from './art.js'
import { personas } from './bots.js'

const faces='23456789TJQKA'
const words='two three four five six seven eight nine ten jack queen king ace'.split(' ')
const labels=['You',...personas.map(p=>p.name)]
const pack=deck()
const unique=cards=>new Set(cards).size===cards.length&&cards.every(c=>pack.includes(c))
const row=(label,cards,highlight=[],dim=[])=>({label,cards:[...cards],highlight,dim})
const indices=cards=>cards.map((_,i)=>i)
const list=cards=>cards.map(shorthand).join(' ')
const same=(a,b)=>a?.length===b.length&&b.every((v,i)=>a[i]===v)
const best=(hole,board)=>evaluate([...hole,...board])
const word=n=>words[n-2]
const cardWord=c=>words[faces.indexOf(c[0])]

// Controlled variation. Each pair differs in exactly one place, and both
// categories (and the direction of the change) must pass the game evaluator.
export function contrast(kind,variant=0){
  if(!Number.isSafeInteger(variant)||variant<0)return null
  const i=variant%24
  const s='hsdc'[i%4], twin={h:'d',d:'h',s:'c',c:'s'}[s]
  const mixed='hsdc'.split('').map((_,j)=>'hsdc'[(i+j)%4])
  const [a,b,c,d]=mixed
  const r=n=>faces[(n+i)%13]
  const run=faces.slice((i+2)%8,(i+2)%8+5)
  let cards,at,swap,from,to,title,note,left,right
  switch(kind){
    case 'flush':{
      const set=['257JK','369TQ','489QA','2469K','3579A','258JK'][Math.floor(i/4)]
      at=2
      cards=[...set].map((n,j)=>n+(j===at?twin:s))
      swap=set[at]+s
      title='One symbol changes'
      left='No flush'
      right='Flush'
      note='Four '+suits[s]+' become five. All five cards stay '+('hd'.includes(s)?'red':'black')+'.'
      from=0;to=5;break
    }
    case 'pair':
      cards=[r(0)+a,r(2)+c,r(6)+b,r(8)+d,r(11)+c]
      at=2;swap=r(2)+b;from=0;to=1
      title='Make a match'
      note='Read the numbers or letters. The second and third cards now match.'
      break
    case 'house':
      cards=[r(6)+a,r(6)+b,r(1)+c,r(10)+b,r(10)+d]
      at=2;swap=r(6)+c;from=2;to=6
      title='Two groups'
      note='One pair grows to three. The other pair stays together.'
      break
    case 'straight-flush':
      cards=[...run].map((n,j)=>n+(j===3?b:a))
      at=3;swap=run[at]+a;from=4;to=8
      title='Same run, one suit'
      note='Both rows count up by one. Only the second row has five '+suits[a]+'.'
      break
    case 'straight':
      cards=[...run].map((n,j)=>n+mixed[j%4])
      at=2;swap=cards[at];cards[at]=faces[(faces.indexOf(run[4])+2)%13]+c;from=0;to=4
      title='Fill the gap'
      note='The middle card now connects the second and fourth ranks.'
      break
    case 'wheel':
      cards=['A'+a,'2'+d,'3'+c,'4'+a,'K'+b]
      at=4;swap='5'+b;from=0;to=4
      title='The ace can start a run'
      left='No straight · K cannot wrap to A–2'
      right='A–2–3–4–5 straight'
      note='The ace can stand for one. Read the second row from left to right.'
      break
    case 'kicker':{
      const rank='846793'[i%6], top='QJKT'[i%4], up=faces[faces.indexOf(top)+1]
      const extras=[...'98765432'].filter(n=>n!==rank)
      cards=[rank+b,rank+a,top+c,extras[0]+d,extras[3]+a]
      at=2;swap=up+c;from=1;to=1
      title='Same pair of '+plural(faces.indexOf(rank)+2)
      left=(top==='T'?'10':top)+' kicker'
      right=up+' kicker'
      note='The pair ties. Look at the highest extra card next. '+up+' beats '+(top==='T'?'10':top)+'.'
      break
    }
    default:return null
  }
  const changed=[...cards]
  changed[at]=swap
  if(!unique(cards)||!unique(changed)||cards[at]===swap)return null
  const before=evaluate(cards),after=evaluate(changed)
  if(before.rank!==from||after.rank!==to||compare(after,before)<=0)return null
  return {title,rows:[row(left||before.name,cards,[at]),row(right||after.name,changed,[at])],note}
}

function winners(hands,eligible){
  const high=eligible.reduce((best,i)=>compare(hands[i],hands[best])>0?i:best)
  return eligible.filter(i=>!compare(hands[i],hands[high]))
}

// No references into a saved game or hidden deck leave this boundary. Only
// use the revealed cards if their evaluated fives and pot winners agree.
const checked=new WeakSet()
const matchesResult=(s,v)=>checked.has(s)&&(!v||same(v.board,s.board)&&
  same(v.players?.[0]?.cards||v.mine,s.holes[0])&&
  (v.pot===undefined||v.pot===s.pots.reduce((sum,p)=>sum+p.amount,0)))

export function publicShowdown(g){
  if(g?.street!=='done'||!g.result||g.actor!==-1)return null
  try{
    const {players,result}=g
    const board=[...g.board], shown=result.showdown===true
    if(![0,3,4,5].includes(board.length)||shown&&board.length!==5||
      players.length<2||players.length>6)return null
    const active=players.map((p,i)=>!p.folded?i:-1).filter(i=>i>=0)
    if(!active.length||shown!==(active.length>1))return null
    const holes=players.map((player,i)=>{
      if(i!==0&&(!shown||player.folded))return []
      if(i!==0&&!result.evaluations[i])throw Error('Missing public hand')
      return [...player.cards]
    })
    if(!unique([...board,...holes.flat()])||holes[0].length!==2||
       shown&&active.some(i=>holes[i].length!==2))return null
    // Re-settle a disposable, already complete public deal using the
    // engine. No deck, private opponent cards or stack references enter it.
    const chips=n=>Number.isSafeInteger(n)&&n>=0
    const {dealer}=g
    if(!Number.isInteger(dealer)||!players[dealer]||!chips(g.pot)||
       players.some(p=>!chips(p.total))||players.reduce((n,p)=>n+p.total,0)!==g.pot)return null
    const audit=advance({street:'river',actor:-1,dealer,board,
      players:players.map(({folded,total},i)=>({cards:holes[i],stack:0,folded,total}))}).result
    const pots=audit.pots
    if(shown&&active.some(i=>!same(result.evaluations[i]?.best,audit.evaluations[i].best)))return null
    if(!pots.length||pots.length!==result.pots.length||pots.some((p,i)=>{
      const actual=result.pots[i]
      return p.amount!==actual.amount||!same(actual.eligible,p.eligible)||!same(actual.winners,p.winners)
    })||!same(result.payouts,audit.payouts))return null
    const paid=players[0].total, received=audit.payouts[0]
    const id=JSON.stringify([board,holes,pots,paid,received])
    const fact=Object.freeze({
      id,shown,folded:!!players[0].folded,paid,received,board:Object.freeze(board),
      holes:Object.freeze(holes.map(Object.freeze)),
      pots:Object.freeze(pots.map(({amount,eligible,winners})=>Object.freeze({
        amount,eligible:Object.freeze(eligible),winners:Object.freeze(winners)
      })))
    })
    checked.add(fact)
    return fact
  }catch{return null}
}

// Compare in exactly the order used by cards.compare. The number of cards
// illuminated differs from the number of tie breakers (a pair is one value).
const sizes=[1,2,4,3,5,5,5,4,5]
const matchGroups=[0,1,2,1,0,0,2,1,0]
const plural=n=>word(n)+(n===6?'es':'s')
const labelOf=h=>h.rank===2?'Two pair · '+h.detail.split(',')[0]:
  h.rank===6?'Full house · '+h.detail:h.detail
const handName=h=>h.rank===2?'two pair ('+h.detail.toLowerCase().split(',')[0]+')':
  h.rank===6?'a full house':h.rank===3?'three of a kind':h.rank===7?'four of a kind':
    (h.rank===1?'a ':h.rank>=4?/^[aeiou]/i.test(h.detail)?'an ':'a ':'')+h.detail.toLowerCase()

function difference(hero,rival,board){
  const diff=compare(hero,rival), [win,lose]=diff>0?[hero,rival]:[rival,hero]
  const r=win.rank
  if(!diff){
    const shared=compare(evaluate(board),hero)===0
    return {key:'five',hits:[indices(hero.best),indices(rival.best)],
      why:(shared?'The five shared cards alone make the best hand for both players.':'Both best fives tie in value.')+
        ' Suits and a sixth card cannot break that tie.',
      simple:'Read the two rows from left to right. Each rank matches. Stop after five cards, even if one private card looks stronger.'}
  }
  if(hero.rank!==rival.rank){
    const shapes=['five unpaired cards with no stronger pattern','two cards with the same rank','two different pairs',
      'three cards with the same rank','five ranks in a row','five cards of one suit','three of one rank and two of another',
      'four cards with the same rank','five in a row of one suit']
    const marks=h=>indices(h.best).slice(0,sizes[h.rank])
    return {key:'order',hits:[marks(hero),marks(rival)],
      why:win.name+' beats '+lose.name.toLowerCase()+'. Compare the patterns before the high cards.',
      simple:'Focus on the lit cards in the '+(diff>0?'first':'second')+' row. You can see '+shapes[r]+'. That pattern ranks above the '+lose.name.toLowerCase()+' in the other row.'}
  }
  const i=win.values.findIndex((v,j)=>v!==lose.values[j])
  const kicker=!!matchGroups[r]&&i>=matchGroups[r]
  const high=win.values[i], low=lose.values[i]
  const group=i<matchGroups[r]
  const ties=r===1?'The pair of '+plural(win.values[0])+' ties.':
    r===2?'Both pairs tie.':r===3?'The three '+plural(win.values[0])+' tie.':'The four '+plural(win.values[0])+' tie.'
  const equalExtras=win.values.slice(matchGroups[r],i).map(word)
  const extras=equalExtras.length?' The '+equalExtras.join(' and ')+(equalExtras.length===1?' matches':' match')+' too. Compare the next extra card, or kicker.':
    ' The extra cards are called kickers. Compare them from highest down.'
  const order=kicker?ties+extras:
    ['Compare the high cards in order.','Compare pairs first.',
     i?'The higher pairs tie. Compare the lower pairs.':'Compare the higher pairs first.',
     'Compare the groups of three first.','Compare the tops of the runs.',
     'Two flushes. Compare their ranks from the top down.',
     i?'The groups of three tie. Compare the pairs.':'In a full house, compare the groups of three first.',
     'Compare the groups of four first.','Compare the tops of the runs.'][r]
  const reason=group?plural(high)+' beat '+plural(low):word(high)+' beats '+word(low)
  const hits=[hero,rival].map(h=>indices(h.best).filter(j=>h.best[j][0]===faces[h.values[i]-2]))
  return {key:kicker?'kicker':'duel',hits,why:order+' Here '+reason+'.',
    simple:'Cover everything except the lit cards. Read just their numbers or letters. The '+(diff>0?'first':'second')+' row wins because '+reason+'.'}
}

function showdownText(s){
  const names=ids=>ids.map(i=>labels[i]).join(' & ')
  const pot=s.pots[0], wins=pot.winners
  if(!s.shown)return (s.folded?'You folded. ':'')+names(wins)+' won the '+pot.amount+'-chip pot because everyone else folded.'
  if(s.pots.length===1)return names(wins)+(wins.length>1?' split the pot.':' won the pot.')
  const net=s.received-s.paid
  return s.pots.map((p,i)=>(i?'Side pot '+i:'Main pot')+' ('+p.amount+') went to '+names(p.winners)+'.').join(' ')+
    ' You put in '+s.paid+' and received '+s.received+' ('+(net>0?'+':'')+net+' overall).'
}

function selectedResult(s,v){
  if(!matchesResult(s,v)||v?.street!=='done'||v?.actor!==-1||v.result?.showdown!==s.shown)return false
  return v.result.pots?.length===s.pots.length&&s.pots.every((pot,i)=>{
    const seen=v.result.pots[i]
    return seen?.amount===pot.amount&&same(seen.winners,pot.winners)&&same(seen.eligible,pot.eligible)
  })
}
export function resultCaption(s,v){
  if(!selectedResult(s,v))return ''
  const pot=s.pots[0],names=pot.winners.map(i=>labels[i]).join(' & ')
  return names+(pot.winners.length>1?' split ':' won ')+pot.amount+
    (!s.shown?' · No showdown':s.pots.length>1?' · Main pot':' · Showdown')
}

// A bounded guide summary for the selected, re-settled hand. No hole
// cards, hand IDs, unshown ranks, deck, raw history or learner notes.
export function reviewBrief(s,v,plan){
  if(!selectedResult(s,v))return ''
  const street=({0:'before the flop',3:'on the flop',4:'on the turn',5:'on the river'})[s.board.length]
  if(!s.shown){
    const pot=s.pots[0],name=labels[pot.winners[0]]
    return 'By folds. '+name+' won the '+pot.amount+'-chip pot '+street+'. Everyone else folded.'+
      (s.folded?' The learner folded.':'')+' No showdown or comparison. No opponent cards shown. Payout is not profit.'
  }
  const action=plan?.outcome?.id===s.id?plan.outcome:null
  const side=s.pots[action?.side]?action.side:0
  const pot=s.pots[side],eligible=pot.eligible
  const hands=eligible.map(i=>best(s.holes[i],s.board))
  const results=s.pots.map((p,i)=>(i?'Side '+i:'Main')+' '+p.amount+' awarded to '+p.winners.map(i=>labels[i]).join(' & ')).join('. ')
  const ranks=eligible.map((i,n)=>labels[i]+' '+labelOf(hands[n])).join(', ')
  const first=pot.winners[0]
  const others=eligible.filter(i=>i!==first)
  const other=others.includes(action?.rival)?action.rival:others.includes(0)?0:
    others.sort((a,b)=>compare(hands[eligible.indexOf(b)],hands[eligible.indexOf(a)]))[0]
  const why=other===undefined?'Only one eligible player.':labels[first]+' vs '+labels[other]+'. '+
    difference(hands[eligible.indexOf(first)],hands[eligible.indexOf(other)],s.board).why
  const facts='Showdown. '+results+'. '+(s.folded?'The learner folded. ':'')+
    (side?'Side '+side:'Main')+' hands. '+ranks+'. '+why
  // Hypothetical edits are never part of the actual result.
  return action?.branch?('Hypothetical exercise. '+plan.text.slice(0,245)+' Actual showdown. '+results+'.'):facts
}

function compareRows(s,{from,to,side=0,rival=0}={}){
  const swap=c=>c===from?to:c
  const holes=s.holes.map(h=>h.map(swap)), board=s.board.map(swap)
  const hands=holes.map(h=>h.length?best(h,board):null)
  const pot=s.pots[side], top=winners(hands,pot.eligible)
  const others=pot.eligible.filter(i=>i!==0)
  const seat=others.includes(rival)?rival:winners(hands,others)[0]
  const mine=hands[0], other=hands[seat]
  const {why,simple,key,hits}=difference(mine,other,board)
  const rank=top.includes(0)?top.length===1?1:0:-1
  const visual={title:'Best five · '+(side?'side pot '+side:s.pots.length>1?'main pot':'showdown'),
    rows:[mine,other].map((h,i)=>row(labels[i?seat:0]+' · '+labelOf(h),h.best,hits[i])),
    note:'The lit cards show what decides this comparison.'}
  if(!compare(mine,other))visual.note='Only the best five count. Neither row has an advantage.'
  return {rank,key,why,simple,visual,seat,mine,other,board,holes,top}
}

// The learner can supply two private pairs and one shared board. This
// path has no live player names, wager, hidden cards or showdown identity.
export function compareExample({you,them,board}){
  if(![you,them,board].every(Array.isArray)||you.length!==2||them.length!==2||
    board.length<3||board.length>5||!unique([...you,...them,...board]))return null
  const shared=evaluate(board)
  const score=hand=>{
    const h=best(hand,board)
    // Show the board itself if the same result is possible without using
    // either private card, even when the evaluator chose an equivalent five.
    return board.length===5&&compare(shared,h)===0?shared:h
  }
  const mine=score(you),other=score(them)
  const {key,hits,why,simple}=difference(mine,other,board)
  const rows=[mine,other].map((h,i)=>row((i?'Friend':'You')+' · '+labelOf(h),h.best,hits[i]))
  const visual={title:'Your example · best five',rows,note:'Each player can use the same shared cards.'}
  return {mine,other,visual,key,why,simple,rank:compare(mine,other)}
}

function byStreet(s){
  const steps=['Flop','Turn','River']
  const changes=[]
  let before
  const rows=steps.map((stage,i)=>{
    const part=s.board.slice(0,i+3)
    const hand=best(s.holes[0],part)
    const newCards=i?[part.at(-1)]:part
    if(i){
      const what=hand.rank>before.rank?'made '+handName(hand):
        compare(hand,before)>0?'improved the ranks in the same pattern':'left your best five equal in strength'
      changes.push('The '+stage.toLowerCase()+' ('+shorthand(part.at(-1))+') '+what+'.')
    }
    before=hand
    return row(stage+' · '+labelOf(hand),hand.best,indices(hand.best).filter(j=>newCards.includes(hand.best[j])))
  })
  const visual={title:'Your best five as cards appeared',rows,
    note:'New shared cards light up if they enter your best five.'}
  return {key:'streets',text:'You began with '+list(s.holes[0])+'. The first three shared cards, the flop, gave you '+
    handName(best(s.holes[0],s.board.slice(0,3)))+'. '+changes.join(' '),visual}
}

// A learner who won may still want to test the limits of their hand.
// Replace one revealed opponent only, keeping every other shown card fixed.
// The set of examples is never presented as a betting range or a probability.
function oneBetter(s,seat){
  const fixed=[...s.board,...s.holes.flatMap((h,i)=>i===seat?[]:h)]
  const pool=pack.filter(c=>!fixed.includes(c))
  const hero=best(s.holes[0],s.board)
  let witness, tie=false
  for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
    const cards=[pool[i],pool[j]], score=best(cards,s.board)
    const gap=compare(score,hero)
    if(!gap)tie=true
    if(gap>0&&(!witness||compare(score,witness.score)<0))witness={cards,score}
  }
  if(!witness)return {key:'five',text:'Holding the rest of the shown cards fixed, no replacement hand for '+labels[seat]+
    ' beats yours. '+(tie?'Another player could match your best five.':'Even a tie is impossible here.'),
    visual:{title:'Your best five',rows:[row(labelOf(hero),hero.best,indices(hero.best))]}}
  const {cards,score}=witness
  const {why,hits}=difference(hero,score,s.board)
  return {key:'danger',text:'Your hand held up. In a hypothetical comparison, give '+labels[seat]+' '+list(cards)+' instead. '+why,
    visual:{title:'Hypothetical · same shared cards',rows:[
      row('You · '+labelOf(hero),hero.best,hits[0]),row('Example · '+labelOf(score),score.best,hits[1])
    ],note:'One possible stronger hand. The game result stays the same.'}}
}

// Parse rank/suit mentions independently from decisions about which available
// card they refer to. An indefinite article ("a king") is never an ace.
const signs={'♥':'h','♦':'d','♠':'s','♣':'c',heart:'h',diamond:'d',spade:'s',club:'c'}
const rankRE=String.raw`(?:${words.join('|')}|10|[2-9jqkt])`
const suitRE='(?:hearts?|diamonds?|spades?|clubs?|[♥♦♠♣])'
const referenceRE=new RegExp(String.raw`\b(10|[2-9ajqkt])([hdsc])\b|\b(${rankRE}|a(?=\s*[♥♦♠♣]|\s+of\s+|$))\b(?:\s*(?:of\s+)?(${suitRE}))?`,'g')
function references(t){
  return Array.from(t.matchAll(referenceRE),m=>{
    const token=m[1]||m[3], suit=m[2]||signs[m[4]?.replace(/s$/,'')]
    const rank=token==='10'?'T':faces[words.indexOf(token)]||token.toUpperCase()
    return {rank,suit}
  })
}
const matches=(card,ref)=>(!ref.rank||card[0]===ref.rank)&&(!ref.suit||card[1]===ref.suit)
const compact=t=>t.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9♥♦♠♣]+/g,' ').trim()
const noHand=two=>({key:'duel',text:'I don’t have a finished hand with the cards shown here. '+
  (two?'Two pair loses to three of a kind or better. Against another two pair, compare the higher pair, then the lower pair, then the last card.':'I’d need the winning five to explain that result.'),
  tool:{type:'practice',key:'duel'}})


// A two-card substitution is one operation. Read exact cards in the same
// order as the request, without counting "two cards" as a deuce or treating
// "change my queen to an ace" as a request to replace both hole cards.
export function privatePairRequest(text){
  const cards=[]
  const raw=String(text).slice(0,600).normalize('NFKC').replace(/\b(?:as|[2-9ajtqk][cdhs]|10[cdhs]){2}\b/gi,
    token=>/[A-Z0-9]/.test(token)?token.match(/(?:10|[2-9ajtqk])[cdhs]/gi).join(' '):token)
  const line=compact(raw).replace(referenceRE,(word,face,code,long,shape)=>{
    if(!shape&&!code)return word
    const rank=face||long
    cards.push((rank==='10'?'T':faces[words.indexOf(rank)]||rank.toUpperCase())+(code||signs[shape.replace(/s$/,'')]))
    return '#'
  })
  const s=line.replace(/\b(?:the|an?) (?=#)/g,'').replace(/\s+/g,' ')
  if(/\b(?:do not|dont|never|not asking|didnt|did not|did you|why did|why would|you said|versus|vs|against)\b/.test(s))return
  const head=s.split('#')[0]
  const named=labels.findIndex((n,i)=>i>0&&new RegExp('\\b'+n.toLowerCase()+'s?\\b').test(head))
  const other=named>0||/\b(?:(?:my )?(?:opponent|friend|rival|buddy|villain)s?|she|he|they|their|his|her|hers|them|the other player)\b/.test(head)
  const exactPair=/# (?:and |plus )?#/.test(s)
  const edit=/\b(?:change|swap|switch|replace|make|give|set|try|trade|instead|dealt|deal|had|held|meant|mean|got|were|suppose|what if|what about|imagine|pretend|say|if)\b/.test(s)
  const pair=/\b(?:(?:(?:hole|private|pocket) )?cards|hand|mine|both|pair|holdings?)\b/.test(head)
  const explicit=/\b(?:both|two|2|hole|private|pocket) (?:my |his |her |their |of my |two |of the |the |private |hole |pocket )*cards\b/.test(head)
  const personal=/\b(?:my|mine|i|me|ive|our|hero)\b/.test(head)
  const owner=other?'them':personal?'you':null
  const reveal=other&&/\b(?:flip(?:s|ped)?|show(?:s|ed|ing)?|expose[ds]?|turn(?:s|ed)? over|makes?|make with|holds?|has|have|holding|hid|reveal(?:s|ed)?)\b/.test(head)
  if(!edit&&!reveal||!other&&!personal&&!explicit)return
  if(/\b(?:board|shared|turn|river|flop|community)\b.*#/.test(s)&&!/\bon (?:this|the same|that) board\b/.test(head))return
  if(!exactPair){
    if(explicit&&/\b(?:change|swap|switch|replace|make|set)\b/.test(head)&&!/\b(?:one|first|second|left|right|either)\b/.test(head))
      return {owner,error:'Which two private cards should we try? Give the rank and suit of each card.'}
    return
  }
  if(cards.length===4&&/# (?:and )?# (?:to|for|with|into) # (?:and )?#/.test(s))
    return {owner,named,cards:cards.slice(2),expected:cards.slice(0,2)}
  if(!pair&&!reveal&&!/\b(?:have|held|dealt|hold|holding|had|give|deal|got|ive|gets?|were|instead|has|shows?|mean|meant)\b/.test(head))return
  if(cards.length!==2)return
  return {owner,named,cards}
}
export function pairProblem(request,old){
  if(request.error)return request.error
  if(request.expected&&!sameSet(request.expected,old))return 'That pair isn’t in this example. Which player’s two cards do you mean?'
  if(!unique(request.cards))return 'A card can’t appear twice. Which two different private cards should we try?'
  if(sameSet(request.cards,old))return 'Those are already the two private cards. Which cards should change?'
}
const sameSet=(a,b)=>a.length===b.length&&a.every(c=>b.includes(c))&&unique(a)

export function differentResultRequest(t){
  return !/\b(?:bet\w*|raise\w*|call\w*|fold\w*|should|advice|odds|chance|what changed|dont|do not)\b/.test(t)&&
    (/\bwhat\b.*\b(?:needed|need|needs|have|had|has) to (?:be different|change|have changed)\b/.test(t)||
     /\b(?:another|different|opposite) (?:outcome|result|winner)\b|\b(?:reverse|flip|change) (?:the |that |this )?(?:result|winner|outcome)\b/.test(t)||
     /\b(?:could|can|would)\b.*\b(?:change|swap|replace)\b.*\b(?:win|won|won instead|beat them)\b/.test(t))
}
// Seek one witness, first trying the river, then a private or earlier
// shared card. Hold all other exposed cards and pot eligibility fixed.
// Prefer a kicker contrast where that is what decided the original hand.
export function resultChange({board,holes,pots},side=0,riverOnly=false,goal=''){
  const deal={board,holes,pots}
  const before=compareRows(deal,{side})
  const shown=new Set([...board,...holes.flat()])
  const available=pack.filter(c=>!shown.has(c))
  const forYou=/\b(?:i|me) (?:to |could |would |can |have )*(?:win|won|beat)\b/.test(goal)
  let otherWinner
  const slots=riverOnly?[board[4]]:[board[4],...holes[0],...board.slice(0,4).reverse()]
  for(const from of slots){
    let sample
    for(const to of available){
      const after=compareRows(deal,{side,from,to})
      if(after.top.length!==1||before.top.length===1&&after.top[0]===before.top[0])continue
      if(after.rank===-1){
        if(forYou)continue
        if(before.rank!==1){
          // A different opponent may win, even if the learner cannot.
          if(!otherWinner)otherWinner={from,to}
          continue
        }
      }
      if(!sample)sample={from,to}
      if(before.key!=='kicker'||after.key==='kicker')return {from,to}
    }
    if(sample)return sample
  }
  return otherWinner
}

// A branch contains only checked operations on revealed cards. Neither hand
// contents nor winner claims are read from chat history. Replay each change
// against the identified showdown, stopping if the history no longer fits.
const maxChanges=24
const supportedRef=r=>r==null||typeof r==='object'&&!!(r.rank||r.suit)&&
  (r.rank==null||typeof r.rank==='string'&&r.rank.length===1&&faces.includes(r.rank))&&
  (r.suit==null||['h','s','d','c'].includes(r.suit))
function replay(root,trail,side){
  if(!Array.isArray(trail)||trail.length>maxChanges)return null
  let {board,holes}=root
  for(const step of trail){
    if(step?.pair){
      const {seat,from,to}=step
      if(step.side!==side||!Number.isInteger(seat)||!root.pots[side].eligible.includes(seat)||
         !Array.isArray(from)||!same(from,holes[seat])||!Array.isArray(to)||to.length!==2||
         !unique(to)||sameSet(from,to))return null
      holes=holes.map((pair,i)=>i===seat?[...to]:pair)
      if(!unique([...board,...holes.flat()]))return null
      continue
    }
    if(!step||step.side!==side||!supportedRef(step.ref)||!Number.isInteger(step.variant)||step.variant<0||
       ![...board,...holes[0]].includes(step.from)||!pack.includes(step.to)||
       step.ref&&!matches(step.to,step.ref)||board.includes(step.to)||holes.flat().includes(step.to))return null
    const swap=c=>c===step.from?step.to:c
    board=board.map(swap)
    holes=holes.map(h=>h.map(swap))
  }
  // These are hypothetical cards. Only eligibility carries across, never
  // actual payouts or winners. compareRows re-evaluates the eligible players.
  return {board,holes,pots:root.pots.map(p=>({eligible:p.eligible}))}
}
function outcomeLabel(c){
  return c.rank===0?'you split':c.rank===1?'you win':'you lose'
}
function comparison(root,current,side){
  const before=compareRows(root,{side}),after=compareRows(current,{side})
  const lines=(c,label)=>c.visual.rows.map(r=>({...r,label:label+' · '+r.label.split(' · ')[0]}))
  const changes=[...root.holes.flat(),...root.board].flatMap((card,i)=>{
    const replacement=[...current.holes.flat(),...current.board][i]
    return card===replacement?[]:[shorthand(card)+' → '+shorthand(replacement)]
  })
  const delta=changes.length?changes.join(', ')+'. ':'The changes cancel each other out. '
  return {text:'In the original, '+outcomeLabel(before)+'. '+delta+'In the hypothetical, '+outcomeLabel(after)+'. '+after.why,
    key:after.key,visual:{title:'Original and hypothetical best fives',rows:[...lines(before,'Real'),...lines(after,'Test')],
    note:'Each pair of rows compares you with the strongest eligible rival in that version.'}}
}
function alternatives(s,from,ref,side){
  const visible=[...s.board,...s.holes.flat()]
  const cards=pack.filter(c=>!visible.includes(c)&&(!ref||matches(c,ref)))
  return cards.map(to=>({to,...compareRows(s,{side,from,to})}))
}
function replacement(s,from,ref,side,variant=0){
  if(!supportedRef(ref)||![...s.holes[0],...s.board].includes(from))
    return {key:'five',text:'Which of your two cards or the shared cards should change?'}
  const branches=alternatives(s,from,ref,side)
  if(!branches.length)return {key:'five',text:'That card is already showing, or all cards of that rank are in use. Which other card should we try?'}
  branches.sort((a,b)=>ref?.rank?
    Number(b.to[1]===from[1])-Number(a.to[1]===from[1]):
    b.rank-a.rank||compare(b.mine,a.mine))
  const pick=branches[variant%branches.length]
  const pot=side?'side pot '+side:s.pots.length>1?'the main pot':'the pot'
  const result=pick.rank===1?'win '+pot:pick.rank===0?'split '+pot:'lose '+pot
  const counts=[1,0,-1].map(score=>branches.filter(h=>h.rank===score).length)
  const river=from===s.board[4]
  const source=river?'the river':s.board.includes(from)?'a shared card':'your card'
  const phrase=counts.map((n,i)=>n+' '+['win','tie','loss'][i]+(n===1?'':i===2?'es':'s')).join(', ')
  const count=branches.length===1?'':ref?.rank&&counts.includes(branches.length)?
    'Every available '+cardWord(pick.to)+' gives the same result. ':ref?.rank?'Across '+branches.length+' available suits, '+phrase+'. ':
    'Across '+branches.length+' other '+(ref?.suit?suits[ref.suit]:river?'river cards':'cards')+', '+phrase+'. '
  const text='Hypothetical only. Change '+source+' from '+shorthand(from)+' to '+shorthand(pick.to)+
    ' and you would '+result+'. '+pick.why+' '+count.trim()
  const visual={...pick.visual,title:'What if · '+shorthand(from)+' → '+shorthand(pick.to),
    note:'Only one card changes. The revealed hands and bets otherwise stay fixed. You didn’t know these hands when betting.'}
  if(!pick.mine.best.includes(pick.to)&&!pick.other.best.includes(pick.to)){
    visual.note=shorthand(pick.to)+' stays outside both best fives. Everything else stays fixed.'
  }
  return {text:text.trim(),visual,key:pick.key,seat:pick.seat,branch:{from,to:pick.to,ref,variant,side}}
}

// Identify what the learner wants to compare before treating rank names as
// individual cards. A definition can intervene between a result and “here”.
// Explicit references to the original deal outrank a hypothetical branch.
function resultFocus(t){
  const literal=/\b(?:original|initial|actual|real|unmodified|unchanged|previous|last) (?:deal|hand|showdown|pot|result|outcome|winning hand|cards|board)\b/.test(t)
  const comparison=/\b(?:compare|versus|contrast|compared|different from|difference between)\b/.test(t)
  const original=literal&&!comparison&&!/\b(?:if|change|swap|replace|instead|alter)\b/.test(t)
  const deciding=/\b(?:(?:breaks?|broke|broken|breaking|decides?|decided|settles?|settled) (?:that |this |the |our |a )?(?:tie|pot|hand|result|game|winner|it)|(?:makes?|made|making) (?:all )?the difference|decisive card|deciding (?:card|rank|factor)|tie ?breaker|won (?:it|the pot) for|sets? (?:us|them|the hands) apart)\b/.test(t)
  const tie=/\b(?:tie|ties|tied|chop|chopped|split|splitting|share the pot|shared the pot)\b/.test(t)&&
    /\b(?:why|how come|shouldnt|should we|didnt|did we|arent|werent|wasnt|isnt|wouldnt|we both|both had|i had|here|thought|expected)\b/.test(t)&&
    !/\b(?:draws?|drawing|outs|odds|blinds?|action|bet|fold|raise|call)\b/.test(t)
  const equal=/\b(?:same|equal|matching|both|too|also)\b/.test(t)&&
    /\b(?:pair|pairs|kickers?|straight|flush|full house|three of a kind|four of a kind|high card)\b/.test(t)&&
    /\b(?:i had|my hand|we|both had|both have|ive got|i have|they had)\b/.test(t)
  return {original,deciding,tie:tie||equal}
}

// Result-specific context stays ephemeral. A reference is resolved against
// this very hand again, even if a stale conversation was accidentally passed.
export function outcomeReply({text='',history=[],showdown:s,view,q,inspected}){
  if(q)return null
  const raw=String(text).slice(0,600)
  const t=compact(raw).replace(/\bidgi\b/g,'i dont get it').replace(/\bkik(?:er|cer)\b/g,'kicker')
    .replace(/\bwdym\b/,'what did you mean').replace(/^y\b/,'why').replace(/\b(?:rivr|rver)\b/g,'river')
  const valid=matchesResult(s,view)
  const focus=valid?resultFocus(t):{}
  const backToHand=/\b(?:back to|revisit|return to|resume)\b.*\b(?:showdown|actual hand|previous hand|last hand|original hand|hypothetical (?:hand|river)|our (?:hand|showdown))\b/.test(t)
  const resumeTrial=backToHand&&/\bhypothetical\b/.test(t)
  const priorTurn=history.findLast(turn=>turn?.role==='assistant'&&(!backToHand||
    turn.outcome?.id===s?.id&&(!resumeTrial||turn.outcome?.branch)))
  const last=priorTurn?.outcome
  const prior=valid&&last?.id===s.id?last:null
  const undo=!!prior&&/\b(?:undo|revert|reverse|rewind|take (?:it|that|the change) back|put (?:it|that|the card) back|go back (?:a|one) (?:step|change)|go back$)\b/.test(t)
  const restore=focus.original||!!prior&&/\b(?:(?:restore|reset|revert|back to|show|return to|use|go to) (?:me )?(?:the |our |my )?(?:real|original|actual|unmodified|initial)(?: hand| cards| result| showdown)?|undo (?:it )?all|undo everything|start over|what (?:really|actually) happened|restore (?:the |my )?(?:table|hand|cards))\b/.test(t)
  const contrast=!!prior?.branch&&/\b(?:compare (?:them|it|both|(?:the |these |our )?(?:alternatives|versions|changes|outcomes|hands|scenarios)|the (?:two|results|outcomes)|with|to|that|this)|what (?:would |has |is |did )?chang(?:e|ed)|difference (?:between|from|now)|how (?:is|was) (?:that|this|it) different|before and after|versus (?:the |my )?original)\b/.test(t)
  const now=!!prior?.branch&&/\b(?:now|in (?:that|this|our|the) (?:example|version|scenario|hypothetical)|then|with (?:those|these|that|the new) cards?)\b/.test(t)
  const challenge=!!prior&&/\b(?:are you sure|double check|check (?:that|again|your work)|wait (?:a second|what)|i disagree|doesnt add up|that(?:s| is| was)? (?:not (?:right|true|correct)|incorrect|wrong)|you(?:re| are| were) (?:wrong|incorrect)|you missed|i thought (?:we|i|she|he) (?:won|lost|tied|split))\b/.test(t)
  const understood=!!prior&&!/\b(?:dont|do not|not really|still|why|how|what|if|did|confused)\b/.test(t)&&
    /^(?:(?:oh|ah|aha|ok|okay|yeah|yep|cool|thanks|right) )*(?:(?:i )?(?:get it|got it|see now|understand now|see|understand)|(?:that |it )?makes sense|so (?:the |a |my |our )?(?:pair (?:isnt|is not) everything|kick(?:er|ers) (?:count|matter|decide|can decide|break ties)|extra card (?:counts|matters|decides)))(?: now| thanks| for that)?$/.test(t)
  const navigation=undo||restore||backToHand||contrast
  const currentQuestion=now&&/\b(?:who|win|wins|loses|tied|tie|split|lose|won|lost|ahead|stronger|best|count|matter|beats|cards)\b/.test(t)
  const winningVariant=!!prior?.branch&&!prior.branch.pair&&/\b(?:which|what|any|is there|show me)\b.*\b(?:wins?|won|beats?|saves?|helps?|give me (?:a|the) win)\b/.test(t)&&
    !/\b(?:hand|hands|which player|what won|which cards counted|does .* beat|beats (?:a|an) )\b/.test(t)&&!/\b(?:if|replace|swap|change)\b/.test(t)
  const marked=raw.replace(/\bAs\b/g,'ace of spades').replace(/\bA\b(?=\s+(?:for|with|instead|to|becomes|was|were|had|be|in place))/, 'ace')
  const ref=references(compact(marked).replace(/\bas\b/g,' ')
    .replace(/\b(?:two|2) pairs?|\b(?:three|3|four|4) of a kind|\b(?:five|5|two|2) (?:cards|ranks|suits)|\b(?:best|winning) (?:five|5)\b/g,' '))
  // Statements of confusion ("I'm lost") are not evidence of a poker loss.
  // Leave general rules, comparisons and coaching actions to their own routes.
  if(/\blost (?:my train|the plot|track|count|focus|interest)\b/.test(t))return null
  if(!prior&&/\b(?:im|i am|i feel|feeling|got|getting|utterly|completely|kinda|really|still) lost\b|\blost (?:me|you)\b/.test(t)&&!/\b(?:why|how|i lost (?:this|the|my) (?:hand|pot)|why i lost)\b/.test(t))return null
  if(/\b(?:always|in general|usually|count as|count towards|make a straight|make a flush|most of the time|poker rules|is it true that|what is a|what is an|what does a|what are the rules|show me a|show me an|show me how to|what does .+ mean|what is the difference|can a|could a|would a|what happens if (?:we|everyone|nobody)|win without|do i have to)\b/.test(t)&&!/\b(?:river|turn|would a .+ have (?:won|helped)|this hand|this pot|here)\b/.test(t))return null
  const two=/\b(two|2) pairs?\b/.test(t)
  const loss=/\b(lose|lost|losing|loose|losse|lise|beaten|beat me|didnt win|did i not win)\b/.test(t)
  const result=/\b(who won|who would win (?:now|here|then)|why did (?:maya|theo|jules|nico|ivy) (?:win|lose)|why (?:they|i|you|we) (?:won|lost)|who (?:wins|takes it) (?:here|now|then)|which (player|hand) won|what won|what happened (at|in|to) (the |this |my )?(showdown|pot|hand)|explain (the |this |my )?(loss|result|outcome|showdown)|why (the |a )?(tie|split)|winning (hand|five|5)|what beat me|how did (she|he|they) win)\b/.test(t)||
    /\b(i|my|we|us|our|she|he|they|myself)\b/.test(t)&&
    (loss||/\b(did (i|we|they|she|he) (win|tie|split)|i tied|we tied|i won|we won|i split|i (didnt|did not) lose)\b/.test(t))
  const river=/\b(river|last (shared )?card|fifth (shared )?card|final (shared )?card)\b/.test(t)
  const could=/\b(could|would|might|couldve|wouldve)\b.*\b(won|win|beat them|beaten|tied)\b/.test(t)&&
    (river||/\b(could|would|might) i (?:have |of )?(won|tied|beaten)|\bi (couldve|wouldve) won\b|\b(if|otherwise|instead|different|change)\b/.test(t))
  const promote=ref.length===2&&/\b(could|can|might)\b.*\b(be|become|turn into)\b/.test(t)
  const whatIf=promote||/\b(if|instead|swap|switch|change|replace|different|pretend|simulate|substitute|suppose|what about|how about|make (?:it|this|that|mine)|try (?:a|an|the))\b/.test(t)
  const street=/\b(?:hand|rounds?|flop|river|turn|street|streets|shared|board|cards?|happened|deal|when did i)\b/.test(t)&&/\b(how|when|show|what|walk|explain)\b.*\b(evolve|develop|chang(?:e[ds]?|ing)|improv(?:e[ds]?|ing)|unfold|each (street|round|stage)|street by street|from (the )?flop|flop (and|to|turn)|on the (flop|turn)|turn and river|hand through|progress)\b/.test(t)
  const query=focus.deciding||focus.tie||/\b(which|show|what|where|why|do|does|did)\b.*\b(count|counts|counted|best (five|5)|winning (five|5)|kicker|five (cards )?(matter|play)|cards? (did|do) (i|we|they|she|he) use|won (this|the) hand|cards? (won|were used))\b/.test(t)
  const action=/\b(fold(s|ed|ing)?|call(s|ed|ing)?|raise[ds]?|raising|bets?|betting(?! rounds?)|check(s|ed|ing)?|should|advi[cs]e|recommend(ed|ing)?|mistake|decisions?|play(ed|ing)?|right (move|play)|wrong (move|play)|unlucky|lucky|luck|good|bad|poor|correct|incorrect|wrong|right(?! card)|smart|strategy|reasoning)\b/.test(t)
  if(action&&!focus.tie&&(!challenge||/\b(?:fold\w*|call\w*|rais\w*|bet\w*|decision\w*|should|advice|strategy)\b/.test(t))||/^(can|may) (i|we) win without|test me|quiz me|practi[cs]e|give me a lesson|teach me|coach less|replay/.test(t))return null
  if(!valid){
    if(result||could&&!/\b(next|if i|in theory)\b/.test(t)||river&&whatIf&&/\b(was|had been|different)\b/.test(t)&&(!view||view.board?.length===5))return noHand(two)
    return null
  }

  const danger=/\b(what|which hands?|what cards?|who) (?:else )?(?:can|could|would) (?:have )?(?:beat|beaten|outrank) (?:me|mine|my hand|this hand)\b/.test(t)
  const named=labels.findIndex((n,i)=>i>0&&new RegExp('\\b'+n.toLowerCase()+'s?\\b').test(t))
  const rivalRequest=named>0||/\b(her|his|their|opponents?|rivals?) (hand|cards|five|5)|\bwhat did (he|she|they) (hold|show|have)\b/.test(t)
  const insist=ref.length&&/\b(i had|i have|ive got|i got|my|but|there was|had (a|an|the)|doesnt my|wasnt (my|the))\b/.test(t)
  const stalled=!!prior&&/\b(?:(?:dont|do not|still|cannot|cant) (?:understand|get|see|follow)|lost me|im lost|confused|slow down|say .* differently|explain .* differently)\b/.test(t)
  const recheck=!!prior&&/^(?:(?:well|sorry|no|please|can you|could you|just|then|you|i|but) )*(?:(?:dunno|dont know|dont remember|have no idea|cant remember|dont have (?:it|them)) ?)?(?:look|look it up|look again|look at (?:it|the table|the game|the hand|the result|the screen)|check|check again|check the hand|tell me|you tell me|you know|you should know|you can see it)(?: please)?$/.test(t)
  const repeat=recheck||prior&&/^(?:okay |ok |please |can you |could you |i am |i feel |im |i |so |sorry |yeah |no |but )*(why|huh|what|lost|again|show me|show that|dont get it|dont understand|do not understand|dont follow|try again|explain differently|slow down|this makes no sense|what do you mean|what did you mean|explain|i (still )?(dont|do not|cant|cannot)|still|that (makes|doesnt)|simpler|simplify|im lost|im confused|walk me|break (it|that) down|say that|repeat|confused)\b/.test(t)&&
    !/\b(suit|rule|odds|position|money|blinds|always|rules|normally|usually|generally|ever|means|definition|difference|practice|what is a|what are|what happens if|what if|what about|what can|what could|what should|what would|what do i|what does|why is a|why does a)\b/.test(t)
  const suitWord=t.match(new RegExp('\\b('+suitRE+')\\b'))?.[1]
  const suitOnly=!ref.length&&signs[suitWord?.replace(/s$/,'')]
  const asSuit=t.match(new RegExp('\\b(?:to|into|with|for|as) (?:a |the )?('+suitRE+')(?= |$)'))?.[1]
  const toSuit=ref.length===1&&signs[asSuit?.replace(/s$/,'')]
  const sourceOnly=ref.length===1&&!toSuit&&/\b(?:replace|swap|switch|change)\b/.test(t)&&
    !/\b(?:to|with|for|into|instead)\b/.test(t)&&!river
  const pickedSuit=prior?.branch&&!prior.branch.pair&&suitOnly&&/^(?:a |the |try |how about |what about |and |or |now |please |instead |make it )*(?:hearts?|spades?|diamonds?|clubs?)(?: instead| then| please)?$/.test(t)
  const slot=t.match(/\b(?:my )?(first|second|left|right|1st|2nd) (?:one|card)\b/)
  const another=prior?.branch&&!prior.branch.pair&&!ref.length&&!suitOnly&&/\b(another|else|different (example|one)|next example)\b/.test(t)
  const pastChange=street&&/\b(did|has|when|changed|improve|improved)\b/.test(t)&&!/\b(if|instead|different|replace)\b/.test(t)
  const target=t.match(/\b(?:what if i (?:had|made)|could i have (?:had|made)|if i had (?:held|made)) (?:a |an )?(straight flush|royal flush|straight|flush|pair|two pairs?|three of a kind|full house|four of a kind)\b/)?.[1]
  const holeEdit=privatePairRequest(raw)
  const alternate=!holeEdit&&!ref.length&&differentResultRequest(t)
  const branch=!!holeEdit||alternate||!!target||another||pickedSuit||could&&!currentQuestion||promote||river&&whatIf&&!pastChange||
    (whatIf&&(ref.length||suitOnly&&prior?.focus)&&(/\b(if|swap|switch|change|replace|instead|substitute|simulate|suppose)\b/.test(t)||prior))||
    prior?.awaiting&&(ref.length||slot||suitOnly)||prior?.waitingForCard&&(ref.length||suitOnly)||prior?.branch&&ref.length&&t.split(' ').length<=3
  const sideMatch=t.match(/\bside pot(?: (one|two|three|four|\d+))?\b/)
  const pot=!!sideMatch||/\b(main pot|who (got|gets|collected) (my|the) chips|won the chips)\b/.test(t)
  if(!winningVariant&&!navigation&&!challenge&&!understood&&!currentQuestion&&!result&&!danger&&!street&&!query&&!repeat&&!insist&&!branch&&!rivalRequest&&!pot&&
    !/\b(what (do|did) i have|my (best|winning|losing) hand|showdown hands|who wins here|show me the result)\b/.test(t))return null
  if(query&&!focus.deciding&&!focus.tie&&!prior&&!/\b(my|our|us|here|actually|did|best|winning|which cards|what cards|show me)\b/.test(t)&&!result)return null
  const side=sideMatch?Number(sideMatch[1])||['','one','two','three','four'].indexOf(sideMatch[1]||'one'):
    /\bmain pot\b/.test(t)?0:(repeat||branch||rivalRequest||insist||navigation||challenge||understood||currentQuestion||query?prior?.side:0)||0
  const send=(info,state={})=>({...info,outcome:{id:s.id,side,...state}})
  const say=(text,key='duel',state={})=>send({text,key},state)
  if(!Number.isInteger(side)||!s.pots[side])return say('There was no such side pot in this hand. '+showdownText(s),'pot',{side:0})
  const p=s.pots[side]
  if(!s.shown||s.folded||!p.eligible.includes(0)){
    if(side&&!p.eligible.includes(0))return say('You weren’t eligible for side pot '+side+'. Only '+p.eligible.map(i=>labels[i]).join(' and ')+' could win that layer. '+showdownText(s),'pot')
    const summary=(!s.shown?'':s.folded?'You folded, so you were out of the running. ':'')+showdownText(s)
    const why=branch?' I can’t reconstruct a different result fairly. A fold or an unshown hand leaves information missing.':
      ' Folding takes you out of the hand regardless of which cards turn up later.'
    if(!s.shown){
      const name=labels[p.winners[0]]
      const reason=branch?why:' There was no showdown. Nobody had to show their cards.'
      if((recheck||stalled||repeat)&&!branch)return say('Folding means giving up your chance to win this pot. '+
        (s.folded?name+' was the only player left':'You were the only player left')+
        ', so '+(s.folded?name+' got':'you got')+' the '+p.amount+' chips. The cards didn’t decide this one.','call')
      return say(summary+reason,'call')
    }
    const rows=p.winners.slice(0,3).map(i=>{
      const h=best(s.holes[i],s.board)
      return row(labels[i]+' · '+labelOf(h),h.best)
    })
    return send({text:summary+why,key:'call',visual:{title:'Shown winning cards · main pot',rows}})
  }
  if(p.eligible.length<2)return say(showdownText(s)+' You alone were eligible for this side pot. There was no one to compare against here.','pot')
  if(named>0&&!p.eligible.includes(named))return say(labels[named]+' wasn’t in contention for this pot. I can only compare the players who were in it.')
  const previous=prior?.side===side?prior:null
  const playing=previous?.rival&&p.eligible.includes(previous.rival)?previous.rival:0
  const active=named>0?named:(rivalRequest||holeEdit?.owner==='them'||repeat&&!danger&&!restore)&&playing?playing:0
  if((rivalRequest||holeEdit?.owner==='them')&&!active&&p.eligible.length>2)return say('Whose cards do you mean, '+p.eligible.filter(Boolean).map(i=>labels[i]).join(' or ')+'?')

  // "Who won?" asks for the actual result. "Who wins now?" stays on the
  // active change. Undo removes one operation, restore removes the whole path.
  const actual=restore||!now&&!branch&&!challenge&&!contrast&&!stalled&&!winningVariant&&(result||pot||danger||street)
  let trail=actual?[]:previous?.trail??[]
  if(!replay(s,trail,side))return say('I can’t verify those changes. Shall we start again with the original cards?')
  const rolled=undo&&!actual?trail.at(-1):null
  if(rolled)trail=trail.slice(0,-1)
  const saved=trail.at(-1)
  const current=replay(s,trail,side)
  const keep={trail,branch:saved,focus:rolled?.pair?undefined:rolled?.from||(actual?undefined:previous?.focus),rival:playing}
  const clarify=(text,state={})=>say(text,'five',{...keep,...state})
  if(backToHand&&resumeTrial&&!saved)return clarify('Which change should we try again? I still have the original cards.')
  if(contrast&&saved&&!branch&&!street)return send(comparison(s,current,side),keep)
  if(holeEdit&&!undo&&!restore){
    if(!holeEdit.owner)return clarify('Whose two cards should change, yours or another player’s?')
    if(holeEdit.owner==='them'&&named<0&&p.eligible.length>2)
      return clarify('Which player’s cards should change, '+p.eligible.filter(Boolean).map(i=>labels[i]).join(' or ')+'?')
    if(trail.length>=maxChanges)return clarify('Undo a change or restore the original cards before trying another pair.')
    const seat=holeEdit.owner==='you'?0:active||p.eligible.find(Boolean)
    if(!p.eligible.includes(seat)||current.holes[seat].length!==2)return clarify('Which player with two shown cards do you mean?')
    const from=current.holes[seat], issue=pairProblem(holeEdit,from)
    if(issue)return clarify(issue)
    const step={pair:true,side,seat,from,to:holeEdit.cards}
    const path=[...trail,step], next=replay(s,path,side)
    if(!next)return clarify('A private card is already on the board or in another shown hand. Which different cards should we try?')
    const changed=compareRows(next,{side})
    const owner=seat?labels[seat]+'’s':'your'
    const pot=side?'side pot '+side:s.pots.length>1?'the main pot':'the pot'
    const text='Hypothetical only. Replace '+owner+' '+list(from)+' with '+list(step.to)+'. Now '+outcomeLabel(changed)+' '+pot+'. '+changed.why
    changed.visual.title='Hypothetical · '+list(from)+' → '+list(step.to)
    changed.visual.note='The shared cards and all other hands stay fixed. The game result is unchanged.'
    return send({text,key:changed.key,visual:changed.visual},{rival:changed.seat,trail:path,branch:step})
  }
  if(alternate&&!undo&&!restore){
    if(trail.length>=maxChanges)return clarify('Undo a change or restore the original cards before trying another example.')
    const suggestion=resultChange(current,side,river,t)
    if(!suggestion)return clarify('I checked each possible single replacement '+(river?'for the river':'among your cards and the board')+'. None flips this pot outright. Want to try two new private cards?')
    const {from,to}=suggestion
    const {branch:step,seat:rival,...info}=replacement(current,from,{rank:to[0],suit:to[1]},side)
    const path=[...trail,step]
    if(!step||!replay(s,path,side))return clarify('I couldn’t verify a change. Which cards should we check?')
    if(p.eligible.length>2)info.text+=' '+labels[rival]+(compareRows(replay(s,path,side),{side}).rank===1?' is the strongest opponent.':' wins this example.')
    info.visual.note='One possible example using hands revealed at showdown. It doesn’t tell us which bet was best.'
    return send(info,{rival,trail:path,branch:step,focus:step.to})
  }
  if(winningVariant&&saved){
    const earlier=replay(s,trail.slice(0,-1),side)
    const rank=ref[0]?.rank||saved.ref?.rank
    const filter=rank?{rank}:null
    const options=alternatives(earlier,saved.from,filter,side)
    const wins=options.filter(c=>c.rank===1),ties=options.filter(c=>!c.rank)
    if(!options.length)return clarify('No other card of that rank is available. Which rank should we try?')
    if(!wins.length){
      const detail=ties.length?' You could split with '+list(ties.map(c=>c.to).slice(0,5))+(ties.length>5?' for example.':'.'):''
      return say('None of the '+options.length+' available replacements wins this pot outright.'+detail,'five',keep)
    }
    const example=wins[0]
    const text=wins.length===1?'Only '+shorthand(example.to)+' wins outright in place of '+shorthand(saved.from)+'. '+example.why:
      'In place of '+shorthand(saved.from)+', '+wins.length+' of '+options.length+' replacements win outright. '+
      (wins.length<=5?list(wins.map(c=>c.to))+'. ':'Here’s '+shorthand(example.to)+'. ')+example.why
    const step={from:saved.from,to:example.to,ref:filter,side,variant:0}
    const path=[...trail.slice(0,-1),step]
    const visual={...example.visual,title:'Hypothetical · '+shorthand(saved.from)+' → '+shorthand(example.to),
      note:'The other shown cards stay fixed. These outcomes use information revealed at showdown.'}
    return send({text,key:example.key,visual},{rival:example.seat,trail:path,branch:step,focus:step.to})
  }
  if((street||repeat&&prior.stage==='street'&&!result&&!query&&!rivalRequest)&&!branch&&!undo&&!restore){
    const stages=byStreet(current)
    if(repeat&&prior.stage==='street')stages.text='Follow your rows from top to bottom. Start with the flop. A card that joined your best five on the turn or river lights up. An unchanged row means the new card stayed out.'
    if(saved){
      stages.text='In our hypothetical, '+stages.text.replace(/^You/,'you')
      stages.visual.title='Hypothetical best five by round'
    }
    return send(stages,{...keep,stage:'street'})
  }
  if(danger&&p.winners.includes(0)&&!saved)return send(oneBetter(s,p.eligible.find(Boolean)),{showDanger:true})
  const comp=compareRows(current,{side,rival:active})
  const {mine,other,visual,key,why,simple,seat}=comp
  const state={...keep,rival:seat}
  const name=labels[seat]
  const visible=[...current.holes[0],...current.board]
  const available=c=>visible.includes(c)
  const point=prior&&inspected&&Number.isInteger(inspected.row)&&Number.isInteger(inspected.index)&&
    priorTurn.visual?.rows?.[inspected.row]?.cards?.[inspected.index]===inspected.card&&pack.includes(inspected.card)?inspected.card:null
  const specify=(fromRef,all=visible)=>all.filter(c=>matches(c,fromRef))
  if(understood){
    const takeaway=key==='kicker'?'When the matching groups tie, compare the extra cards in order. Stop at the first difference.':
      !compare(mine,other)?'Equal best fives stay tied. A sixth card can’t break the tie.':
      'First compare the patterns, then the ranks within them.'
    return say(takeaway+' We can leave it there.',key,state)
  }
  if(branch&&!undo&&!restore){
    // “Another river” varies the last substitution. A second, distinct
    // change instead applies to the cards currently on screen.
    const reverse=/\b(instead of|in place of|rather than)\b/.test(t)
    const awaiting=supportedRef(previous?.awaiting)&&previous?.awaiting&&!whatIf
    const fromRef=ref.length>=2?(reverse?ref[1]:ref[0]):toSuit||sourceOnly?ref[0]:awaiting?ref.at(-1):null
    let toRef=toSuit?{rank:ref[0].rank,suit:toSuit}:sourceOnly?null:another?saved?.ref:awaiting?previous.awaiting:reverse?ref[0]:ref.at(-1)
    const onlyMine=/\b(my|mine|i also (?:had|got|have))\b/.test(t)
    const first=onlyMine?current.holes[0]:visible
    const initial=onlyMine?s.holes[0]:[...s.holes[0],...s.board]
    // An illustrative river chosen by us is distinct from a learner's
    // requested card. A standalone proposal about their real hole card
    // starts from the actual deal. "Also" and "now" explicitly compose.
    const standalone=saved&&!saved.pair&&!saved.ref?.rank&&current.board[4]===saved.to&&onlyMine&&
      !now&&!/\b(?:and|also|too|keep|as well|continue|same|plus)\b/.test(t)
    const usingOriginal=fromRef&&specify(fromRef,initial).length>0&&
      (standalone||!specify(fromRef,first).length)
    const again=saved&&!saved.pair&&(another||pickedSuit||!fromRef&&!slot&&!river&&!point&&
      (/^(?:and |or )?(?:what about|how about|try|instead|actually|i meant)\b/.test(t)||ref.length&&t.split(' ').length<=3))
    const path=usingOriginal?[]:again?trail.slice(0,-1):trail
    const base=replay(s,path,side)
    const shown=[...base.holes[0],...base.board]
    const change=(from,to,variant=0)=>{
      if(path.length>=maxChanges)return clarify('We’ve explored a lot of changes. Undo one, or restore the original hand?')
      const {branch:next,seat:rival,...info}=replacement(base,from,to,side,variant)
      if(!next)return send(info,state)
      const steps=[...path,next]
      if(!replay(s,steps,side))return clarify('I couldn’t verify that change. Which of the shown cards should we replace?')
      if(usingOriginal)info.text='Starting from the original deal. '+info.text
      if(path.length)info.visual.note='Earlier changes stay in this example. The actual result is untouched.'
      return send(info,{focus:next.to,rival,branch:next,trail:steps})
    }
    if(target){
      const goal=target==='pair'?'one pair':target==='two pairs'?'two pair':target
      const candidates=pack.filter(c=>!base.board.includes(c)&&!base.holes.flat().includes(c))
      // Test one actual substitution, never manufacture an impossible winner.
      for(const from of river?[base.board[4]]:[...base.holes[0],base.board[4]]){
        const to=candidates.find(c=>{
          const h=evaluate(shown.map(original=>original===from?c:original))
          return h.name.toLowerCase()===goal&&h.best.includes(c)
        })
        if(to)return change(from,{rank:to[0],suit:to[1]})
      }
      return send({text:'I checked every replacement for '+(river?'the river':'one of your cards or the river')+'. None makes '+goal+' your best five. Try the hand patterns separately.',key:'order',tool:{type:'practice',key:'order'}},state)
    }
    if(!river&&(rivalRequest||/\b(her|his|their|opponents?|rivals?|she|he|they)\b/.test(t)))return clarify('For a new example I can change one of your cards or a shared card. Which would you like to change?')
    if(ref.length>2)return clarify('Let’s change one card at a time. Which card would you like to replace, and with what?')
    let options
    if(slot)options=[base.holes[0][['first','1st','left'].includes(slot[1])?0:1]]
    else if(river||could&&!toRef)options=[base.board[4]]
    else if(/\bturn\b/.test(t))options=[base.board[3]]
    else if(fromRef)options=specify(fromRef,onlyMine?base.holes[0]:shown)
    else if(again)options=[saved.from]
    else if(point){
      if(!available(point))return clarify('Which of your two cards or the shared cards should we change?')
      options=[point]
    }else if(previous?.focus&&first.includes(previous.focus))options=[previous.focus]
    else if(onlyMine){
      const deciding=key==='kicker'&&/\b(?:kicker|mine|also|too)\b/.test(t)&&mine.best[visual.rows[0].highlight[0]]
      options=deciding&&current.holes[0].includes(deciding)?[deciding]:current.holes[0]
    }else options=shown
    if(suitOnly){
      if(awaiting)options=options.filter(c=>c[1]===suitOnly)
      else toRef={suit:suitOnly,rank:pickedSuit?saved.to[0]:!river&&options.length===1?options[0][0]:undefined}
    }
    if(options.length!==1){
      if(!options.length)return clarify('I can’t find that card among your two and the shared cards. Which of '+list(shown)+' do you mean?',{awaiting:toRef})
      return clarify('Which card should change, '+list(options)+'? Give me its rank and suit.',{awaiting:toRef})
    }
    const from=options[0]
    if(fromRef&&!matches(from,fromRef))return clarify('That card is '+shorthand(from)+'. Which card did you want to replace?')
    if(!toRef&&!another&&!could&&!river&&!/\b(?:different|else|another)\b/.test(t))return clarify('What would you like to replace '+shorthand(from)+' with?',{focus:from,waitingForCard:true})
    return change(from,toRef,another&&saved?(saved.variant+1)%52:0)
  }
  if(previous?.showDanger&&repeat&&!result&&!rivalRequest&&!query){
    const sample=oneBetter(s,p.eligible.find(Boolean))
    if(sample.visual.rows.length>1)sample.text='This is an example, separate from your result. Compare just the lit cards in each best five.'
    return send(sample,{showDanger:true})
  }
  const changedCards=saved?.pair?list:shorthand
  const prefix=saved?'In our example, '+changedCards(saved.from)+(saved.pair?' become ':' becomes ')+changedCards(saved.to)+'. ':''
  if(saved)visual.title='Hypothetical · '+changedCards(saved.from)+' → '+changedCards(saved.to)
  if((focus.deciding||focus.tie)&&!undo&&!restore){
    const sameFive=!compare(mine,other)
    const actual=saved?prefix+'Here '+outcomeLabel(comp)+'. ':showdownText(s)+' '
    const rule=focus.tie&&!sameFive?'A split needs equal value across all five cards. ':''
    if(key!=='kicker')return send({key,text:actual+rule+why,visual},state)
    const ours=mine.best[visual.rows[0].highlight[0]],theirs=other.best[visual.rows[1].highlight[0]]
    const rivalCard=name+'’s '+shorthand(theirs)
    const decisive=compare(mine,other)>0?'Your '+shorthand(ours)+' beats '+rivalCard:rivalCard+' beats your '+shorthand(ours)
    const tied=mine.rank===1?'The pair of '+plural(mine.values[0])+' ties. ':mine.rank===2?'Both pairs tie. ':'The matched groups tie. '
    const lit=visual.rows[0].highlight[0]
    const matching=mine.best.slice(sizes[mine.rank],lit).map(cardWord)
    const equal=matching.length?'The '+matching.join(' and ')+(matching.length===1?' matches':' match')+' too. ':''
    return send({key,text:actual+rule+tied+equal+decisive+'. That extra card is the deciding kicker.',visual},
      {...state,focus:current.holes[0].includes(ours)?ours:undefined})
  }
  if(insist&&!rivalRequest&&!result&&!undo&&!restore){
    const card=ref.at(-1)
    const own=specify(card,current.holes[0]), shared=specify(card,current.board)
    const cards=own.length?own:shared
    if(!cards.length)return clarify('I see '+list(current.holes[0])+' in your hand and '+list(current.board)+' on the table. Which card do you mean?')
    const played=cards.filter(c=>mine.best.includes(c))
    const effect=played.length?list(played)+' counted in your best five ('+mine.detail.toLowerCase()+').':list(cards)+' didn’t improve your best five.'
    const location=own.length?'':'The '+cardWord(cards[0])+' was shared. Everyone could use it. '
    const single=mine.rank===0&&other.rank>0?' One high card can’t beat '+handName(other)+'. '+name+' matched the pattern shown below.':' '+why
    const edge=visual.rows[0].highlight[0]
    const deciding=key==='kicker'&&played.includes(mine.best[edge])
    const power=compare(mine,other)>0
    const ours='your '+cardWord(mine.best[edge]), theirs=name+'’s '+cardWord(other.best[edge])
    const kicker=deciding?'Your '+cardWord(mine.best[edge])+' is the '+(edge===sizes[mine.rank]?'highest':'next')+
      ' extra card in your row. '+(power?'It beats '+theirs:theirs+' beats '+ours)+'. That deciding card is called a kicker.':
      location+effect+single
    return send({key,text:prefix+kicker,visual},{...state,focus:cards.length===1?cards[0]:undefined})
  }
  if(challenge){
    const title=saved?'In the hypothetical, '+outcomeLabel(comp)+'. ':showdownText(s)+' '
    return send({text:'I checked both best fives again. '+title+list(mine.best)+' against '+list(other.best)+'. '+why,key,visual},state)
  }
  if((repeat||stalled)&&!rivalRequest&&!query&&(!result||stalled)&&!danger&&!navigation&&!currentQuestion){
    const depth=(Number.isInteger(prior.depth)?prior.depth:0)+1
    const short=depth%3
    if(short===1){
      visual.rows=visual.rows.map(r=>({...r,dim:indices(r.cards).filter(i=>!r.highlight.includes(i))}))
      visual.note='Try saying the ranks of the lit cards out loud.'
    }
    if(short===2){
      const parts=visual.rows.map(r=>list(r.highlight.map(i=>r.cards[i])))
      return send({key,text:prefix+'One comparison at a time. Your deciding cards are '+parts[0]+'. '+name+' has '+parts[1]+'. '+why,visual},{...state,depth})
    }
    if(!short)return send({key:'five',text:prefix+'Start with the five shared cards. Each player can improve that group by using one or both private cards. Compare the two resulting rows. '+why,visual},{...state,depth})
    return send({key,text:prefix+simple,visual},{...state,depth})
  }
  const claim=two&&mine.rank!==2?'Check the two pair claim. Your best five made '+handName(mine)+'. ':''
  const head=saved?prefix+'Here '+outcomeLabel(comp)+'. ':rivalRequest?name+' showed '+list(current.holes[seat])+'. ':showdownText(s)+' '
  const own=mine.best.filter(c=>comp.holes[0].includes(c))
  const uses=query?(own.length?'One best five uses '+list(own)+' with '+(5-own.length)+' shared cards. ':'You use all five shared cards. '):''
  const line='You had '+handName(mine)+'. '+name+' had '+handName(other)+'. '
  const lead=undo||restore?rolled&&saved?'Last change undone. ':'Back to the original hand. ':''
  const firstKicker=key==='kicker'&&mine.rank===1&&visual.rows[0].highlight[0]===2
  const pair=firstKicker?'You both had a pair of '+plural(mine.values[0])+'. Set those pairs aside. '+
    (compare(mine,other)>0?'Your '+cardWord(mine.best[2])+' beats '+name+'’s '+cardWord(other.best[2]):
       name+'’s '+cardWord(other.best[2])+' beats your '+cardWord(mine.best[2]))+'. That extra card is the kicker.':''
  const reason=claim||uses?(claim||uses)+why:pair||(key==='kicker'?why:line+why)
  return send({key,text:lead+head+reason,visual},state)
}
