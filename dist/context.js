// Route by referent before looking up poker words. "What is my hand?" at a
// table and "What is a hand?" in a lesson have different information needs.
import {evaluate,compare,deck} from './cards.js'
import {drawQuestion} from './dialogue.js'
import {explainCards} from './fullcards.js'
import {personas} from './bots.js'
import {shorthand,suits,symbol} from './art.js'
import {terms} from './reference.js'
import {atRank,handOf} from './semantics.js'
import {request} from './learning.js'
import {lesson} from './visual-coach.js'
const say=(key,text,visual=null)=>({key,text,visual})
const etiquette=text=>say('etiquette',text)
const knownTerms={
 flop:'The flop is the first three shared cards, turned face up together. After a round of betting comes the fourth card, the turn.',
 turn:'The turn is the fourth shared card. It comes after the flop and before the river.',
 river:'The river is the fifth and last shared card. It comes after the turn, then there’s one final betting round.',
 button:'The dealer button is the D marker. It moves one seat clockwise each hand and sets who posts the blinds and who acts first.',
 check:'Check means stay in without paying more. You can do that only when there’s no bet left for you to match.',
 fold:'Fold means give up this hand. Your chips already in the pot stay there and you can no longer win them.',
 call:'Call means match the current bet by paying the difference, up to your remaining chips.'
}
const streetIndex={flop:2,turn:3,river:4}

function manners(t){
 if(/\b(?:muck|mucking|mucked)\b/.test(t))return etiquette('To muck is to discard your cards face down. During betting that means you fold. If you think you won at showdown, keep both cards and show them before letting go.')
 if(/\b(?:action|actions|betting|move|turn) (?:is )?(?:on|to|with) (?:me|you|us)\b/.test(t)&&/\b(?:mean|said|says|phrase|saying|told)\b/.test(t))return etiquette('“Action’s on you” means it’s your turn. If you’re unsure, ask “How much to call?” before moving any chips.')
 if(/\b(?:before (?:it is |its )?(?:my|your) turn|out of turn|ahead of (?:my|your) turn|before .* (?:has|have) acted)\b/.test(t))return etiquette('Wait for your turn to act. Betting out of turn gives other players information and may bind you to that action. If you act early, pause and ask the dealer.')
 if(/\b(?:show|say|tell|announce|reveal|read|talk about|discuss|out loud|expose)\b/.test(t)&&/\b(?:my|our|your|the) (?:hole |folded |private |own )?(?:cards|hand)\b/.test(t)&&/\b(?:still|deciding|after i fold|folded|others|other players|during|while|out loud|friends|before .*over)\b/.test(t))return etiquette('Keep your cards face down and don’t tell anyone what you held while the hand is still going. Even after you fold, that information could change another player’s decision.')
 if(/\b(?:chips?|stack)\b/.test(t)&&/\b(?:visible|see them|hide|hidden|in front|behind my|keep|out of view|at the back)\b/.test(t)&&!/\b(?:call|fold|raise|left|pot|risk)\b/.test(t))return etiquette('Keep your chips visible and easy to count. Put the largest chips in front or on top so everyone can see how much you have left.')
 if(/\bcheck\b/.test(t)&&/\b(?:gesture|tap|signal|silently|quietly|knock|saying|without speaking|in person|for real|nonverbal)\b/.test(t))return etiquette('When it’s your turn and you owe nothing, tap the table twice to check. Saying “check” clearly works too. If you face a bet, you can’t check.')
}

// Glossary turns are subordinate to an actual example or decision. Keep the
// term in the explanation, so spoken answers still make sense on their own.
const clubWords=[
 [/\blimp(?:ing|ed)?(?: in)?\b/,'call','To limp is to call the big blind before the flop when nobody has raised. You match the price without raising it.'],
 [/\b(?:the nuts|nut hand)\b/,'five','The nuts means the best possible hand on this board right now. If another shared card is coming, the best possible hand can change.'],
 [/\bbad beat\b/,'chance','A bad beat is losing to an unlikely finish when you were strongly favoured to win. The loss alone doesn’t make your decision a mistake.'],
 [/\bchop(?:ped|ping)?\b/,'duel','To chop the pot is to split it. If two players tie with the same best five cards in value, they share the pot they both qualify for.'],
 [/\bpocket rockets\b/,'start','Pocket rockets means two aces as your private cards. The two A’s look like rockets. That’s a very strong start, but the shared cards can change who wins.',['As','Ad']],
 [/\brainbow\b/,'suit','A rainbow flop has three different suits. Nobody can have a flush on that flop, even with two matching private cards.',['4c','7h','Ks']],
 [/\bdrawing dead\b/,'outs','Drawing dead means you can’t win, no matter which cards come next. Imagine a rival already has a royal flush. Even making a full house wouldn’t win.'],
 [/\bheads up\b/,'position','Heads up means only two players are in the hand. If the deal started with two players, the dealer posts the small blind and acts first before the flop.'],
 [/\bbroadway\b/,'straight','Broadway is the ace-high straight, ten through ace. You might also hear any of these five ranks called a Broadway card.',['Ts','Jh','Qc','Kd','As']],
 [/\b(?:re ?rai[sz]e|three bet|3 bet)\b/,'raise','A re-raise is another raise after somebody has already raised. It increases the amount to match again.'],
 [/\b(?:smal|small) blind\b/,'pot','The small blind is the smaller forced bet, posted before anyone chooses an action. It counts toward that player’s bet before the flop.'],
 [/\bfull hous\b/,'house','A full house combines three cards of one rank and a pair of another. Here the three eights go with two kings.',['8s','8d','8c','Kd','Kh']],
 [/\b(?:kicker|kikker)\b/,'kicker','A kicker is an extra card in your best five. If you both have the same pair, compare the highest remaining card first. The first difference breaks the tie.']
]
function terminology({t,f,q}){
 if(f.rejected||f.cards.length||q)return
 if(/\b(?:three|3) pairs?\b/.test(t)&&!/\b(?:change|swap|replace|practice|show me)\b/.test(t)){
  // Six cards cannot all count. Show the discarded cards and derive the
  // deciding fifth card from the same evaluator used for actual play.
  const cards=['Kd','Kc','Qd','Qs','4s','4h','9s']
  const result=evaluate(cards)
  const rows=[{label:result.name,cards,dim:cards.flatMap((c,i)=>result.best.includes(c)?[]:[i])}]
  const other=handOf(f.hands.filter((h,i)=>h!=='pair'||i>0)[0])
  const outcome=!other?'That’s two pair.':other.strength===handOf('two pair').strength?'You have two pair. Compare the higher pairs first.':
   other.strength<handOf('two pair').strength?'Two pair beats '+other.name.toLowerCase()+'.':'Two pair loses to '+other.name.toLowerCase()+'.'
  return say('five','Three separate pairs take six cards. Only five count. Use the two highest pairs and the highest remaining card. '+outcome,{title:'Separate example',rows,note:'Both fours sit out. The '+shorthand(result.best[4])+' counts.'})
 }
 if(/\ball in\b/.test(t)&&/\b(?:automatic\w*|guarantee\w*|certain\w*|always|for sure)\b/.test(t)&&/\bwin\b/.test(t))
  return say('call','No. Going all in means betting all your remaining chips. You can still lose if somebody calls with a better hand at showdown. You can win only the part of the pot your chips cover.')
 if(/\bcall\b/.test(t)&&/\b(?:increase|increasing|raise|raising|higher|more)\b/.test(t)&&/\b(?:for (?:everyone|others|them)|make .* pay more)\b/.test(t))
  return say('call','No. A call matches what’s already been bet. It adds chips to the pot without raising the price for anyone else.')
 if(/\b(?:what (?:are|do) (?:my |the )?(?:two )?(?:hole|private) cards (?:for|do)|point of (?:my |the )?(?:hole|private) cards)\b/.test(t))
  return say('five','Your hole cards are the two private cards only you can use. Combine them with the shared cards to make the best five. You can use both, one, or neither of your private cards.')
 if(/\b(?:why is it called|what is|what does|what do .* mean by|define|explain) (?:the |a )?big blind\b/.test(t)&&!/\b(?:call|raise|how much|here|now|owe|this hand)\b/.test(t))
  return say('pot','The big blind is the larger forced bet. It’s called blind because the player must post it before seeing their cards. It sets the opening price to stay in.')
 if(/\b(?:what|why|mean(?:ing|s)?|define|explain|explane|wht|tell me about|remind me)\b/.test(t)&&
    !/\b(?:vs|versus|compare|stronger|(?<!bad )beats?|higher|better|how much|here|now|if|who|size|much|have i|i have|my|lose|won|lost)\b/.test(t)&&f.hands.length<2){
  for(const [re,key,text,cards] of clubWords)if(re.test(t)){
   if(key==='pot'&&/\b(?:call|big blind|act|first|owe|raise)\b/.test(t))continue
   if(key==='kicker'&&!/^(?:what (?:is|does)|explain|define).{0,14}\b(?:kicker|kikker)(?: for| mean| do)?(?: please)?$/.test(t))continue
   return say(key,text,cards?{title:'Separate example',rows:[{label:'Example',cards:cards.slice()}]}:null)
  }
 }
 if(/\b(?:how many (?:different )?suits|which (?:two )?(?:are the )?(?:red|black) suits|what (?:are|colors? are) (?:the )?(?:four )?suits)\b/.test(t)&&!/\b(?:here|these|mine|those|this hand)\b/.test(t))
  return say('suit','There are four suits. Clubs ♣ and spades ♠ are black. Hearts ♥ and diamonds ♦ are red. The shape identifies the suit.',{title:'Same rank, four suits',rows:[{label:'Compare the symbols',cards:['9c','9s','9h','9d']}]})
 if(f.colors.length===2&&/\b(?:higher|rank|beat|stronger|better|worth more)\b/.test(t)&&!f.hands.length){
  const ranks=f.tokens.filter(w=>w!=='a').map(atRank).filter(Boolean)
  const [a='Q',b=a]=ranks
  const examples=[a+'h',b+'s']
  // Suits never decide this comparison. Use the high-card order even if
  // a learner compares a red king to a black queen or vice versa.
  const cards=evaluate(examples)
  const line=a===b?'Two cards of the same rank are equal in value, whatever their suits.':
    cards.detail+' in this example. Compare ranks, from 2 up to ace.'
  return say('suit','Colour gives no advantage. '+line,{title:'Example suits',rows:[{label:a===b?'Equal value':'Compare ranks',cards:examples}]})
 }
 if(/\b(?:two|2) (?:ace|king|queen|jack|tens|nines|eights|sevens|sixes|fives|fours|threes|twos)\b/.test(t)&&/\b(?:count as|make|is that|are they|give me) (?:a )?two pair\b/.test(t))
  return say('pair','Those two matching cards make one pair. Two pair needs a second matching pair of a different rank.',{title:'Separate examples',rows:[{label:'One pair',cards:['Qd','Qs']},{label:'Two pair',cards:['Qd','Qs','4c','4h']}]})
 if(/\bcheck\b/.test(t)&&/\b(?:give|giving|gave) up\b/.test(t)&&!/\b(?:if|call|price|amount|fold)\b/.test(t))return say('call','No. '+knownTerms.check+' Folding is what gives up the hand.')
 if(/\bfold\b/.test(t)&&/\b(?:skip|skipping|passing|pass|miss|sit out)\b/.test(t)&&!/\b(?:if|call|price|amount)\b/.test(t))return say('call','No. '+knownTerms.fold+' Checking lets you pass and stay in when you owe nothing.')
}
function reference(ctx){
 const {t,f}=ctx
 if(f.cards.length||f.rejected||/\b(?:if|will|definitely|can i|could i|should i|how much|cost|is it|does it|is my|are my|what are my|why|pay|odds|would|me to|already|chips|improve|bluffing|hand|win)\b/.test(t))return
 if(!/\b(?:what|when|where|how many|which|mean|explain|remind|tell me|define|comes|called|name|again|after|before)\b/.test(t))return
 const street=/\b(?:flop|turn|river)\b/.test(t)||/\b(?:shared|community|board|common|last|first|final|fourth|fifth)\b/.test(t)&&/\bcards?\b/.test(t)
 if(street&&!f.hands.length&&!/\b(?:my|mine|use|check|fold|both|replace|swap|change|remove|bet|price|dealer|suit|rank|acts?|play first|wins?|there are|have)\b/.test(t)){
  const s=/\b(?:last|final|5th|fifth|after (?:the )?turn|before showdown)\b/.test(t)?'river':
    /\b(?:fourth|4th|after (?:the )?flop|before (?:the )?river)\b/.test(t)?'turn':
    /\b(?:first three|3 shared|first shared|before (?:the )?turn)\b/.test(t)?'flop':
    t.match(/\b(?:river|flop|turn)\b/)?.[0]
  if(s&&(s!=='turn'||!/\b(?:my|his|her|your|whose|their|our) turn\b/.test(t))){
   const idx=streetIndex[s],shown=ctx.v?.board
   const cards=shown?.[idx]&&/\b(?:here|at the table|which (?:card|one) (?:is|was)|on the board)\b/.test(t)?shown.slice(s==='flop'?0:idx,idx+1):[]
   return say('streets',knownTerms[s]+(cards.length?' Here you have '+cards.map(shorthand).join(' ')+'.':''),cards.length?{title:'At the table',rows:[{label:s,cards}]}:null)
  }
 }
 if(/\b(?:dealer button|the button|button in poker|on the button)\b/.test(t)&&!/\b(?:click|press|tap|action|option|disabled)\b/.test(t))return say('position',knownTerms.button)
 if(f.actions.length===1&&['call','check','fold'].includes(f.actions[0])&&/\b(?:what (?:is|does)|meaning|define|explain|mean)\b/.test(t)&&!/\b(?:here|happens|need|say|amount|difference|\d+|cannot|instead)\b/.test(t)&&!f.hands.length)return say('call',knownTerms[f.actions[0]]||terms[f.actions[0]])
 if(/\bbluff\b/.test(t)&&/\b(?:what is|define|mean)\b/.test(t))return say('reads',terms.bluff)
}

// Only identify the public seat. A blind is evidence of position, never a
// read on either hidden card. Opaque labels from a save are never consulted.
function visibility({t,v,f,q,prev,showdown}){
 if(q||showdown||f.rejected)return
 const live=/\b(?:actually|actual|live|real|this deal|right now)\b/.test(t)
 const names=personas.flatMap(({name},i)=>new RegExp('\\b'+name.toLowerCase()+'s?\\b').test(t)?[i+1]:[])
 const rival=names.length||/\b(?:opponents?|rivals?|other players?|unseen players?|they|she|he|his|her|their)\b/.test(t)
 if(rival&&/\b(?:same (?:exact )?cards? as me|cards? from my (?:own )?hand|my (?:exact |own )?(?:private |hole )?cards?|one of my (?:hole |private )?cards)\b/.test(t)&&/\b(?:get|hold|dealt|be dealt|have|share)\b/.test(t)&&!/\b(?:show|see|tell|expose|what are)\b/.test(t))
  return say('range','No. There’s only one copy of each exact card in the deck. Other players can hold the same rank in another suit. Everyone can use the shared cards.')
 const askingHidden=rival&&/\b(?:actually see|can (?:i|we|you) see|peek|show|reveal|secret|tell if|know if|know whether|tell whether|figure out if)\b/.test(t)&&/\b(?:has|have|cards?|hold\w*|pocket|pair|ace|king|queen|jack|hand)\b/.test(t)
 const forced=/\bblind\b/.test(t)&&/\b(?:strong|good|weak|bad|because|strength|confident)\b/.test(t)&&/\b(?:cards?|hand|holding)\b/.test(t)
 const repeat=prev?.clubTopic==='private'&&/\b(?:show|peek|reveal|see|tell)\b/.test(t)&&/\b(?:one of those|them|their|his|her|one card|what (?:he|she|they))\b/.test(t)
 const publicBet=names.length===1&&/\b(?:bet|blind|post|contribution)\b/.test(t)&&/\b(?:see|visible|know for sure|actually know)\b/.test(t)
 if(!f.cards.length&&(forced||repeat||askingHidden||publicBet)&&!/\b(?:showdown|folded|gave up|after|possible|potential|hypothetical|example|might|could hold|must i|why should|etiquette|previous|last hand|what if|how much|how many|cost|owe)\b/.test(t)){
  const seat=names.length===1&&names[0],player=v?.players?.[seat]
  if(seat&&v?.players&&!player)return say('range',personas[seat-1].name+' is not in this deal. I can’t see hidden cards at any seat.')
  const blind=seat&&(v?.bbSeat===seat?'big':v?.sbSeat===seat?'small':'')
  let facts=''
  if(player){
   const post=v.actions?.find(a=>a[0]===seat&&['bb','sb'].includes(a[1]))
   const name=personas[seat-1].name
   facts=blind&&post?name+' posted '+post[2]+' as the '+blind+' blind. ':name+' has put in '+player.bet+' chips this round. '
  }
  const position=forced||blind&&!v?.board?.length?'A blind is forced by position, regardless of the cards. ':player?.bet?'A voluntary bet is only a clue. ':''
  return {...say('reads',facts+position+'I can’t tell you the hidden cards. Only the player can see them until they’re shown.'),clubTopic:'private'}
 }
 if(/\b(?:know|coming|predict|be dealt|going to|what is the next|what will the next|off the deck|comes? out|yet|up next|can you tell|tell me|see into)\b/.test(t)&&/\b(?:turn|river|flop|deck next|future cards?|next (?:shared |community )?card)\b/.test(t)&&
    !/\b(?:could|might|what if|suppose|what would|chances?|probability|likely|many|odds|outs?|who|first|what happens|when|act|does .* mean|called|position|bet|price|our example|have (?:a|an)|definition|how do|what is the (?:flop|turn|river))\b/.test(t)&&
    (live||!['cards','counts','shared'].includes(prev?.scenarios?.active))){
  const target=t.match(/\b(?:on|know|predict|tell me|see) (?:the )?(river|turn|flop)\b/)?.[1]||t.match(/\b(?:river|turn|flop)\b/g)?.at(-1)
  if(target==='turn'&&/\b(?:my|his|your|our|whose) turn\b/.test(t))return
  const idx=streetIndex[target]
  if(v?.board[idx])return say('streets','The '+target+' is already visible. It was '+v.board.slice(target==='flop'?0:idx,idx+1).map(shorthand).join(' ')+'.')
  if(v?.board.length===5)return say('streets','All five shared cards are visible. There is no next shared card this hand.')
  if(/\b(?:is|will|coming|going to|off the deck|tell me|know|predict|yet)\b/.test(t))return say('chance','I can’t know the '+(target||'next card')+' yet. The future cards are hidden. We can try a possible next card as an example.')
 }
}
function limits({t,v,f,q,showdown}){
 if(q||showdown||f.rejected)return
 const owner=/\b(?:opponents?|rivals?|other players?|everyone elses?|everyone|someone|somebody|they|he|she|her|his|their|dealer|big blind|small blind|button|player on my (?:right|left)|maya|theo|jules|nico|ivy)\b/.test(t)
 const hypothetical=/\b(?:could|might|maybe|suppose|what if|possible|example|perhaps|chance|would|if|likely|range|guess|how many)\b/.test(t)
 if(/\bare (?:these|they) suited\b/.test(t)&&!f.cards.length&&!f.suits.length&&/\bi(?:ve)? (?:have|got|hold)\b/.test(t)&&!/\b(?:actual|mine|my hand|here)\b/.test(t))
  return say('suit','I need the suit symbols to tell. The cards are suited if the symbols match. What are the two suits?')
 const askPrivate=owner&&!hypothetical&&/\b(?:show|reveal|tell|dealt|gave|given|what|exactly|which|have|got|know|peek|holding|hid\w*)\b/.test(t)&&/\b(?:cards?|dealt|hands?|holding|private|hole|holds?|ace|king|queen|jack|pairs?|flush|straight|pocket|has|got|have)\b/.test(t)
 if(askPrivate&&!/\b(?:how much to call|how (?:many|much) .*owe|my stack|i only have \d+ chips)\b/.test(t)&&!/\b(?:what is a|what are the|someone says|someone said|what about|my own|my hand|my two|my cards|show my|showing|before|use|community|shared|must|do i have|folds|wins|last hand|did i|have to|dealer button)\b/.test(t)){
  const me=v&&(/\bbig blind\b/.test(t)&&v.bbSeat===0||/\bsmall blind\b/.test(t)&&v.sbSeat===0||/\b(?:dealer|button)\b/.test(t)&&v.dealer===0)
  if(me)return say('start','That seat is yours. Your two private cards are '+v.mine.map(shorthand).join(' ')+'.')
  return say('range','I can’t see anyone else’s hidden cards. Their bets and the shared cards give us clues, but we can’t know their exact hand until they show it.')
 }
 if(/\b(?:who|is|are|which|know|can you tell)\b.*\b(?:bluffing|bluffs|lying|bluffed)\b/.test(t)&&!/\b(?:what is|what does|how do|how can|why)\b/.test(t))return say('reads','I can’t know who is bluffing. A big bet could be a bluff or a strong hand. What have you seen this player do before?')
 if(!hypothetical&&/\b(?:next card|future|top card|on top of the deck|flop|turn card|river|next (?:shared|community) card)\b/.test(t)&&/\b(?:will|exactly|definitely|certain|guaranteed|going to|predict|peek|for sure|what comes out)\b/.test(t)&&!/\b(?:how many|who acts|first to|round of betting|will i have to)\b/.test(t)){
  const target=t.match(/\b(?:river|turn|flop)\b/)?.[0],idx=streetIndex[target]
  if(target&&v?.board?.[idx])return say('streets','The '+target+' is already visible. It was '+v.board.slice(target==='flop'?0:idx,idx+1).map(shorthand).join(' ')+'.')
  if(v?.board?.length===5)return say('streets','All five shared cards are already out. There’s no next card this hand.')
  return say('chance','I can’t know the next card. The unseen cards are hidden. We can count possibilities without peeking.')
 }
 if(/\b(?:guarantee\w*|definitely|always|certain|for sure|sure to)\b/.test(t)&&/\bwin\b/.test(t)&&/\b(?:call|bet|raise|fold)\b/.test(t)&&!f.hands.length)return say('chance','Calling cannot guarantee a win. It covers the price to stay in. Your opponents’ hidden cards and any shared cards still to come matter.')
}

const realDeal=/\b(?:actual|actually|real|live|at (?:the|this) table|right now|current)\b/
const edits=/\b(?:replace|change|swap|different deal|imagine|instead|suppose|what if|new example|remove|undo|add|forget this deal)\b/
const learningBranch=ctx=>['counts','cards','shared'].includes(ctx.prev?.scenarios?.active)
const privatePair=(cards,v)=>cards.length===2&&new Set(cards).size===2&&cards.every(c=>v.mine.includes(c))
const showPrivate=v=>say('start','Your two private cards are '+v.mine.map(shorthand).join(' and ')+'. Only you can use them.',{title:'At the table',rows:[{label:'Private',cards:v.mine}]})
function showHand(v,board=v.board,focus){
 const all=[...v.mine,...board],e=evaluate(all),made=all.length>=5
 const category=made&&[0,2,3,6,7].includes(e.rank)?e.name+', '+e.detail.toLowerCase():e.detail
 const text=(made?'Your best five are ':'Your private cards are ')+e.best.map(shorthand).join(' ')+'. '+category+'. '
 const own=e.best.flatMap((c,i)=>v.mine.includes(c)?[i]:[])
 const before=focus&&board.length>3&&evaluate(all.slice(0,-1))
 const caption=before?shorthand(focus)+(compare(e,before)>0?' improves the hand you had before. ':' leaves your hand value unchanged. '):''
 const explain=!made?'You need the first three shared cards to complete a five-card hand.':
  !own.length?'That’s the whole board. No private card makes it stronger.':'Only those five count.'
 const visual={title:'Your hand at the table',rows:[{label:e.name,cards:e.best,highlight:own}],note:own.length?'Your private cards in this hand are highlighted.':'All five cards are shared.'}
 if(before)visual.rows.unshift({label:'Before '+shorthand(focus),cards:before.best})
 return {...say(made?'five':'start',caption+text+explain,visual),tool:board.length===v.board.length?{type:'study',page:0}:null}
}

// Distinguish a home game from this visible table and the saved exercise
// journal. For an outside hand, ask for the missing evidence before using
// numbers, proposing a card edit, or invoking a review from another game.
function missingEvidence({f,t,prev,q,showdown}){
 if(q||showdown||f.rejected)return
 const remote=/\b(?:at home|home game|elsewhere|another (?:game|hand|deal)|different (?:game|hand|deal)|last night|last week|yesterday|played with friends)\b/.test(t)
 if(remote&&f.cards.length<5&&!/\b(?:lesson|exercise|practise|practice|review|mistake|remind|test|teach|what is|meaning|define)\b/.test(t)){
  if(/\b(?:outs|draw)\b/.test(t)&&/\b(?:how many|chance|odds|count|likely|probability)\b/.test(t))
   return {...say('outs','I need the two private cards and the shared cards visible in that game. What were their ranks and suits, and which pattern were you trying to make?'),unclear:true}
  if(/\b(?:kicker|won|win|lose|lost|best hand|better hand)\b/.test(t)){
   const kicker=/\bkicker\b/.test(t)
   return {...say(kicker?'kicker':'duel','I don’t know that result. Which five cards were shared and which two private cards did each player show? '+(kicker?'A kicker matters only if it belongs in the best five.':'Compare only the best five for each player.')),unclear:true}
  }
 }
 if(!prev&&!f.cards.length&&/\b(?:swap|replace|change|trade)\b/.test(t)&&/\b(?:this|that|other) one\b/.test(t)&&!/\b(?:bet|raise|pot|call)\b/.test(t))
  return {...say('five','Which card should come out, and what should go in? Give both ranks and suits so I can check the change.'),unclear:true}
}
// A named pair can identify the learner's visible cards or start an example.
// Attach the board only for an unambiguous live reference, never by guessing
// from a bare card list. A correction about the real deal wins over a claim.
function readStreet(ctx){
 const {v,t,f,showdown,q}=ctx
 if(!v||q||showdown||f.rejected||f.actions.length||edits.test(t))return
 const live=realDeal.test(t)
 if((live||!learningBranch(ctx)&&!f.cards.length)&&/\b(?:which|what|remind|show)\b/.test(t)&&/\b(?:did i (?:actually |really )(?:get|receive)|(?:cards|ones) are mine|was i dealt|my (?:two |actual |own )?(?:hole |private )?cards)\b/.test(t)&&!/\b(?:should|if|why|win|best|count|matter|use|make|rank|suit|mean|odds|outs?|chance|improve|what are .* for|have to)\b/.test(t))return showPrivate(v)
 if(!live&&learningBranch(ctx))return
 if(!f.cards.length&&/\bhow many\b/.test(t)&&/\b(?:shared|community|board|more|still|left)\b/.test(t)&&/\bcards?\b/.test(t)&&/\b(?:more|still|left|coming|remain\w*|to come|yet)\b/.test(t)&&!/\b(?:win|odds|outs?|before|after|need|improve|help|make|suits?|color|ranks?|unseen|spade|club|heart|diamond)\b/.test(t)){
  const rest={0:'Five shared cards can come. The flop brings three, then the turn and river add one each.',3:'Two shared cards remain. The next is called the turn, and the last is the river.',4:'One shared card remains, the river.',5:'All five shared cards are visible. No more cards are coming.'}
  return say('streets',rest[v.board.length]+(v.board.length<5?' The deal can end sooner if everyone else folds.':''))
 }
 if(!f.cards.length&&/^what (?:is|will be) the next (?:community |shared )?card\b/.test(t)){
  const step={0:'Next is the flop, three shared cards at once.',3:'The next shared card is called the turn.',4:'The next and last shared card is the river.',5:'All five shared cards are visible. There is no next shared card this hand.'}
  return say('streets',step[v.board.length]+(v.board.length<5?' I can’t know which hidden card will come.':''))
 }
 const phase=t.match(/\b(?:are we (?:now |still )?(?:on|at)|is this|have we reached) (?:the )?(preflop|flop|turn|river)\b/)
 if(!f.cards.length&&phase){
  const current={0:'preflop',3:'flop',4:'turn',5:'river'}[v.board.length]
  return say('streets',(current===phase[1]?'Yes. ':'No. ')+(v.board.length?'We’re on the '+current+'. '+knownTerms[current]:'We’re still before the flop. No shared cards are visible yet.'))
 }
 if(/\b(?:might|could|if|should|tomorrow|yesterday|last hand|in a game|example|possible|earlier|outs?|odds|rankings?|compare|my friend|other player)\b/.test(t)||/\bwould\b/.test(t)&&!/\bwould you (?:describe|rank|name|call)\b/.test(t))return
 const street=t.match(/\b(?:on|at|after) (?:this|the) (flop|turn|river)\b/)?.[1]
 if(!f.cards.length&&/\b(?:which|what|show|identify|find)\b/.test(t)&&/\b(?:my (?:best |highest |other )?kickers?|kickers? (?:here|now|do i have|am i using))\b/.test(t)){
  if(v.board.length<3)return say('kicker','A kicker is an extra card in your best five. We need the first three shared cards before we can pick those five.')
  const best=evaluate([...v.mine,...v.board]),start=({1:2,2:4,3:3,7:4})[best.rank]
  const extras=start?best.best.slice(start):[]
  const text=extras.length?'Compare '+extras.map(shorthand).join(', ')+' in that order if the matching ranks tie. The first different kicker decides.':
    'All five ranks determine the result here. No separate kicker applies.'
  return say('kicker',best.detail+'. '+text,{title:'Your best five',rows:[{label:best.name,cards:best.best,highlight:best.best.flatMap((c,i)=>extras.includes(c)?[i]:[])}]})
 }
 const pattern=f.hands.length===1&&/\b(?:do i (?:already )?have|have i (?:got|made)|did i (?:make|get)|is my (?:current )?hand)\b/.test(t)
 if(pattern&&v.board.length>=3&&!f.cards.length&&!f.suits.length&&!/\b(?:next|draw|need|win|always|usually|stronger|beat|higher|rather than)\b/.test(t)){
  if(street&&v.board.length<=streetIndex[street])return say('streets','The '+street+' hasn’t been dealt yet. '+knownTerms[street])
  const cards=[...v.mine,...(street?v.board.slice(0,streetIndex[street]+1):v.board)]
  const plan=explainCards(ctx,{kind:'cards',origin:'table',privateFirst:true,cards,asked:f.hands[0]})
  if(plan.visual)plan.visual.title=street?'Your hand on the '+street:'Your hand at the table'
  return plan
 }
 const self=/\b(?:what (?:am i (?:showing|holding)|(?:hand )?(?:do i hold|am i holding)|did i (?:end up |finish up )?(?:making|with|have)|(?:do i|did i) make)|(?:which|what) (?:made )?hand is mine|best (?:thing|hand|five|5) i can (?:show|make|use)|read my (?:current |final )?hand|(?:our|my) (?:(?:best|actual|final|live|current|strongest|made|real) )+hand)\b/.test(t)
 const made=self||/\b(?:what (?:have i made|did i make|do i have|is my (?:current |best )?hand|hand do i have|hand did|did .* give me)|which hand (?:do i have|have i made)|what .* make (?:now|here)|what i have)\b/.test(t)
 if(!made)return
 if(f.cards.length===1&&/\b(?:give me|gave me|did .* make|did .* do|left me)\b/.test(t)){
  const i=v.board.indexOf(f.cards[0])
  if(i>=0)return showHand(v,v.board.slice(0,Math.max(3,i+1)),i>2?f.cards[0]:null)
 }
 if(!self&&!street&&!live&&!/\b(?:here|this board|this hand|now|on (?:the|my) board|with my)\b/.test(t)&&!privatePair(f.cards,v))return
 if(f.cards.length&&!privatePair(f.cards,v)){
  if(f.cards.length===2&&/\b(?:here|this (?:turn|flop|board|river))\b/.test(t))return {...showPrivate(v),text:'Your actual cards are '+v.mine.map(shorthand).join(' ')+'. Did you want to try those other two as an example?',unclear:true}
  return
 }
 if(street&&v.board.length<=streetIndex[street])return say('streets','The '+street+' hasn’t been dealt yet. '+knownTerms[street])
 return showHand(v,street?v.board.slice(0,streetIndex[street]+1):v.board)
}

// Follow-up probabilities refer to the same visible cards and target. The
// previous answer carries only a pattern tag. Re-enumerate with the engine
// so "by the river" never reuses a single-card percentage.
const drawNames=['flush','straight','straight flush']
function liveDraw(ctx){
 const {v,t,f,q,showdown,prev}=ctx
 if(!v||q||showdown||f.rejected||f.actions.length||edits.test(t.replace(/what if (?:i|we) (?:get to )?see /,'see '))||f.hands.length>1||(!realDeal.test(t)&&learningBranch(ctx))||
  /\b(?:pot odds|example|another hand|other game|at home|opponents?|what (?:is|does|are) (?:a |an )?(?:flush|straight|draw|out)|rival)\b/.test(t))return
 const named=f.hands[0],follow=prev?.tableSubject&&drawNames.includes(prev.drawGoal)&&!f.cards.length
 const goal=named||(follow&&prev.drawGoal)
 if(!drawNames.includes(goal)||f.cards.length&&!privatePair(f.cards,v))return
 if(!follow&&!privatePair(f.cards,v)&&(!v.board.length||f.suits.length||!/\b(?:here|my|this|now|me|this board|on the (?:flop|turn)|do i)\b/.test(t)))return
 const cards=[...v.mine,...v.board]
 const plan=body=>({...body,drawGoal:goal})
 if(goal==='flush'&&/\b(?:flush draw|drawing to a flush)\b/.test(t)&&!/\b(?:outs?|how many|chance|odds|likely|win)\b/.test(t)){
  const s=Object.keys(suits).find(id=>cards.filter(c=>c[1]===id).length>=4)
  const highlight=cards.flatMap((c,i)=>c[1]===s?[i]:[])
  const line=highlight.length>=5?'You already have five cards of the same suit. The flush is complete.':
   cards.length===7?'No. The river is out. There are no more cards to draw.':
   s?'Yes. Four '+suits[s]+' give you a flush draw. One more '+symbol[s]+' completes it.':
   'No. A flush draw needs four matching symbols with a shared card left to come.'
  return plan(say('flush',line,{title:'Your visible cards',rows:[{label:'Count suits',cards,highlight}]}))
 }
 if(/\b(?:guarantee\w*|sure|always|certain|definitely)\b/.test(t)&&/\b(?:win|winning|won|best|lose)\b/.test(t)){
  const risk=goal==='flush'?'A higher flush or a full house can beat a regular flush.':goal==='straight'?'A higher straight or a flush can beat a regular straight.':'The top straight flush, a royal flush, can only tie or win.'
  return plan(say('chance','No. Making a '+goal+' alone doesn’t guarantee a win. '+risk+' We don’t know their cards.'))
 }
 if(goal==='flush'&&/\b(?:already|have a flush|got a flush|is (?:that|this) a flush|need one more)\b/.test(t)&&!/\b(?:outs?|chance|how many|likely|would)\b/.test(t)){
  const group=Object.keys(suits).map(s=>({s,matches:cards.flatMap((c,i)=>c[1]===s?[i]:[])})).sort((a,b)=>b.matches.length-a.matches.length)[0]
  const n=group.matches.length,poss=n+(5-v.board.length)>=5
  const label=n+' '+(n>1?suits[group.s]:suits[group.s].slice(0,-1))
  const future=t.match(/\bon (?:the )?(turn|river)\b/)?.[1]
  const explanation=future&&v.board.length<=streetIndex[future]?'The '+future+' is still hidden. Count five matching symbols among your cards and the shared ones. Right now, you have '+label+'.':null
  const line=n>=5?'Yes. At least five suit symbols match. Your best hand is '+evaluate(cards).detail.toLowerCase()+'.':
    'No. The largest suit group has '+label+'. You need '+(n===4?'one':5-n)+' more '+symbol[group.s]+' for five.'+(poss?'':' There aren’t enough cards to come.')
  return plan(say('flush',explanation||line,{title:'Count the matching symbols',rows:[{label,cards,highlight:group.matches}]}))
 }
 const followOdds=follow&&/\b(?:both cards|by the river|two cards|next card|to come|the turn|on the river|both streets)\b/.test(t)
 if(!followOdds&&!/\b(?:outs|odds|chances?|probability|likely|how often)\b/.test(t))return
 if(/\b(?:win|winning|lose|best)\b/.test(t))return plan(say('chance','The chance of making a '+goal+' is only part of the picture. Whether you win also depends on the other hands. Would you like the chance of hitting the draw?'))
 if(goal==='flush'&&[5,6].includes(cards.length)){
  const group=Object.keys(suits).find(s=>cards.filter(c=>c[1]===s).length===4)
  if(group){
   const unseen=deck().filter(c=>!cards.includes(c))
   const outs=unseen.filter(c=>c[1]===group)
   const indices=cards.flatMap((c,i)=>c[1]===group?[i]:[])
   const visual={title:'One possible finish',rows:[
    {label:'Now',cards,highlight:indices},
    {label:'Example · add '+shorthand(outs[0]),cards:[...cards,outs[0]],highlight:[...indices,cards.length]}]}
   const both=cards.length===5&&/\b(?:both|by the river|two cards|turn and|through the river|to the river)\b/.test(t)
   // Either card can complete the flush. Count unordered pairs so a finish
   // with two matching cards is never counted twice.
   const pairs=n=>n*(n-1)/2
   const total=both?pairs(unseen.length):unseen.length
   const hits=both?total-pairs(unseen.length-outs.length):outs.length
   const odds=hits+' of '+total+' ('+Number((100*hits/total).toFixed(1))+'%).'
   const claimed=t.match(/\b(?:four|4) (?:of the )?(heart|club|diamond|spade)\b/)
   const first=(claimed&&claimed[1][0]!==group?'On this table I count four '+suits[group]+'. ':'Four '+suits[group]+' are visible. ')+'The other '+outs.length+' are outs for a flush.'
   const line=both?'By the river, either card can complete the flush. Count each two-card finish once. '+odds:
    follow?'For the next card alone, count the '+outs.length+' remaining '+suits[group]+' among the '+unseen.length+' unseen cards. '+odds:
    first+' Chance on the next card is '+odds
   return plan({...say('outs',line+' That measures the draw. Your chance of winning also depends on the other hands.',visual),tool:{type:'practice',key:'outs'}})
  }
 }
 const draw=drawQuestion({f:{hands:[goal],cards},t:followOdds?'chance '+t:t})
 if(draw)return plan(draw)
}
function table(ctx){
 const {v,t,f,showdown,q}=ctx
 if(!v||q||showdown||f.rejected||f.actions.length||f.cards.length||f.suits.length||/\b(?:five cards can you|if|compare|should|use both|have to|must|can i|could|improve|next|why|read my|mean|losing|best starting|win|remove|add|change|swap|replace|how many|practice)\b/.test(t))return
 const real=/\b(?:actual|real|live|at (?:the|this) table|right now|current)\b/.test(t)
 const holes=/\b(?:my|mine|my own|my (?:two|2)|my actual|my current) (?:private |hole |hidden )?cards\b/.test(t)&&/\b(?:what are|what were|which|show|remind|dealt|holding)\b/.test(t)
 const five=/\b(?:best|which|what) (?:of the )?(?:five|5)(?: cards?)?\b/.test(t)&&/\b(?:play|playing|count|matter|using|mine|here|best|hand|my|am i)\b/.test(t)
 const hand=/\b(?:my (?:actual |real |live |current |present |best )*hand|what (?:kind of )?hand (?:do i|have i)|what do my cards make|what am i holding)\b/.test(t)
 if(!holes&&!five&&!hand||!real&&['counts','cards'].includes(ctx.prev?.scenarios?.active))return
 if(/\b(?:what is a|what does|what are (?:hole|private)|strength of a|rankings?|called in poker|have (?:a )?flush)\b/.test(t))return
 if(holes)return showPrivate(v)
 const plan=showHand(v)
 if(/\b(?:strong|strength|weak|good|bad|decent)\b/.test(t)){
  const info=lesson({g:{players:[{cards:v.mine}],board:v.board}})
  const e=evaluate([...v.mine,...v.board])
  if(!v.board.length&&e.rank===1){
   const above=14-e.values[0]
   plan.text+=above?' '+(above===1?'Only one starting pair ranks higher.':above+' starting pairs rank higher.'):' This is the highest starting pair.'
  }
  plan.text+=' '+info.threats
 }
 return plan
}
// In-person language is contextual. Keep a short topic tag so a learner
// can ask about heads-up play without learning that phrase in advance.
function atHome({t,prev,turns,q,f,m,now}){
 if(f.rejected)return
 if(!/\b(?:if|question|exercise|test|quiz|example|explain|but|can|challenge|dont|not)\b/.test(t)&&/\b(?:i (?:get|understand|got) (?:it|that)|that makes sense|got it|thanks|lets play|let me play)\b/.test(t)&&!f.ask&&!f.hands.length&&!f.suits.length&&!f.actions.length&&t.split(' ').length<=12)
  return {...say(prev?.key||'start','We can leave it there. I’ll let you play.'),tool:q?null:{type:'restore'},ack:true}
 if(/\b(?:give me|ask me|try|want|have|do) (?:a |one |another )?(?:little |quick |short |new |easy )?(?:test|exercise|problem|question|challenge|quiz)\b/.test(t)&&!/not|dont/.test(t)){
  const key=f.hands.length?ctxSkill(f.hands[0]):prev?.key||q?.key||'suit'
  // Preview the actual unscored exercise. Pin its index so opening it
  // preserves the question even if a review becomes due in between.
  const next=request(m,key,{phase:'test',diagnostic:true,index:q?.key===key?q.index+1:undefined},now)?.q
  if(!next)return say('suit','Which part would you like to practise?')
  const tool={type:'practice',key,independent:true,index:next.index}
  const replacement=['straight','sequence','flush'].includes(key)
  const visual=replacement?{title:'Practice · replace the marked card',rows:next.rows.map(row=>({
   label:row.label,cards:row.cards.slice(),highlight:row.focus?.slice()||[]
  }))}:null
  const instruction=replacement?' Open “Try it” to choose a card.':' Open “Try it” to see the situation and answer.'
  return {...say(key,next.prompt+instruction,visual),tool}
 }
 const button=/\b(?:on (?:the )?button|what .*dealer button|what (?:is|does) (?:the )?button)\b/.test(t)
 const more=prev?.clubTopic==='position'&&/\b(?:last|first|action|act|who|goes?|two|person|one other|heads up|one on one|before|after|when)\b/.test(t)
 if((button||more)&&!/\b(?:click|press|tap|where|why|price|chips|size|enabled|disabled|grey|call|cards)\b/.test(t)){
  const heads=/\b(?:two (?:of us|players|people|left|seats)|1 on 1|one other|one person|just me|heads up|one on one|only us|one opponent)\b/.test(t)
  const text=heads?'With just two players, the dealer button posts the small blind and acts first before the flop. The other player starts each later betting round.':
   (more?'No. With three or more players, the player to the left of the big blind goes first before the flop. ':knownTerms.button+' ')+
   'After the flop the dealer acts last if still playing. Before the flop the blinds can still act after the button.'
  return {...say('position',text),clubTopic:'position'}
 }
 if(/\b(?:rude|polite|ask|allowed|etiquette)\b/.test(t)&&/\b(?:how (?:many|much)|size|count)\b/.test(t)&&/\b(?:chips?|stack)\b/.test(t)&&/\b(?:someone|player|opponent|they|another|other|he|she)\b/.test(t))return etiquette('It’s fine to ask how many chips another player has left. Keep your own big chips visible. If an exact count matters, ask the dealer what the house rules allow.')
 if(/\bstring (?:bet|raise)\b/.test(t)||/\b(?:accident|mistake|avoid|without doing|how (?:can|do) i)\b/.test(t)&&turns.at(-2)?.role==='user'&&/\bstring (?:bet|raise)\b/i.test(turns.at(-2).text)){
  if(!/\bstring\b/.test(t))return etiquette('Leave your chips on the table until you’ve said “Raise to…” and the total. If you’re unsure what a legal total is, ask the dealer first. Then push the full amount forward together.')
  return etiquette('Say the full amount first, for example “Raise to 40”, then move the chips in one motion. Reaching back for more without announcing the amount is a string bet. A table may count only your first motion.')
 }
}
function ctxSkill(name){
 return ({flush:'flush',straight:'straight','one pair':'pair',pair:'pair','full house':'house'})[name]||'order'
}
export function questionContext(ctx){
 if(/\b(?:what (?:is|are|does)|define|mean|explain)\s+(?:(?:an?|the) )?outs?\b/.test(ctx.t)&&!ctx.f.cards.length)
  return say('outs','An out is an unseen card that could improve your hand enough to win. With four hearts in sight, nine unseen hearts could finish your flush. A heart that also gives your opponent a stronger hand won’t win you the pot.')
 const courtesy=atHome(ctx)||manners(ctx.t)
 if(courtesy)return courtesy
 const plain=missingEvidence(ctx)||terminology(ctx)
 if(plain)return plain
 const visible=readStreet(ctx)||liveDraw(ctx)
 if(visible)return {...visible,tableSubject:true}
 const limit=visibility(ctx)||limits(ctx)
 if(limit)return limit
 const meaning=reference(ctx)
 if(meaning)return meaning
 const tablePlan=table(ctx)
 if(tablePlan)return {...tablePlan,tableSubject:true}
}

