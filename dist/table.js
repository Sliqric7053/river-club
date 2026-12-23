// A single projection describes the visible meshes, the SVG fallback and
// the accessible touch targets. Only exposed cards ever enter the scene.
import {projection,pricing} from './study.js'
import {shorthand} from './art.js'
import {portrait} from './portraits.js'
import {cardName,chip} from './art.js'
import {face} from './deck.js'
import {piles} from './ceramic.js'
import {rail} from './rail.js'
import {icon} from './icons.js'
import {names,streets,handInfo} from './session.js'

const fmt=n=>n.toLocaleString('en-US')
const clip=(n,l,h)=>Math.max(l,Math.min(n,h))
const white='#fff9ec',gold='#ffd483'
const group=(x,y,content,opt='')=>`<g transform="translate(${x} ${y})" ${opt}>${content}</g>`
const rect=(x,y,w,h,r,fill,line='none',sw=1,attr='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${line}" stroke-width="${sw}" ${attr}/>`
const round=(x,y,r,fill,line='none',sw=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${line}" stroke-width="${sw}"/>`
const text=(x,y,s,size=14,fill=white,weight=500,attr='')=>`<text x="${x}" y="${y+size*.335}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${attr}>${s}</text>`
const inner=s=>s.slice(s.indexOf('>',s.indexOf('<svg'))+1,s.lastIndexOf('</svg>'))
const draw=(s,x,y,w,unit=100,color=gold)=>`<g transform="translate(${x} ${y}) scale(${w/unit})">${inner(s).replaceAll('currentColor',color)}</g>`
const glyph=(i,x,y,w,color)=>`<g fill="none" stroke="${color}" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${draw(icon(i),x-w/2,y-w/2,w,24,color)}</g>`
const coin=(x,y,r)=>draw(chip('#cc8b33'),x-r,y-r,r*2,32)
const shade=(id,x,y,...colors)=>`<linearGradient id="${id}" x2="${x}" y2="${y}">${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`
const defs=`<defs>
 ${shade('goldRim',.78,.52,'#79441d','#ffbf5b','#fff7cb','#a35615','#df8930','#fff4ba','#6e3617','#fab857','#fff4b1','#8b451b')}
 ${shade('seatGlass',.15,1,'#433939','#1c2528','#0c1519','#0d0d10','#281e1b')}
 ${shade('edge',1,.03,'#753710','#ffc379','#fff5dc','#c28136','#824010','#ffaf3e','#fbde9c','#713210')}
 ${shade('sun',.1,1,'#fffceb','#ffe5ab','#dd9136')}
 ${shade('well',.08,1,'#00121a','#001f2b','#032834')}
 <radialGradient id="glow"><stop stop-color="#35e4ff" stop-opacity=".85"/><stop offset="1" stop-color="#01d9ff" stop-opacity="0"/></radialGradient>
 <radialGradient id="shade"><stop stop-color="#000007" stop-opacity=".96"/><stop offset=".62" stop-color="#000009" stop-opacity=".72"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
 <clipPath id="crop"><circle cx="50" cy="50" r="50"/></clipPath>
 </defs>`
function plaque(x,y,w,h,body,hot=false,r=h*.28) {
 return group(x,y,`<ellipse cy="${h*.34}" rx="${w*.69}" ry="${h*.86}" fill="url(#shade)"/>`+
  rect(-w/2,-h/2+2,w,h,r,'#120b09','#2a1c12')+
  rect(-w/2,-h/2,w,h,r,'url(#seatGlass)',hot?'url(#goldRim)':'#b8a386',hot?2.3:1.2)+
  rect(2-w/2,2-h/2,w-4,h-4,r-1,'none','#ffffff',.65,'stroke-opacity=".28"')+body)
}
function buttonD(x,y){
 return group(x,y,round(0,2,12,'#150d0b')+round(0,0,12,'url(#sun)','url(#goldRim)',2)+round(0,0,10,'#fff6df','#70431a',.9)+text(0,0,'D',15,'#201915',800))
}
const cache=new Map()
function art(c){
 if(!cache.has(c))cache.set(c,inner(face(c)))
 return cache.get(c)
}
function paper(c,x,y,width,angle,lit,dim,delay,kind){
 const h=width*1.44,x0=-width/2,y0=-h/2,r=width*.082
 const shadow=rect(x0-1,y0+5,width+2,h,r,'#000816','none',1,'opacity=".56"')+
  rect(x0-3,y0+8,width+6,h,r+2,'#000','none',1,'opacity=".20"')
 const rim=rect(x0,y0+3,width,h,r,'url(#edge)','#603314',.8)
 const front=`<g transform="translate(${x0} ${y0}) scale(${width/100})">${art(c)}</g>`
 const card=`<g data-card="${c}" class="card ${lit?'lit':dim?'dim':''}"><g class="${kind==='seat'||kind==='case'?'exposed':'surfaceCard'}"><g ${delay<0?'':`class="land" style="animation-delay:${delay}s"`}>${shadow}${lit?rect(x0-1.6,y0-1.6,width+3.2,h+4,r+2,'none','#ffda7c',2.4):''}${rim+front}</g></g></g>`
 return group(x,y,`<g transform="rotate(${angle})" opacity="${dim?.44:1}" class="${kind}Paper${lit?' illuminated':''}">${card}</g>`)
}
function seatSpec(n,i){
 const row=n===2?[[.5,.1]]:n===3?[[.235,.17],[.765,.17]]:
 n===4?[[.17,.21],[.5,.1],[.83,.21]]:
 n===5?[[.137,.21],[.378,.1],[.622,.1],[.863,.21]]:
 [[.131,.69],[.16,.21],[.5,.1],[.84,.21],[.869,.69]]
 return row[i-1]
}

const cyan='#8cffff'
function caption(X,y,title,scale,fill=cyan){
 const width=(title.length*9.3+22)*scale
 return rect(X-width/2,y-11*scale,width,22*scale,11*scale,'#041722','#99784b',1)+text(X,y,title,12.5*scale,fill,680,'letter-spacing="1.02"')
}
export function forecast(price,W,H,sample=false){
 const X=W/2,unit=Math.min(W*.306,H*.254,170),z=clip(unit/116,.81,1.36)
 const {pot,call,after,extra,cost,left,total}=price
 let img=caption(X,H*.091,sample?'EXAMPLE   ·   MAYA BET 88':'PREVIEW   ·   NO CHIPS BET',z)
 const list=[['Pot now',pot,0]]
 if(call||!extra)list.push([price.capped?'Eligible':call?'Call +'+call:'Check',after,call])
 if(extra)list.push([(price.to>extra?'Raise +':'Bet +')+extra,total,extra])
 list.forEach(([label,value,increase],k)=>{
  const x=X+unit*(k-(list.length-1)/2)
  const w=Math.min(unit*.72,H*.152)
  const end=k===list.length-1
  img+=group(x,0,text(0,.15*H,label,14*z,white,560)+
   piles(value,0,H*.247,w,'step'+k,increase)+
   plaque(0,.311*H,unit*.82,z*27,text(0,0,fmt(value),17*z,end?cyan:gold,680),end,12*z),
   `class="ledgerStep ${end?'resultStack':''}"`)
  if(k)img+=text(x-unit/2,H*.214,'›',28*z,gold,500)
 })
 return img+text(X,H*.384,'You put in '+fmt(cost)+'   ·   '+fmt(left)+' left',15*z,white,650)
}
function connect(cards,links,H){
 // Curve the links on the felt, leaving faces and rank indices unobstructed.
 const find=c=>cards.find(a=>a.c===c)
 let lines=''
 for(const [a,b] of links){
  const u=find(a),v=find(b)
  if(!u||!v)continue
  const side=Math.abs(u.y-v.y)<2
  const dy=side?(u.hero?-1:1):Math.sign(v.y-u.y)
  const y=u.y+u.w*(u.hero?.785:.69)*dy,bottom=v.y+v.w*(v.hero?.785:.69)*(side?dy:-dy)
  const y2=side?y+dy*H*.036:(y+bottom)/2
  const path=`M${u.x} ${y} C${u.x} ${y2} ${v.x} ${y2} ${v.x} ${bottom}`
  const color=u.hero&&v.hero?gold:cyan
  lines+=`<path d="${path}" stroke="#011821" stroke-width="5" fill="none"/><path class="thread" d="${path}" pathLength="1" stroke="${color}" stroke-width="2.3" stroke-linecap="round" fill="none"/>`
 }
 return lines
}
export function table(s,ui,width,height){
 const W=Math.round(width),H=Math.round(height),X=W/2
 const g=s.g,n=g.players.length,r=g.result,night=s.mode==='night',p=g.players[0]
 const buttons=[],bounds=[],cards=[],wide=W>610,scale=clip(Math.min(W/390,H/580),.81,1.3)
 const area=(key,title,cx,cy,bw,bh,cls='')=>{
  const x=cx-bw/2,y=cy-bh/2
  buttons.push(`<button type="button" class="hit ${cls}" data-do="${key}" aria-label="${title}" style="left:${x}px;top:${y}px;width:${bw}px;height:${bh}px"></button>`)
  bounds.push({key,cls,x,y,w:bw,h:bh})
 }
 const demo=ui.teaching,guide=ui.peek&&!night
 const plan=projection(ui),{h,guess,next,topic}=plan
 const price=plan.price||(!night&&ui.draft?.type==='raise'?pricing(g,ui.draft.to):null)
 const lab=h||next||price
 const selected=demo?plan.selected:guide?handInfo(g).best:r?.showdown?r.evaluations[r.pots[0].winners[0]].best:null
 const heroW=Math.min(W*(n===6?.19:.25),H*.164,162)
 const heroY=H*.738,tagY=H*.882
 const cw=Math.min(W*.152,H*.099,106),gap=cw*.092
 const mid=H*.49,street=H*.591
 const potY=H*.357,potWidth=Math.min(W*.49,240*scale),center=X+W*.02
 const offset=Math.min(.135*W,95)
 let img=defs+rail(W,H,g.actor===0&&!demo)
 const barY=clip(H*.035,16,24),sz=wide?16:14
 img+=glyph('History',offset-29,barY,sz+1,white)+text(offset+9,barY,'Hand '+s.num,sz,white,560)+text(W-offset-3,barY,'Blinds '+g.sb+' / '+g.bb,sz,white,550)
 area('history','Hand '+s.num,offset,barY,Math.min(W*.25,102),barY*2)
 area('blinds','Blinds '+g.sb+' / '+g.bb,W-offset,barY,Math.min(W*.25,104),barY*2)
 let examples=[]
 if(h){
  const w=Math.min(W*.178,H*.132,110)
  img+=caption(X,H*.084,'HYPOTHETICAL   ·   '+(demo.index+1)+' / '+demo.hands.length,scale)
  img+=text(X,H*.132,h.label,18*scale,white,650)
  for(const [i,c] of h.cards.entries()){
   const x=X+(i-.5)*w*1.14,y=H*.26,lit=!guess&&h.other.includes(c)
   examples.push({c,x,y,w})
   img+=paper(c,x,y,w,i?3:-3,lit,!guess&&!lit,delayFor(ui,i),'case')
  }
  for(const sign of [-1,1]){
   const x=X+sign*Math.min(W*.33,w*1.76),y=H*.248
   img+=plaque(x,y,40*scale,40*scale,text(0,-2*scale,sign>0?'›':'‹',33*scale,gold,480),true,20*scale)
   area('cycle:'+sign,(sign>0?'Next':'Previous')+' hypothetical hand',x,y,Math.max(46,45*scale),Math.max(46,45*scale))
  }
 }else if(price){
  img+='<g class="forecast">'+forecast(price,W,H,demo?.sample)+'</g>'
 }else if(next){
  const {draw}=demo,w=Math.min(W*.19,H*.137),x=X-Math.min(W*.245,H*.155),y=H*.245
  img+=caption(X,H*.09,'POSSIBLE NEXT CARD',scale)
  img+=paper(next,x,y,w,-3,true,false,delayFor(ui,0),'case')
  const ox=X+Math.min(W*.122,90),step=Math.min(15*scale,H*.0305,W*.039)
  img+=text(ox,H*.166,draw.outs.length+' improve your hand',13*scale,white,630)
  for(let i=0;i<draw.all.length;i++){
   img+=round(ox+(i%10-4.5)*step,H*.207+Math.floor(i/10)*step,step*.318,i<draw.outs.length?cyan:'#0a2632',i<draw.outs.length?white:'#638c94',.7)
  }
  img+=text(X,H*.383,'By the river   ·   '+(100*draw.byRiver).toFixed(1)+'%',14*scale,gold,640)
 }else{
 const potText='Pot '+fmt(g.pot),pw=potWidth*.54,ph=34*scale
 const digits=fmt(g.pot).length
 const amountSize=Math.min(24*scale,(pw*.54)/(digits*.59))
 img+=`<g class="bank${r?' collected':''}"><ellipse cx="${center-potWidth*.28}" cy="${potY+9}" rx="${potWidth*.28}" ry="${ph*.53}" fill="url(#shade)"/>`+
 piles(g.pot,center-potWidth*.28,potY+H*.009,Math.min(H*.149,potWidth*.45))+'</g>'+
 plaque(center+potWidth*.23,potY,pw,ph,text(-pw*.29,0,r?'Paid':'Pot',Math.min(pw*.16,16*scale),white,620)+text(pw*.158,-.4,fmt(g.pot),amountSize,'#fff5cd',700,'class="displayNumber"'),true,ph*.4)
 area('pot',potText,X,potY,Math.min(W*.43,potWidth),Math.min(46,H*.085),'pot')
 }
 function delayFor(ui,i){return ui.reveal===false?-1:i*.083}
 function dealCard(c,x,y,w,angle,hero,index){
  const lit=!!selected?.includes(c),dim=!!(selected&&!lit||hero&&(ui.draft?.type==='fold'||p.folded&&!guide))
  cards.push({c,x,y,w,angle,hero,lit,dim})
  return paper(c,x,y,w,angle,lit,dim,hero?ui.start?.15+index*.1:-1:ui.dealt&&index>=ui.from?.1*(index-ui.from):-1,hero?'hero':'board')
 }
 for(let j=0;j<5;j++){
  const c=g.board[j],x=X+(j-2)*(cw+gap)
  img+=rect(x-cw/2-1,mid-cw*.72+1,cw+2,cw*1.44+2,5,'url(#well)','#168496',1,'opacity=".72"')+
    rect(x-cw/2,mid-cw*.72+3,cw,cw*1.44-1,5,'none','#000e18',1.2,'opacity=".8"')
  if(c)img+=dealCard(c,x,mid,cw,0,false,j)
 }
 if(h&&!guess)img+=connect([...examples,...cards,{c:p.cards[0],x:X-heroW*.435,y:heroY,w:heroW,hero:true},{c:p.cards[1],x:X+heroW*.435,y:heroY,w:heroW,hero:true}],plan.links,H)
 area(night?'history':'peek','Shared cards '+(g.board.map(cardName).join(', ')||'not yet dealt'),X,mid,5*cw+4*gap,cw*1.44,'board')
 const st=r&&!r.showdown?'Hand over':streets[g.street],line=Math.max(50,st.length*6+14)*scale
 if(!h||guess)img+='<g class="streetText">'+text(X,street,st.toUpperCase(),14*scale,'url(#sun)',650,'letter-spacing="3.2"')+
  rect(X-line-50*scale,street,50*scale,1.2,.6,'url(#goldRim)')+rect(X+line,street,50*scale,1.2,.6,'url(#goldRim)')+'</g>'
 area('street',st,X,street,Math.min(145,W*.42),Math.min(32,H*.049))
 img+=dealCard(p.cards[0],X-heroW*.435,heroY,heroW,-8,true,0)+dealCard(p.cards[1],X+heroW*.435,heroY,heroW,8,true,1)
 const myWidth=Math.max(126,135*scale),th=Math.min(34*scale,H*.055)
 img+='<g class="playerPlate">'+plaque(X,tagY,myWidth,th,text(-myWidth*.254,0,'You',16*scale,white,650)+coin(-myWidth*.01,0,7.6*scale)+text(myWidth*.22,0,fmt(p.stack),16*scale,gold,670),true,th*.48)
 if(!g.dealer)img+=buttonD(X-myWidth/2-14,tagY)
 img+='</g>'
 const myTop=heroY-heroW*.73,myBottom=tagY+th/2
 area(night?'history':'peek','Your cards '+p.cards.map(cardName).join(', ')+'. '+fmt(p.stack)+' chips',X,(myTop+myBottom)/2,Math.max(heroW*2,myWidth),myBottom-myTop,'me')
 const infoY=n===6?H*.872:heroY
 const label=ui.draft?'Preview':lab?'Paused':r?r.payouts[0]?'Won '+r.payouts[0]:p.folded?'Folded':'Hand over':p.folded?'Folded':g.actor===0?'Your turn':p.last
 const iw=Math.min(92*scale,W*.222),ix=Math.min(W*.134,Math.max(W*.115,X-heroW-50*scale))
 if(label){
  if(n===6&&label==='Your turn')img+=rect(ix-iw/2,infoY-14*scale,iw,28*scale,14*scale,'#071219')
  img+=text(ix+2,infoY,label,Math.min(14*scale,(iw-4)/(label.length*.51)),white,600,'font-style="italic"')
  if(g.actor===0&&!ui.draft&&!demo)img+=round(ix-iw*.415,infoY,10,'url(#glow)')+round(ix-iw*.415,infoY,3.3,'#25fcff')
  area('history',label,ix,infoY,iw,Math.min(42,H*.068))
 }
 if(!night&&!demo){
  const px=W-ix,bw=iw*.91
  img+=plaque(px,infoY,bw,28*scale,glyph(ui.peek?'EyeOff':'Eye',-bw*.315,0,16*scale,gold)+text(bw*.112,0,ui.peek?'Hide':'My hand',Math.min(13*scale,bw*.16),white,540),true,14*scale)
  area('peek',ui.peek?'Hide hand':'My hand',px,infoY,iw,Math.min(42,H*.068))
 }
 if(!night&&demo){
  const x=W-ix
  img+=plaque(x,infoY,iw*.94,29*scale,text(0,0,'Inspect',13*scale,white,620),true,14*scale)
  area('look','Inspect and tilt your cards',x,infoY,iw,Math.min(42,H*.068))
 }
 let dealer={x:X,y:tagY}
 for(let i=1;!lab&&i<n;i++){
  const pl=g.players[i],open=r?.showdown&&!pl.folded,paid=r?.payouts[i],thinking=g.actor===i
  const last=paid?'+'+paid:pl.folded?'Fold':r?'':thinking?'Thinking…':pl.last
  const [u,v]=seatSpec(n,i),side=v>.5,upper=v<.15
  const unit=Math.min(W*(upper?.12:.144),H*(side?.079:upper?.087:.098),78)
  const tw=Math.min(W*(n===5?.209:.206),100*scale),height=Math.min(H*.065,39*scale)
  const x=W*u,fy=H*(v===.21?.193:v),ty=fy+unit*.41+height/2
  if(i===g.dealer)dealer={x,y:fy}
  const dir=u>.6?-1:1,fx=x-dir*(pl.folded?0:unit*.07)
  let body=''
  if(open){
   const w=Math.min(tw*.38,unit*.56)
   const by=fy+unit*.07
   const fx2=x-dir*unit*.56,bx=x+dir*unit*.24
   body=round(fx2,fy,unit*.365,'#111320',paid?cyan:'url(#goldRim)',2)+
    `<g transform="translate(${fx2-unit*.35} ${fy-unit*.35}) scale(${unit*.007})" clip-path="url(#crop)">${inner(portrait(i))}</g>`
   body+=paper(pl.cards[0],bx-w*.52,by,w,-3,!!paid&&selected?.includes(pl.cards[0]),false,ui.showdown?.045*i:-1,'seat')+
    paper(pl.cards[1],bx+w*.52,by,w,3,!!paid&&selected?.includes(pl.cards[1]),false,ui.showdown?.045*i+.085:-1,'seat')
  }else{
   if(!pl.folded){
    for(let k=0;k<2;k++){
     const w=unit*.53,m=x+dir*unit*(.43+.16*k)
     const back=`<g transform="rotate(${dir*(7+k*11)})">${draw(face(null,'s'+i+'k'+k),-w/2,-w*.72,w)}</g>`
     body+=group(m,fy+2,`<g class="dealtBack" data-order="${k*n+(i-g.dealer+n-1)%n}">${back}</g>`)
    }
   }
   body+=round(fx,fy+2,unit/2+2,'#070816')+
    round(fx,fy,unit/2+1,'#21161d',thinking?'#5cfcff':'url(#goldRim)',thinking?3:2.3)+
    `<g transform="translate(${fx-unit/2} ${fy-unit/2}) scale(${unit/100})" clip-path="url(#crop)">${inner(portrait(i))}</g>`
  }
  const point=Math.min(height*.405,15*scale)
  body+=plaque(x,ty,tw,height,text(0,-height*.202,names[i],point,white,630)+coin((pl.stack>=1000?-22:-17)*scale,height*.218,6.1*scale)+text(7*scale,height*.218,fmt(pl.stack),pl.stack>=1000?point*.91:point,gold,630),!pl.folded&&!demo)
  const pending=topic===0&&!pl.folded&&pl.stack>0&&(!pl.acted||pl.bet<g.current)
  const focus=topic>0&&!pl.folded
  img+=`<g class="opponent${thinking||pending||focus?' acting':''}${paid?' paid':pl.folded?' out':open?' lost':ui.dealt?' revealing':!r&&g.history.at(-1)?.seat===i&&!thinking?' deciding':''}" opacity="${demo?(pending||focus?1:.4):pl.folded?.60:1}">${body}</g>`
  if(i===g.dealer)img+=buttonD(clip(x-dir*Math.min(tw*.49,unit*.65),14,W-14),open?ty:fy+unit*.13)
  if(last||pending)img+=text(x,ty+height/2+11*scale,pending?'Still to act':last,Math.min(13.5*scale,tw/((pending?12:last.length)*.535)),paid||thinking||pending?'#80fcff':pl.folded?'#c6d1d6':white,580)
  const title=names[i]+' · '+pl.stack+' chips'+(open?' · '+pl.cards.map(cardName).join(' '):'')+(last?' · '+last:'')+(i===g.dealer?' · Dealer':'')
  const lo=fy-unit*.53,hi=ty+height/2+(last?16*scale:1)
  area('seat:'+i,title,x,(lo+hi)/2,tw,hi-lo,'seat seat'+i)
 }
 return {bounds,hits:buttons.join(''),cards,dealer,svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" aria-hidden="true">${img}</svg>`}
}
