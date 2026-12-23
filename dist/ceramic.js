// Orthographic lathe. The front meridian is angle zero, positive Z points
// off the felt. A coloured insert on the face continues down the same two
// meridians. Hidden faces cost nothing, only the upper disc has a crown.
const radius=20, tilt=31*Math.PI/180, depth=Math.sin(tilt), pitch=4.62*Math.cos(tilt)
export const rackWidth=94
const coinage=[
 // denomination, glaze, body, shadow, number of inserts, insert / slot arcs
 [25000,'#fff7dd','#bc915c','#302124',5,33,6],
 [5000,'#ffb2da','#c52270','#57072d',6,32,8],
 [1000,'#e6f4fc','#59738b','#101325',8,20,6],
 [500,'#e6aeff','#832fca','#2b0d53',6,25,5],
 [100,'#9bffbe','#009350','#04331d',8,16,0],
 [25,'#ffef87','#e68d08','#613307',5,33,6],
 [10,'#8edfff','#047ec9','#002457',6,24,0],
 [5,'#ff9480','#e21c29','#5e0613',5,29,0],
 [1,'#a8fff3','#00a599','#064246',6,30,6]
]
// Practice can refill empty seats indefinitely. Use high-value plaques
// well beyond a normal hand without allocating an array per unit wager.
const plaques=coinage.slice(0,2)
for(let base=1e5;base<=1e15;base*=10)
 for(const [i,mul] of [1,5].entries())coinage.unshift([base*mul,...plaques[i].slice(1)])
const byValue=new Map(coinage.map(row=>[row[0],row]))
const values=[25000,5000,1000,500,100,25,10,5,1]

// Prefer three short, independently countable stacks. Never round a wager
// to the nearest denomination. Odd chips in a split pot matter.
export function denominations(amount){
 if(!Number.isSafeInteger(amount)||amount<1)return []
 let best,score=Infinity
 if(amount>=15&&amount<=36000){
  for(let i=0;i<values.length-2;i++){
   const d=values[i]
   if(d>=amount)continue
   for(let j=i+1;j<values.length-1;j++){
    const e=values[j]
    if(d+e>=amount)continue
    for(let k=j+1;k<values.length;k++){
     const f=values[k]
     if(d+e+f>amount||7*(d+e+f)<amount)continue
     for(let a=1;a<=7&&a*d<amount;a++)for(let b=1;b<=7;b++){
      const c=(amount-a*d-b*e)/f
      if(!Number.isInteger(c)||c<1||c>7)continue
      const cost=(a-5)**2+(b-6)**2+(c-7)**2+(f===1?24:0)
      if(cost<score){score=cost;best=[[d,a],[e,b],[f,c]]}
     }
    }
   }
  }
  if(best)return best
  if(amount===15)return [[5,2],[1,5]]
 }
 const groups=[]
 for(const [d] of coinage){
  const n=Math.floor(amount/d)
  if(n)groups.push([d,n])
  amount%=d
  if(!amount)break
 }
 return groups
}

// Sort and pack only when exact change requires more than three colours.
// Keep denomination boundaries wherever possible, then mix at the bottom.
function towers(amount,sample){
 const groups=sample?[...denominations(sample).map(([v,n])=>[v,n,true]),...denominations(amount-sample)]:denominations(amount)
 groups.sort((a,b)=>b[1]-a[1])
 const count=groups.reduce((sum,g)=>sum+g[1],0)
 const limit=Math.max(8,Math.ceil(count/3))
 const cols=Array.from({length:Math.min(3,Math.max(groups.length,Math.ceil(count/limit)))},()=>[])
 for(const [v,n,lit] of groups){
  let col=cols.reduce((a,b)=>a.length<=b.length?a:b)
  for(let j=0;j<n;j++){
   if(col.length>=limit)col=cols.reduce((a,b)=>a.length<=b.length?a:b)
   col.push({v,lit})
  }
 }
 // Leave the largest denomination visible when a column mixes colours.
 for(const col of cols)col.sort((a,b)=>a.v-b.v)
 return cols.sort((a,b)=>b.length-a.length)
}
export function stackHeights(amount){
 return towers(amount).map(col=>col.length)
}
const num=n=>Math.round(n*100)/100
const rad=a=>a*Math.PI/180
function point(angle,z=0,r=radius,s=depth){
 return num(r*Math.sin(rad(angle)))+' '+num(r*s*Math.cos(rad(angle))-z)
}
const arc=(r,s,reverse)=>'A'+r+' '+num(r*s)+' 0 0 '+reverse+' '
function wall(a,b,z=pitch,h=pitch){
 return 'M'+point(a,z)+arc(radius,depth,0)+point(b,z)+'L'+point(b,z-h)+arc(radius,depth,1)+point(a,z-h)+'Z'
}
function sector(a,b){
 return 'M'+point(a,0,20,1)+arc(20,1,0)+point(b,0,20,1)+'L'+point(b,0,15,1)+arc(15,1,1)+point(a,0,15,1)+'Z'
}
function inserts(v,phase,face){
 const [,,,,spots,size,gap]=byValue.get(v)
 const spacing=360/spots
 let top='',side=''
 function inlay(a,b){
  if(face&&a>=-180&&a<180)top+=sector(a,b)
  if(a<90&&b> -90)side+=wall(Math.max(-90,a),Math.min(90,b))
 }
 for(let i=-spots;i<=spots;i++){
  const center=phase+i*spacing
  if(gap){
   inlay(center-size/2,center-gap/2)
   inlay(center+gap/2,center+size/2)
  }else inlay(center-size/2,center+size/2)
 }
 return {top,side}
}

// Half-vector highlights of the warm key and the cool rail, sampled along
// the projected cylinder. The same glaze shades both paint and inset clay.
function reflection(){
 let stops=''
 for(let a=-90;a<=90;a+=6){
  const x=Math.sin(rad(a)),y=Math.cos(rad(a))
  const key=Math.max(0,-.52*x+.854*y)**42
  const rim=Math.max(0,.84*x+.543*y)**64
  const occlusion=.15+.57*(1-y)+x*.19
  const light=key*.76+rim*.88
  const opacity=light+(1-light)*occlusion,f=light/opacity
  const color=[rim>key?140:255,rim>key?233:238,rim>key?255:177].map((c,i)=>Math.round(c*f+[6,2,17][i]*(1-f)))
  stops+='<stop offset="'+num((x+1)*.5)+'" stop-color="rgb('+color+')" stop-opacity="'+num(opacity)+'"/>'
 }
 return stops
}
const reflected=reflection()
const paint=(id,key)=>'url(#'+id+key+')'
function stock(id,types){
 let defs=`<linearGradient id="${id}light">${reflected}</linearGradient>
 <radialGradient id="${id}contact"><stop stop-color="#000007" stop-opacity=".95"/><stop offset=".7" stop-color="#000007" stop-opacity=".7"/><stop offset="1" stop-color="#000007" stop-opacity="0"/></radialGradient>
 <linearGradient id="${id}rim" x2=".28" y2="1"><stop stop-color="#fffdd5"/><stop offset=".38" stop-color="#fff2a1"/><stop offset=".6" stop-color="#784933"/><stop offset=".87" stop-color="#edbf7e"/><stop offset="1" stop-color="#fff7d8"/></linearGradient>
 <radialGradient id="${id}glint"><stop stop-color="#fffbea"/><stop offset="1" stop-color="#ffebbc" stop-opacity="0"/></radialGradient>
 <g id="${id}seam">
  <path d="${wall(-90,90)}" fill="${paint(id,'light')}"/>
  <path d="${wall(-90,90,.63,.63)}" fill="#060418" opacity=".8"/>
  <path d="${wall(-90,90,pitch,.48)}" fill="#ffffec" opacity=".74"/>
 </g>`
 for(const v of types){
  const [,bright,body,dark]=byValue.get(v)
  defs+=`<radialGradient id="${id}ink${v}" cx=".34" cy=".21" r=".74">
    <stop stop-color="${bright}"/><stop offset=".5" stop-color="${body}"/><stop offset="1" stop-color="${dark}"/>
   </radialGradient>`
 }
 return '<defs>'+defs+'</defs>'
}
function crown(v,top,id){
 const [,bright,body,dark]=byValue.get(v)
 const suffix=Math.floor(Math.log10(v)/3)
 const label=v/1000**suffix+['','K','M','B','T','Q'][suffix]
 const fs=Math.min(19,40/label.length)
 const numStyle=`text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="${fs}" letter-spacing="-.5"`
 return `<g transform="translate(0 ${-num(pitch)}) scale(1 ${depth})">
 <circle r="20" fill="${paint(id,'ink'+v)}"/>
 <path d="${top}" fill="#fffae9"/>
 <circle r="19.65" fill="none" stroke="#fff9d8" stroke-opacity=".86" stroke-width=".66"/>
 <circle r="14.75" cy=".62" fill="${dark}"/>
 <circle r="14.25" fill="${paint(id,'rim')}"/>
 <circle r="13.36" fill="${dark}"/>
 <circle r="12.35" cy=".74" fill="${body}" stroke="${bright}" stroke-width=".46"/>
 <path d="M-10 -6Q0 -17 10 -6Q0 -9 -10 -6" fill="${bright}" opacity=".57"/>
 <path d="M-8 9Q0 14 8 9Q0 12 -8 9" fill="#fff5c3"/>
 <text y="${num(fs*.35+1.15)}" ${numStyle} stroke="${dark}" stroke-width="1.25" fill="${dark}">${label}</text>
 <text y="${num(fs*.35)}" ${numStyle} fill="#fffceb">${label}</text>
 <ellipse class="glaze" cx="-5.5" cy="-10" rx="11" ry="5.6" transform="rotate(-23)" fill="${paint(id,'glint')}" opacity=".47"/>
 </g>`
}

const positions=[[],[[0,0]],[[-20.5,0],[20.5,0]],[[-27,-7],[27,-7],[0,9]]]
export function piles(amount,x,y,width,id='pot',highlight=0){
 if(!Number.isSafeInteger(amount)||amount<=0)return ''
 const sample=Number.isSafeInteger(highlight)&&highlight>0&&highlight<=amount?highlight:0
 const cols=towers(amount,sample),types=new Set(cols.map(col=>col.at(-1).v))
 // Bound unusual bank totals and highlighted previews to the same footprint.
 const scale=width/rackWidth,dy=cols[0].length>8?8/cols[0].length:1
 let svg=`<g class="chipRack" data-amount="${amount}" transform="translate(${x} ${y}) scale(${scale})">${stock(id,types)}`
 cols.forEach((col,k)=>{
  const [left,cy]=positions[cols.length][k]
  const value=col.reduce((a,c)=>a+c.v,0)
  svg+=`<g class="column" data-value="${value}" data-count="${col.length}" transform="translate(${left} ${cy})">
   <g class="shade"><ellipse cx="2" cy="3" rx="27" ry="15" fill="${paint(id,'contact')}"/><ellipse cy="1" rx="22.5" ry="12.3" fill="${paint(id,'contact')}"/></g>
   <g class="slide"><g transform="scale(1 ${dy})">`
  col.forEach(({v,lit},j)=>{
   const cap=j===col.length-1
   const {side,top}=inserts(v,((j*17+k*11+v)%13)-4,cap)
   const [, ,body]=byValue.get(v)
   const shift=num(Math.sin(j*2.7+k)*.39)
   svg+=`<g class="disc${lit?' sample':''}" data-face="${v}" transform="translate(${shift} ${-num(j*pitch)})">`
   if(cap)svg+='<g class="cap">'
   svg+=`<path d="${wall(-90,90)}" fill="${body}"/><path d="${side}" fill="#fffbea"/><use href="#${id}seam"/>`
   if(cap)svg+=crown(v,top,id)+'</g>'
   svg+='</g>'
  })
  svg+='</g></g></g>'
 })
 return svg+'</g>'
}
let serial=0
export function flyingChips(value){
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-47 -47 94 94" width="94" height="94" overflow="visible">${piles(value,0,0,rackWidth,'f'+(++serial))}</svg>`
}
