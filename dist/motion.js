import {piles,rackWidth,flyingChips} from './ceramic.js'
import {face} from './deck.js'

// Flights are independent of the stage's lifetime. A redraw during a wager
// can replace the entire SVG without interrupting the chip's path.
const seat=i=>document.querySelector(i?'.seat'+i:'.me')?.getBoundingClientRect?.()
const box=selector=>document.querySelector(selector)?.getBoundingClientRect?.()
const bridge=(a,b,t)=>a+(b-a)*t
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
let serial=0

// Shared by motion and spatial sound. All times are milliseconds from
// dispatch, so an impact timer already includes any launch delay.
export function chipTiming(back=false,fast=false){
 const speed=fast?.34:1
 return {delay:0,impact:speed*(back?365:290),duration:speed*(back?572:460),stagger:34*speed}
}
export function foldTiming(fast=false){
 const speed=fast?.38:1
 return {delay:0,duration:435*speed,impact:348*speed,stagger:58*speed}
}
export function backTiming(index=0,fast=false){
 const speed=fast?.42:1,delay=index*42*speed
 return {delay,duration:360*speed,impact:delay+360*.87*speed}
}

function prop(svg,x,y,w,h){
 const wrap=document.createElement('span')
 wrap.setAttribute('aria-hidden','true')
 wrap.style.cssText='position:fixed;pointer-events:none;user-select:none;z-index:12;display:block;left:'+(x-w/2)+'px;top:'+(y-h/2)+'px;width:'+w+'px;height:'+h+'px'
 wrap.innerHTML=svg
 wrap.firstElementChild.style.cssText='display:block;width:100%;height:100%;overflow:visible'
 document.body.append(wrap)
 return wrap
}
function animate(target,frames,duration,delay=0){
 return target.animate(frames,{duration,delay,fill:'both',easing:'linear'})
}
const transient=new Map(),reveals=new Set()
function release(node,animations){
 if(!animations.length){node.remove();return}
 transient.set(node,animations)
 let outstanding=animations.length
 const done=()=>{
  if(--outstanding===0){
   node.remove()
   transient.delete(node)
  }
 }
 for(const animation of animations)animation.oncancel=animation.onfinish=done
}
export function cancelTransfers(){
 for(const [node,animations] of transient){
  for(const a of animations)a.cancel()
  node.remove()
 }
 transient.clear()
 for(const a of reveals)a.cancel()
 reveals.clear()
}
function supported(){
 return typeof Element!=='undefined'&&typeof Element.prototype.animate==='function'&&document.body?.append
}

function anchor(target){
 if(!target)return
 const rack=target.matches?.('.chipRack')?target:target.querySelector?.('.chipRack')
 const m=rack?.getScreenCTM?.()
 if(m?.a&&m?.d)return {x:m.e,y:m.f,width:rackWidth*Math.hypot(m.a,m.b||0),rack}
 const rect=target.getBoundingClientRect?.()
 if(rect?.width)return {x:rect.left+rect.width/2,y:rect.top+rect.height/2,width:rect.width}
 if(Number.isFinite(target.x)&&Number.isFinite(target.y))return target
}

// The ledger updates at commit. Keep its previous physical chips visible
// until the first impact, even when the new amount requires making change.
function exchange(rack,amount,time){
 if(!rack?.parentNode)return
 const previous=Number(rack.dataset.amount)-amount
 if(!Number.isSafeInteger(previous)||previous<0)return
 const reveal=animate(rack,[{opacity:0},{opacity:1}],time.stagger*2,time.impact)
 reveals.add(reveal)
 reveal.oncancel=()=>reveals.delete(reveal)
 reveal.onfinish=()=>{reveals.delete(reveal);reveal.cancel()}
 if(!previous)return
 const hold=document.createElementNS('http://www.w3.org/2000/svg','g')
 hold.setAttribute('transform',rack.getAttribute('transform'))
 hold.innerHTML=piles(previous,0,0,rackWidth,'change'+(++serial))
 // Keep the permanent rack first for simultaneous unmatched-chip returns.
 rack.parentNode.append(hold)
 release(hold,[animate(hold,[{opacity:1},{opacity:0}],time.stagger*2,time.impact)])
}

// Calculate ballistic height separately from the felt-plane trajectory.
// Sliding friction dissipates forward momentum during the short rebound.
// The top chip can shift relative to its column as the bottom makes contact.
function toss(col,j,from,to,back,size,time){
 const count=Number(col.dataset.count)
 const offset=col.transform.baseVal.getItem(0).matrix
 const dx=to.x-from.x,dy=to.y-from.y
 const length=Math.max(1,Math.hypot(dx,dy)),unit=size/rackWidth
 const side=offset.e?Math.sign(offset.e):Math.sign(dx)||1
 const loft=clamp(length*.115,7,32)*clamp(1.12-.053*count,.56,1.08)
 const cross=side*clamp(length*.05,3,12)
 const contact=time.impact/time.duration,run=clamp(14/length,.043,.15)
 const frames={slide:[],shade:[],glaze:[],cap:[]}
 const point=(at,t,h,lean,slip,hop,alpha)=>{
  const progress=back?t:t-1
  // The hero is nearest the lens. Narrow the spread for the far seats.
  const seatScale=(back?to.y>from.y:from.y>to.y)?.98:.74
  const k=bridge(1,seatScale,Math.abs(progress))
  const x=(dx*progress+cross*h)/unit+offset.e*(k-1)
  const y=dy*progress/unit+offset.f*(k-1)
  const z=loft*h/unit
  const angle=lean*side*(7-.48*count),scale=k+h*.055
  const move=(u,v)=>'translate('+u+'px,'+v+'px) '
  const rotate=a=>'rotate('+a+'deg) '
  frames.slide.push({offset:at,opacity:alpha,transform:move(x,y-z)+rotate(angle)+'scale('+scale+')'})
  frames.shade.push({offset:at,opacity:alpha*(1-h*.64),transform:move(x+z*.28,y+z*.13)+'scale('+(k+h*.24)+')'})
  frames.cap.push({offset:at,transform:move(slip*side,-hop)+rotate(-slip*side*1.35)})
  const shine=clamp(.43+.48*h+.22*lean,.2,.96)
  frames.glaze.push({offset:at,opacity:shine,transform:move(6*h-2*lean,4*h)+rotate(-23+angle*2)})
 }
 for(let step=0;step<=10;step++){
  const t=step/10,h=4*t*(1-t)
  // Arm accelerates from rest, releases at 20% of the stroke.
  const travel=(t<.2?2.5*t*t:t-.1)/.9
  const lean=(1-1.6*t)*h*1.9
  point(contact*t,travel*(1-run),h,lean,-.55*h,h*.64,back?1:Math.min(1,t*5))
 }
 const coast=1-contact
 point(contact+coast*.12,1-run*.55,.076,-.3,1.12,1.26,1)
 point(contact+coast*.24,1-run*.25,.105,.23,1.4,1.06,1)
 point(contact+coast*.43,1-run*.03,0,-.08,.64,0,1)
 point(contact+coast*.56,1,.018,.05,-.28,.25,.97)
 point(contact+coast*.68,1,0,0,0,0,.92)
 point(1,1,0,0,0,0,0)
 return Object.entries(frames).map(([name,track])=>
  animate(col.querySelector('.'+name),track,time.duration,j*time.stagger))
}
function send(amount,from,to,back,fast){
 if(!Number.isSafeInteger(amount)||amount<=0||!from||!to)return
 const bank=back?from:to,time=chipTiming(back,fast)
 const paid=back&&bank.rack?.closest('.collected')
 const split=paid&&Number(bank.rack.dataset.amount)>amount
 // Let the individual shares fan out towards their respective recipients.
 const full=clamp(bank.width||78,38,160)
 const size=split?full*.71:full
 if(split){
  const d=Math.hypot(to.x-from.x,to.y-from.y)||1
  bank.x+=(to.x-from.x)/d*full*.14
  bank.y+=(to.y-from.y)/d*full*.09
 }
 const root=prop(flyingChips(amount),bank.x,bank.y,size,size)
 const tracks=[]
 try{
  root.querySelectorAll('.column').forEach((col,j)=>tracks.push(...toss(col,j,from,to,back,size,time)))
  if(!back)exchange(bank.rack,amount,time)
  else if(paid)bank.rack.style.visibility='hidden'
 }finally{release(root,tracks)}
}

// Preview endpoints are screen-space {x,y,width} anchors or elements.
// A destination containing piles() automatically exchanges the prior rack.
export function previewTransfer(amount,from,to,fast=false){
 if(supported())send(amount,anchor(from),anchor(to),false,fast)
}
export function transfer(i,amount,back=false,fast=false){
 if(!supported())return
 const owner=seat(i)
 if(!owner?.width)return
 const hand={x:owner.left+owner.width*.5,y:owner.top+owner.height*(i?.7:.91)}
 let bank=anchor(document.querySelector('.stage .bank'))
 if(!bank){
  const button=box('.pot')
  if(!button?.width)return
  bank={x:button.left+button.width*.22,y:button.top+button.height*.62,width:button.width*.45}
 }
 send(amount,back?bank:hand,back?hand:bank,back,fast)
}

// Face-down cards are always re-created from the generic back, never from
// private holdings. Motion direction depends only on the departing seat.
export function muck(i,fast=false){
 if(!supported())return
 const owner=seat(i),table=box('.stage')
 if(!owner?.width||!table?.width)return
 const w=i?clamp(owner.width*.36,22,44):clamp(owner.width*.49,46,128)
 const x=owner.left+owner.width*.5,y=owner.top+owner.height*(i?.27:.4)
 const endX=table.left+table.width*.5,endY=table.top+table.height*.43
 const sign=x>endX?-1:1,time=foldTiming(fast)
 for(const side of [-1,1]){
  const cx=x+w*(i?sign*.65+side*.13:side*.435)
  const card=prop(face(null,'muck'+(++serial)),cx,y,w,w*1.44)
  card.style.filter='drop-shadow(0 3px 3px #000b)'
  const frame=(offset,t,lift,spin,opacity,easing)=>{
   const dx=bridge(cx,endX+side*w*.11,t)-cx,dy=(endY-y)*t-lift
   const k=bridge(1,i?1.12:.45,t)
   return {offset,opacity,easing,transform:'translate3d('+dx+'px,'+dy+'px,0) rotate('+(spin*sign+side*9)+'deg) scale('+k+')'}
  }
  release(card,[animate(card,[
   frame(0,0,0,0,.4,'ease-out'),frame(.12,.05,4,6,1,'ease-in-out'),
   frame(time.impact/time.duration,.96,0,33,1,'ease-out'),frame(1,1,0,36,0,'linear')
  ],time.duration,side===1?time.stagger:0)])
 }
}

export function dealBacks(node,dealer,fast=false){
 if(!supported()||!dealer||!node?.querySelectorAll)return
 const bounds=node.getBoundingClientRect()
 const cards=Array.from(node.querySelectorAll('.dealtBack'),card=>({card,m:card.getScreenCTM()}))
 for(const {card,m} of cards){
  if(!m?.a||!m?.d)continue
  const dx=(bounds.left+dealer.x-m.e)/m.a,dy=(bounds.top+dealer.y-m.f)/m.d
  const direction=dx<0?-1:1,time=backTiming(Number(card.dataset.order||0),fast)
  const frame=(offset,t,lift,spin,k,opacity,easing)=>({
   offset,opacity,easing,transform:'translate('+dx*(1-t)+'px,'+(dy*(1-t)-lift)+'px) rotate('+direction*spin+'deg) scale('+k+')'
  })
  const anim=animate(card,[
   frame(0,0,0,27,.71,0,'ease-in'),frame(.13,.09,7,23,.81,1,'ease-in-out'),
   frame(.73,.96,7,-4,1.04,1,'ease-out'),frame((time.impact-time.delay)/time.duration,1,0,1,.985,1,'ease-out'),
   frame(1,1,0,0,1,1,'linear')
  ],time.duration,time.delay)
  anim.onfinish=()=>anim.cancel()
 }
}
