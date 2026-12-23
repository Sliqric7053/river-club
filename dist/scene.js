// Orthographic stage coordinates with local perspective per bent card.
// The renderer sees the two hero cards and the exposed board only.
import {face} from './deck.js'

// One clock for movement and sound. Index is relative to the newly dealt group.
export function dealTiming(hero,index,fast){
 const delay=(hero?50+115*index:100*index)*(fast ? .45 : 1)
 const duration=fast?280:600
 return {delay,duration,impact:delay+duration*.82}
}

const vertex = `
attribute vec3 aPoint;
attribute vec3 aNormal;
attribute float aSurface;
uniform vec2 uSize;
uniform vec4 uPose;   // centre in CSS pixels, width, paint order
uniform vec4 uTurn;   // sine and cosine of x and y
uniform mediump vec4 uLift; // sine and cosine of z, height off felt, shadow strength
uniform mediump vec4 uPaper; // flex, motion, weave visibility, foil
varying mediump vec3 vLocal;
varying mediump vec3 vNormal;
varying mediump float vSurface;
vec3 orient(vec3 p) {
  p.yz = mat2(uTurn.y,uTurn.x,-uTurn.x,uTurn.y) * p.yz;
  p.xz = mat2(uTurn.w,-uTurn.z,uTurn.z,uTurn.w) * p.xz;
  p.xy = mat2(uLift.y,uLift.x,-uLift.x,uLift.y) * p.xy;
  // View the felt from slightly above the player's shoulder.
  p.yz = mat2(.9798,.2,-.2,.9798) * p.yz;
  return p;
}
void main() {
  vec3 p = aPoint;
  vLocal = aPoint;
  vSurface = aSurface;
  float w = 1.0;
  if (aSurface > 1.5) {
    // The projected silhouette narrows during a flip. Bound its penumbra
    // above zero so that the shadow has finite width even when edge-on.
    p.xy *= vec2(.18+.82*abs(uTurn.w),.96*abs(uTurn.y));
    p.xy = mat2(uLift.y,uLift.x,-uLift.x,uLift.y) * p.xy;
    p.xy += vec2(.17,.48) * uLift.z + vec2(.012,.036);
    p.x += uTurn.z * uLift.z * .065;
    p.z = -1.0;
    vNormal = vec3(0.,0.,1.);
    vLocal.z = uTurn.x * uTurn.w * aPoint.y - uTurn.z * aPoint.x;
  } else {
    // Flex the stock about the middle and rotate the surface normal by
    // the local slope. Matching strip vertices keep both bevels watertight.
    float slope = 2.0 * uPaper.x * p.y;
    p.y -= slope*p.z;
    p.z += uPaper.x*(p.y*p.y-.17);
    vec3 n = aNormal;
    n.yz = mat2(1.,slope,-slope,1.)*n.yz;
    vNormal = orient(n);
    p = orient(p);
    w -= p.z * .115;
  }
  vec2 xy = (uPose.xy*w + p.xy*uPose.z) / uSize;
  gl_Position = vec4(2.0*xy.x-w, w-2.0*xy.y, (uPose.w-.064*p.z)*w, w);
}`

const fragment = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uFace;
uniform sampler2D uBack;
uniform vec4 uLight; // opacity, highlight, dim, lift
uniform mediump vec4 uLift;
uniform mediump vec4 uPaper;
varying mediump vec3 vLocal;
varying mediump vec3 vNormal;
varying mediump float vSurface;
void main() {
  vec2 xy = vLocal.xy;
  vec2 q = abs(xy) - vec2(.42,.64);
  float edge = length(max(q,0.0)) + min(max(q.x,q.y),0.0) - .08;
  if (vSurface > 1.5) {
    float gap = clamp(uLift.z*(1.+1.3*vLocal.z),0.,.56);
    float core = 1.-smoothstep(-.032,.04+gap*.1,edge);
    float penumbra = 1.-smoothstep(-.06,.14+.52*gap,edge);
    float alpha = uLift.w*mix(.48*core+.52*penumbra,penumbra,clamp(gap*3.,0.,1.));
    float halo = uLight.y*(1.-smoothstep(-.02,.125,edge))*.45;
    vec3 shadow = mix(vec3(.002,.006,.02)*alpha,vec3(1.,.55,.105),halo);
    gl_FragColor = uLight.x*vec4(shadow,alpha+halo*(1.-alpha));
    return;
  }
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(vec3(-xy*.35,1.));
  vec3 key = normalize(vec3(-.32,-.47,1.));
  vec3 r = reflect(-eye,n);
  float facing = clamp(dot(eye,n),0.,1.);
  float rim = pow(1.-facing,3.);
  vec3 rgb;
  if (abs(vSurface)<.5) {
    // Polished lip over a cut paper core, with a thin dark bond line.
    float t = abs(vLocal.z);
    float rail = .5+.5*cos(r.x*6.4+r.y*3.1+xy.x*8.6+uPaper.y);
    float glint = pow(rail,10.);
    vec3 gold = vec3(1.,.644,.254)*(.47+.26*n.z+.24*rail+.48*glint);
    gold += vec3(.38,.51,.48)*glint+vec3(.2,.52,.65)*rim;
    gold *= .66+.34*smoothstep(-.6,.1,n.z);
    vec3 core = mix(vec3(.25,.136,.07),vec3(.84,.71,.49),smoothstep(.0,.009,t));
    rgb = mix(core,gold,smoothstep(.011,.019,t));
  } else {
    // The active 500x720 rectangle has square texels. Zero padding keeps
    // the WebGL 1 mip chain power-of-two without stretching the engraving.
    vec2 uv = vec2(.5)+vec2(xy.x*500./512.,xy.y*500./1024.);
    vec4 ink;
    if(vSurface>0.) ink = texture2D(uFace,uv,-.64);
    else ink = texture2D(uBack,vec2(1.-uv.x,uv.y),-.64);
    vec3 stock = vSurface>0.?vec3(1.,.94,.83):vec3(.025,.095,.15);
    rgb = mix(stock,ink.rgb,ink.a);
    // Diffuse paper with raised linen and a satin varnish. Fade the
    // micro-normal below its sampling limit on smaller board cards.
    vec2 fibre = sin(mat2(374.,92.,-96.,368.)*xy)*uPaper.z;
    vec3 grain = normalize(n+.022*vec3(fibre,0.));
    float sheen = pow(max(dot(grain,normalize(key+eye)),0.),72.);
    float strip = 1.-smoothstep(.015,.22,abs(r.x+.34*r.y+.64));
    float foil = smoothstep(.19,.42,rgb.r-rgb.b)*smoothstep(.16,.42,rgb.g-rgb.b);
    float print = smoothstep(.12,.67,dot(rgb,vec3(.28,.64,.08)));
    rgb *= .72+.268*max(dot(grain,key),0.)+.012*fibre.x*fibre.y;
    rgb += vec3(1.,.946,.855)*(.047*sheen+.043*strip)*(.23+.77*print)*(1.+uLight.w);
    rgb += vec3(1.,.83,.41)*foil*uPaper.w*(.14*strip+.11*sheen);
    rgb += vec3(.15,.55,.88)*rim*.34;
    float glow = smoothstep(-.046,-.016,edge);
    rgb = mix(rgb,vec3(1.,.79,.32),uLight.y*glow*.92);
    float rank = 1.-smoothstep(.13,.26,length(xy+vec2(.298,.50)));
    rgb *= mix(vec3(1.),vec3(1.12,.96,.72),rank*uLight.y);
  }
  rgb *= 1.-.49*uLight.z;
  gl_FragColor = vec4(min(vec3(1.),rgb)*uLight.x,uLight.x);
}`

// Paired vertices across each row follow the curved stock. Both faces have
// their own winding, and each side includes a cut edge and two rolled bevels.
function solid(){
 const vertices=[],indices=[]
 function point(x,y,z,nx,ny,nz,surface){
  vertices.push(x,y,z,nx,ny,nz,surface)
  return vertices.length/7-1
 }
 for(const [x,y] of [[-.94,-1.16],[.94,-1.16],[.94,1.16],[-.94,1.16]])point(x,y,0,0,0,1,2)
 indices.push(0,1,2,2,3,0)
 const rows=[]
 for(let i=-8;i<=0;i++)rows.push([-.64,i*Math.PI/16])
 for(let i=-5;i<=5;i++)rows.push([.64*i/6,0])
 for(let i=0;i<=8;i++)rows.push([.64,i*Math.PI/16])
 const strip=(r,z,n,h,kind)=>rows.map(([cy,a])=>{
  const c=Math.cos(a),s=Math.sin(a)
  return [-1,1].map(side=>point(side*(.42+r*c),cy+r*s,z,side*n*c,n*s,h,kind))
 })
 for(const sign of [1,-1]){
  const face=strip(.069,.028*sign,0,sign,sign)
  for(let i=1;i<face.length;i++){
   const [a,b]=face[i-1],[c,d]=face[i]
   if(sign===1)indices.push(a,b,d,d,c,a)
   else indices.push(a,d,b,d,a,c)
  }
 }
 let last
 for(const [r,z,n,h] of [[.069,.028,.13,.99],[.077,.025,.7,.7],[.08,.017,1,0],[.08,-.017,1,0],[.077,-.025,.7,-.7],[.069,-.028,.13,-.99]]){
  const pair=strip(r,z,n,h,0)
  const next=pair.map(row=>row[1]).concat(pair.reverse().map(row=>row[0]))
  if(last)for(let a=0;a<next.length;a++){
   const b=(a+1)%next.length
   indices.push(last[a],next[a],next[b],next[b],last[b],last[a])
  }
  last=next
 }
 return {vertices:new Float32Array(vertices),indices:new Uint16Array(indices)}
}

function setup(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,stencil:false,powerPreference:'low-power'})
 if(!gl)return null
 const program=gl.createProgram()
 for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(kind)
  gl.shaderSource(shader,source)
  gl.compileShader(shader)
  gl.attachShader(program,shader)
  gl.deleteShader(shader)
 }
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
  gl.deleteProgram(program)
  return null
 }
 gl.useProgram(program)
 const {vertices,indices}=solid()
 for(const [kind,data] of [[gl.ARRAY_BUFFER,vertices],[gl.ELEMENT_ARRAY_BUFFER,indices]]){
  gl.bindBuffer(kind,gl.createBuffer())
  gl.bufferData(kind,data,gl.STATIC_DRAW)
 }
 for(const [name,n,index] of [['aPoint',3,0],['aNormal',3,3],['aSurface',1,6]]){
  const loc=gl.getAttribLocation(program,name)
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc,n,gl.FLOAT,false,28,4*index)
 }
 const u={}
 for(const name of ['Size','Pose','Turn','Lift','Light','Paper','Face','Back'])u[name]=gl.getUniformLocation(program,'u'+name)
 gl.uniform1i(u.Face,0)
 gl.uniform1i(u.Back,1)
 gl.frontFace(gl.CW)
 gl.enable(gl.CULL_FACE)
 gl.enable(gl.DEPTH_TEST)
 gl.depthFunc(gl.LEQUAL)
 gl.enable(gl.BLEND)
 gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
 gl.clearColor(0,0,0,0)
 const aniso=gl.getExtension('EXT_texture_filter_anisotropic')
 const taps=aniso?Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1
 Object.assign(canvas.dataset,{
  antialias:String(!!gl.getContextAttributes()?.antialias),anisotropy:String(taps),
  cardPixels:'500x720',triangles:String(indices.length/3)
 })
 return {gl,canvas,u,count:indices.length,cache:new Map(),samples:[],quality:1,aniso,taps}
}

function texture(renderer,code){
 const {cache,gl}=renderer
 if(cache.has(code)){
  const entry=cache.get(code)
  cache.delete(code)
  cache.set(code,entry)
  return entry
 }
 const entry={id:null}
 cache.set(code,entry)
 entry.ready=new Promise((resolve,reject)=>{
  const image=new Image()
  image.onload=()=>{
   if(renderer!==gpu||cache.get(code)!==entry)return resolve()
   let id
   try{
    // One temporary power-of-two raster allows inexpensive trilinear minification
    // on WebGL 1. Only a small, bounded LRU of the active cards stays resident.
    const paper=document.createElement('canvas')
    paper.width=512
    paper.height=1024
    paper.getContext('2d').drawImage(image,6,152)
    id=gl.createTexture()
    if(!id)throw Error('No card texture')
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D,id)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,paper)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    if(renderer.taps>1)gl.texParameterf(gl.TEXTURE_2D,renderer.aniso.TEXTURE_MAX_ANISOTROPY_EXT,renderer.taps)
    gl.generateMipmap(gl.TEXTURE_2D)
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL texture unavailable')
    entry.id=id
    resolve()
   }catch(error){if(id)gl.deleteTexture(id);cache.delete(code);reject(error)}
  }
  image.onerror=()=>{
   if(renderer!==gpu||cache.get(code)!==entry)return resolve()
   cache.delete(code)
   reject(Error('Card artwork unavailable'))
  }
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(face(code,'',5))
 })
 // Eight mipmapped RGBA8 textures cover all visible faces and one back (21.34 MiB).
 if(cache.size>8){
  const oldest=cache.keys().next().value
  const {id}=cache.get(oldest)
  if(id)gl.deleteTexture(id)
  cache.delete(oldest)
 }
 return entry
}

let gpu,canvas,scene,frame=0,disabled=false
const clamp=n=>Math.max(0,Math.min(1,n))
const ease=n=>n*n*(3-2*n)
const mix=(a,b,t)=>a+(b-a)*t

function resize(s,animate){
 const {width,height}=s
 // At 1x, supersample the print. Preserve native 3x detail on phones.
 // The motion budget never limits the final settled frame.
 const full=Math.min(Math.max(1.75,globalThis.devicePixelRatio||1),3,Math.sqrt(3100000/(width*height)))
 const ratio=animate?Math.min(full,Math.max(1.42,full*gpu.quality)):full
 if(s.scale===ratio)return ratio
 s.scale=ratio
 const w=Math.round(width*ratio),h=Math.round(height*ratio)
 if(canvas.width!==w||canvas.height!==h){
  canvas.width=w;canvas.height=h
 }
 canvas.dataset.renderScale=ratio.toFixed(2)
 gpu.gl.viewport(0,0,w,h)
 gpu.gl.uniform2f(gpu.u.Size,width,height)
 return ratio
}

// Only adjacent animation frames count. Report slow frames as well as fast
// ones, excluding time spent asleep or in a background tab.
function sample(s,now,animate){
 if(s.last!=null&&now>s.last&&!document.hidden)gpu.samples.push(now-s.last)
 s.last=animate&&!document.hidden?now:null
 if(gpu.samples.length<16)return
 const times=gpu.samples.splice(0).sort((a,b)=>a-b)
 const median=(times[7]+times[8])/2
 const mean=times.reduce((a,b)=>a+b)/times.length
 const data=canvas.dataset
 data.frameMs=median.toFixed(1)
 data.motionFps=(1000/mean).toFixed(1)
 data.worstFrameMs=times.at(-1).toFixed(1)
 data.sampleCount=String((Number(data.sampleCount)||0)+times.length)
 if(median>21.5)gpu.quality=Math.max(.5,gpu.quality*.79)
 else if(median<17.5)gpu.quality=Math.min(1,gpu.quality+.08)
}

function render(now){
 frame=0
 const s=scene
 if(!s?.ready||!s.node.isConnected||!gpu)return
 const {gl,u,cache}=gpu
 if(gl.isContextLost())return
 const hold=s.hold
 const t=s.static?1:clamp((now-hold.time)/160)
 hold.lift=mix(hold.from,+hold.enabled,ease(t))
 const response=1-Math.exp(-Math.max(0,now-hold.updated)/29)
 hold.updated=now
 // Smooth successive pointer events at any frame rate, then sleep at rest.
 const step=(v,to)=>Math.abs((v-to)*(1-response))<.005?to:mix(v,to,response)
 hold.x=step(hold.x,hold.dx)
 hold.y=step(hold.y,hold.dy)
 const animate=t<1||hold.x!==hold.dx||hold.y!==hold.dy||
  s.travel.some(tr=>tr&&now<tr.at+tr.duration)||s.cards.some(c=>now<c.changed+200)
 sample(s,now,animate)
 const ratio=resize(s,animate)
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 gl.activeTexture(gl.TEXTURE1)
 gl.bindTexture(gl.TEXTURE_2D,cache.get(null).id)
 gl.activeTexture(gl.TEXTURE0)
 s.cards.forEach((card,i)=>{
  const travel=s.travel[i]
  const p=travel?clamp((now-travel.at)/travel.duration):1
  const lit=mix(card.previous,+!!card.lit,ease(clamp((now-card.changed)/200)))
  card.light=lit
  if(!p)return
  // Leave the dealer quickly, turn at the apex, touch the felt at 82%,
  // then absorb the impact with one short, damped flex of the stock.
  const air=clamp(p/.82),land=clamp((p-.82)/.18)
  const move=1-Math.pow(1-p,2.52)
  const arc=4*air*(1-air)
  const flip=ease(clamp((p-.25)/.56))
  const settle=Math.sin(Math.PI*land)*Math.pow(1-land,2)
  const side=card.x<s.width/2?-1:1
  const inspect=card.hero?hold.lift:0
  const high=inspect*(s.board?.29:.38)+lit*.06*(1-inspect)
  const w=card.w*(1+high+.045*arc-.027*settle)*mix(.36,1,move)
  const x=card.x+(card.x-s.width/2)*inspect*.47
  const y=card.y-card.w*(inspect*(s.board?.022:.21)+lit*.065*(1-inspect))
  const px=mix(s.dealer.x,x,move)+arc*side*w*.17
  const py=mix(s.dealer.y,y,move)-arc*w*.35-settle*w*.026
  const pitch=(card.hero ? .062 : .098)+.27*arc-.098*settle-inspect*.115+hold.y*inspect*.34
  const yaw=side*((1-flip)*Math.PI+.074*settle+.056*inspect)+hold.x*inspect*.46
  const twist=card.angle*Math.PI/180*(1-inspect*.6)+side*((1-move)*.34+.1*arc-.024*settle)
  const opacity=clamp(p*6)*(card.hero&&s.fold ? .38 : 1)
  const depth=arc*.56+.05*settle+high
  const flex=.132*arc-.133*settle+inspect*(.064+.052*hold.y)
  gl.uniform4f(u.Pose,px,py,w,.79-i*.19)
  gl.uniform4f(u.Turn,Math.sin(pitch),Math.cos(pitch),Math.sin(yaw),Math.cos(yaw))
  gl.uniform4f(u.Lift,Math.sin(twist),Math.cos(twist),depth,.68-.33*clamp(depth*2))
  gl.uniform4f(u.Light,opacity,lit,+!!card.dim,inspect)
  gl.uniform4f(u.Paper,flex,hold.x*inspect*side+arc,clamp((w*ratio-105)/120),card.hero?1:.7)
  gl.bindTexture(gl.TEXTURE_2D,cache.get(card.c).id)
  gl.drawElements(gl.TRIANGLES,gpu.count,gl.UNSIGNED_SHORT,0)
 })
 if(animate)schedule()
}

function fallback(s){
 if(!s||s!==scene)return
 s.ready=false
 s.node.classList.remove('live3d')
 canvas?.remove()
}

function draw(now){
 try{render(now)}catch{fallback(scene)}
}
function schedule(){
 if(!frame)frame=requestAnimationFrame(draw)
}
function attach(s){
 if(s!==scene||!gpu||!s.node.isConnected||gpu.gl.isContextLost())return
 if(s.assets.some(a=>!a.id))return
 s.ready=true
 if(canvas.parentElement!==s.node)s.node.append(canvas)
 draw(performance.now())
 if(s.ready)s.node.classList.add('live3d')
}

function initialise(){
 canvas=document.createElement('canvas')
 canvas.className='scene3d'
 canvas.setAttribute('aria-hidden','true')
 canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
 document.addEventListener?.('visibilitychange',()=>{
  if(scene)scene.last=null
 })
 canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  fallback(scene)
  gpu=null
 })
 canvas.addEventListener('webglcontextrestored',()=>{
  try{
   gpu=setup(canvas)
   if(gpu&&scene)mountScene(scene.node,{...scene.options,start:false,dealt:false})
  }catch{fallback(scene)}
 })
 gpu=setup(canvas)
 disabled=!gpu
}

export function mountScene(node,options){
 if(disabled||!node?.append||typeof requestAnimationFrame!=='function'||typeof Image!=='function')return
 if(frame){cancelAnimationFrame(frame);frame=0}
 const previous=scene
 node.classList.remove('live3d')
 const width=node.clientWidth,height=node.clientHeight
 if(!width||!height||!options?.cards?.length){scene=null;canvas?.remove();return}
 const now=performance.now()
 const {start,dealt,from=0,fast,reduced,skip}=options
 const instant=!!(reduced||skip)
 const s=scene={
  node,options,width,height,static:instant,ready:false,fold:!!options.fold,
  board:options.cards.some(card=>!card.hero),
  dealer:options.dealer||{x:width/2,y:height*.15},
  hold:{from:0,lift:0,enabled:false,time:now-200,x:0,y:0,dx:0,dy:0,updated:now},travel:[]
 }
 s.cards=options.cards.map((card,i)=>{
  const oldIndex=previous?.cards.findIndex(other=>other.hero===card.hero&&other.c===card.c)
  const old=previous?.cards[oldIndex]
  const same=!!old&&!start
  if(!instant){
   if(same&&previous.travel[oldIndex])s.travel[i]=previous.travel[oldIndex]
   else if((card.hero&&start)||(!card.hero&&dealt&&i>=from)){
    const {delay,duration}=dealTiming(card.hero,card.hero?+(card.x>width/2):i-from,fast)
    s.travel[i]={at:now+delay,duration}
   }
  }
  const moving=same&&!instant&&old.light!==undefined&&old.light!==+!!card.lit
  return {...card,previous:moving?old.light:+!!card.lit,changed:moving?now:now-220}
 })
 try{
  if(!canvas)initialise()
  if(!gpu)return
  s.assets=[null,...s.cards.map(c=>c.c)].map(code=>texture(gpu,code))
  if(s.assets.every(asset=>asset.id))attach(s)
  else Promise.all(s.assets.map(asset=>asset.ready)).then(()=>attach(s)).catch(()=>fallback(s))
 }catch{fallback(s)}
}

export function inspectScene(enabled,dx=0,dy=0){
 if(!scene)return
 const {hold}=scene
 const now=performance.now()
 if(hold.enabled!==enabled){
  hold.from=hold.lift
  hold.time=now
  hold.enabled=enabled
 }
 // Drag changes the target normal without restarting the 160 ms lift.
 hold.dx=enabled&&!scene.static?Math.max(-1,Math.min(1,dx)):0
 hold.dy=enabled&&!scene.static?Math.max(-1,Math.min(1,dy)):0
 if(!frame)hold.updated=now
 if(scene.ready)schedule()
}
