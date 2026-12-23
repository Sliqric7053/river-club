// Compare checked teaching examples in the conversation. These controls can
// only describe a card in the diagram. They have no handle to the live game.
import {cardName,ranks,symbol,suits,shorthand} from './art.js'
import {face} from './deck.js'

export const escapeText=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const string=s=>typeof s==='string'&&s.length<=600
const marked=(a,i)=>a?.includes(i)
const validRow=r=>{
 const cs=r?.cards
 const indices=a=>a==null||Array.isArray(a)&&a.length<=cs.length&&a.every(i=>Number.isInteger(i)&&i>=0&&i<cs.length)
 return string(r?.label)&&Array.isArray(cs)&&cs.length>0&&cs.length<=7&&
  cs.every(c=>typeof c==='string'&&/^[2-9TJQKA][cdhs]$/.test(c))&&new Set(cs).size===cs.length&&
  indices(r.highlight)&&indices(r.dim)
}
function valid(v){
 return string(v?.title)&&(v.note==null||string(v.note))&&Array.isArray(v.rows)&&
  v.rows.length>0&&v.rows.length<=6&&v.rows.every(validRow)
}
const hint='Tap a card for its rank and suit.'
const label=(r,i)=>((marked(r.highlight,i)?'Highlighted · ':marked(r.dim,i)?'Dimmed · ':'')+cardName(r.cards[i]))

export function describeDiagram(v){
 if(!valid(v))return ''
 return [v.title,...v.rows.map(r=>r.label+'. '+r.cards.map((_,i)=>label(r,i)).join(', ')),v.note].filter(Boolean).join('. ')
}

export function diagram(v){
 if(!valid(v))return ''
 const rows=v.rows.map((r,j)=>{
  const hand=r.cards.map((c,i)=>{
   const cls=marked(r.highlight,i)?' lit':marked(r.dim,i)?' dim':''
   return '<button type="button" class="rcInspect'+cls+'" data-do="talk:card'+j+'-'+i+'" data-card="'+c+'" aria-pressed="false" aria-label="'+
    label(r,i)+'" aria-describedby="rcCardInfo"><span aria-hidden="true">'+face(c,'talk'+j+'c'+i)+'</span></button>'
  }).join('')
  return '<div class="rcDiagramRow" role="group" aria-labelledby="rcRow'+j+'"><strong id="rcRow'+j+'">'+escapeText(r.label)+'</strong><div>'+hand+'</div></div>'
 }).join('')
 return '<figure class="rcDiagram"><figcaption>'+escapeText(v.title)+'</figcaption>'+rows+
  (v.note?'<small>'+escapeText(v.note)+'</small>':'')+'<small id="rcCardInfo" role="status">'+hint+'</small></figure>'
}

// A card can ground "this one" only while it is actually selected in the
// current diagram. A rerender, new example or closed sheet clears the pointer.
export function inspectedCard(element,v){
 const selected=element?.querySelector?.('[aria-pressed="true"]')
 const match=/^talk:card([0-5])-([0-6])$/.exec(selected?.dataset?.do)
 if(!match||!valid(v))return
 const row=+match[1],index=+match[2],card=v.rows[row]?.cards[index]
 if(card&&selected.dataset.card===card)return {row,index,card}
}

// Update in place to keep focus on the touched card and preserve the scroll
// position. Read from the same verified example as the renderer.
export function inspectDiagram(element,v,action){
 const match=/^card([0-5])-([0-6])$/.exec(action)
 if(!element||!match||!valid(v))return
 const c=v.rows[+match[1]]?.cards[+match[2]]
 const button=element.querySelector('[data-do="talk:'+action+'"]')
 const text=element.querySelector('#rcCardInfo')
 if(!c||!button||button.dataset.card!==c||!text)return
 const prev=element.querySelector('[aria-pressed="true"]')
 prev?.setAttribute('aria-pressed','false')
 if(prev===button){text.textContent=hint;return}
 const [rank,suit]=c
 button.setAttribute('aria-pressed','true')
 text.textContent=shorthand(c)+' · Rank '+(ranks[rank]||rank)+' · Suit '+symbol[suit]+' '+suits[suit]+' · '+('dh'.includes(suit)?'Red':'Black')
}
