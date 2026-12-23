// Isolated QA mode. No page hooks, permissions or frame loop in normal play.
let session=null
function pause(){
 if(!session)return
 if(session.frame)cancelAnimationFrame(session.frame)
 session.frame=0
 session.last=null
 session.until=0
 session.pending.length=0
}
function frame(time){
 if(!session)return
 if(document.hidden){pause();return}
 // Count the first wait after every render separately. It may include
 // synchronous UI work before the first pair of animation timestamps.
 const now=performance.now()
 for(const event of session.pending)session.waits.push(now-event)
 session.pending.length=0
 if(session.last!==null&&time>session.last)session.samples.push(time-session.last)
 session.last=time
 if(time<session.until)session.frame=requestAnimationFrame(frame)
 else pause()
}
export function measure(ms=850){
 if(!session||document.hidden||!(ms>0))return
 const now=performance.now()
 session.pending.push(now)
 session.until=Math.max(session.until,now+ms)
 if(!session.frame)session.frame=requestAnimationFrame(frame)
}
function report({samples,waits}){
 if(!samples.length)return 'No frame intervals sampled during motion.'
 const times=samples.sort((a,b)=>a-b),n=times.length
 const seconds=times.reduce((a,b)=>a+b,0)/1000
 const percentile=p=>times[Math.ceil(n*p)-1].toFixed(1)+' ms'
 const first=waits.sort((a,b)=>a-b)[Math.ceil(waits.length*.95)-1]
 return (n/seconds).toFixed(1)+' fps average · '+percentile(.5)+' median · '+percentile(.95)+' p95 · '+
  n+' frame intervals over '+seconds.toFixed(2)+' s in motion windows at '+innerWidth+' × '+innerHeight+
  ' CSS pixels. Event to next frame callback took '+first.toFixed(1)+' ms at p95 across '+waits.length+' events.'
}
const describe=error=>[error.name,error.message].filter(Boolean).join(' — ')||String(error)
function recorderFor(stream){
 const audio=stream.getAudioTracks().length>0
 const kinds=[audio?'video/webm;codecs=vp9,opus':'video/webm;codecs=vp9','video/mp4','video/webm']
 const mimeType=kinds.find(type=>MediaRecorder.isTypeSupported?.(type))
 return new MediaRecorder(stream,{...(mimeType?{mimeType}:{}),videoBitsPerSecond:6000000})
}

export function studio(start){
 const media=navigator.mediaDevices
 const unsupported=!media?.getDisplayMedia?'This page has no getDisplayMedia support.':
  !globalThis.MediaRecorder?'This page has no MediaRecorder support.':''
 const dialog=document.createElement('dialog'),stop=document.createElement('button')
 dialog.className='rcStudio'
 dialog.setAttribute('aria-labelledby','studioTitle')
 dialog.innerHTML='<h2 id="studioTitle">River Club studio</h2>'+
  '<p>Choose this game tab and enable tab audio in the browser picker. Recording stays on this device. Use Stop or Shift + S to finish.</p>'+
  '<p class="studioStatus" role="status"></p><p class="studioStats"></p>'+
  '<label><input type="checkbox" autocomplete="off">Play game sounds in this test</label>'+
  '<a hidden>Download recording</a><button type="button" class="primary">Record this tab</button>'+
  '<button type="button" class="secondary">Play without recording</button>'
 const title=dialog.querySelector('h2'),status=dialog.querySelector('.studioStatus')
 const stats=dialog.querySelector('.studioStats'),download=dialog.querySelector('a')
 const record=dialog.querySelector('.primary'),play=dialog.querySelector('.secondary')
 const sound=dialog.querySelector('input')
 status.textContent=unsupported
 record.disabled=!!unsupported
 stop.type='button'
 stop.className='rcStudioStop'
 stop.setAttribute('aria-keyshortcuts','Shift+S')
 stop.hidden=true
 document.body.append(dialog,stop)
 let stream,recorder,url,handle,message='',chunks=[],busy=false

 function release(){
  stream?.getTracks().forEach(track=>track.stop())
  stream=null
  if(handle){
   try{media.setCaptureHandleConfig({})}catch{/* Page leaving. */}
   handle=null
  }
 }
 function discard(){
  if(url)URL.revokeObjectURL(url)
  url=null
  download.hidden=true
  download.removeAttribute('href')
 }
 function finish(){
  release()
  stop.hidden=true
  if(!session)return
  pause()
  stats.textContent=report(session)
  session=null
  title.textContent='Motion results'
  if(recorder){
   const mime=recorder.mimeType||chunks[0]?.type||'video/webm'
   if(chunks.length){
    const movie=new Blob(chunks,{type:mime})
    url=URL.createObjectURL(movie)
    download.href=url
    download.download='River-Club-3-Gameplay.'+(mime.includes('mp4')?'mp4':'webm')
    download.hidden=false
    download.click()
   }else if(!message)message='MediaRecorder returned no video data.'
   chunks=[]
   recorder=null
  }
  status.textContent=message||unsupported
  play.textContent='Test again without recording'
  dialog.showModal()
 }
 function end(){
  if(!session||stop.disabled)return
  stop.disabled=true
  pause()
  if(!recorder){finish();return}
  // The final dataavailable precedes the stop event, even if the share
  // was ended with the browser's own Stop sharing control.
  if(recorder.state!=='inactive')recorder.stop()
  release()
 }
 function begin(){
  discard()
  dialog.close()
  stop.disabled=false
  stop.hidden=false
  stop.textContent=recorder?'Stop':'Results'
  stop.setAttribute('aria-label',recorder?'Stop recording':'Show motion results')
  session={until:0,last:null,frame:0,samples:[],pending:[],waits:[]}
  start(!!sound.checked)
 }
 play.onclick=()=>{if(!busy){message='';begin()}}
 dialog.oncancel=e=>{e.preventDefault();play.onclick()}
 stop.onclick=end
 record.onclick=async()=>{
  if(unsupported||busy)return
  busy=record.disabled=play.disabled=true
  status.textContent='Select this River Club tab.'
  try{
   // Use an opaque, temporary identifier when Chrome provides Capture Handle.
   // Do not expose the origin, title, or any game information.
   if(media.setCaptureHandleConfig&&globalThis.crypto?.randomUUID){
    handle=crypto.randomUUID()
    media.setCaptureHandleConfig({handle,exposeOrigin:false,permittedOrigins:['*']})
   }
   stream=await media.getDisplayMedia({
    video:{displaySurface:'browser',frameRate:{ideal:60}},audio:true,
    preferCurrentTab:true,selfBrowserSurface:'include',surfaceSwitching:'exclude',
    systemAudio:'exclude',monitorTypeSurfaces:'exclude',windowAudio:'exclude'
   })
   const track=stream.getVideoTracks()[0]
   if(track?.getSettings?.().displaySurface!=='browser')throw new Error('Only a browser tab can be recorded.')
   if(handle&&track.getCaptureHandle?.()?.handle!==handle)throw new Error('Could not verify this River Club tab. Choose this tab in the picker.')
   recorder=recorderFor(stream)
   chunks=[]
   message=stream.getAudioTracks().length?'Tab audio included.':'The browser supplied video only.'
   recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data)}
   recorder.onstop=finish
   recorder.onerror=event=>{message=describe(event.error);end()}
   track.onended=end
   track.oncapturehandlechange=()=>{
    if(handle&&track.getCaptureHandle()?.handle!==handle)end()
   }
   recorder.start(1000)
   begin()
  }catch(error){
   release()
   recorder=null
   status.textContent=describe(error)
   if(!dialog.open)dialog.showModal()
  }finally{busy=record.disabled=play.disabled=false}
 }
 document.addEventListener('keydown',e=>{
  if(session&&e.shiftKey&&e.code==='KeyS'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
   e.preventDefault()
   end()
  }
 })
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 globalThis.addEventListener('pagehide',()=>{
  pause()
  session=null
  if(recorder&&recorder.state!=='inactive')recorder.stop()
  release()
  discard()
  chunks=[]
 })
 dialog.showModal()
}
