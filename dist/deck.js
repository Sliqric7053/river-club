// River Club's engraved deck. All type is outlined to keep front/back textures
// identical in SVG, canvas and WebGL, including on devices with no local fonts.
const ranks = {
  A: 'M0 32L9 0H16L25 32H18L16.4 25.3H8.5L6.8 32ZM9.7 20H15L12.3 8Z',
  K: 'M1 0H8V13L17 0H25L14 14L25 32H17L9.7 19L8 21V32H1Z',
  Q: 'M20 28C18 30 15 31 12 31C4 31 0 25 0 15.5C0 5 5 0 12.5 0S25 5 25 15.5Q25 21 22.7 24.5L26 28L22.5 32ZM16 23.8L12 19L15.5 16L18.1 19Q18.6 17 18.5 15.5C18.5 9 16.3 5.3 12.4 5.3S6.5 9 6.5 15.5Q6.5 25.7 12.4 25.7Q15 25.7 16 23.8Z',
  J: 'M6 0H23V21Q23 32 12 32Q1 32 1 20H7.4Q7.4 26.4 12 26.4Q16.4 26.4 16.4 21V5.7H6Z',
  T: 'M0 5Q5 5 6 0H10V32H4.4V10H0ZM14 16C14 3 17 0 23 0S32 3 32 16S29 32 23 32S14 29 14 16ZM19.7 16Q19.7 26.8 23 26.8Q26.3 26.8 26.3 16T23 5.2T19.7 16Z',
  9: 'M2 24H8Q9 27 12 27Q18 27 18.2 17.8Q16 21 11 21C4 21 1 16.5 1 10.8Q1 0 12 0C20 0 24.7 5 24.7 15.4Q24.7 32 12 32Q3 32 2 24ZM7.4 10.7C7.4 18 18 18 18 10.7S7.4 3.5 7.4 10.7Z',
  8: 'M6 14.8C-1 11 1 -0.1 12.5 0C24 0 26 11 19 14.8C28 19 25 32 12.5 32S-3 19 6 14.8ZM8.1 9C8.1 14.6 16.9 14.6 16.9 9S8.1 3.4 8.1 9ZM7.4 22C7.4 28.5 17.6 28.5 17.6 22S7.4 15.5 7.4 22Z',
  7: 'M1 1H24V6Q14 18 13.8 32H6.5Q7 19 17 7H1Z',
  5: 'M4 0H23V5.7H9L8.3 12Q10 10 14 10C27 10 28 32 12 32Q2 32 1 23H7Q8 27 12 27C20 27 19 15 12 15Q9 15 7 18L1.8 17Z',
  4: 'M1 19.5L14 0H20V19.5H24.5V25H20V32H13.8V25H1ZM7.4 19.5H13.8V9Z',
  3: 'M2 9Q2 0 12 0C24 0 26 11 18 15C28 18 25 32 12 32Q1 32 1 22H7Q7 27 12 27C19 27 20 17.7 10 18H9V13H11C18 13 18 5 12 5Q8 5 8 9Z',
  2: 'M1.5 11Q1.5 0 13 0C24 0 27 11 20 18Q16 22 9.5 26H24V32H1Q1 24 11 17C17 12.5 17.6 11 17.6 9Q17.6 5.4 12.6 5.4Q8 5.4 8 11Z'
}
ranks[6] = ranks[9]

const suits = {
  h: 'M0 47C-9 29-48 8-48-18C-48-47-14-55 0-30C14-55 48-47 48-18C48 8 9 29 0 47Z',
  s: 'M0-49C-7-35-47-11-47 12C-47 39-16 42-5 23Q-6 39-19 48H19Q6 39 5 23C16 42 47 39 47 12C47-11 7-35 0-49Z',
  c: 'M-12-5C-37-26-23-50 0-50S37-26 12-5C42-18 59 10 45 26Q25 45 5 20Q6 39 19 48H-19Q-6 39-5 20Q-25 45-45 26C-59 10-42-18-12-5Z',
  d: 'M0-50Q19-17 42 0Q19 17 0 50Q-19 17-42 0Q-19-17 0-50Z'
}
const stops = colors => colors.split(' ').map((color, i, all) =>
  `<stop offset="${i/(all.length-1)}" stop-color="#${color}"/>`).join('')
const shade = (key, colors, direction='x2="0" y2="1"') =>
  `<linearGradient id="@${key}" ${direction}>${stops(colors)}</linearGradient>`
const reverse = body => `<g transform="rotate(180 50 72)">${body}</g>`
const pip = (s, x, y, size, fill='url(#@print)') =>
  `<path d="${suits[s]}" transform="translate(${x} ${y}) scale(${size/100})" fill="${fill}"/>`
const gold = shade('gold','9a521a ffc24f fff5b5 cd7311 854100 fbca52 fff693 c27510','x2=".83" y2=".6"')
const paper = shade('ivory','ffeed2 fff9ee f7ebdc f1dfc9 e5c8a9','x2=".35" y2="1"') +
  `<pattern id="@linen" width="5.6" height="7.5" patternUnits="userSpaceOnUse" patternTransform="rotate(16)">
    <path d="M.6 0V7.5M2 0V6M3.3 4V7.5M4.6 1V5M0 2H5.6M1 6H5" stroke="#673919" opacity=".14" stroke-width=".17"/>
    <path d="M.9 0V7M3.9 1V6M0 2.4H5.6M0 5.7H4" stroke="#fff" opacity=".45" stroke-width=".42"/>
  </pattern>`
const edge = `<rect width="100" height="144" rx="8" fill="url(#@gold)"/>
  <rect x=".65" y=".65" width="98.7" height="142.7" rx="7.6" fill="url(#@ivory)" stroke="#fffae6" stroke-width=".66"/>
  <rect x="2.15" y="2.15" width="95.7" height="139.7" rx="6.1" fill="url(#@linen)" stroke="#b37c3a" stroke-opacity=".46" stroke-width=".42"/>
  <path d="M3 134V10Q3 3 10 3H90" fill="none" stroke="#fffef0" stroke-width=".8" opacity=".85"/>`

// Three two-way portraits share a small set of enamel and gold inks.
const inks = shade('skin','fff5cf ffeacc c78f63 774124','x2=".82" y2=".5"') +
  shade('blue','123d62 06356b 001936 020e23','x2=".65" y2="1"') +
  shade('red','ec311b ab0906 600108')
const fleur = '<path fill="#f3bd44" stroke="none" d="M0-3Q2-2 0 .4C2-2 4 .3 1 1L0 2L-1 1C-4 .3-2-2 0 .4Q-2-2 0-3M-1.6 1.3H1.6V2H-1.6Z"/>'
const leaves = points => points.map(([x,y,a])=>`<g transform="translate(${x} ${y}) rotate(${a})">${fleur}</g>`).join('')
const tiara = `<path fill="url(#@gold)" d="M38 27L32 14L43 20L44 11L52 18L55 10L63 18L66 11L70 19L78 11L74 28Q57 24 38 27Z"/>
  <path fill="url(#@red)" stroke-width=".45" d="M44 21L45 14L50 20ZM53 20L55.5 13L61 20ZM64 20L66 14L69 21Z"/>
  <path d="M37 24Q52 19 75 24M38 25.5Q55 21 74 25.5" fill="none" stroke-width=".55"/>
  <g fill="#690c04" stroke-width=".32"><circle cx="42" cy="24" r=".9"/><circle cx="47" cy="23" r=".9"/><circle cx="64" cy="23" r=".9"/><circle cx="70" cy="24" r=".9"/></g>
  <path fill="#07457a" d="M51.8 22.7L55 19.5L58.2 22.7L55 25.2Z" stroke-width=".64"/>`
const cap = `<path fill="url(#@red)" d="M37 27Q26 23 39 18Q62 4 76 17Q85 24 70 29Z"/>
  <path fill="url(#@gold)" d="M36 28Q59 23 71 30L73 25Q54 18 35 25Z"/>
  <path fill="#fff3cd" d="M64 24Q64 9 81 10Q79 19 64 24Z"/><path d="M65 24L77 13"/>`
const profile = `<path fill="url(#@skin)" d="M40 26Q37 30 39 34Q38 36 35.5 39Q34.7 40 38 40.1L37.8 41.5L39 42.1L38.3 43.1L39.5 44Q37.6 49.5 47.6 47.2L48 52L35 64L54 61L65 54Q53 47 60 33L53 24Z"/>
  <path stroke="none" fill="#c38868" d="M47.7 47Q55 44 57 40Q54 46 48 50Z"/>
  <path fill="#201011" stroke-width=".2" d="M39.2 32Q41 27.1 49 32Q42 29.7 39.2 32Z"/>
  <path fill="#fffbe7" stroke-width=".52" d="M39.9 35Q42 31 47 34Q43 37 39.9 35Z"/>
  <circle cx="42" cy="34.2" r="1.25" fill="#170d0a" stroke="none"/><circle cx="41.7" cy="33.9" r=".28" fill="#fff" stroke="none"/>
  <path d="M39.8 34.7Q42 31.7 46 33.3L48.8 32.7L46.9 34.4Q43 32.4 39.8 34.7" stroke-width=".33"/>
  <path d="M37.7 40Q38.6 39.1 40 39.7M44 47.7Q50 47 54 43.5" stroke-width=".45" fill="none"/>
  <path fill="#b80d13" stroke-width=".28" d="M37.4 41.7L39.5 41.2L42.6 41.9L39 43.6L38.1 43L39 42.4Z"/>`
const beard = `<path fill="#241811" d="M37.6 41Q40 38.6 46 41Q53 42 53 33L59 42Q53 56 41 59Q34 52 38 45Q45 50 47 44L40 41.3Z"/>
  <path fill="none" stroke="#d49638" stroke-width=".6" d="M39 47Q37 52 41 55M48 44Q48 50 41 52M54 43Q53 50 43 56"/>`
const veil = `<path fill="url(#@red)" d="M51 25L73 26L81 42V65L63 48Z"/>
  <path fill="url(#@blue)" d="M48 25Q65 55 81 60V49Q69 40 66 25ZM49 26Q63 43 81 49V58Q65 54 49 26Z"/>
  <path fill="none" stroke="url(#@gold)" stroke-width=".9" d="M49 25Q65 53 81 58M54 25Q70 46 81 48M61 25Q73 43 81 46M69 27L80 43"/>
  ${leaves([[56,32,-40],[61,39,-40],[67,45,-40],[73,50,-40],[79,53,-40]])}`
const hair = `<path fill="#25181a" d="M52 26L69 25Q79 32 72 39Q77 50 80 50C79 57 70 60 67 52Q56 54 56 43Z"/>
  <path fill="none" stroke="#c28c37" stroke-width=".65" d="M59 27Q61 32 60 40T67 49T73 51M63 27Q68 29 65 39Q63 47 69 47T76 51M69 27Q73 32 69 39T74 45"/>
  <circle cx="56" cy="39" r="2" fill="url(#@gold)"/>`
const robes = `<path fill="url(#@red)" d="M19 62Q27 50 47 52L35 61L58 52Q70 48 81 57V72H19Z"/>
  <path fill="url(#@blue)" d="M19 65Q37 71 70 53L64 72H19ZM67 63L81 55V72H73Z"/>
  <path fill="url(#@gold)" d="M45 51L57 47L60 51L47 54ZM28 66L61 50L70 53Q49 56 39 67ZM49 72Q55 59 68 53Q60 64 59 72Z"/>
  <path d="M19 63Q45 66 54 72M19 68Q30 69 35 72M62 65L81 57M65 68L81 61" stroke="#ffcd53" stroke-width="1" fill="none"/>
  <path d="M28 66L60 52M53 71L64 56M66 70L81 64" fill="none" stroke="#ffc658" stroke-width=".6"/>
  <path d="M46 51L56 48.5M20 64Q34 65 49 71" fill="none" stroke="#4b1a08" stroke-dasharray="1 1.5" stroke-width="1.6"/>
  ${leaves([[25,60,25],[33,56,35],[48,64,5],[74,55,80],[74,68,65]])}`

function portrait(rank,suit) {
  const q = rank==='Q', k = rank==='K'
  const scarlet = 'hd'.includes(suit)
  const mantle = q ? veil.replace('url(#@red)',scarlet?'url(#@blue)':'url(#@red)') : hair
  const crown = (q||k ? tiara : cap)
    .replace('#07457a', scarlet?'#c20d14':'#07457a')
    .replace('url(#@red)', suit==='s'||suit==='c'?'url(#@blue)':'url(#@red)')
  const garment = 'dc'.includes(suit)
    ? robes.replace('url(#@blue)','url(#@ruby)').replace('url(#@red)','url(#@blue)').replace('url(#@ruby)','url(#@red)')
    : robes
  const ribbon = `<path d="M19 63Q50 66 68 85Q51 72 19 68Z" fill="url(#@gold)" stroke="#180d06"/>
    <path d="M21 65.5Q37 67 46 72" fill="none" stroke="#291305" stroke-width="1.5" stroke-dasharray="1.3 1.6"/>
    <path d="M23 65.8L26 64.5L29 66.7L26 68.7Z" stroke="#190d07" stroke-width=".58" fill="url(#@blue)"/>`
  const half = '<use xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#@court"/>'
  const head = `<g id="@court" stroke="#140e0b" stroke-width=".87" stroke-linejoin="round" fill="#150e09">
    <path d="M38 27L56 26L67 54H31Q39 47 38 27Z" fill="url(#@blue)"/>
    ${profile}${mantle}${garment}${k ? beard : ''}${crown}
    ${pip(suit,55,22.4,3.8,'#ffc752')}
  </g>`
  return `<defs>${inks}${head}</defs>
    <path d="M31 10H81V82M69 134H19V62" fill="none" stroke="#171108" stroke-width=".85"/>
    ${half}${reverse(half)}
    <path d="M19 72H81" stroke="#120b06" stroke-width="1.1"/>
    ${ribbon}${reverse(ribbon)}
    <path d="M44 72L50 67L56 72L50 77Z" fill="url(#@gold)" stroke="#2b160a"/>
    ${pip(suit,50,72,6,'#281206')}`
}

function back() {
  const trim = `<g stroke="url(#@gold)" fill="none" stroke-width="1.3">
    <path d="M7 28Q28 21 33 7L51 19L67 7Q76 23 93 28L70 41L50 18L30 41ZM7 72L27 17L50 34L73 17L93 72"/>
    <path d="M7 43L43 7M57 7L93 43M11 8Q9 25 25 22Q27 11 11 8ZM89 8Q91 25 75 22Q73 11 89 8Z"/>
    <path d="M50 10V47M13 21L31 57M87 21L69 57M8 32L32 64M92 32L68 64" stroke-width=".65"/>
  </g>`
  return `<defs>${gold}${inks}</defs>
    <rect width="100" height="144" rx="8" fill="url(#@gold)"/>
    <rect x="3" y="3" width="94" height="138" rx="6" fill="url(#@blue)"/>
    <rect x="7" y="7" width="86" height="130" rx="4" fill="none" stroke="url(#@gold)" stroke-width="1.6"/>
    ${trim}${reverse(trim)}
    <circle cx="50" cy="72" r="31" fill="#031430" stroke="url(#@gold)" stroke-width="2"/>
    <circle cx="50" cy="72" r="27" fill="none" stroke="#fdc660" stroke-width=".65"/>
    ${pip('s',50,72,42,'url(#@gold)')}<path fill="#08213a" d="M50 59L36 73Q47 67 50 78Q53 67 64 73Z"/>`
}

function front(code) {
  const [rank,suit] = code, royal = 'QJK'.includes(rank)
  const print = shade('print', 'hd'.includes(suit) ? 'fa3424 bc0e0e 860006' : '34302d 151413 070605')
  const transform = royal ? 'translate(7 5) scale(.93 .84)' :
    rank==='T' ? 'translate(6 7) scale(1.02 1.12)' : 'translate(8 7) scale(1.17 1.12)'
  const mark = `<g transform="${transform}"><path transform="${rank==='6'?'rotate(180 12.5 16)':'translate(0)'}" d="${ranks[rank]}" fill="url(#@print)" fill-rule="evenodd"/></g>` +
    (royal ? pip(suit,18.5,44,23) : pip(suit,22.5,60,30))
  return `<defs>${gold}${paper}${print}</defs>${edge}${mark}${royal ?
    portrait(rank,suit)+reverse(mark) : pip(suit,58,98,rank==='A'?62:56)}`
}

// Supply an instance suffix when several copies share an inline SVG document.
export function face(code, instance='', scale=3) {
  if(![3,5].includes(scale)) throw new RangeError('Unknown card scale')
  if(code!=null && !/^[2-9TJQKA][shdc]$/.test(code)) throw new RangeError('Unknown card')
  const ns = 'rc'+(code||'back')+String(instance).replace(/[^a-zA-Z0-9_-]/g,'')+'-'
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${100*scale}" height="${144*scale}" viewBox="0 0 100 144">${(code?front(code):back()).replaceAll('@',ns)}</svg>`
}
