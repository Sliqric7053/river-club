// Lessons are pure functions of a skill and a deal number. No live table
// object is accepted. A question returned from storage is never authoritative.
import { compare, deck, evaluate } from './cards.js'
import { duel } from './lessons.js'
import { skills } from './memory.js'
import { situation } from './situations.js'

const suits = 'shdc'
const symbols = { s:'♠', h:'♥', d:'♦', c:'♣' }
const names = { s:'Spades', h:'Hearts', d:'Diamonds', c:'Clubs' }
const ranks = '23456789TJQKA'
const words = ['two','three','four','five','six','seven','eight','nine','ten','jack','queen','king','ace']
const card = c => (c[0] === 'T' ? '10' : c[0]) + symbols[c[1]]
const rank = c => c[0] === 'T' ? '10' : c[0]
const word = c => words[ranks.indexOf(c[0])]
const glyphs = list => list.map(card).join(' ')
const indexList = a => a.map((_, i) => i)
const choose = (a,i) => a[i % a.length]
const rotate = (a,n) => a.map((_,i) => choose(a, n+i))
const replace = (list,i,item) => list.map((c,j) => i === j ? item : c)
const row = (label,cards,light=[],focus=[]) => ({label,cards,light,focus})
const swapSuits = (list,n) => list.map(c => c[0] + choose(suits, suits.indexOf(c[1])+n))
const suitColour = suit => 'hd'.includes(suit) ? 'red' : 'black'
const otherColourMate = {h:'d', d:'h', c:'s', s:'c'}
const rankList = cards => cards.map(rank).join(' · ')
const allCards = new Set(deck())
const seqMis = 'Sequence versus suit'
const colourMis = 'Suit versus colour'

// All positions vary, including the correct one. Never mutate a shared bank.
function shuffle(a,n) {
  let seed = Math.imul(n+33,0x9e3779b1)>>>0
  const out = a.slice()
  for (let i=out.length-1;i>0;i--) {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    const j = Math.floor((seed/4294967296)*(i+1))
    ;[out[i],out[j]] = [out[j],out[i]]
  }
  return out
}

function choice(options,correct) {
  return {type:'choice',options,count:1,answer:[options.indexOf(correct)]}
}
function select(options,cards) {
  return {type:'cards',options,count:cards.length,answer:cards.map(c => options.indexOf(c))}
}

function suitQuestion(i) {
  const pos = i % 2
  const suit = choose('hdsc',i+Math.floor(i/8))
  const target = choose('9AT3Q47K8J562',i)+suit
  const mate = otherColourMate[suit]
  if(i%8===7){
    const different = choose(suits,suits.indexOf(suit)+1)
    const cards = [target,target[0]+different]
    const options = shuffle([names[suit],names[different],'Equal value'],i)
    const why = `Both cards show ${rank(target)}. In Hold’em no suit is stronger, so neither card outranks the other.`
    return {
      ...choice(options,'Equal value'),prompt:'Which of these suits has more value in Texas Hold’em?',
      rows:[row('Compare the two symbols',cards,[0,1])],
      intro:skills.suit.intro+' Changing the suit alone does not change a card’s value.',
      why,wrong:options.map(s=>s==='Equal value'?why:s+' have the same value as every other suit.'),
      hints:['Look at the numbers or letters too.','Would the rank change if you swapped the symbols?','The ranks match, and all four suits count equally.',why],
      observe:'Watch the ranks when a suit changes.',demo:'Change one suit',
      changed:[row('Another suit',replace(cards,1,target[0]+choose(suits,suits.indexOf(suit)+2)),[1])],
      changeWhy:'Only the symbol changed. Both cards still have the same value.',
      misconception:'Suits ranked by strength',probe:'Does a heart beat a spade of the same rank?'
    }
  }
  const second = i === 0 ? 'As' : choose(ranks, ranks.indexOf(target[0])+1+(i%11)) + (i%3 ? mate : choose(suits, suits.indexOf(suit)+1))
  const cards = pos ? [second,target] : [target,second]
  const changed = replace(cards,pos,target[0]+mate)
  const labels = [...suits].map(s => symbols[s]+' '+names[s])
  const correct = labels[suits.indexOf(suit)]
  const why = `On ${card(target)}, ${rank(target)} is the rank (${word(target)}). The ${symbols[suit]} shape tells you the suit, ${names[suit].toLowerCase()}.${suitColour(suit)==='red' ? ' Both hearts and diamonds are red.' : ' Both spades and clubs are black.'}`
  if (i%5===3 || i%5===4) {
    const same = i%5===4
    const b = choose(ranks,ranks.indexOf(target[0])+4)+(same ? suit : mate)
    const pair = [target,b]
    const other = [target,b[0]+(same ? mate : suit)]
    const whyPair = `Both are ${suitColour(suit)}. ${symbols[suit]} and ${symbols[b[1]]} ${same ? 'match, so the cards share a suit.' : 'are different shapes, so these are different suits.'}`
    return {
      ...choice(rotate(['Same suit','Different suits'], Math.floor(i/5)),same ? 'Same suit':'Different suits'),
      prompt:'Look at both cards. Do their suits match?',
      rows:[row('Compare the symbols',pair,[0,1])],
      why:whyPair,wrong:rotate(['Look at shape as well as colour.','The numbers can differ while the suits match.'],Math.floor(i/5)),
      hints:['Ignore the number or letter for now.', 'Compare the two tiny shapes under the ranks.',`Look closely at ${symbols[suit]} and ${symbols[b[1]]}.`,whyPair],
      observe:'The colour stays the same when one symbol changes.',demo:'Change one suit',
      changed:[row('Second card changed',other,[1])],
      changeWhy:`Now the shapes ${same ? 'are different' : 'match'}. Both cards stayed ${suitColour(suit)}.`,
      misconception:colourMis,probe:'Can two red cards have different suits?'
    }
  }
  return {
    ...choice(labels,correct),
    prompt:`Which suit is on the highlighted ${pos ? 'second' : 'first'} card?`,
    rows:[row(pos ? 'Second card · right' : 'First card · left',cards,[pos],[pos])],
    why,wrong:[...suits].map(s => s===suit ? why : `${symbols[s]} means ${names[s].toLowerCase()}. The highlighted card shows ${symbols[suit]}.`),
    hints:['Look at the highlighted card only.', 'Find the small shape below its number or letter.',`Match this symbol to a choice  ${symbols[suit]}.`,why],
    observe:'Watch what happens when we change the suit.',demo:'Change the example',
    changed:[row('Same colour, new suit',changed,[pos],[pos])],
    changeWhy:`${card(target)} became ${card(changed[pos])}. Both are ${suitColour(suit)} and both have rank ${rank(target)}, but ${symbols[mate]} means ${names[mate].toLowerCase()}.`,
    misconception:'Suit symbols',probe:'Which part of the card names its suit?'
  }
}

function rankQuestion(i) {
  const target = choose('9AK73J6T5Q482',i)+choose('hdcs',i)
  const v = ranks.indexOf(target[0])
  if(i%3===2){
    const other=choose(ranks,v+1)+choose(suits,suits.indexOf(target[1])+1)
    const cards=shuffle([target,other],i)
    const best=evaluate(cards).best[0], lower=cards.find(c=>c!==best)
    const why=`${card(best)} outranks ${card(lower)}. Read from low to high as 2 through 10, J, Q, K, A. Suits cannot change that order.`
    return {
      ...select(cards,[best]),prompt:'Which card has the higher rank on its own?',
      rows:[row('Compare their values',cards,[cards.indexOf(best)])],
      wrong:cards.map(c=>c===best?why:`${word(c)} comes earlier in the list.`),why,
      hints:['Ignore the symbols.','Read numbers in order, followed by jack, queen, king and ace.',`Which comes later in the list, ${rank(cards[0])} or ${rank(cards[1])}?`,why],
      observe:'The higher rank stays higher when the suits change.',demo:'Swap the two suits',
      changed:[row('Suits swapped',[cards[0][0]+cards[1][1],cards[1][0]+cards[0][1]],[cards.indexOf(best)])],
      changeWhy:`The higher card is still the ${word(best)}. Only the symbols changed.`,
      misconception:'Comparing individual ranks'
    }
  }
  const values = shuffle([target,choose(ranks,v+1),choose(ranks,v+5)],i)
  const labels = values.map(c => rank(c)+' · '+word(c))
  const alternatives = choose(ranks,v+1)+target[1]
  const why = `${card(target)} has rank ${rank(target)}, read as “${word(target)}”. Its ${symbols[target[1]]} is the suit. A card’s rank tells you its value in order, not how many chips it wins.`
  return {
    ...choice(labels,labels[values.indexOf(target)]),prompt:'What is the rank of this card?',
    rows:[row('Read the corner',[target],[0],[0])],why,
    wrong:values.map(c => c===target ? why : `You chose ${rank(c)}. The number or letter at the top is ${rank(target)}.`),
    hints:['Find the number or letter in the corner.','Read ranks from low to high as 2 through 10, J, Q, K, A.',`The mark above the symbol is ${rank(target)}.`,why],
    observe:'Watch the number or letter above the symbol.',demo:'Change the rank',changed:[row('Different value',[alternatives],[0],[0])],
    changeWhy:`${card(alternatives)} has the same ${symbols[target[1]]} shape. Its rank is now ${word(alternatives)}.`,
    misconception:'Reading a single rank',probe:'Does changing only the suit change a nine into a ten?'
  }
}

function pairQuestion(i) {
  const r = choose('Q87539T62JAK4',i)
  const p = ranks.indexOf(r)
  const [a,b,c] = rotate([...suits],i)
  const pair = [r+a,r+b]
  const cards = shuffle([...pair,choose(ranks,p+3)+a,choose(ranks,p+8)+c],i)
  const {answer} = select(cards,pair)
  const changed = replace(cards,answer[1],choose(ranks,p+6)+b)
  const why = `${glyphs(pair)} share the rank ${rank(pair[0])}. Their symbols differ, and that is fine. Any two cards of one rank make a pair.`
  return {
    ...select(cards,pair),
    rows:[row('Four cards',cards,answer)],prompt:'Which two cards make a pair?',
    why,wrong:cards.map(c => pair.includes(c) ? why : `There is only one ${word(c)} here. A second card with the same suit is not a pair.`),
    hints:['Compare the numbers or letters.','Find the one rank printed twice.',`Find a second ${word(pair[0])} to match ${card(pair[0])}.`,why],
    observe:'Watch how two matching ranks make a pair.',demo:'Change one of the pair',changed:[row('One rank replaced',changed,[answer[1]])],
    changeWhy:`${card(pair[1])} became ${card(changed[answer[1]])}. Each rank appears only once now.`,
    misconception:'Pair by matching ranks',probe:'Do matching symbols alone form a pair?'
  }
}

// A completion tests what *changes*, rather than asking whether a caption
// is correct. The evaluator checks every offered replacement independently.
function runQuestion(i,key) {
  const flush = key==='flush'
  const floor = (i+1) % 9
  const run = ranks.slice(floor,floor+5).split('')
  const suitsInRun = rotate([...'chsdc'],i)
  const flushRanks = choose(['257JK','248TQ','349QA','268KA','35TJA','578QA','23679'],i)
  const full = flush ? [...flushRanks].map(r=>r+choose('hdcs',i)) : run.map((r,j)=>r+suitsInRun[j])
  const gap = 1+(i+1)%3
  const goal = full[gap]
  const mate = otherColourMate[goal[1]]
  const outsider = choose(ranks,floor+6)
  const bad = flush ? goal[0]+mate : outsider+goal[1]
  const broken = replace(full,gap,bad)
  const task = flush ? 'flush' : key==='sequence' ? 'run in order' : 'straight'
  const reason = flush
    ? `All five shapes are ${symbols[goal[1]]} (${names[goal[1]].toLowerCase()}). The numbers can skip.`
    : `${rankList(full)} has no missing value. The different suits are fine.`
  const changedWhy = flush
    ? `${card(bad)} is still ${suitColour(goal[1])}. Its ${symbols[mate]} breaks the flush. Only four ${names[goal[1]].toLowerCase()} remain.`
    : `${card(bad)} leaves a gap between ${rank(full[gap-1])} and ${rank(full[gap+1])}. The ${word(goal)} is missing.`
  const match = list => evaluate(list).rank === (flush ? 5 : 4)
  const question = i===0 || i%3===0 ? full : broken
  const startsComplete = question===full
  // One alternative preserves the goal, two introduce distinct errors. Avoid
  // accidentally offering a card that is already on the table.
  const fresh = flush ? choose([...ranks].filter(r=>!full.some(c=>c[0]===r)),i)+goal[1] : goal[0]+choose(suits,suits.indexOf(goal[1])+2)
  const off = [...suits].filter(s=>s!==mate && s!==goal[1])
  const choices = [
    startsComplete ? fresh : goal,
    startsComplete ? bad : flush ? goal[0]+off[0] : choose(ranks,floor+7)+mate,
    flush ? outsider+off[1] : full[0][0]+choose(suits,suits.indexOf(full[0][1])+1)
  ]
  const options = shuffle(choices,i+17)
  const valid = options.filter(c=>match(replace(full,gap,c)))
  if(valid.length!==1) throw Error('Completion needs one solution')
  const accepted = valid[0]
  const fixed = replace(full,gap,accepted)
  const why = `Replacing ${card(question[gap])} with ${card(accepted)} works. ${reason}`
  return {
    ...select(options,valid),
    prompt:`Which replacement ${startsComplete?'keeps':'restores'} the ${task}?`,
    rows:[row('One marked card',question,indexList(full).filter(j=>j!==gap),[gap]),row('Possible replacements',options,[options.indexOf(accepted)])],
    why,wrong:options.map(c=>c===accepted ? why : flush ? `${card(c)} has a ${symbols[c[1]]}, leaving only four ${names[goal[1]].toLowerCase()}.` : `Inserting ${card(c)} would leave a gap where ${rank(goal)} belongs.`),
    hints:flush ? ['Look at the small suit symbols.','Count how many unmarked cards share a suit.',`Each of those four cards shows ${symbols[goal[1]]}. Which choice matches?`,why]
      : ['Follow the ranks from left to right.','Ignore the suits. Count one step at a time.',`What comes between ${rank(full[gap-1])} and ${rank(full[gap+1])}?`,why],
    observe:flush?'Watch what one suit can change.':'Watch how one rank affects the run.',
    demo:startsComplete?(flush?'Change one suit':'Break the run'):(flush?'Restore the flush':'Fill the gap'),
    changed:[row(startsComplete?'One card changed':'Complete hand',startsComplete ? broken : fixed,[gap],[gap])],
    changeWhy:startsComplete ? changedWhy : why,misconception:flush?colourMis:'Filling a rank gap',
    probe:flush?'Do two different red suits make one suit?':'Can five ranks in a row have different suits?'
  }
}

function houseQuestion(i) {
  const r = choose('8Q4J7K52T693A',i), p = choose(ranks,ranks.indexOf(r)+5)
  const [a,b,c,d] = rotate([...suits],i)
  const three = [r+a,r+b,r+c], pair = [p+d,p+b]
  const full = [...three,...pair]
  const cards = i===0 ? full : shuffle(full,i)
  const group = i%2 ? pair : three
  const indices = group.map(c=>cards.indexOf(c))
  const changed = replace(full,4,choose(ranks,ranks.indexOf(r)+7)+b)
  const why = `${glyphs(three)} share one rank. ${glyphs(pair)} share another. Three of a kind and a separate pair make a full house.`
  return {
    ...select(cards,group),prompt:i%2 ? 'Which two cards form the pair in this full house?' : 'Which three cards share a rank in this full house?',
    rows:[row('One full house',cards,indices)],
    why,wrong:cards.map(c=>group.includes(c) ? why : `${card(c)} belongs to the ${i%2?'group of three':'pair'}. Count how often its rank appears.`),
    hints:['Group cards by number or letter.',`Find a rank printed ${group.length} times.`,`Find all cards with rank ${rank(group[0])}.`,why],
    observe:'Three cards share a rank. The other two form a pair.',demo:'Break the pair',
    changed:[row('Three of a kind',three,[0,1,2]),row('Pair broken',changed.slice(3),[1])],
    changeWhy:`The first three still match. ${glyphs(changed.slice(3))} have different ranks, so the pair is gone. That leaves three of a kind.`,
    misconception:'Three of a kind versus a full house'
  }
}

const examples = [
  'As Jd 9c 6h 2s','Qs Qd 9s 6d 2c','Js Jc 6d 6s 2h','8h 8s 8c Ah 3c','4s 5h 6d 7c 8h',
  '2h 5h 7h Jh Kh','8s 8h 8d Kc Kh','Ks Kh Kd Kc 3h','5h 6h 7h 8h 9h','Ts Js Qs Ks As'
]
const traits = [
  'No pair, run or flush','Two of one rank','Two separate pairs','Three of one rank','Five ranks in a row',
  'Five cards of one suit','Three of a kind plus a pair','Four of one rank','Five in a row, one suit','10 to ace, one suit'
]
const strength = ev => ev.name==='Royal flush' ? 10 : ev.rank+1
const visual = ev => ev.name+' · '+traits[strength(ev)-1]
const ranked = ev => ev.name+' ('+strength(ev)+'/10)'
const result = list => list.map(cards=>evaluate(cards))
const succession = results => indexList(results).sort((a,b)=>compare(results[a],results[b]))
const orderBank = [
  [8,7],[5,4],[5,6,4],[8,9],[4,5],[2,0,1],[6,5],[7,8],[8,6,7],[0,1],[2,3],[4,2,3],
  [1,2],[4,3],[7,5,6],[6,7],[9,8],[1,3,2]
]
// Fit separate example hands into one deck. Order 0 and 1 retain the exact
// reported combinations. Additional deals vary suits and answer placement.
function compareRows(i) {
  const used = new Set()
  const cycle = Math.floor(i/orderBank.length)
  const alternate = [[0,1],[1,2],[5,6],[6,7]]
  const pattern = cycle%2 && i%18===10 ? choose(alternate,Math.floor(cycle/2)) : choose(orderBank,i)
  return (cycle%2 ? [...pattern].reverse() : pattern).map((idx,j) => {
    const base = (idx===8 && pattern.includes(9) ? '9h Th Jh Qh Kh' :
      idx===7 && pattern.includes(6) ? '4s 4h 4d 4c 3h' :
      idx===1 && pattern.includes(0) ? 'Qs Qd 8h 5d 3c' : examples[idx]).split(' ')
    const choices = Array.from({length:4},(_,n)=>swapSuits(base,n+cycle))
    const cards = choices.find(a=>a.every(c=>!used.has(c)))
    if(!cards) throw Error('Conflicting hands in lesson '+i+':'+j)
    cards.forEach(c=>used.add(c))
    return cards
  })
}
// The reference can open a specific hand at 6 + 3 × (strength − 1).
// Royal flush is a special name within straight flush, never a competing
// label for the same cards. Ask for the strongest pattern only.
function recognitionQuestion(i) {
  const idx = ((i-6)/3)%10, cycle = Math.floor((i-6)/30)
  const variantsByRank = [
    'Kc Td 8h 4c 2d','5s 5d Ac Jd 2h','6d 6h 4s 4c Ah','Qs Qh Qc 9s 2d','As 2h 3d 4c 5h',
    '3s 7s 8s 9s As','4h 4d 4s Qh Qd','7h 7d 7s 7c Th','8c 9c Tc Jc Qc','Td Jd Qd Kd Ad'
  ]
  const base = cycle%2 ? variantsByRank : examples
  const cards = swapSuits(base[idx].split(' '),Math.floor(cycle/2))
  const answer = evaluate(cards)
  const distractors = [[1,4],[2,3],[1,6],[1,6],[5,8],[4,8],[2,3],[6,3],[4,5],[4,5]][idx]
  const labels = shuffle([idx,...distractors],i)
  const variants = labels.map(k=>evaluate(examples[k].split(' ')).name)
  const why = `${answer.name} fits. ${traits[idx]}${idx===9 ? ' make the highest possible straight flush.' : '.'} ${glyphs(cards)} form this pattern.${idx===4&&answer.values[0]===5?' The ace counts below two here.':''}`
  const swap = cards.findIndex(c=>c===answer.best[0])
  const replacement = deck().find(c=>!cards.includes(c) && evaluate(replace(cards,swap,c)).name!==answer.name)
  const alt = replace(cards,swap,replacement)
  const changed = evaluate(alt)
  const match = [1,2,4,3,5,5,5,4,5,5][idx]
  return {
    ...choice(variants,answer.name),
    rows:[row('One complete hand',cards,answer.best.slice(0,match).map(c=>cards.indexOf(c)))],
    prompt:'Which name describes the strongest pattern in these five cards?',
    wrong:labels.map((n,j)=>idx===n ? why : variants[j]+' would need '+traits[n].toLowerCase()+'.'),why,
    hints:['Group cards with the same rank.','Check for five matching symbols and for five ranks in a row.',traits[idx]+'.',why],
    observe:'Watch how one card changes the pattern.',demo:'Change one card',
    changed:[row(changed.name,alt,[swap],[swap])],
    changeWhy:`${card(cards[swap])} became ${card(replacement)}. The new hand is ${changed.name.toLowerCase()}. ${traits[strength(changed)-1]}.`,
    misconception:[4,5].includes(idx) ? seqMis : 'Recognising hand patterns'
  }
}
function orderQuestion(i) {
  if(i>=6 && i%3===0) return recognitionQuestion(i)
  const groups = i===1 ? [examples[5],examples[4]].map(s=>s.split(' ')) : compareRows(i)
  const hands = result(groups), order = succession(hands), sort = hands.length===3
  const strongest = order.at(-1), weakest = order[0]
  const options = hands.map(h=>h.name)
  const rows = groups.map((cards,j)=>row(visual(hands[j]),cards,j===strongest ? indexList(cards) : []))
  const royal = options.includes('Royal flush')
  const why = sort ? 'From weakest to strongest, '+order.map(j=>ranked(hands[j])).join(' → ')+'. Match each pattern before comparing high cards.'
    : ranked(hands[strongest])+' beats '+ranked(hands[weakest])+'. '+(royal ?
      'A royal flush is the highest straight flush. Its run ends at the ace, above the king.' :
      options.includes('Straight flush') ? 'The ranks must run in order and the suit must match. In five random cards, meeting both conditions is rarer than finding four of a kind.' :
      options.includes('Straight') && options.includes('Flush') ? 'Five cards of one suit sit one step above a straight. In five random cards, a flush is rarer. A straight can mix suits.' :
      'Poker compares the pattern first. A bigger single card cannot overturn that order.')
  const changed = order.map(j=>row(ranked(hands[j]),groups[j],indexList(groups[j])))
  let changeWhy = 'Now the hands run from weakest to strongest. '+why
  if(i===0 || i===1) {
    const alt = replace(groups[0],2,'7d')
    const after = evaluate(alt)
    changed.splice(0,changed.length,row(visual(after),alt,[2],[2]),row(visual(hands[1]),groups[1],indexList(groups[1])))
    changeWhy = `The seven of hearts became a diamond. All five are red but only four are hearts. The first hand is now ${after.name.toLowerCase()}. ${hands[1].name} wins.`
  }
  const cue = order.map(j=>ranked(hands[j])).join(' → ')
  return {
    ...(sort ? {type:'sort',options,count:options.length,answer:order} : choice(options,options[strongest])),
    ...(i===1 ? {context:'Two separate examples. The same card can appear in both.'} : {}),
    rows,prompt:sort ? 'What is the order from weakest to strongest?' : 'Which five-card hand wins under the poker ranking rules?',
    why,wrong:hands.map((ev,j)=>sort ? `${ev.name} goes in place ${order.indexOf(j)+1} when counting from weakest.` :
      j===strongest ? why : `${ev.name} fits this pattern — ${traits[strength(ev)-1].toLowerCase()}. Check where that pattern sits in the order.`),
    hints:['A hand is the group of five cards in one row.','Read the pattern beside each name. The poker chart decides which pattern wins.',
      `Here are their places on the chart, low to high. ${cue}.`,why],
    observe:'Each row is one hand. Higher chart numbers win.',demo:i<=1?'Change one suit':'Show weakest to strongest',
    changed,changeWhy,misconception:options.includes('Straight') && options.includes('Flush') ? seqMis : 'Comparing hand patterns',
    probe:options.includes('Flush') && options.includes('Straight') ? 'Which hand needs five matching symbols?' : 'Do the largest single cards always win?'
  }
}

const fiveDeals = [
  'As 3c Qh Qc 8d 8s 2c','2s 3d Th Jh Qh Kh Ah','8s 8h 8c 4d 4s Qh 2s','As 2h 3d 4s 5h Jc 9h',
  'Ac 2h Qh Qs 9d 5s 3c','2h 2c Ks Kh Qs Qc 9d','Kh 5c Ah Qh 9h 7h 4h','Qs Jh 8s 9h Td Jd Ah'
]
function fiveQuestion(i) {
  const cards = i<fiveDeals.length ? fiveDeals[i].split(' ') : shuffle(deck(),i).slice(0,7)
  const best = evaluate(cards)
  const {answer} = select(cards,best.best)
  const replacements = indexList(cards).filter(j=>!answer.includes(j))
  const equal = replacements.filter(j=>answer.some(k=>!compare(evaluate(replace(best.best,answer.indexOf(k),cards[j])),best)))
  const note = [
    'Two pairs leave room for just one extra card. Keep the ace.',
    'The shared royal flush is already the strongest possible hand.',
    'The three eights need both fours to complete the full house.',
    'Here the ace counts below two. The straight ends at five.',
    'Keep both queens, then the three highest extras.',
    'Three pairs would need six spaces. Keep the two highest pairs and the nine.',
    'The king of hearts replaces the lowest shared heart.'
  ]
  const why = `${best.detail} uses ${glyphs(best.best)}. ${note[i] || traits[strength(best)-1]+'. Only five cards count.'}${equal.length ? ' An equal swap with '+glyphs(equal.map(j=>cards[j]))+' also works.' : ''}`
  return {
    ...select(cards,best.best),prompt:'Which five of these seven cards make your strongest hand?',
    rows:[row('Only you can use these',cards.slice(0,2),answer.filter(j=>j<2)),
      row('Shared by everyone',cards.slice(2),answer.filter(j=>j>=2).map(j=>j-2))],
    why,wrong:cards.map((c,j)=>answer.includes(j)||equal.includes(j) ? why : `${card(c)} uses a space needed by a stronger combination.`),
    hints:['Compare the five shared cards first.','Can either private card improve the pattern or replace a low extra card?',`Look for ${best.name.toLowerCase()}. Use zero, one or both private cards as needed.`,why],
    observe:'Only five places count, even with seven cards available.',demo:'Separate the best five',
    changed:[row('One best five',best.best,indexList(best.best)),row('Left out',replacements.map(j=>cards[j]))],
    changeWhy:why,misconception:'Choosing the strongest five',probe:'Can all five shared cards count on their own?'
  }
}

function kickerQuestion(i) {
  const p = choose('8Q3J7T4K9562A',i)
  const rest = [...ranks].reverse().filter(r=>r!==p)
  const depth = i%3
  const winning = [rest[0],rest[3],rest[6]]
  const losing = replace(winning,depth,rest[3*depth+1])
  const a = swapSuits([p+'s',p+'d',winning[0]+'h',winning[1]+'d',winning[2]+'c'],i)
  const b = swapSuits([p+'h',p+'c',losing[0]+'c',losing[1]+'s',losing[2]+'h'],i)
  const rows = i%2 ? [b,a] : [a,b]
  const [x,y] = result(rows)
  const win = compare(x,y)>0 ? 0 : 1
  const j = x.values.findIndex((v,k)=>v!==y.values[k])+1
  const deciding = rows[win][j], beaten = rows[1-win][j]
  const why = `The pair ties. ${depth ? rankList(a.slice(2,j))+' also '+(depth===1?'ties':'tie')+'. ' : ''}${card(deciding)} beats ${card(beaten)} at the first difference. Lower cards cannot change that.`
  return {
    ...select(rows.flat(),[deciding]),prompt:'The pairs match. Which extra card wins this comparison?',
    rows:rows.map((cards,n)=>row('Hand '+(n+1),cards,[j],[0,1])),why,
    wrong:rows.flatMap(cards=>cards.map((c,k)=>k<2 ? 'Both pairs match. Compare the other cards.' :
      k<j ? 'That rank ties. Look one step lower.' : k>j ? 'An earlier, higher extra card already settled it.' : c===deciding ? why : 'At this step the other hand has the higher card.')),
    hints:['Both hands have the same pair. Ignore the pair for now.','Compare extra cards from highest to lowest.',`The key comparison is ${card(rows[0][j])} against ${card(rows[1][j])}.`,why],
    observe:'The pairs match. The first different extra rank decides.',demo:'Set the pairs aside',
    changed:rows.map((cards,n)=>row('Hand '+(n+1)+' · kickers',cards.slice(2),[j-2],[j-2])),
    changeWhy:why,misconception:'Comparing kickers',probe:'When the highest extra cards tie, what comes next?'
  }
}

function showdownQuestion(i) {
  const d = duel(i)
  const a = evaluate([...d.board,...d.hero]), b = evaluate([...d.board,...d.villain])
  const score = compare(a,b)
  const options = shuffle(['You','Rival','Tie'],i)
  const winner = score===0?'Tie':score>0?'You':'Rival'
  const detail = d.why.replace('You still win.','Aces and queens beat queens and eights.').replace('Now the shared cards','The shared cards')
  const why = `${winner==='Tie'?'The hands tie.':winner==='You'?'You win.':'Your rival wins.'} ${detail}`
  return {
    ...choice(options,winner),prompt:'Who has the stronger five-card hand, or do they tie?',
    context:'Each player can use the shared cards and their own two cards. Exactly five count.',
    rows:[row('Your cards',d.hero,indexList(d.hero).filter(j=>a.best.includes(d.hero[j]))),
      row('Shared by both',d.board,indexList(d.board).filter(j=>a.best.includes(d.board[j])||b.best.includes(d.board[j]))),
      row('Rival’s cards',d.villain,indexList(d.villain).filter(j=>b.best.includes(d.villain[j])))],
    why,wrong:options.map(name=>name===winner ? why : name==='Tie' ? 'Sharing cards does not mean the best five tie.' : `${name==='You'?'Your best five':'The rival’s best five'} make ${(name==='You'?a:b).detail.toLowerCase()}. Compare the other five too.`),
    hints:['Compare each hand with the shared cards first.', 'Read patterns first, then compare the ranks that decide a tie.',
      `Your best five are ${glyphs(a.best)}. Your rival’s are ${glyphs(b.best)}.`,why],
    observe:'The same shared card can count for both players.',demo:'Compare both best hands',
    changed:[row('Your best five',a.best,indexList(a.best)),row('Rival’s best five',b.best,indexList(b.best))],
    changeWhy:why,misconception:score===0?'Tied best five':a.rank===b.rank?'Comparing equal hand categories':'Comparing hand patterns'
  }
}

const core = {
  suit:suitQuestion, rank:rankQuestion, pair:pairQuestion,
  sequence:i=>runQuestion(i,'sequence'), straight:i=>runQuestion(i,'straight'), flush:i=>runQuestion(i,'flush'),
  house:houseQuestion,order:orderQuestion,five:fiveQuestion,kicker:kickerQuestion,duel:showdownQuestion
}
const whole = x => Number.isSafeInteger(x) && x>=0
const present = s => typeof s==='string' && !!s.trim()
const distinct = a => new Set(a).size===a.length
const indices = (a,size) => Array.isArray(a) && distinct(a) && a.every(i=>whole(i) && i<size)
function validRows(rows,allowShared=false) {
  const visible = rows.flatMap(r=>r.cards)
  return (allowShared || distinct(visible)) && rows.every(r=>present(r.label) &&
    Array.isArray(r.cards) && r.cards.length>0 && r.cards.length<=7 &&
    r.cards.every(c=>allCards.has(c)) && distinct(r.cards) &&
    indices(r.light||[],r.cards.length) && indices(r.focus||[],r.cards.length))
}

// These cues describe only the controls rendered during an active attempt.
// Observation and review use separate language and never ask for input.
function instruction(q) {
  if(q.type==='sort')return 'Tap the weakest hand first, then the next. Tap again to undo, or drag to reorder.'
  if(q.type==='chips')return 'Tap each paid stack. Tap it again to remove it.'
  if(q.type==='choice'){
    if(q.key==='suit'&&q.options.length===4)return 'Tap the matching suit below.'
    if(q.key==='rank')return 'Tap the matching rank below.'
    return 'Choose one answer below.'
  }
  if(['sequence','straight','flush'].includes(q.key))return 'Tap one card in the lower row to replace the marked card above.'
  if(q.key==='outs')return 'Tap two cards in the bottom row.'
  if(q.key==='danger')return 'Tap three cards in the shared row.'
  return q.count===1?'Tap one card.':`Tap ${q.count} cards. Tap again to undo.`
}
function wellFormed(q) {
  const n = q.options.length
  // The two textbook examples both use 5♥. They are separate hands,
  // never cards from one simulated deal. Each row remains a legal five.
  const independent = q.key==='order' && q.index===1 && !!q.context
  if(typeof q.eligible!=='boolean' || !whole(q.difficulty) || q.difficulty<1 || q.difficulty>4 ||
    !q.requires.every(k=>Object.hasOwn(skills,k)) ||
    ![q.prompt,q.objective,q.why,q.intro,q.alternate,q.demo,q.title,q.observe,q.instruction,q.changeWhy].every(present) ||
    !['cards','chips','choice','sort'].includes(q.type) || !distinct(q.options) || !q.options.every(present) ||
    !indices(q.answer,n) || !q.count || q.answer.length!==q.count ||
    (q.type==='choice' ? q.count!==1 || n<2 : q.type==='sort' ? n!==q.rows.length || q.count!==n : n<=q.count) ||
    q.wrong.length!==n || !q.wrong.every(present) || q.hints.length!==4 || !q.hints.every(present) ||
    !validRows(q.rows,independent) || (q.changed && !validRows(q.changed,independent||q.key==='duel')) ||
    (!q.rows.length && !q.context && !q.pot)) return false
  if(q.type==='cards' && !q.options.every(c=>q.rows.some(r=>r.cards.includes(c)))) return false
  if(q.type==='chips' && (!q.pot || q.pot.amounts.length!==n)) return false
  for(const p of [q.pot,q.changedPot]) if(p && (p.labels.length!==p.amounts.length ||
    !p.labels.every(present) || !p.amounts.every(whole))) return false
  return true
}

export function exercise(key,index=0) {
  if(typeof key!=='string' || !Object.hasOwn(skills,key) || !whole(index)) throw RangeError('Unknown skill or invalid deal number')
  const skill = skills[key]
  const item = Object.hasOwn(core,key) ? core[key](index) : situation(key,index)
  // Challenge demands follow the task. Repeating a simple recognition
  // exercise many times should never turn it into advanced evidence.
  const difficulty = key==='duel' || key==='five' || item.type==='sort' ? 3 :
    key==='kicker' ? 2+index%3 :
    key==='pair' || (key==='rank'&&item.type==='choice') || (key==='suit'&&item.options.length===4) ? 1 : 2
  const q = {objective:skill.intro,difficulty,eligible:true,
    misconception:null,...item,key,index,title:skill.title,requires:[...skill.requires],
    intro:item.intro||skill.intro,alternate:item.alternate||skill.alternate}
  q.instruction=instruction(q)
  if(!wellFormed(q)) throw Error('Incomplete exercise '+key+' '+index)
  return q
}

// Compare actual structure so object key order is irrelevant and sparse arrays,
// appended fields, invalid values and spoofed JSON representations are rejected.
function same(a,b) {
  if(a===b)return true
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b)) return false
  if(Array.isArray(a) && a.length!==b.length) return false
  const keys = Object.keys(b)
  return keys.length===Object.keys(a).length && keys.every(k=>Object.hasOwn(a,k)&&same(a[k],b[k]))
}
export function validate(q) {
  try {
    return !!q && same(q,exercise(q.key,q.index))
  } catch {
    return false
  }
}
// One projection for the felt, conversation and optional model. Never edit
// the canonical exercise. Its original cards still drive validation and scoring.
export function visibleRows(q,{changed=false,simple=false,organized=false,answered=false,selected=[]}={}) {
  if(changed&&q.changed)return q.changed
  if(['sequence','straight','flush'].includes(q.key)){
    const [first,choices]=q.rows
    if(answered&&selected?.length===1&&whole(selected[0])&&selected[0]<q.options.length){
      const slot=first.focus[0]
      const cards=replace(first.cards,slot,q.options[selected[0]])
      return [row('Your replacement',cards,q.answer.includes(selected[0])?[slot]:[],[slot]),choices]
    }
    if(simple)return [row(q.key==='flush'?'The suit symbols':'The ranks',first.cards,indexList(first.cards))]
  }
  if(organized&&q.key==='house'){
    const [first]=q.rows
    const count=value=>first.cards.filter(c=>c[0]===value[0]).length
    const cards=first.cards.slice().sort((a,b)=>count(b)-count(a))
    const light=first.light.map(i=>cards.indexOf(first.cards[i]))
    return [row(first.label,cards,light)]
  }
  if(q.type==='sort'&&Array.isArray(selected)&&indices(selected,q.rows.length)){
    const order=new Set([...selected,...indexList(q.rows)])
    return [...order].map(i=>q.rows[i])
  }
  return q.rows
}

function mistake(q,selection) {
  // Confusing a royal flush with a straight flush, or ordering a third hand
  // incorrectly, is not evidence that suits have been confused with runs.
  if(q.key==='order' && q.misconception===seqMis) {
    const names=selection.map(i=>q.options[i])
    if(q.type==='sort' ? names.indexOf('Straight')<names.indexOf('Flush') :
      !['Straight','Flush'].includes(names[0]))return 'Recognising hand patterns'
  }
  if(q.key==='five' && selection.includes(0) && selection.includes(1) && !(q.answer.includes(0)&&q.answer.includes(1))) return 'Both private cards required'
  if(q.key==='suit' && q.options.length===4) {
    const target = q.rows[0].cards[q.rows[0].focus[0]]
    if(otherColourMate[target[1]]===suits[selection[0]]) return colourMis
  }
  if(q.key==='flush' && q.options[selection[0]][1]!==otherColourMate[q.rows[0].cards[0][1]]) return 'Matching all five suits'
  return q.misconception
}

export function grade(q,selection) {
  if(!validate(q) || !indices(selection,q.options.length) || selection.length!==q.count ||
      Object.keys(selection).length!==selection.length) {
    return {valid:false,correct:false,why:'Choose a fresh example. This one cannot be checked.',misconception:null}
  }
  const bad = selection.find((x,i)=>q.type==='sort' ? q.answer[i]!==x : !q.answer.includes(x))
  let correct = bad===undefined, why = q.why
  if(q.key==='five') {
    // More than one physical five-card subset can share the maximum value.
    const chosen = evaluate(selection.map(j=>q.options[j]))
    correct = compare(chosen,evaluate(q.options))===0
    if(!correct) why = 'Your five make '+chosen.detail.toLowerCase()+'. '+q.why
    else if(bad!==undefined) why = 'Your five have the same strength. '+q.why
  } else if(!correct && q.wrong[bad]!==why) why = q.wrong[bad]+' '+why
  return {valid:true,correct,why,misconception:correct ? null : mistake(q,selection)}
}
