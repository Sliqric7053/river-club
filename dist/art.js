// River Club • original two-way courts, pip layouts and inlaid chips.
export const suits={s:'spades',h:'hearts',d:'diamonds',c:'clubs'}
export const ranks={A:'Ace',K:'King',Q:'Queen',J:'Jack',T:'10'}
export const symbol={s:'♠',c:'♣',d:'♦',h:'♥'}
export const cardName=c=>(ranks[c[0]]||c[0])+' of '+suits[c[1]]
export const shorthand=c=>(c[0]==='T'?'10':c[0])+symbol[c[1]]
const paths={
 s:"M0-50C-9-33-46-17-46 9C-46 36-16 43-5 24Q-6 39-19 48H19Q6 39 5 24C16 43 46 36 46 9C46-17 9-33 0-50Z",
 c:"M-13-6C-45-48 12-66 26-35Q32-21 13-6C50-24 64 19 39 30Q18 41 5 20Q5 40 19 48H-19Q-5 40-5 20C-29 54-66 14-38-6Q-27-15-13-6Z",
 h:"M0 47C-6 32-48 7-48-19C-48-47-13-55 0-29C13-55 48-47 48-19C48 7 6 32 0 47Z",
 d:"M0-50Q16-18 40 0Q15 23 0 50Q-15 23-40 0Q-16-18 0-50Z"}
export function pip(s,x=0,y=0,size=100,flip=false,fill='currentColor'){
 return `<path fill="${fill}" stroke="none" transform="translate(${x} ${y}) scale(${size/100}) rotate(${flip?180:0})" d="${paths[s]}"/>`
}
export const logo=`<svg viewBox="-50 -50 100 100">${pip("s")}<path d="M0-28Q-11-9-32 1Q-9-5 0 14Q9-5 32 1Q11-9 0-28" fill="#121916"/></svg>`
function court(face,s){
 const ink='#192532',gold='#ecb74a',red='#c42c39',blue='#23518a',skin='#fff0d4'
 const q=face==='Q',k=face==='K',a=s==='s'||s==='d'?blue:red,b=a===blue?red:blue
 const crown=`<path fill="${gold}" d="M33 35L29 20L40 25L44 16L50 24L58 16L62 25L70 20L65 36Z"/>
 <path fill="${b}" d="M32 29L67 29L65 34H33Z"/><path fill="${gold}" d="M45 31L50 26L55 31L50 36Z"/>`
 const curls=Array.from({length:5},(_,i)=>`<path d="M${65-i} 34q${14-i*2} 7 ${5-i} 20t4 10" fill="none"/>`).join('')
 const half=`<g stroke="${ink}" stroke-width="1.25" stroke-linejoin="round">
 <path fill="${a}" d="M19 72V64L46 50H59L81 61V72H19Z"/>
 <path fill="${b}" d="M19 71V62L35 53L58 72Z"/>
 <path fill="${gold}" d="M24 59L30 56L50 72H44Z M45 56L70 66V72H59Z"/>
 <path fill="${skin}" d="M38 31H62L55 47L57 56L48 62L42 56L43 50Q34 51 35 46L36 44L33 43L37 39Z"/>
 <path d="M37 37q5-2 8 0M38 39h5m-8 7h5m2 4 5-2" fill="none"/><circle cx="40" cy="39" r="1"/>
 <path d="M48 33Q59 35 52 45L53 52Q64 51 58 61L72 66L79 59Q71 57 75 50Q79 39 64 31Z" fill="${q?gold:ink}"/>
 ${q?curls:'<path d="M57 35Q69 43 63 48T70 60M62 36Q74 42 68 51Q66 55 73 58" stroke="#e8b044" fill="none"/>'}
 ${k?'<path fill="#192532" d="M35 44Q46 48 53 40L51 54L41 62L34 50Z"/><path d="M36 48L42 55L50 46M41 49L45 47" fill="none" stroke="#efbc44"/>':''}
 ${q||k?crown:`<path fill="${a}" d="M28 34Q30 18 51 22Q77 12 70 35Q55 30 28 34"/><path fill="${gold}" d="M29 30L67 28L68 33H28Z"/>`}
 <circle cx="54" cy="45" r="2" fill="${gold}"/>
 <path d="M56 70L70 59M51 67L62 56" stroke="white" fill="none"/>
 <path d="M28 49L35 69" stroke="${ink}" stroke-width="3"/><path d="M28 49L35 69" stroke="${gold}"/>
 ${q?`<path fill="${red}" d="M26 41Q29 36 31 43Q38 44 31 48Q31 54 26 49Q19 53 22 46Q17 41 26 41Z"/><circle cx="27" cy="45" r="2.6" fill="${gold}"/>`:'<path fill="#eab646" d="M28 32L32 44L29 51L22 44Z"/>'}
 <path d="M26 63Q24 58 30 59L36 62L32 68Z" fill="${skin}"/>
 </g>`
 return `<g transform="translate(9 0) scale(.82 1)"><rect x="18" y="13" width="64" height="118" fill="#fffbed" stroke="${ink}" stroke-width="1.7"/>${half}<g transform="rotate(180 50 72)">${half}</g></g>`
}
function points(f,s) {
 if(f==='A')return pip(s,50,72,56)
 const n=f==='T'?10:+f
 if(n<=3)return pip(s,50,33,23)+(n===3?pip(s,50,72,23):'')+pip(s,50,111,23,true)
 const rows=n>8?[30,58,86,114]:n>5?[30,72,114]:[30,114]
 let html=rows.map(y=>[31,69].map(x=>pip(s,x,y,21,y>72)).join('')).join('')
 if(n===5||n===9)html+=pip(s,50,72,21)
 if(n===7||n===8||n===10)html+=pip(s,50,n===10?43:51,21)
 if(n===8||n===10)html+=pip(s,50,n===10?101:93,21,true)
 return html
}
export function card(c,cls='',small=false) {
 const [f,s]=c
 const label=f==='T'?'10':f
 const size=small?44:29
 const corner=`<text x="${small?23:14}" y="${size*.91}" text-anchor="middle" fill="currentColor" font-family="Arial,sans-serif" letter-spacing="-1" font-size="${f==='T'?size*.83:size}" font-weight="700">${label}</text>${pip(s,small?23:14,small?58:40,small?30:20)}`
 const shape=small?pip(s,56,101,57):'KQJ'.includes(f)?court(f,s):points(f,s)
 return `<span role="img" aria-label="${cardName(c)}" class="card ${'hd'.includes(s)?'red':''} ${cls}" data-card="${c}"><svg aria-hidden="true" viewBox="0 0 100 144">${shape}${corner}${small?'':'<g transform="rotate(180 50 72)">'+corner+'</g>'}</svg></span>`
}
export function chip(color='#d2a153'){
 return `<svg class="chip" aria-hidden="true" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="${color}"/><circle cx="16" cy="16" r="13" stroke="#fff4d8" stroke-dasharray="5.1 5.11" stroke-width="5.8" fill="none"/><circle cx="16" cy="16" r="9" stroke="#fff0d2" fill="none" stroke-width="1.5"/>${pip("s",16,16,11,false,'#fff5dc')}</svg>`
}
