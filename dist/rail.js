// The cabinet is drawn in a portrait coordinate system. Each trim piece
// follows an offset of the same four cubic spans so the seams stay aligned.
const gold=['#241008','#a55821','#f0b976','#fff8dc','#d99544','#67320e','#180d09']
const definitions = lit => {
 const stops=colors=>colors.map((c,i)=>{
  const [offset,rgb,opacity]=Array.isArray(c)?c:[i/(colors.length-1),c]
  return '<stop offset="'+offset+'" stop-color="'+rgb+'"'+(opacity!=null?' stop-opacity="'+opacity+'"':'')+'/>'
 }).join('')
 const line=(id,colors,x=0,y=1)=>'<linearGradient id="rc'+id+'" x1="0" y1="0" x2="'+x+'" y2="'+y+'">'+stops(colors)+'</linearGradient>'
 const spot=(id,colors)=>'<radialGradient id="rc'+id+'">'+stops(colors)+'</radialGradient>'
 const flare=(id,color)=>spot(id,[[0,'#fffae7',1],[.08,'#fff6b8',.95],[.22,color,.61],[.6,color,.19],[1,color,0]])
 return `<defs>
 ${line('case',['#0a0f18','#141027','#1d1024','#060c16','#0d1220','#28152d','#071421'])}
 ${line('titanium',[[0,'#392933'],[.034,'#161d29'],[.055,'#121822'],[.093,'#303a55'],[.1,'#71545d'],[.104,'#fac482'],[.113,'#373457'],[.156,'#141a29'],[.211,'#15141e'],[.237,'#473966'],[.245,'#e1acfb'],[.25,'#703b9c'],[.269,'#292035'],[.318,'#212335'],[.341,'#a87573'],[.35,'#ffd9a3'],[.358,'#8e5e49'],[.399,'#222436'],[.478,'#2d3747'],[.579,'#302335'],[.682,'#0e111c'],[.755,'#17192a'],[.828,'#31385e'],[.861,'#403988'],[.898,'#837daf'],[.904,'#efb1a3'],[.917,'#29283c'],[.954,'#1b2435'],[1,'#263043']])}
 ${line('brass',[[0,'#58321a'],[.027,'#ec9a48'],[.087,'#755434'],[.098,'#fff6bd'],[.112,'#c37939'],[.16,'#3f2824'],[.23,'#dd9b62'],[.25,'#fff1c1'],[.268,'#7f463c'],[.33,'#db8736'],[.352,'#fff6cf'],[.367,'#a5683f'],[.449,'#734327'],[.503,'#e7a752'],[.534,'#fff7c0'],[.554,'#da8937'],[.619,'#7b3b20'],[.707,'#fe9854'],[.735,'#fffbd7'],[.755,'#ffc39a'],[.81,'#764144'],[.873,'#f8a689'],[.888,'#fff7d1'],[.93,'#c57834'],[.967,'#fff6c2'],[.98,'#a56532'],[1,'#421e11']])}
 ${line('plate',[[0,'#bf9474'],[.025,'#fffffe'],[.055,'#c2afbd'],[.116,'#36415b'],[.23,'#0c1825'],[.44,'#182431'],[.55,'#474353'],[.59,'#727892'],[.66,'#19212b'],[.725,'#15131e'],[.76,'#e4be9e'],[.79,'#503443'],[.83,'#344278'],[.915,'#1e2133'],[1,'#110f1c']],1,0)}
 ${line('copper',gold,1,0)}
 ${line('gold',gold)}
 ${line('blade',['#38211a','#664023','#efaf59','#60402e','#0f111c'])}
 ${line('shine',['#8f5121','#ffae4f','#fffde3','#ffc971','#de9542','#643010','#f2a94f','#32160e'],.7,.3)}
 ${line('ribbon',['#100a06','#823e19','#f9b359','#fff8c6','#feae55','#76411e','#271410','#e68a40','#542410'],1,0)}
 ${line('crystal',['#01253a','#00b9e8','#afffff','#02e6fb','#045781','#021632'],1,0)}
 ${line('ice',[[0,'#176585'],[.025,'#7ceaff'],[.07,'#ffffff'],[.34,'#93fffc'],[.6,'#daffff'],[.97,'#2cd4ff'],[1,'#204474']],1,0)}
 ${spot('felt',[[0,lit?'#045160':'#073948'],[.42,lit?'#033b47':'#062e39'],[.8,'#042432'],[1,'#031721']])}
 ${spot('bloom',[[0,'#3bffff',.46],[.28,'#00cbff',.26],[1,'#0068d3',0]])}
 ${spot('aura',[[0,'#c496ff',.58],[.18,'#8047c8',.54],[.73,'#632d76',.15],[1,'#943faa',0]])}
 ${spot('glow',[[0,'#fffce2'],[.1,'#fff3b7'],[.33,'#ffb434',.7],[.59,'#ea7413',.28],[1,'#ee7112',0]])}
 ${spot('mist',[[0,'#2b8a8b',.27],[1,'#195e75',0]])}
 ${flare('spark','#ff8d29')}
 <filter id="rcfibres" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency=".36 .57" numOctaves="3" seed="41" stitchTiles="stitch"/>
  <feColorMatrix type="matrix" values=".75 0 .1 0 -.46  .95 0 .1 0 -.35  .95 0 .1 0 -.31   0 0 0 0 1"/>
 </filter>
 <pattern id="rcvelvet" width="144" height="144" patternUnits="userSpaceOnUse" patternTransform="rotate(-27)">
  <rect x="0" y="0" width="144" height="144" filter="url(#rcfibres)"/>
 </pattern>
 <pattern id="rcweave" width="5" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
  <path d="M.8 0v7 M3.1 3v3" fill="none" stroke="#1b7180" stroke-width=".84"/>
  <path d="M2 0v7 M4.3 2v3" fill="none" stroke="#001021" stroke-width=".95"/>
 </pattern>
 </defs>`
}
const paint=c=>c[0]==='#'||c==='none'?c:'url(#rc'+c+')'
const path=(d,c,stroke='none',w=1,opacity=1,extra='')=>`<path d="${d}" fill="${paint(c)}" stroke="${paint(stroke)}" stroke-width="${w}" opacity="${opacity}" ${extra}/>`
const line=(d,c,w,opacity,attr)=>path(d,'none',c,w,opacity,attr)
const spot=(x,y,w,h,c,op=1,angle=0)=>`<rect x="-1" y="-1" width="2" height="2" transform="translate(${x} ${y}) rotate(${angle}) scale(${w} ${h})" fill="${paint(c)}" opacity="${op}"/>`
const shine=(x,y,w,h,ang)=>spot(x,y,w,h,'spark',1,ang)+spot(x,y,.49*w,h*.75,'spark',.65,ang)+spot(x,y,w*1.25,2.4,'spark',1,ang)+spot(x,y,1.8,h*.7,'spark',.83,ang)
const pos=([x,y])=>+(x.toFixed(1))+' '+(+y.toFixed(1))
function cabinet(half){
 const x=u=>u*half/426
 const arc=d=>[
  [[0,117-d],[x(182),117-d],[x(344)+d*.86,163-d*.64],[x(370)+d,322-d*.16]],
  [[x(370)+d,322-d*.16],[x(385)+d,414],[x(411)+d,659],[x(416)+d,759]],
  [[x(416)+d,759],[x(421)+d,859],[x(412)+d,924+d*.34],[x(370)+d*.87,992+d*.5]],
  [[x(370)+d*.87,992+d*.5],[x(294)+d*.7,1115+d*.79],[x(159),1204+d],[0,1204+d]]]
 function curve(d){
  const spans=arc(d)
  return 'M'+pos(spans[0][0])+spans.map(s=>'C'+s.slice(1).map(pos).join(' ')).join('')
 }
 // Crop a cubic precisely for the illuminated inlays, maintaining tangency.
 function calc(d,i,a,b){
  const controls=arc(d)[i]
  function point(t,s=0){
   const u=1-t
   return [0,1].map(j=>{
    const [p,q,r,v]=controls.map(k=>k[j])
    return p*u**3+3*q*u*u*t+3*r*u*t*t+v*t**3+s*((q-p)*u*u+2*(r-q)*u*t+(v-r)*t*t)
   })
  }
  return b===undefined?point(a):'M'+pos(point(a))+'C'+pos(point(a,b-a))+' '+pos(point(b,a-b))+' '+pos(point(b))
 }
 return {curve,strip:calc}
}
function shell(half,lit){
 const {curve,strip}=cabinet(half)
 const stroke=(d,c,w,o=1)=>line(curve(d),c,w,o)
 const glint=(d,i,t,w,h,ang)=>shine(...strip(d,i,t),w,h,ang)
 const rim=(d,i,a,b,c,w,o=1)=>line(strip(d,i,a,b),c,w,o,'stroke-linecap="round"')
 let out=spot(half-21,169,72,211,'aura',.55,13)+spot(half-9,173,10,120,'aura',.95,13)+
 spot(half-12,1129,66,156,'aura',.34,-8)
 // Lower bezel and its stepped, inset joints.
 out+=stroke(65,'#03060b',65,.58)+stroke(65,'#0c0a0c',48)+stroke(65,'blade',43)+stroke(80,'#271607',13)+stroke(63,'#0e0e17',39)+
 stroke(64,'plate',34,.35)+stroke(59,'brass',6)+stroke(59,'#080812',3)+stroke(74,'brass',2,.76)
 out+=rim(73,0,.37,.998,'titanium',16)+rim(80,0,.35,.993,'brass',2)+rim(63,3,.18,.85,'ribbon',16,.84)
 // Brushed titanium body, gold edges and dark groove.
 out+=stroke(32,'#080509',53)+stroke(33,'brass',49)+stroke(32,'#0c080a',45)+stroke(31,'titanium',42)+stroke(31,'plate',41,.43)
 for(let i=14;i<51;i+=3)out+=stroke(i,'#a1ccef',.48,.045)
 out+=stroke(50,'brass',1.8)+stroke(46,'#050a14',1,.75)+stroke(14,'#030812',4)+stroke(13,'brass',1.4)
 out+=stroke(5,'#000207',16)+stroke(5,'brass',14)+stroke(6,'#1c1b22',11)+stroke(5,'titanium',9,.77)+stroke(1,'#ffe9b8',2.2,.92)+stroke(9,'brass',2,.82)
 // Soft occlusion, with a second low-intensity reflection just inside the felt.
 out+=stroke(-4,'#000308',15,.28)+stroke(-9,'#00040c',19,.23)+stroke(-12,'#00121a',26,.25)+stroke(-2,'#000409',6,.44)
 out+=rim(-14,1,.22,.996,'#06ccfd',17,.047)+rim(-14,1,.25,.996,'#00bedd',6,.087)+rim(-14,1,.55,.996,'#35fff4',2,.1)
 out+=rim(-14,2,0,.89,'#04c6ea',17,.057)+rim(-14,2,0,.75,'#1acbea',5,.1)
 // Tube, gasket, recessed cyan diffuser and glass reflection.
 function lamp(i,a,b,width){
  const tube=(d,c,w,o=1,pad=0)=>rim(d,i,a+pad,b-pad,c,w*width,o)
  return tube(31,'#03101a',35)+tube(31,'#597b9b',32)+tube(31,'#011420',30)+tube(31,'#00a4f6',65,.07)+tube(31,'#00bbff',41,.11)+
   tube(31,'#00465e',25)+tube(31,'#0084b3',20)+tube(31,'#00dcff',15,.94,.003)+tube(32,'#4efbff',10,1,.006)+
   tube(34,'ice',6.6,1,.009)+tube(24,'#7effff',1.9,.9,.008)+tube(42,'#71aee3',1.3,.87)+tube(46,'#030c20',1.5,.7)+tube(14,'#02bbee',1.7,.81)
 }
 out+='<g opacity="'+(lit?1:.67)+'">'+lamp(0,.29,.918,1)+lamp(3,.045,.23,1)+lamp(3,.475,.886,.6)+lamp(2,.61,.983,1.02)+'</g>'
 out+=spot(...strip(31,0,.49),136,68,'bloom',.44,26)+spot(...strip(31,3,.68),122,36,'bloom',.52,-21)+spot(...strip(31,2,.81),81,39,'bloom',.36,-57)
 out+=glint(71,0,.777,52,19,45)+glint(26,1,.337,52,20,-21)+glint(9,1,.813,45,19,-12)+glint(39,3,.315,62,27,-44)+glint(67,3,.482,39,23,-19)
 // Lower side bracket.
 out+='<g transform="translate('+pos(strip(53,3,.318))+') rotate(-19)">'+path('M-16 0L10 -7L2 40L-13 40Z','ribbon','#27110d',2)+path('M-13 8L0 3L-2 37L-10 40Z','blade')+line('M-11 0L-7 36','#f7a353',1.3)+shine(-5,1,18,9,-12)+'</g>'
 if(lit)out+=line(curve(48),'#a6efff',2.2,.82,'class="glint" pathLength="1000" stroke-dasharray="14 986" stroke-linecap="round"')
 return out
}
function crest(half){
 const reach=(half-426)*.76
 const upper='M95 69Q141 12 '+(173+reach)+' 12H'+(half-59)+'Q'+(half-16)+' 12 '+(half+7)+' 51'
 return line(upper,'#1a1212',11)+line(upper,'plate',8)+line(upper,'brass',1.8)+
 path('M76 -5L162 -5Q127 1 98 62L69 63Z','#0a0d13')+
 line('M80 56 Q107 1 157 1','ribbon',8)+line('M95 60 Q119 16 168 19','blade',6)+
 path('M23 90 Q75 28 159 76L132 92Q121 81 23 90Z','shine','#160f10',3)+
 path('M30 90Q76 59 134 77Q116 76 129 93Q92 82 30 90Z','gold','#25120a',2)+
 line('M46 83Q84 71 125 82','#fff2bc',1.2)+shine(84,63,38,12,16)+
 path('M18 88 L48 27L88 26L26 84Z','blade','#291509',2)+
 path('M20 78L51 28L79 28Z','shine')+line('M23 82L78 29','#f5c984',1.4)+
 path('M12 80L30 22L57 21L21 82Z','ribbon','#27150d',2)+
 line('M17 79L38 23L53 22','#ffe5ab',2)+
 path('M3 73L10 -9H38L12 77Z','copper','#1d1210',3)+
 path('M8 65L17 2H32L13 66Z','shine')+line('M10 60L17 5','#ffe6ab',2)
}
function foot(){
 return path('M4 1284Q11 1241 51 1213L80 1210Q37 1219 19 1284Z','copper','#140e0c',3)+
 path('M1 1271Q19 1223 57 1214Q18 1209 7 1214Z','gold','#331a0b',2)+
 path('M6 1280L17 1208L50 1208Q21 1226 15 1280Z','ribbon','#130a07',2.4)+
 line('M14 1276Q24 1229 49 1210','#ffd599',1.5)+
 path('M8 1266Q12 1223 19 1210H39Q22 1220 8 1266Z','shine')+
 line('M19 1276Q28 1233 66 1221','#a5d9fa',1.8)+shine(31,1212,39,12,-2)
}
const mirror=body=>'<g id="rcframe">'+body+'</g><use href="#rcframe" xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#rcframe" transform="scale(-1 1)"/>'
let previousSize, previousArt
export function rail(W,H,active=true){
 const width=Math.max(852,Math.min(2980,W*1284/H))
 const half=width/2
 const key=width+':'+active
 if(previousSize!==key){
  const {curve}=cabinet(half)
  // Two halves share one material field so the light pool has no centre seam.
  const felt=curve(0)+'Z'
  previousArt=definitions(active)+
   `<rect x="${-half}" y="0" width="${width}" height="1284" fill="url(#rccase)"/>
    <clipPath id="rcsurface"><path d="${felt}"/><path d="${felt}" transform="scale(-1 1)"/></clipPath>
    <g clip-path="url(#rcsurface)">
     <rect x="${-half}" y="95" width="${width}" height="1120" fill="url(#rcfelt)"/>
     ${spot(-half*.2,748,half*.89,412,'mist',.45)}
     <rect x="${-half}" y="94" width="${width}" height="1124" fill="url(#rcvelvet)" opacity=".32"/>
     <rect x="${-half}" y="94" width="${width}" height="1124" fill="url(#rcweave)" opacity=".18"/>
    </g>`+
   mirror(shell(half,active)+crest(half)+foot())+
   path('M-12 -7H12L7 63H-7Z','crystal','#311e19',3)+
   line('M0 5V59','#e2ffff',4)+spot(0,21,56,85,'bloom',.84)+
   path('M-29 65 Q0 54 29 65L22 77H-22Z','ribbon','#381f0c',2)+line('M-24 64Q0 58 24 64','#fff2c2',2)+shine(0,62,43,9,0)+
   path('M-18 1202L18 1202L8 1286H-8Z','gold','#2d1608',2)+
   path('M-14 1204H14L5 1284H-5Z','copper')+line('M-13 1204H13','#fffde3',5)+
   spot(0,1208,75,47,'glow',.74)+shine(0,1207,42,18,0)+shine(0,1270,12,19,0)
  previousSize=key
 }
 return `<g transform="translate(${W/2} 0) scale(${W/width} ${H/1284})">${previousArt}</g>`
}
