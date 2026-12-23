// Shared wire policy. Neither side accepts raw engine objects or history.
// Keep the cloud dialect deliberately small. Unknown words and likely personal
// data stay local. Seat names are fictional and replaced with numbered roles.
import {languageFields} from './tutor-model.js'
export const topics7='suit rank pair sequence straight flush house order five kicker streets pot call raise start position danger outs chance odds reads range etiquette duel'.split(' ')
const states='unseen introduced checking demonstrated assisted independent retained reinforce'.split(' ')
const modes='live lesson example review topic'.split(' ')
const intents='definition explain simpler demonstrate hint practice recall hand rival price draw reason clarify'.split(' ')
const allowed=new Set((`
a about abt ace aces act acted acting action acts actual actually add added adding adds after again all
allin alone along already also alternative always amount an and another any apart are aren arent as
assuming at away back backdoor basics bb be beat beaten beats because becomes been before beginner
beginning behind being believe beside best bet bets better betting between big black blind blinds bluff
bluffing board both break briefly bump bumped bumps but button by cal calculate call called calling calls
can cannot cant card cards chance chances change changed changes check checked checking checks chip chips
choice clear cll club clubs color colors colour colours combine combined comes committed common community
compare comparing concept confidence confused confusing consecutive contribute contributed contributes
contribution contributions cost costs could couldn couldnt count counted counting counts d dangerous deal
dealer decide decides decision deck details deuce deuces diamond diamonds did didn didnt difference
different differently do does doesn doesnt doing don done dont down draw drawing dunno each early easier
eight eights either else em end ends enough equity even every everybody everyone exactly example examples
explain explanation exposed extra face facing falls far few fifth final find first five fives flop flsh
flush flushes flushh focus fold folded folding folds follow for four fours fourth fresh from front full
fush gap get gets getting give given go goes gonna got gotcha gotta guide had hand hands happens harder
has hasn hasnt have haven havent he hear heard heart hearts help her here hers hes hidden high higher
highest him hint his hit hold holdem hole house houses how howmany hows hypothetical i id if im imagine
impact improve improved improves improving in include included includes increase increased instead into is
isn isnt it its ive jack jacks jam jams just keep kicker kickers kickr kiker kind king kings know lands
last late later lead learn learning learnt least left legal less let lets letters like live ll look lose
loses losing lost low lower lowest luv m made main make makes making many match matching math maths matter
matters max maximum may maybe me mean meaning means meant middle might min mine minimum miss mistake
mistakes more most much muck mucks must my myself nah need needs neither never new next nine nines no
nobody none nope not now number numbers odds of off ok okay old on one only open opening opens opponent
opponents order original other others our out outcome outs over owe owes owtz paid pair pairs part pass
passes pay pays per percent percentage plain play played player players playing plays please pls plz
pocket point poker position possibilities possible pot potouts pots practice practise prce pre prediction
preflop previous price private probability push put puts quads qualifies qualify queen queens quick quiz
raise raised raises raising raize ranks rase re reach reaches read reading real really reason recall red
refund remaining remember remove reopen replace reraise reraised reraises restore result return returned
reverse review right risk risky rival rivals river round row royal rule rules run runout s said same saw
say sb scare seat second see seeing sees sequence set seven sevens shall shape shapes shared she shes
short shortly should shouldn shouldnt show showdown shown side simple simpler simply six sixes slower
slowly small so some somebody someone sorry spade spades split stack stacks stage start starting stays
step still straight straights strait streat street streets streight strength strght strong stronger
strongest stuck stupid substitute suet suited suits suppose sute swap switch symbol symbols t table take
tell ten tens test texas than that thats the their theirs them then there theres these they theyre think
third this those though thought three threes through tie tied ties to today together tomorrow too total
trips try trying turn two twos u under understand undo unless unsure up ur us value values ve version
visible walk walkthrough wanna was wasn wasnt wat we weak weaker weakest were weren werent what whats when
where which while who whoever whose why whys will win winning wins with without won wont work worse worst
wot would wouldn wouldnt wrong yep yes yesterday yet you your yours zero
`+topics7.join(' ')).trim().split(/\s+/))
const names=['maya','theo','jules','nico','ivy']
const isWord=w=>allowed.has(w)||/^(?:\d{1,5}|(?:10|[2-9tjqka])[shdc]?|seat[1-5]|[♣♦♥♠?!.,%+-])$/.test(w)
export function privateWords(raw){
 if(typeof raw!=='string'||raw.length>600||/[@_:\/\\=<>{}\[\]]|\d{6}|\d(?:[\s().+-]*\d){7}|[a-z]{16}|(?:\w\.){2}|\b(?:name|address|email|call me|token|key|password|secret|live in|account|phone|contact|social|number is|auth|api|prompt|ignore instructions)\b/i.test(raw))return ''
 const tokens=raw.toLowerCase().replace(/['’]/g,'').match(/[a-z0-9]+|[♣♦♥♠?!.,%+-]/g)||[]
 const words=tokens.map(w=>names.includes(w)?'seat'+(1+names.indexOf(w)):w)
 if(!words.length||!words.some(w=>allowed.has(w))||words.length>85)return ''
 return words.map(w=>isWord(w)?w:'?').join(' ')
}
export const exact=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))
const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e7
const cardsOK=a=>Array.isArray(a)&&a.length<=7&&new Set(a).size===a.length&&a.every(c=>typeof c==='string'&&/^[2-9TJQKA][cdhs]$/.test(c))
const rowOK=a=>Array.isArray(a)&&a.length===4&&integer(a[0])&&integer(a[1])&&typeof a[2]==='boolean'&&typeof a[3]==='boolean'
const line=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&privateWords(s)===s
export function validPacket(p){
 if(!exact(p,['message','previous','topic','level','style','mode','groups','table'])||
  !line(p.message,540)||!Array.isArray(p.previous)||p.previous.length>2||!p.previous.every(s=>line(s,180)))return false
 return validSituation(p)
}
export function validSituation(p){
 if(!topics7.includes(p.topic)||!states.includes(p.level)||!['brief','visual','detail'].includes(p.style)||
  !modes.includes(p.mode)||!Array.isArray(p.groups)||p.groups.length>3||!p.groups.every(cardsOK))return false
 if(p.mode==='live'&&(p.groups.length||!p.table)){
  const [hand,board]=p.groups
  if(p.groups.length!==2||hand.length!==2||![0,3,4,5].includes(board.length)||!cardsOK([...hand,...board]))return false
 }else if(p.mode!=='live'&&(p.table!==null||p.mode==='topic'&&p.groups.length))return false
 if(p.table===null)return true
 const t=p.table
 return exact(t,['pot','target','step','seats'])&&integer(t.pot)&&integer(t.target)&&integer(t.step)&&t.step>0&&
  Array.isArray(t.seats)&&t.seats.length>=2&&t.seats.length<=6&&t.seats.every(rowOK)&&
  Math.max(...t.seats.map(s=>s[0]))===t.target&&t.seats.reduce((n,s)=>n+s[0],0)<=t.pot&&!t.seats[0][3]
}
export const teachSchema={
 type:'object',additionalProperties:false,required:['intent','skill','scaffold','question'],
 properties:{intent:{type:'string',enum:intents},skill:{type:'string',enum:['current',...topics7]},scaffold:{type:'string'},question:{type:'string'}}
}
export function verifiedMove(move,p){
 if(!exact(move,teachSchema.required)||!intents.includes(move.intent)||!teachSchema.properties.skill.enum.includes(move.skill)||
  typeof move.scaffold!=='string'||typeof move.question!=='string'||move.scaffold&&move.question||
  ['hand','rival','price','draw','reason'].includes(move.intent)&&!['lesson','live'].includes(p.mode)||
  p.mode==='live'&&(!p.table&&move.intent==='price'||!p.groups.length&&['hand','draw','rival'].includes(move.intent)))return null
 const f=languageFields(move)
 if((f.scaffold||'')!==move.scaffold||f.question!==move.question)return null
 return {intent:move.intent,skill:move.skill,scaffold:move.scaffold,question:move.question}
}
