// A learner's two-player example is one deck, two private pairs and one
// shared board. Missing slots are never filled from the game beneath it.
import {deck,evaluate} from './cards.js'
import {shorthand} from './art.js'
import {compareExample,privatePairRequest,pairProblem,differentResultRequest,resultChange} from './showdown.js'
import {personas} from './bots.js'
import {atRank} from './semantics.js'

const pack=new Set(deck())
const roles=['you','them','board']
const blank=()=>({you:[],them:[],board:[]})
const all=s=>roles.flatMap(k=>s[k])
const list=cs=>cs.map(shorthand).join(' ')
const valid=s=>s&&roles.every(k=>Array.isArray(s[k])&&s[k].length<=(k==='board'?5:2)&&s[k].every(c=>pack.has(c)))&&
  new Set(all(s)).size===all(s).length
const keyOf=s=>roles.map(k=>s[k].join('')).join('/')
const memory=trail=>({id:keyOf(trail[0]),trail})
const verified=m=>Array.isArray(m?.trail)&&m.trail.length>0&&m.trail.length<=20&&m.trail.every(valid)&&keyOf(m.trail[0])===m.id
const clarify=(text,state)=>({text,key:'five',unclear:true,...(state?{sharedExample:state}:{})})
const append=(m,next)=>memory(m.trail.length<20?[...m.trail,next]:[m.trail[0],...m.trail.slice(-18),next])
const opponent=/\b(?:friend|opponent|rival|villain|buddy|mate|he|she|they|other (?:person|player|hand)|player (?:2|two|b)|maya|theo|jules|nico|ivy|versus|vs|against)\b/i
const community=/\b(?:board|flop|community|shared|middle|river|turn|on|table)\b/i
const personal=/\b(?:i|ive|mine|hero|player (?:1|one|a)|my (?:cards|hand|hole cards))\b/i
const suit={'♥':'h','♦':'d','♠':'s','♣':'c',heart:'h',diamond:'d',spade:'s',club:'c'}
const notation=/\b(10|[2-9ajtqk])([cdhs]\b|\s*[♥♦♠♣])|\b(10|[2-9ajtqk]|two|three|four|five|six|seven|eight|nine|ten|jack|queen|king|ace)\s+of\s+(hearts?|diamonds?|spades?|clubs?)\b/gi
function tokens(f){
  return [...f.raw.matchAll(notation)].filter(m=>m[0]!=='as'||f.cards.includes('As')).map(m=>{
    const rank=atRank((m[1]||m[3]).toLowerCase())
    const name=(m[2]||m[4]).trim().toLowerCase().replace(/s$/,'')
    return {start:m.index,end:m.index+m[0].length,card:rank+(suit[name]||m[2]?.toLowerCase())}
  })
}
// Read the closest subject before each group. This supports board-first,
// opponent-first and "hand vs hand on board" without relying on fixed offsets.
function parseGroups(f,items){
  const groups=blank()
  let role,offset=0
  for(const item of items){
    const before=f.raw.slice(offset,item.start).replace(/[’']/g,'')
    const candidates=[personal,opponent,community].map((re,i)=>({key:roles[i],at:before.search(re)}))
      .filter(x=>x.at!==-1).sort((a,b)=>b.at-a.at)
    const label=candidates[0]?.key
    if(label)role=label
    if(!role)role='you'
    groups[role].push(item.card)
    offset=item.end
  }
  return groups
}
// A suit can qualify a whole list of ranks. Keep unknown private cards
// absent, even when someone describes a pair without naming its suits.
const boardLabel=/\b(?:board|middle|community cards|shared cards|on the table)\b/
function groupedBoard(ctx,items,old){
  const {t}=ctx
  const start=boardLabel.exec(t)
  if(!start)return
  const rest=t.slice(start.index+start[0].length)
  const words=rest.trim().split(' ')
  while(/^(?:is|has|shows|are|reads|comes|come|was|were|the)$/.test(words[0]))words.shift()
  const ranks=[]
  while(words.length&&ranks.length<5){
    if(words[0]==='and'&&ranks.length===4)words.shift()
    const r=atRank(words[0])
    if(!r)break
    ranks.push(r)
    words.shift()
  }
  const group=words.join(' ').match(/^(?:(?:and|theyre|they|are|of|in|the|all|same|suit) )*(heart|spade|diamond|club)\b/)
  let board
  if(ranks.length===5&&group){
    board=ranks.map(r=>r+suit[group[1]])
  }else if(items.length===5&&parseGroups(ctx.f,items).board.length===5){
    board=items.map(x=>x.card)
    // Leave incomplete conventional boards to the standard parser.
    if(new Set(board).size===5&&evaluate(board).name!=='Royal flush')return
  }else return
  if(new Set(board).size!==5)return clarify('That would repeat a physical card on the board. Which rank or suit needs changing?',old)
  const deal={...blank(),board,grouped:true}
  if(group&&ranks.length===5){
    const given=items.filter(x=>!/\b(?:two|pair of) $/i.test(ctx.f.raw.slice(0,x.start)))
    // Rank-only board notation has no individual card tokens. Classify
    // any explicit private cards by their own label, never by the live deal.
    const held=parseGroups(ctx.f,given)
    deal.you=held.you
    deal.them=held.them
    if(held.board.length||!valid(deal))return clarify('Which cards are private? Each exact card can appear only once.',old)
  }
  return explain(ctx,memory([deal]),'In your example, ',true)
}
function partialResult(state,lead){
  const s=state.trail.at(-1),board=s.board
  const common=evaluate(board)
  const visual={title:'Your example',rows:[{label:'Shared',cards:board}]}
  const reply={key:'five',sharedExample:state,visual}
  // No private cards can improve a shared royal. A private royal uses
  // at least three shared cards, ruling out a second royal in another suit.
  if(common.name==='Royal flush'){
    visual.rows[0].highlight=[0,1,2,3,4]
    return {...reply,text:lead+'the shared cards make a royal flush, the strongest possible hand. Everyone still in the hand plays those same five cards and splits the pot. Even a pair of aces can’t improve it.'}
  }
  for(const who of ['you','them']){
    if(!s[who].length)continue
    const hand=evaluate([...board,...s[who]])
    if(hand.name!=='Royal flush')continue
    const index=hand.best.flatMap((c,i)=>s[who].includes(c)?[i]:[])
    const yours=who==='you'
    visual.rows.push({label:yours?'Your five':'Their five',cards:hand.best,highlight:index})
    const used=list(index.map(i=>hand.best[i]))
    return {...reply,text:lead+(yours?'you win':'your friend wins')+'. The royal flush now needs '+used+' from '+(yours?'your':'their')+' private cards. Nobody else can use '+used+', so the pot is no longer split.'}
  }
  return {...reply,unclear:true,text:lead+'the board makes '+common.detail.toLowerCase()+'. Private cards might improve it. What are the two private cards for each player?'}
}
function moveOffBoard(ctx,state,items){
  const {t}=ctx
  const s=state.trail.at(-1)
  const m=t.match(/\b(\w+) (?:is|was|were|becomes|to) (?:a |the |of )?(club|diamond|spade|heart)\b/)
  if(!m||!atRank(m[1])||s.board.length!==5||!/\b(?:if|instead|change|switch|replace|what about)\b/.test(t))return
  const rank=atRank(m[1]),dest=rank+suit[m[2]]
  const matches=s.board.filter(c=>c[0]===rank)
  if(matches.length!==1)return clarify('Which exact shared card should change? Give its rank and suit.',state)
  const from=matches[0]
  if(dest===from)return clarify(shorthand(from)+' is already there. What would you like to change?',state)
  const next={...s,board:s.board.map(c=>c===from?dest:c)}
  let lead=shorthand(from)+' becomes '+shorthand(dest)+' on the board. '
  if(items.length){
    const who=/\b(?:i have|i hold|ive got|my hand|i get)\b/.test(t)?'you':opponent.test(t)?'them':null
    if(!who||items.length!==1||items[0].card!==from||s[who].length===2)return clarify('Which private card should be replaced, and which card should go on the board?',state)
    next[who]=[...s[who],from]
    lead+='With '+shorthand(from)+' replacing one of '+(who==='you'?'your':'their')+' private cards, '
  }
  if(!valid(next))return clarify('That would use a card twice. Which other card should we try?',state)
  return explain(ctx,append(state,next),lead,true)
}
function explain(ctx,state,lead='',edited=false){
  const s=state.trail.at(-1),{f,t}=ctx
  const reply={key:'five',sharedExample:state}
  const missing=[]
  if(s.you.length!==2)missing.push('your two private cards')
  if(s.them.length!==2)missing.push('the other player’s two cards')
  if(s.board.length<3)missing.push('at least the first three shared cards')
  if(missing.length&&s.board.length===5&&(s.grouped||evaluate(s.board).name==='Royal flush'))return partialResult(state,lead||'Here, ')
  if(missing.length)return clarify('To compare those hands, what are '+missing.join(' and ')+'? Give each card’s rank and suit.',state)
  const result=compareExample(s)
  if(!result)return clarify('Which two cards belong to each player, and which are shared?')
  const {mine,other,visual,key,rank,why,simple}=result
  const name=Number.isInteger(s.rival)&&personas[s.rival-1]?.name||'Your friend'
  const final=s.board.length===5
  const winner=rank>0?final?'You win. ':'You lead so far. ':rank<0?name+(final?' wins. ':' leads so far. '):
    final?'It’s a tie. You split the pot. ':'You’re tied so far. '
  const partial=final?'':' More shared cards can change the result.'
  const isRival=opponent.test(t)||/\b(?:his|her|their)\b/.test(t)
  const hand=isRival?other:mine, own=isRival?s.them:s.you
  const used=hand.best.filter(c=>own.includes(c))
  const subject=isRival?name+' uses ':'You use '
  const whose=used.length?'':subject+'all five shared cards. '
  const onBoard=!rank&&final&&[mine,other].every(h=>h.best.every(c=>s.board.includes(c)))
  const category=mine.name.toLowerCase()
  const pattern=([4,5,6,8].includes(mine.rank)?'a ':'')+category
  const hands=mine.name===other.name&&mine.rank>0?'Both hands make '+pattern+'. ':''
  const focused=/\b(?:what about|which|five|best|count|using|used|use|play|show|his|her|their|and my|what do)\b/.test(t)
  const reference=f.tokens.find(w=>w!=='a'&&atRank(w))
  const rankAsked=reference&&atRank(reference)
  const point=rankAsked&&own.find(c=>c[0]===rankAsked)
  let detail=hands+why
  if(!edited&&point&&/\b(?:tie|break|decide|kicker|my|but|count|help|beat)\b/.test(t)){
    const plays=hand.best.includes(point)
    detail=shorthand(point)+(plays?' appears in that best five. ':' sits outside that best five. ')+
      (onBoard?'The board already gives both of you '+pattern+'. A sixth card can’t break the tie.':why)
    reply.sharedExample={...state,focus:point}
  }else if(!edited&&focused){
    const reason=/\b(?:why|tie|explain|decide|kicker|beat|how come|win|lose)\b/.test(t)
    detail=(subject+list(hand.best)+'. '+whose+(reason?why:'')).trim()
  }else if(f.simpler){
    detail=simple
    visual.rows=visual.rows.map(r=>({...r,dim:r.cards.flatMap((_,i)=>r.highlight.includes(i)?[]:[i])}))
  }else if(onBoard){
    detail='The five shared cards make the same '+category+' for both players. Extra cards can’t break the tie.'
  }
  visual.note='Shared · '+list(s.board)+' · Your two · '+list(s.you)+' · Friend · '+list(s.them)
  if(name!=='Your friend'){
    visual.rows[1].label=visual.rows[1].label.replace(/^Friend/,name)
    visual.note=visual.note.replace('· Friend ·','· '+name+' ·')
    if(s.hypothetical)visual.title='Hypothetical · best five'
  }
  if(/\b(?:play|playing|using|use) (?:just |only |all of )?(?:the )?board\b/.test(t)){
    detail=onBoard?'Yes. Both players can use the board alone, all five shared cards. Nothing in either private hand improves them.':
      final?'The board alone doesn’t give both players their best five. '+why:'There aren’t five shared cards yet.'
  }
  const verdict=lead.endsWith(', ')&&/^(You|It’s)/.test(winner)?winner.charAt(0).toLowerCase()+winner.slice(1):winner
  return {...reply,key,text:lead+verdict+detail+partial,visual}
}

function change(ctx,state,items){
  const {t,inspected,prev}=ctx, s=state.trail.at(-1)
  const board=s.board
  if(items.length>2)return clarify('Which one card should change first, and what should replace it?',state)
  const dest=items.length===2&&/\b(?:instead of|in place of|rather than)\b/.test(t)?items[0].card:items.at(-1)?.card
  const river=/\b(?:river|fifth (?:shared )?card)\b/.test(t)
  const turn=/\b(?:the turn|turn (?:is|was|were)|fourth (?:shared )?card)\b/.test(t)
  const last=/\b(?:last|final) (?:shared )?card\b/.test(t)
  const reverse=/\b(?:instead of|in place of|rather than)\b/.test(t)
  const explicit=items.length===2?items[reverse?1:0].card:null
  const picked=inspected&&prev?.visual?.rows?.[inspected.row]?.cards?.[inspected.index]===inspected.card?inspected.card:null
  const index=river?4:turn?3:last?board.length-1:-1
  const add=river&&board.length===4||turn&&board.length===3||/\b(?:next card|add|deal)\b/.test(t)&&index<0
  if(add&&items.length===1){
    if(board.length>=5)return clarify('All five shared cards are already out. Which one should change?',state)
    if(all(s).includes(dest))return clarify('That card is already in this deal. Which card should come next?',state)
    return explain(ctx,append(state,{...s,board:[...board,dest]}),shorthand(dest)+' joins the board. ',true)
  }
  if(index>=board.length)return clarify('Which card comes before that one? The board currently has '+board.length+' shared cards.',state)
  let source=explicit||board[index]||picked||state.pending
  if(!source){
    const who=opponent.test(t)?s.them:/\b(?:my|mine)\b/.test(t)?s.you:all(s)
    const prefix=reverse?ctx.f.raw.slice(items[0]?.end||0).toLowerCase():ctx.f.raw.slice(0,items[0]?.start??ctx.f.raw.length).toLowerCase()
    const rank=prefix.split(/[^a-z0-9]+/).find(w=>w!=='a'&&atRank(w))
    const hits=rank&&who.filter(c=>c[0]===atRank(rank))
    if(hits?.length===1)source=hits[0]
    else if(hits?.includes(state.focus)&&/\b(?:that|this|new|changed)\b/.test(prefix))source=state.focus
    else if(!rank)source=state.focus
  }
  if(!source||!all(s).includes(source)||index>=0&&source!==board[index])return clarify('Which of the cards in this example should change? Please give its rank and suit.',state)
  const pending={...state,pending:source}
  if(!dest)return clarify('Which rank and suit should replace '+shorthand(source)+'?',pending)
  if(source===dest)return explain(ctx,state,shorthand(source)+' is already there. ',true)
  if(all(s).includes(dest))return clarify(shorthand(dest)+' is already in this example. Which different card should replace '+shorthand(source)+'?',pending)
  const next={...s,...Object.fromEntries(roles.map(k=>[k,s[k].map(c=>c===source?dest:c)]))}
  if(!valid(next))return clarify('I couldn’t verify that change. Which two cards should I use?',state)
  const updated={...append(state,next),focus:dest}
  return explain(ctx,updated,shorthand(source)+' becomes '+shorthand(dest)+'. ',true)
}
// Model a hypothetical opponent only from cards supplied by the learner.
// The public view gives us the learner and board. Never read opponents,
// folded cards, burn cards or the dealer's deck to check this hypothesis.
function hypotheticalPair(ctx,state,request){
  if(ctx.q||ctx.showdown&&!state||!request)return
  if(state&&!request.owner)return clarify('Whose private cards should change, yours or the other player’s?',state)
  const other=request.owner==='them'
  if(!state&&!other)return
  const role=other?'them':'you'
  let before=state?.trail.at(-1)
  if(!before){
    const active=ctx.prev?.scenarios?.active==='cards'&&ctx.prev.scenarios.branch?.trail?.at(-1)
    if(active&&(!Array.isArray(active.cards)||active.privateFirst!==true&&active.origin!=='table'))
      return clarify('Which two cards in your example are yours, and which are on the board?')
    const you=active?active.cards.slice(0,2):ctx.v?.mine||[]
    const board=active?active.cards.slice(2):ctx.v?.board||[]
    before={you:[...you],board:[...board],them:[],hypothetical:true}
    if(!valid(before))return clarify('Which two private cards and which board should I use?')
  }
  if(request.error)return clarify(request.error,state)
  const repeated=before[role].length===2&&request.cards.every(c=>before[role].includes(c))&&uniquePair(request.cards)
  if(repeated&&state&&!request.expected){
    if(other&&request.named>0&&request.named!==before.rival)return clarify('Do you want to replace the other player or add a third hand?',state)
    const pair=before[role]
    const score=before.board.length>=3&&evaluate([...pair,...before.board])
    if(!score)return explain(ctx,state)
    const who=other?personas[before.rival-1]?.name||'The other player':'You'
    const result=explain(ctx,state,'In this example, ',true)
    const hand=score.detail.toLowerCase()
    result.text=who+' would have '+hand+(hand.includes(score.name.toLowerCase())?'':' ('+score.name.toLowerCase()+')')+' with '+list(pair)+'. '+result.text
    return result
  }
  const issue=pairProblem(request,before[role])
  if(issue)return clarify(issue,state)
  const next={...before,[role]:[...request.cards],hypothetical:true}
  if(other&&request.named>0)next.rival=request.named
  if(!valid(next))return clarify('That card is already on the board or in the other hand. Which different cards should we try?',state)
  const trail=state?append(state,next):memory([next])
  const who=other?(personas[next.rival-1]?.name||'The other player')+' holds ':'You hold '
  const lead='Hypothetical only. '+who+list(next[role])+'. '
  const plan=explain(ctx,trail,lead,true)
  if(plan.unclear)plan.text=lead+plan.text
  return plan
}
const uniquePair=cards=>cards.length===2&&cards[0]!==cards[1]
function compareChanges(state,original){
  const before=original?state.trail[0]:state.trail.at(-2), after=state.trail.at(-1)
  if(!before||before===after)return clarify('There’s just one version so far. Which card would you like to change?',state)
  const a=compareExample(before), b=compareExample(after)
  if(!a||!b)return clarify('To compare versions I need both hands and at least three shared cards in each.',state)
  const result=(score,deal)=>score.rank===0?'you tie':score.rank>0?
    deal.board.length===5?'you win':'you lead':deal.board.length===5?'your opponent wins':'your opponent leads'
  const rows=(r,label)=>r.visual.rows.map((v,i)=>({...v,label:label+(i?' · Other':' · You')}))
  const changes=roles.flatMap(k=>before[k].join()===after[k].join()?[]:[
    ({you:'Your cards',them:'Their cards',board:'Board'})[k]+' · '+list(before[k])+' → '+list(after[k])])
  const title=original?'Original':'Before'
  const text=title+', '+result(a,before)+'. After, '+result(b,after)+'. '+b.why
  return {text,key:b.key,sharedExample:state,visual:{title:'Compare your examples',
    rows:[...rows(a,title),...rows(b,'After')],note:changes.join(' · ')||'The two deals are the same.'}}
}
function changeWinner(ctx,state){
  const s=state.trail.at(-1)
  if(s.board.length!==5||!compareExample(s))return clarify('To show how the final winner could change I need both private hands and all five shared cards.',state)
  const riverOnly=/\briver\b/.test(ctx.t)
  const candidate=resultChange({board:s.board,holes:[s.you,s.them],pots:[{eligible:[0,1]}]},0,riverOnly,ctx.t)
  if(!candidate)return clarify('No single replacement '+(riverOnly?'on the river':'in your cards or on the board')+' flips the result outright. Which two private cards should we try?',state)
  const {from,to}=candidate
  const swap=c=>c===from?to:c
  const next={...s,board:s.board.map(swap),you:s.you.map(swap)}
  if(!valid(next))return clarify('I couldn’t verify the new cards. Which change should we try?',state)
  const updated={...append(state,next),focus:to}
  return explain(ctx,updated,'One hypothetical change. '+shorthand(from)+' becomes '+shorthand(to)+'. ',true)
}
// Learner examples can contain just ranks. A "?" is a genuinely unknown
// suit. Check all completions of up to five ranks (at most 4^5), and never
// pick a particular suit for display, storage or a future substitution.
const ranks='23456789TJQKA'
const names='two three four five six seven eight nine ten jack queen king ace'.split(' ')
const rankName=r=>names[ranks.indexOf(r)]
const partlyKnown=cards=>Array.isArray(cards)&&cards.length>=2&&cards.length<=5&&
  cards.every(c=>typeof c==='string'&&/^[2-9TJQKA][cdhs?]$/.test(c))
function completions(cards){
  const found=new Map(), sample=[]
  function fill(i){
    if(i===cards.length){
      const h=evaluate(sample)
      found.set(h.rank,h)
      return
    }
    const [rank,mark]=cards[i]
    for(const suit of mark==='?'?'cdhs':mark){
      const c=rank+suit
      if(sample.includes(c))continue
      sample.push(c)
      fill(i+1)
      sample.pop()
    }
  }
  fill(0)
  return [...found.values()].sort((a,b)=>a.rank-b.rank)
}
function givenRanks(f){
  const raw=f.raw.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ')
  const start=/\b(?:(?:i|he|she|they|my friend) (?:have|had|got|hold|holds|held|has|was dealt|meant|mean)|ive got|my (?:two |hole |private )?cards (?:are|were))\b/.exec(raw)
  if(!start)return
  const rest=raw.slice(start.index+start[0].length).trim().replace(/^(?:just |only |exactly )/,'')
  const pairs=rest.match(/^(\w+s) and (\w+s)\b/)
  if(pairs&&/\b(?:two|2) pairs?\b/.test(raw)){
    const [a,b]=pairs.slice(1).map(w=>atRank(w==='sixes'?'six':w.slice(0,-1)))
    if(a&&b&&a!==b)return [a,a,b,b]
  }
  const supplied=[]
  for(const token of rest.replace(/\b(?:an|a) (?=two|three|four|five|six|seven|eight|nine|ten|jack|queen|king|ace)/g,'').split(' ')){
    if(token==='and')continue
    const rank=atRank(token)
    if(!rank)break
    supplied.push(rank)
  }
  if(supplied.length>=2&&supplied.length<=5)return supplied
}
// Comparing a named four of a kind against other categories must not
// depend on what the previous question compared it with.
function outranksQuads(f){
  const asked=f.raw.toLowerCase().match(/\b(?:what|which hands?)\b.{0,30}\b(?:beats?|outranks?|is stronger than)\s+(?:four|4|quad)\s+([a-z0-9]+)\b/)
  if(!asked)return
  const rank=atRank(asked[1]==='sixes'?'six':asked[1].replace(/s$/,''))
  if(!rank)return
  const quads=[...pack].filter(c=>c[0]===rank)
  const kicker=[...pack].find(c=>c[0]!==rank)
  const cards=[...quads,kicker]
  const higher=rank!=='A'?' A higher four of a kind, such as four aces, also wins.':' No four of a kind has a higher group than aces.'
  const example=[...ranks.slice(1,6)].map(r=>r+'h')
  const h=evaluate(cards),sf=evaluate(example)
  if(sf.rank<=h.rank)return
  const text='A straight flush beats '+h.detail.split(',')[0].toLowerCase()+'.'+higher+
    ' If the same four are on the board, compare the fifth card.'
  return {key:'order',text,visual:{title:'Separate examples',rows:[
    {label:h.name,cards,highlight:[0,1,2,3]},{label:sf.name,cards:example,highlight:[0,1,2,3,4]}]}}
}
function rankExample(ctx,items){
  const {f,t,prev}=ctx
  if(ctx.q||ctx.showdown||/\b(?:actual|live|real|bet|fold|call|pot|money|raise|position|quiz|practice|showdown|lesson|chips)\b/.test(t))return
  const quads=outranksQuads(f)
  if(quads)return quads
  const prior=prev?.rankExample
  const old=Array.isArray(prior?.trail)&&prior.trail.length>0&&prior.trail.length<=12&&prior.trail.every(partlyKnown)?prior.trail:null
  const first=!items.length&&givenRanks(f)
  if(!first&&!old)return
  let trail=old, focus=Number.isInteger(prior?.focus)?prior.focus:undefined, lead=''
  const update=(cards,pos)=>{
    trail=trail?[trail[0],...trail.slice(1).slice(-10),cards]:[cards]
    focus=pos
  }
  const say=(text,key='rank',unclear=false)=>({text:lead+text,key,rankExample:{trail,focus},...(unclear?{unclear}:{})})
  if(first){
    if(f.suits.length||f.colors.length)return
    const cards=first.map(r=>r+'?')
    if(!completions(cards).length)return clarify('That uses more than four cards of one rank. Which rank should change?')
    if(!/\b(?:meant|sorry|instead|actually)\b/.test(t))trail=null
    update(cards)
  }else if(/\b(?:undo|revert|restore|original)\b/.test(t)){
    trail=trail.slice(0,/\b(?:restore|original)\b/.test(t)?1:Math.max(1,trail.length-1))
    focus=undefined
    lead='Back to the earlier ranks. '
  }else{
    const cards=trail.at(-1)
    if(items.length>1)return
    const asked=items[0]?.card
    const words=t.split(/\b(?:like|same as|similar to)\b/)[0].split(' ')
    const refs=words.filter(w=>w!=='a'&&atRank(w)).map(atRank)
    const source=asked?.[0]||refs[0]
    const positions=cards.flatMap((c,i)=>c[0]===source?[i]:[])
    const index=positions.length===1||words.includes('first')?positions[0]:words.includes('last')?positions.at(-1):!source?focus:undefined
    if(asked&&!positions.length)return
    if(cards.length===5&&/\bstraight\b/.test(t)&&/\b(?:replace|change|swap|substitute)\b/.test(t)&&/\b(?:which|what)\b/.test(t)){
      const target=refs.at(-1),hits=cards.flatMap((c,i)=>c[0]===target?[i]:[])
      if(hits.length!==1)return say('Which rank should change to complete the straight?','straight',true)
      const possible=[]
      // A five-rank run cannot include duplicate ranks.
      for(const r of ranks){
        const next=cards.with(hits[0],r+'?')
        if(new Set(next.map(c=>c[0])).size!==5)continue
        const score=completions(next).find(h=>h.rank===4||h.rank===8)
        if(score)possible.push({next,r})
      }
      if(!possible.length)return say('Changing that rank alone can’t complete a straight. Which rank shall we try instead?','straight')
      if(possible.length>1)return say('You could use '+possible.map(p=>rankName(p.r)).join(' or ')+'. Which do you want to try?','straight')
      update(possible[0].next,hits[0])
      lead='Replace the '+rankName(target)+' with a '+rankName(possible[0].r)+'. '
    }else if(asked||/\b(?:make|change|replace|swap|were|was|instead)\b/.test(t)&&(f.suits.length===1||refs.length>=2)){
      if(!cards[index])return say('Which card should change? Give its rank or position.','rank',true)
      const next=asked||(refs[1]||cards[index][0])+(f.suits[0]||cards[index][1])
      const fresh=cards.with(index,next)
      if(!completions(fresh).length)return say('That would repeat the same card. Which different rank or suit should we try?','suit',true)
      update(fresh,index)
    }else if(!/\b(?:why|suits?|suited|symbols?|ranks?|hand|what now|how high|how low|is it|show me)\b/.test(t))return
  }
  const cards=trail.at(-1)
  if(cards.length===2){
    const known=cards.filter(c=>c[1]!=='?')
    const missing=cards.filter(c=>c[1]==='?').map(c=>rankName(c[0]))
    const symbols=known.map(c=>shorthand(c)+' is '+Object.keys(suit).find(k=>suit[k]===c[1]&&k.length>1)+'s')
    if(missing.length)return say((symbols.length?symbols.join('. ')+'. ':'')+'I don’t know the suit of '+missing.join(' or ')+'. Rank tells us nothing about suit. Which symbols do you see?','suit',true)
    const suited=cards[0][1]===cards[1][1]
    return say(symbols.join(' and ')+'. '+(suited?'These cards are suited. They share the same suit.':'They have different suits, so they aren’t suited.'),'suit')
  }
  const scores=completions(cards)
  if(!scores.length)return clarify('Those ranks cannot come from one deck. Which card should change?')
  const [hand]=scores
  const line=cards.map(c=>c[0]==='T'?'10':c[0]).join('–')
  if(hand.rank===4||hand.rank===8)return say(line+' makes a '+rankName(ranks[hand.values[0]-2])+'-high straight. '+(hand.values[0]===5?'The ace plays low. ':'')+
    'Mixed suits are allowed. Five matching suits make it a straight flush.','straight')
  const noWrap=cards.length===5&&hand.rank===0&&line.includes('A')&&line.includes('2')&&line.includes('K')
  if(noWrap)return say('No. '+line+' cannot wrap around. An ace can start or end the run, never connect a king to a two.','straight')
  const uncertainty=scores.length>1?' The exact result depends on the suits.':''
  return say(line+' gives '+scores.map(h=>h.name.toLowerCase()).join(' or ')+'. '+hand.detail+'.'+uncertainty+
    (cards.length<5?' A complete hand needs five cards.':''),'order')
}
export function sharedExample(ctx){
  const {t,f,prev,turns}=ctx
  if(f.rejected)return
  const items=tokens(f)
  const previous=prev?.sharedExample
  const resume=/\b(?:back to|return to|resume|earlier)\b.*\b(?:two hands|friend|example|opponent)\b/.test(t)
  const old=previous||(resume&&turns?.findLast(x=>x.role==='assistant'&&x.sharedExample)?.sharedExample)
  const state=verified(old)?old:null
  if(!state){
    const ranks=rankExample(ctx,items)
    if(ranks)return ranks
  }
  const grouped=groupedBoard(ctx,items,state)
  if(grouped)return grouped
  const twoPlayers=opponent.test(t)&&items.length>=3&&
    (community.test(t)||personal.test(t)||/\b(?:versus|vs|against)\b/.test(t))
  if(twoPlayers){
    const groups=parseGroups(f,items)
    // A friend may simply be asking about one holding. Require separate
    // groups before interpreting a speaker as a competing player.
    if(roles.filter(k=>groups[k].length).length<2)return
    if(!groups.board.length&&groups.you.length>=5&&groups.them.length>=5)return
    if(!valid(groups)){
      if(new Set(all(groups)).size<all(groups).length)return clarify('The same physical card appears twice. Which rank or suit needs correcting?',state)
      return clarify('Give each player two private cards and put the shared cards after “board”. Which belong to each player?',state)
    }
    const named=personas.findIndex(p=>new RegExp('\\b'+p.name.toLowerCase()+'s?\\b').test(t))
    if(named>=0)groups.rival=named+1
    return explain(ctx,memory([groups]),'In your example, ',true)
  }
  if(/\b(?:actual|real|live|current|forget|see (?:his|her|their)|right now|secret|hidden)\b/.test(t)&&!/\b(?:suppose|what if|imagine|say|holding|using)\b/.test(t))return
  const pair=hypotheticalPair(ctx,state,privatePairRequest(f.raw))
  if(pair)return pair
  if(!state||/\b(?:actual (?:table|game|hand|cards|showdown)|real (?:hand|cards|game|table|showdown)|live game|my current deal|blinds?|bets?|call|raise|fold|test me|quiz|practice|poker night|coaching|price|chips|position)\b/.test(t))return
  const s=state.trail.at(-1)
  if(!items.length&&differentResultRequest(t))return changeWinner(ctx,state)
  if(!items.length&&/\b(?:compare|side by side|before and after|both versions|what (?:has )?changed|difference between)\b/.test(t))
    return compareChanges(state,/\b(?:original|initial|first)\b/.test(t))
  if(/\b(?:original|initial|restore|reset|undo everything)\b/.test(t))return explain(ctx,memory([state.trail[0]]),'Back to the original example. ',true)
  if(/\b(?:undo|revert|reverse|go back one|take that back)\b/.test(t)){
    const trail=state.trail
    return explain(ctx,memory(trail.length>1?trail.slice(0,-1):trail),trail.length>1?'Undone. ':'We’re at the start. ',true)
  }
  const move=moveOffBoard(ctx,state,items)
  if(move)return move
  if(items.length&&(s.you.length<2||s.them.length<2||s.board.length<3)){
    const which=opponent.test(t)?'them':community.test(t)?'board':personal.test(t)?'you':
      s.them.length<2?'them':s.you.length<2?'you':'board'
    const supplied=items.map(x=>x.card)
    const next={...s,[which]:items.length===1?[...s[which],...supplied]:supplied}
    if(!valid(next))return clarify('That would repeat a card or give one player too many cards. Which cards are theirs?',state)
    return explain(ctx,append(state,next),'In your example, ',true)
  }
  if(items.length>2)return
  if(items.length===2&&/\b(?:make|made|turn|turned)\b/.test(t)||items.length&&state.pending||/\b(?:replace|replaced|change|changed|swap|switch|instead|meant|make it|if .* (?:was|were)|last card was|next card|turn is|river is|river was|turn was|add|deal the)\b/.test(t)&&!/\b(?:what changed|what did .* change)\b/.test(t))return change(ctx,state,items)
  if(resume||f.simpler||f.repeat||/\b(?:play (?:the )?board|win|wins|winner|loses?|won|lost|beat|beats|why|split|tie|kicker|using|count|best five|which five|what about|my friend|who|guarantee|same|now|sure|show|how come|him|her|them|mine|his|hers)\b/.test(t)){
    if(/\b(?:what is a |what does a |define |in general|always)\b/.test(t)&&!/\b(?:here|this example|my friend)\b/.test(t))return
    return explain(ctx,state)
  }
}

