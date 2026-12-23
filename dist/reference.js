// Read-only reference. A substitution always uses a new five-card example.
// Neither the live game nor the learner's evidence enters these functions.
import { glossary } from './lessons.js'
import { evaluate } from './cards.js'
import { cardName, card, shorthand } from './art.js'
import { face } from './deck.js'

export const terms = {
  ...glossary,
  'texas hold’em':'You get two private cards. If the deal goes all the way, five shared cards appear. Use any five of those seven to make your strongest hand. You can also win if everyone else folds.',
  'hand category':'The kind of pattern your cards make. Going from a pair to two pair improves your category. Going from two kings to two aces improves the pair within the same category.',
  'hand ranking':'The order used to compare five-card hands. First compare the kind of hand. Only use individual card values to settle a tie within that kind.',
  'card value':'Where a card sits in order. A king beats a queen when you compare their ranks. The king alone does not beat a pair, even a pair of twos.',
  rank:'The number or letter in the corner tells you the card’s value. From low to high the order is 2 through 10, J (jack), Q (queen), K (king), A (ace). An ace can also start the run A–2–3–4–5.',
  suit:'The small shape on a card tells you its family. Hearts and diamonds are both red but belong to different families. No suit is stronger than another.',
  colour:'Hearts and diamonds are red. Clubs and spades are black. Only a matching symbol means a matching suit. Colour by itself never decides the winner.',
  sequence:'A run of ranks with no gaps, like 8, 9, 10, J and Q. The symbols can differ. The ace can sit at either end of a run. It cannot connect a king to a two.',
  consecutive:'Following each other without a gap. A 6 comes directly after a 5. A 7 skips past the 6.',
  'tie':'When the best five cards match in value, the players share the pot they can win. Suits and a sixth card never break a tie.',
  'wheel':'A nickname for A–2–3–4–5, the smallest straight. An ace starts this run as a one. A 2–3–4–5–6 run beats it.',
  'tie breaker':'The first difference in the two best five-card hands. Compare the pattern first, then any kickers that fit.',
  'dealer button':'The D marker moves clockwise each hand. It sets who goes first and who must put in chips to start. When more than two players start, those chips come from the next two seats.',
  'big blind':'The larger forced bet. It sets the usual minimum first bet. If everyone still in just calls and you have chips left, you can check or raise when action reaches you.',
  'uncontested':'If all your rivals fold, you win immediately. You can keep your private cards hidden. The rest of the board does not have to be dealt.',
  'in the pot':'Chips already committed by everyone. To decide whether to call, compare the extra chips you must put in now with what you might get back.',
  'all-in':'Use the last of your chips. If you have 20 and face a bet of 60, you can call with those 20. You can only win from the part of the pot your chips cover.',
  'side pot':'If three players put in 30 and you have no chips left, all three can win 90. If the others put in 20 more each, those extra 40 go into a separate pot only they can win.',
  'minimum raise':'A full raise must add at least as much as the last full increase. If 10 went up to 30, the increase was 20. The next full raise must be to at least 50. A smaller all-in can be legal.',
  'sunk cost':'Chips you have already put in. You cannot take them back by folding. Having paid earlier does not make the next call worthwhile.',
  'showdown':'When betting is over and two or more players remain, compare the best five cards each can make. Show both private cards face up to claim the pot at a live table.',
  'expected value':'The average change in your chips if you repeated this decision many times. A good choice can lose once. A bad one can win once.',
  probability:'How often something would happen across many tries. A 25% chance means roughly one time in four over the long run. No single result is owed.',
  'unseen card':'A card whose identity you do not know. It might still be in the deck, in someone’s hand or face down in the discard pile.',
  'dirty out':'An unseen card that improves your hand but can also leave a rival ahead. A fifth heart can give you a flush while another player already has a full house.',
  'double counting':'Count each possible card just once. If the 4 of spades completes both a straight and a flush, it still occupies only one place in the deck.',
  'draw':'An unfinished pattern that a future card could complete. Four hearts with a card still to come give you a chance to make a flush. Completing the pattern is different from winning.',
  'pot odds':'Compare the cost of a call with the final pot. If there are 30 chips including the latest bet and you add 10, you pay 10 for a chance at 40. With betting over, you need a 25% share on average to break even.',
  'bluff':'A bet or raise intended to make a better hand fold. If you risk 20 to win 40 and always lose when called, one success covers two failures. You break even when everyone folds one time in three.',
  'board texture':'Patterns among the shared cards. Three hearts can allow a flush. Three cards in a row can allow a straight. A matching pair can allow a full house. A possibility is not proof of what someone holds.',
  'blocker':'A card you can see rules out some other hands. If you have two aces, only two aces remain unseen. There is just one way for another player to hold both.',
  'outs':'Cards you cannot see that would give you the improvement you want. Count each card only once. Even after improving, you can still lose.',
  'oversized chip':'At many tables a single large chip pushed forward silently counts as a call when facing a bet. State “Raise to 50” first if you intend to raise to 50. Ask about local rules before play.',
  'acting in turn':'Wait until the player before you finishes. If you missed the bet, ask the dealer how much it costs to call before you announce an action.',
  'protect your cards':'Keep both private cards face down and in front of you where the dealer can see they are still in play. Shield the faces when you peek at them.',
  'disconnected':'Ranks that are far apart. A 7 and a 2 cannot fit in a single five-card straight. If they also have different suits, you have few ways to use both. Price and position still matter.',
  'table manners':'Keep your cards private while others play. Place a bet neatly in front of you where everyone can count it. To fold, slide your cards face down toward the dealer.',
}
const aliases = {
  'one pair':'pair','shared cards':'community cards','private cards':'hole cards','pre-flop':'preflop','all in':'all-in',
  'all-ins':'all-in',checking:'check',calling:'call',raising:'raise',folding:'fold',betting:'bet',raises:'raise',raised:'raise',
  folded:'fold',blinds:'blind',suits:'suit',ranks:'rank',color:'colour', 'break-even':'break even',
  'dealer marker':'dealer button', 'tied':'tie', 'ties':'tie', 'hand strength':'hand ranking','three matching cards':'three of a kind',
  'private card':'hole cards','shared card':'community cards','hole card':'hole cards','community card':'community cards',
  'two pairs':'two pair', 'straight flushes':'straight flush','royal flushes':'royal flush','flushes':'flush',
  'face card':'face','flopped':'flop', 'bet size':'bet','chip stack':'stack', checked:'check',
  'category':'hand category', 'categories':'hand category', 'ev':'expected value','big blinds':'big blind','small blinds':'small blind','chances':'probability',
}
const canonical = term => Object.hasOwn(aliases,term) ? aliases[term] : term
const keys=Object.keys({...terms,...aliases}).sort((a,b)=>b.length-a.length)
const matcher=new RegExp('\\b('+keys.join('|')+')(s)?\\b','gi')
const button=(action,label,cls='term')=>`<button type="button" class="${cls}" data-do="${action}">${label}</button>`
// Match longest phrases first. As in the original UI, callers pass trusted or escaped plain text, never HTML.
export function linkTerms(text,omit=''){
  return text.replace(matcher,(word,key,suffix,offset)=>{
    // “Cards are out” usually means visible cards. An out means the opposite.
    if(key.toLowerCase()==='out'&&!/\ban $/i.test(text.slice(0,offset)))return word
    const term=canonical(key.toLowerCase())
    return term===omit || !Object.hasOwn(terms,term) ? word : button('term:'+term,word)
  })
}

const cap=s=>s[0].toUpperCase()+s.slice(1)
const drill=(key,label='Try it')=>button('learn:'+key,label,'primary full')
const suits=current=>'<div class="refSuits">'+['spade','heart','diamond','club'].map((name,i)=>{
  const label='<b aria-hidden="true">'+['♠','♥','♦','♣'][i]+'</b>'+cap(name)+'s'
  return current===name?'<span class="refSuit">'+label+'</span>':button('term:'+name,label,'refSuit')
}).join('')+'</div>'
const examples=[
  ['As Kh Tc 5h 3c',4,'Kc',
   'The ace is highest. No ranks match, there is a gap in the sequence and the suits differ.',
   'Two kings now match. Even the lowest pair beats any high-card hand.',
   'Compare from highest to lowest, stopping at the first difference.'],
  ['Qh Qs Ad 9c 3h',1,'Js',
   'Two queens have the same rank. No other rank repeats. The suits can differ.',
   'There is only one queen. All five ranks differ, so the ace is the highest card here.',
   'Compare the pairs. For matching pairs, compare the three extra cards, called kickers, from highest to lowest.'],
  ['Ks Kh 8c 8d 4s',3,'6d',
   'The two kings form one pair. The two eights form a different pair. There is one extra card.',
   'The kings still match, but the eight and six have different ranks. One pair remains.',
   'Compare the higher pair, then the lower pair, then the one extra card.'],
  ['7h 7d 7s Jc 3c',2,'8s',
   'Three cards show a 7. The jack and three are different, so there is no pair alongside them.',
   'There are only two sevens now. The eight is close but has to match exactly.',
   'Compare the group of three, then the higher extra card, then the lower one.'],
  ['3c 4h 5s 6d 7c',2,'9s',
   'The ranks follow one another with no gap. The symbols differ. An ace can be low in A–2–3–4–5 or high in 10–J–Q–K–A.',
   'The missing five leaves a gap between four and six. Rearranging these cards cannot fill it.',
   'Compare the highest card in the run. A–2–3–4–5 ends at five. Matching top cards mean a tie.'],
  ['2h 5h 7h Jh Kh',2,'7d',
   'Every symbol is a heart. Gaps between the ranks are fine. These cards do not also form a straight.',
   'The cards are still all red. The diamond is a different suit, leaving only four hearts.',
   'Compare the highest card, then the next highest, down to the fifth. No suit outranks another.'],
  ['8s 8h 8d Kc Kh',4,'Qh',
   'Count three eights, then two kings. Three of a kind plus one pair makes a full house.',
   'There are still three eights. A king and a queen cannot make the pair you need.',
   'Compare the group of three first, then the pair. Three nines and two twos beat these three eights and two kings.'],
  ['Ks Kh Kd Kc 3h',3,'3c',
   'All four kings are here, one in each suit. The three is the only extra card.',
   'Now three kings go with two threes. That makes a full house, one step lower.',
   'Compare the four matching cards. If they match for both players, compare the one extra card.'],
  ['5h 6h 7h 8h 9h',2,'7c',
   'The ranks go from five to nine with no gaps. All five cards are hearts. You need both patterns.',
   'The ranks still run from five to nine. The club breaks the matching suit, leaving a straight.',
   'Compare the highest card in each run. Nine high beats eight high. Matching top cards mean a tie.'],
  ['Th Jh Qh Kh Ah',4,'9h',
   'The highest possible straight flush runs from ten to ace in a single suit. It has a special name, royal flush.',
   'Arrange these hearts from nine to king. It is still a straight flush, but it no longer ends at the ace.',
   'A royal flush ties another royal flush. If all five are shared, everyone still in splits the pot.'],
]

// Keep both the name of the pattern and the result of the swap tied to the evaluator.
export const hierarchy=examples.map(([deal,slot,other,describe,change,tie],i)=>{
  const cards=deal.split(' '), alternate=cards.slice()
  alternate[slot]=other
  const best=evaluate(cards)
  const name=best.rank===8 && best.values[0]===14?'Royal flush':best.name
  return {strength:i+1,name,cards,slot,alternate,describe,change,tie}
})
const byTerm=key=>hierarchy.find(h=>canonical(h.name.toLowerCase())===key)
const links={suit:'suit',colour:'suit',heart:'suit',club:'suit',spade:'suit',diamond:'suit',suited:'suit',offsuit:'suit',
  rank:'rank',ace:'rank',king:'rank',queen:'rank',jack:'rank',face:'rank','card value':'rank',deck:'rank',
  'hand category':'The kind of pattern your cards make. Going from a pair to two pair improves your category. Going from two kings to two aces improves the pair within the same category.',
  'hand ranking':'order','hand category':'order',hand:'five',kicker:'kicker','best five':'five','play the board':'five',
  consecutive:'sequence',sequence:'sequence',wheel:'straight','pocket pair':'pair',overpair:'start','starting hand':'start',
  'pot odds':'odds',equity:'odds',probability:'chance', 'flush draw':'outs','straight draw':'outs',draw:'outs',outs:'outs',out:'outs',
  position:'position',button:'position',dealer:'position',blind:'pot',pot:'pot',chip:'pot',stack:'pot',call:'call',check:'call',fold:'call',
  bet:'raise',raise:'raise','minimum raise':'raise', 'all-in':'call','community cards':'streets',board:'streets',
  'hole cards':'streets',street:'streets',flop:'streets',turn:'streets',river:'streets',showdown:'duel',
  bluff:'reads',blocker:'range',range:'range',etiquette:'etiquette','board texture':'danger'}
const image=(code,instance,changed=false)=>`<span role="img" aria-label="${cardName(code)}" class="refFace${changed?' refChanged':''}">${face(code,'ref'+instance)}</span>`
const display=(cards,slot=-1)=>'<div class="refExample">'+cards.map((c,i)=>image(c,i,i===slot)).join('')+'</div>'
function ranking(){
  const rows=hierarchy.slice().reverse().map(({name,cards,strength})=>
    button('term:'+name.toLowerCase(),`<b>${strength}</b><span>${name}</span><span class="minirow">${cards.map(c=>card(c,'',true)).join('')}</span>`,'refRank')
  ).join('')
  return ['Hand rankings','<p>Compare the best five cards. Higher on this list wins. Open a hand, then choose Swap to change one card.</p>'+
    '<small>A royal flush is the highest straight flush. Suits never break a tie.</small>'+rows+drill('order','Practise the order')]
}
function detail(item,changed){
  const {name,strength,cards,alternate,slot,describe,change,tie}=item
  const next=hierarchy[strength], previous=hierarchy[strength-2]
  const above=next?button('term:'+next.name.toLowerCase(),next.name)+' and anything higher win.':'Nothing beats the highest straight flush.'
  const below=previous?' This hand beats '+button('term:'+previous.name.toLowerCase(),previous.name.toLowerCase())+'.':' This is the lowest kind of hand.'
  const practise=button('pattern:'+(6+3*(strength-1)),'Try a recognition exercise','primary full')
  const swap='Swap '+shorthand(cards[slot])+' for '+shorthand(alternate[slot])
  const omit=canonical(name.toLowerCase())
  if(changed){
    const changedHand=evaluate(alternate)
    return ['One card changed',`<small>${name} · ${shorthand(cards[slot])} → ${shorthand(alternate[slot])}</small>${display(alternate,slot)}
      <h3>${changedHand.detail}</h3><p>${linkTerms(change,omit)}</p>
      ${button('back','Restore '+shorthand(cards[slot]),'secondary full')}${practise}`]
  }
  return [name,`<small>Strength ${strength} of 10 · ${button('ranks','See the order')}</small>
    ${display(cards)}<p>${linkTerms(describe,omit)}</p>
    ${button('contrast:'+name.toLowerCase(),swap,'secondary full')}
    <h4>What beats it?</h4><p>${above}${below}</p>
    <h4>Same kind of hand?</h4><p>${linkTerms(tie,omit)} If all five match in value, split the pot.</p>
    ${practise}`]
}
function definition(key){
  const title=cap(key)
  const skill=links[key]
  let example=''
  if(key==='suited'||key==='offsuit')example=display(key==='suited'?['9h','Kh']:['9h','Kd'])+suits()
  else if(skill==='suit'||skill==='rank'){
    const symbol={spade:'s',heart:'h',diamond:'d',club:'c'}[key]||'h'
    const code=({ace:'A',queen:'Q',king:'K',jack:'J',face:'J'}[key]||'9')+symbol
    const [rank,suit]=cardName(code).split(' of ')
    const part=(name,value)=>key===name?'<b>'+value+'</b>':button('term:'+name,value)
    example=`<div class="refAnatomy">${image(code,'intro')}<span>${part('rank','Rank · '+rank)}${part('suit','Suit · '+cap(suit))}${part('colour','Colour · '+('hd'.includes(symbol)?'red':'black'))}</span></div>${suits(key)}`
  }
  if(key==='kicker')example=display(['Qd','Qs','Ah','9d','3c'],2)+'<p>With the same pair of queens, compare the spare cards. Here the ace goes first, then the nine, then the three.</p>'
  return [title,'<p>'+linkTerms(terms[key],key)+'</p>'+example+(skill?drill(skill,'Practise'):'')+button('back','Got it','secondary full')]
}
function dictionary(){
  return ['Poker dictionary','<input id="find" type="search" placeholder="Find a term" aria-label="Find a term">'+
    '<div class="grid refGrid">'+Object.keys(terms).sort().map(k=>button('term:'+k,k,'')).join('')+'</div>']
}
export function reference(kind,term=''){
  if(kind==='ranks')return ranking()
  const key=canonical(String(term).trim().toLowerCase())
  if(kind==='glossary'||!Object.hasOwn(terms,key))return dictionary()
  const item=byTerm(key)
  return item?detail(item,kind==='contrast'):definition(key)
}
