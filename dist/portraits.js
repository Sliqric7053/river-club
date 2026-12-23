// The cast only knows the seat and the SVG namespace. Public events on the
// enclosing seat select a pose, so neither the art nor its timing needs game data.
const people = [
 null,
 // Background, face, hair light, jacket, iris, rim light
 ['#f68f86 #72233d #281625','#fff5dc #ffcd99 #c66b53 #6d2535','#95536a #3a1c30 #160f1f','#387277 #193031 #0b1421','#84442c','#ff659f'],
 ['#79b9cd #31506e #10192f','#ffca90 #b76a45 #803f31 #421f2a','#664456 #2c1f2e #110e19','#48657b #203446 #0d1426','#673724','#a35383'],
 ['#cd6b56 #442e44 #102137','#ffa967 #995137 #66312d #361d26','#655065 #301e2b #13101b','#c86482 #742841 #261634','#82442a','#c86864'],
 ['#92c6e5 #314a71 #18142b','#ffddaa #db8d60 #a4503b #592634','#fff8e4 #aaa5a9 #42394d','#d05d31 #803722 #3f2124','#3a726f','#ffce80'],
 ['#78bbac #21515a #122132','#fff7db #ffc896 #ce7356 #7c3433','#ed763d #8f2f25 #441624','#81518d #442f54 #1f1b35','#356046','#ff9556']
]
const ink='#190e1c',gold='#ffd887',ivory='#fff3d4'
const path=(fill,d,opacity=1)=>`<path fill="${fill}" d="${d}"${opacity===1?'':' opacity="'+opacity+'"'} />`
const line=(stroke,width,d,opacity=1)=>`<path stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" fill="none" d="${d}" opacity="${opacity}"/>`
const dot=(fill,cx,cy,r)=>`<circle fill="${fill}" cx="${cx}" cy="${cy}" r="${r}"/>`
const spot=(fill,cx,cy,rx,ry,opacity)=>`<ellipse fill="${fill}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" opacity="${opacity}"/>`

function paints(i,id){
 const [bg,skin,hair,jacket,iris,rim]=people[i]
 const [highlight,tone,shade,shadow]=skin.split(' ')
 const [sheen,mid,black]=hair.split(' ')
 const ref={id,rim,sheen,mid,black,highlight,tone,shade,shadow,defs:''}
 function paint(name,colors,radial=false,x=.5,y=.5,r=.5){
  const tag=radial?'radialGradient':'linearGradient'
  const coords=radial?`cx="${x}" cy="${y}" r="${r}"`:'x1="0" x2=".85" y1="0" y2="1"'
  const stops=colors.split(' ').map((color,j,a)=>`<stop offset="${j/(a.length-1)}" stop-color="${color}"${name==='glint'||name==='warm'?' stop-opacity="'+(j?0:1)+'"':''}/>`).join('')
  ref.defs+=`<${tag} id="${id+name}" ${coords}>${stops}</${tag}>`
  ref[name]='url(#'+id+name+')'
 }
 paint('glow',bg,true,.37,.31,.76)
 paint('skin',skin,true,.68,.46,.66)
 paint('neck',shadow+' '+shade+' '+tone+' '+highlight)
 paint('glint',highlight+' '+highlight,true)
 paint('warm','#ed513a #d9253c',true)
 paint('hair',hair,true,.24,.22,.71)
 paint('lock',hair,true,.37,0,.81)
 paint('cloth',jacket,true,.24,.3,.76)
 paint('metal','#ffdf85 #9e4c15 #fff4ad #d88222 #763c1e')
 paint('iris',iris+' #130912',true,.55,.79,.69)
 return ref
}

function curls(c){
 const tufts=[[19,59,15],[17,39,13],[25,26,13],[37,18,14],[54,14,12],
   [68,17,13],[80,27,11],[84,38,10],[87,50,12],[82,61,13],[74,71,12],[24,72,14]]
 return dot(c.black,50,46,41)+tufts.map(([x,y,r],j)=>
  `<g transform="translate(${x} ${y}) rotate(${j*27-35}) scale(${r/13})">`+
  dot(c.lock,0,0,13)+path(c.black,'M-12 4Q-7-10 6-7C14-4 9 10 0 7Q11 6 6-2Q-1-8-12 4')+
  line(c.sheen,.9,'M-11-3Q-7-12 2-10M-5-3Q4-8 9-2M-2 4Q6 6 3-1',.58)+
  line(c.rim,1,'M-10-7Q-4-15 5-12',j<6 ? .52 : .16)+'</g>').join('')
}

function back(i,c){
 if(i===1)return path(c.hair,'M22 84Q6 83 11 67Q4 65 15 50C6 13 40-2 61 5Q90 10 83 47C82 58 99 68 86 76Q82 91 61 83Z')+
  path(c.black,'M32 22Q27 48 13 67Q28 63 26 52Q30 64 18 77L34 83L76 83Q95 74 79 55L71 18Z')+
  line(c.rim,1.45,'M15 42Q11 13 42 6M16 49C18 59 1 61 10 72M82 34Q82 21 73 15M83 47C84 57 94 63 89 71')+
  line(c.sheen,.72,'M17 49Q24 38 24 31M16 67Q22 63 24 48M17 66Q10 78 24 82M18 61Q3 73 15 79M78 32Q84 47 80 55Q79 67 86 66M82 52Q94 75 78 74M74 58Q69 68 78 72M79 66Q71 77 64 72',.65)+
  line(c.sheen,1.1,'M17 37Q21 14 43 12M10 62Q20 59 21 44M22 56Q9 70 17 75M24 64Q14 79 26 79M79 49Q88 62 81 72M79 61Q84 73 72 77')+
  line('#ffe5a9',.8,'M15 28Q19 11 42 5M87 59Q94 69 85 76',.8)
 if(i===3)return curls(c)
 if(i===5)return dot(c.hair,29,21,17)+
  line(c.rim,1.5,'M14 24Q10 10 24 5M18 18Q21 6 32 9M24 12Q17 14 17 25')+
  path(c.hair,'M23 60C10 51 9 16 42 11Q78 2 82 32L76 57L64 73L25 72Z')
 return path(c.hair,'M25 57L18 39Q14 13 44 12Q80 2 79 30L73 56Z')
}

function shoulders(i,c){
 const jacket=path(c.neck,'M36 53L60 62L61 75L72 81L54 105L16 83L33 73Z')+
  path(c.shadow,'M32 75Q39 76 41 68Q47 75 61 77L60 64L36 54Z',.81)+
  path(c.cloth,'M-9 111Q-4 85 31 76Q35 87 53 94Q63 86 63 76Q91 79 107 110Z')+
  line(c.rim,1.35,'M0 95Q7 82 31 76',.78)+
  line('#91cfef',1.1,'M68 77Q93 84 98 95',.8)
 if(i===2)return jacket+
  path('#beb8b7','M33 69L48 86L55 87L61 73L69 81L56 105L41 97L26 76Z')+
  path('#655766','M34 70L47 85L37 92L29 78ZM61 74L55 87L63 90Z')+
  path('#e6d9cd','M32 68L51 86L40 89L29 76ZM61 72L55 86L64 88L65 77Z')+
  path('#706369','M48 89Q52 93 55 88L53 103L50 103Z')+
  path(c.cloth,'M27 72L41 101L19 90L23 86L15 85ZM67 77L55 103L78 91L72 87L78 83Z')+
  line('#92adc3',.9,'M27 73L41 101M67 77L55 102')
 if(i===3)return jacket+
  path('#fde6c9','M29 73Q38 83 53 90L65 75L70 77L54 97Q36 89 24 76Z')+
  line('#b9987b',1.5,'M28 76Q38 84 53 92L67 77')
 if(i===4)return jacket+path(c.cloth,'M28 71Q44 82 63 72L67 83Q48 92 28 81Z')+
  line('#e3975a',1.4,'M30 74Q44 83 62 76M32 80Q43 86 58 82',.6)
 if(i===5)return jacket+
  path('#132638','M31 70Q44 76 63 71L68 83L49 97L28 85Z')+
  path(c.cloth,'M24 72L43 103L17 91L25 85L18 81ZM65 73L57 103L78 91L71 87L75 83Z')
 return jacket+path(c.cloth,'M23 75L33 71L47 101L22 87L29 84ZM63 74L57 100L77 86L70 83L75 79Z')+
  line(gold,1,'M23 75L33 71L47 101M63 74L57 100M39 80Q54 95 59 81')+
  dot(c.metal,51,89,2)
}

// Both pupils share one gaze and both lids share one blink. Keep the apertures
// fixed while the pupils move, including on portraits mirrored across the table.
function eyes(c,male){
 const apertures=male?
  'M40 43Q46 38.6 52 43Q46 47 40 43ZM62 42Q67 37.6 72 42Q67 46 62 42Z':
  'M40 42Q47 37 52 44Q47 48 40 42ZM62 43Q66 36 72 41Q66 47 62 43Z'
 const clip=c.id+'eyes'
 c.defs+='<clipPath id="'+clip+'">'+path('#fff',apertures)+'</clipPath>'
 const irises=[47,67.4].map((x,j)=>dot(c.iris,x,43-j,male?2.45:2.86)+
  dot('#100d1c',x,43-j,1.63)+dot('#fff8e6',x+1,42.31-j,.79)).join('')
 const sockets=path(c.shadow,'M37 38Q42 34 51 37L53 44L50 42L39 43ZM75 37Q70 33 63 36L61 43L63 41L74 42Z',.28)+
  line(c.shadow,.68,'M40 46Q46 48 51 45M39 41Q45 35 51 41M72 45Q67 47 63 44M73 40Q68 34 62 40',.76)
 const lashes=path('#1a0f16',male?'M39 44Q45 37 52 43Q46 41 39 44M73 43Q68 36 62 42Q67 40 73 43':
   'M36 39L40 41Q47 36.5 52 44Q46 40 41 43L38 42ZM75 38L72 40Q66 35.5 62 43Q67 39 71 42L74 41Z')
 return sockets+'<g class="rc-blink">'+path('#f7e1c4',apertures)+
  '<g clip-path="url(#'+clip+')"><g class="rc-gaze">'+irises+'</g></g>'+lashes+'</g>'
}

function features(i,c){
 const male=i===2||i===4
 const face=path(c.skin,male?
  'M25 42C21 19 41 11 57 13Q77 12 75 37L74 57Q72 74 59 75Q45 73 32 57Q26 59 22 49Q19 40 25 42':
  'M25 42Q21 19 52 13Q80 13 75 42L74 52Q70 65 61 71Q53 74 34 58Q27 59 22 49Q19 39 25 42')+
  path(c.shadow,'M26 42L27 25L54 21Q30 34 35 53Q38 62 52 69Q44 67 34 58Q28 59 25 42',.58)+
  path(c.shade,'M23 45Q28 40 32 50L30 55Q26 55 23 45')+
  line(c.shadow,1.6,'M25 48Q26 43 30 49L28 52')+
  line(c.highlight,.85,'M23 44Q25 39 30 45M26 53Q28 56 31 54',.65)+
  spot(c.glint,58,32,14,9,.88)+
  spot(c.warm,42,52,15,8,male ? .16 : .55)+spot(c.warm,71,50,7,7,male ? .15 : .45)+
  spot(c.glint,45,50,8,2.4,.69)+spot(c.glint,69,49,5,2,.64)+
  spot(c.glint,58,65,6,3,.46)+
  line(c.highlight,.75,'M74 31Q77 36 74 49Q74 55 69 61',.85)
 const hair=i===4?'#51414d':c.black
 const brow='<g class="rc-brow">'+path(hair,i===2?'M36 37Q37 33 43 33L53 35L52 38L41 36Z':
  i===3?'M36 37Q39 30 52 35L52 37Q42 32 36 37':'M36 37Q42 29 53 36L52 38Q42 33 36 37')+
  line(c.highlight,.8,'M39 37Q44 35 49 37',.64)+'</g>'+
  path(hair,i===2?'M62 35L70 32L74 36L64 38Z':'M62 36Q69 31 74 36Q71 34 63 38Z')+
  line(c.highlight,.8,'M68 36L72 37',.64)
 const nose=path(c.shade,'M58 39Q60 46 64 51Q62 54 57 54L55 52Q59 50 58 39',.73)+
  path(c.shadow,'M54 52Q56 51 58 53Q61 52 63 52Q61 56 54 52')+
  spot(c.glint,59,50,4,2.4,1)+line(c.highlight,1.04,'M58 43L59 48',.6)
 const beard=i===2?
  path(c.hair,'M30 35L35 40Q35 53 44 55Q51 56 55 54Q61 54 67 55Q74 57 75 46L74 61Q72 77 58 77Q43 75 32 58Z')+
  path(c.shade,'M47 61Q57 54 69 59Q63 69 54 65Z')+
  path(c.black,'M44 60L52 55L59 54L65 55L70 59Q62 55 58 58Q53 56 44 60')+
  line(c.sheen,.7,'M35 51Q35 58 40 60M39 57Q41 61 46 62M43 63L47 67M49 66L55 70M53 68L57 70M67 67L71 62M66 70L70 66M40 60L44 65M48 68L54 72M62 69L66 66M64 72L69 69M49 58L54 56M59 55L65 56',.7):
  i===4?path('#605060','M48 59Q54 51 59 55Q65 53 69 59L58 57Z'):''
 const lip=male?'#491520':i===3?'#7b2030':'#b32238'
 const mouth=male?
  path('#491520','M49 59Q60 60 67 58Q61 65 49 59')+line('#cf7858',.8,'M55 62Q58 63 61 62'):
  path(lip,'M48 58Q54 59 57 57L59 58L62 57L67 57Q59 69 48 58')+
  path('#48141f','M47 57Q59 61 68 56Q61 63 47 57')+
  path('#fff8da','M52 59Q59 60 65 58Q60 61 52 59',i===3 ? .32 : .93)+
  line('#ffe5a7',.96,'M56 62Q59 63 61 62',.78)
 const smile=path(lip,'M47 57Q53 59 57 57L60 58L64 57L69 56Q61 72 47 57')+
  path('#40111b','M47 57Q59 60 69 56Q60 68 47 57')+
  path(ivory,'M49 57.8Q59 60 67 57Q60 64 49 57.8')+
  line('#ffe5a7',.96,'M56 63Q60 64 62 62.5',.8)
 const pressed=path(lip,'M50 60Q55 57 58 58Q61 56.8 67 59Q60 64 50 60')+
  line('#381021',1.25,'M50 60Q59 59 67 59')+line(c.highlight,.88,'M56 62Q60 62 62 61',.58)
 const expression='<g class="rc-easy">'+mouth+'</g><g class="rc-smile" opacity="0">'+smile+
  '</g><g class="rc-pressed" opacity="0">'+pressed+'</g>'
 const details=i===4?line(ink,2.3,'M31 43L38 42Q48 40 55 42Q56 51 48 51Q39 52 38 42M55 44Q58 42 61 44M61 42Q66 40 75 41Q75 50 69 50Q61 51 61 42')+
   line(gold,.8,'M39 42Q43 41 48 41M64 41L71 41')+
   '<g class="rc-reflection" opacity="0">'+path('#b7f9ff','M40 44L44 43L42 49L40 47ZM63 43L67 42L65 48L63 46Z')+'</g>':
  i===5?[[44,49],[47,51],[51,49],[66,49],[69,48]].map(([x,y])=>dot(c.shade,x,y,.78)).join(''):''
 return face+beard+eyes(c,male)+brow+nose+expression+details
}

function jewels(i,c){
 if(i===1)return dot(c.metal,29,55,2.67)+
  path(c.metal,'M29 56Q38 69 29 69Q20 69 29 56')+
  line(gold,1,'M29 59Q23 70 31 67')+
  dot('#fff7d1',28,54,1.04)+dot('#fff5b0',28,64,1.35)
 if(i===3)return line(c.metal,2.1,'M29 56C19 57 22 75 32 71Q39 66 31 56')+
  line('#fff0a5',1,'M27 57Q21 62 26 69M32 71Q37 68 35 64')
 return i===5?dot(c.metal,29,55,2.9)+dot(ivory,28,54,1.6):''
}

function style(i,c){
 if(i===1)return path(c.hair,'M14 48Q20 0 52 6Q82 8 80 46L75 43Q71 24 61 20Q51 33 36 36L33 48L29 37Q23 47 14 48')+
  path(c.black,'M60 14Q65 24 36 36L31 43L31 35Q16 46 7 39Q31 39 42 22Z')+
  path(c.mid,'M12 38C27 29 31 3 48 7Q56 5 60 10C46 6 48 32 12 38')+
  path(c.lock,'M12 40Q26 37 40 18Q51 5 62 12Q56 9 44 22C35 32 25 40 12 40')+
  path(c.lock,'M62 15Q78 12 80 41Q69 19 62 15')+
  line(c.rim,1.2,'M13 35C25 21 29 5 52 6M8 39Q24 38 35 22M20 46Q27 43 29 38')+
  line(c.sheen,.65,'M11 37Q22 33 32 19M19 30Q37 6 46 11M20 31Q43 8 50 10M32 30Q48 12 53 13M44 29L55 19M48 30Q58 23 62 15M65 16Q81 22 80 36M61 10Q73 11 77 20M60 14Q67 27 72 27',.72)+
  line('#ffadad',.6,'M14 35Q34 5 49 7M14 39Q22 38 28 31M26 35Q33 32 37 24M72 19Q76 22 77 27')+
  line(c.sheen,.9,'M11 37Q21 36 33 21M28 34Q45 14 48 14M38 31Q53 20 57 14M69 18Q77 26 78 38M65 19Q82 39 77 50M33 38Q31 51 37 57')
 if(i===2)return path(c.hair,'M23 43Q13 24 26 17L21 11Q29 15 38 8Q53 0 68 8Q83 11 82 22Q82 35 72 30Q55 24 43 29Q33 31 34 49L29 45Z')+
   [25,31,37,43,49,55,61,67,73].map((x,j)=>{
    const y=11+Math.abs(4-j)*1.8
    return dot(c.lock,x,y,6.7)+line(c.sheen,.62,`M${x-6} ${y}q2 -9 11 -3M${x-4} ${y+4}q5 -7 8 -4`,.56)+
      line(c.rim,.9,`M${x-6} ${y-3}q1 -3 4 -3`,j<5 ? .8 : .25)
   }).join('')+
   path(c.mid,'M20 34Q40 14 69 21Q43 20 20 34')+
   line(c.sheen,.93,'M21 29L36 24M24 37L30 33M30 35L33 32M54 22Q72 18 76 25')
 if(i===3)return path(c.hair,'M22 44Q18 19 58 13Q75 14 78 36Q62 34 54 24Q43 35 33 37L32 46Z')+
   [[26,35,10],[32,26,12],[44,19,12],[56,16,10],[67,20,9],[74,26,7]].map(([x,y,r],j)=>
    `<g transform="translate(${x} ${y}) rotate(${j*32-60}) scale(${r/12})">`+
    dot(c.lock,0,0,12)+path(c.black,'M-10 3Q-7-8 3-7Q13-6 9 4Q6-7-2-3Q-8 1-3 8Q-12 5-9-2')+
    line(c.sheen,.8,'M-10-1Q-2-15 9-5M-4 1Q3-7 7 0M-7 5Q-3 11 6 9',.8)+'</g>').join('')+
    line(c.rim,.6,'M12 31Q15 20 22 18M28 15Q33 6 45 4M58 5Q67 7 71 12')
 if(i===4)return path(c.hair,'M21 42Q12 25 25 20L19 14Q29 19 41 10Q54 0 69 9L75 8L73 14Q84 16 75 37L70 27Q58 21 48 29Q40 32 34 31L33 47Z')+
  path('#8f8299','M22 43L19 27Q34 34 46 19Q35 25 27 21Q40 22 54 13Q49 24 36 30L34 50L28 49Z')+
  line(c.sheen,1.2,'M20 24Q36 24 51 12M29 17Q48 9 59 10M32 28Q45 26 58 12M45 25L59 16M68 14L75 21M24 30L29 38')+
  line(c.mid,.7,'M23 27Q33 29 45 20M35 17Q55 6 64 12M46 23Q63 7 70 14M50 24Q66 9 73 19M54 23Q69 15 75 26M61 22Q70 19 75 29M21 31L24 40M30 31L33 41')
 return path(c.hair,'M24 45Q13 16 48 13Q76 11 78 38Q65 36 57 25Q57 31 64 34Q53 33 45 26Q40 37 34 39L33 50L29 43Z')+
  path(c.mid,'M21 37Q19 18 46 14Q65 10 75 29Q63 18 51 20L55 27L44 20Q25 24 21 37')+
  line(c.rim,1.5,'M23 29Q30 11 52 16M28 29Q36 15 60 21')+
  line(c.sheen,.7,'M39 19Q24 25 22 39M40 23L31 34M49 23Q52 29 59 31M58 20Q65 29 73 34M23 26Q19 37 26 42M27 33Q26 26 40 22M31 33Q39 29 44 21M46 23Q48 28 55 30M57 18Q71 19 76 33M56 19Q72 21 76 35M61 26Q65 31 73 35')
}

const cache=new Map()
export function portrait(seat,variant='table'){
 const i=people[seat]?seat:1
 const id='rcp'+i+(variant==='panel'?'p':'t')
 if(cache.has(id))return cache.get(id)
 const c=paints(i,id)
 const flip=[2,3,5].includes(i)?'translate(100 0) scale(-1 1)':'translate(0 0)'
 const head=body=>'<g class="rc-head">'+body+'</g>'
 const farHoop=i===3?line(c.metal,1.8,'M72 55C81 61 76 72 68 68Q65 67 66 62'):''
 const jewelry=jewels(i,c)
 const earring=i===1||i===3?'<g class="rc-pendant">'+jewelry+'</g>':jewelry
 const layers=head(back(i,c))+shoulders(i,c)+head(farHoop+features(i,c)+style(i,c)+earring)
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true"><defs>${c.defs}</defs><rect width="100" height="100" fill="${c.glow}"/><g transform="${flip}" class="rc-model rc-model-${i}"><g class="rc-bust">${layers}</g></g></svg>`
 cache.set(id,svg)
 return svg
}
