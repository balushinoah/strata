import './style.css'
import {setupRhythm} from './rhythm'
import {mixer,noteName,maxLayers,type Layer} from './layers'
import {preset,engine,table,hz,enabled,response,type Patch,type Voice} from './audio'
import {sculpture} from './art'
const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!
const buttons=(s:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(s+' button'))
const clamp=(x:number,l=0,h=1)=>Math.min(h,Math.max(l,x))
const hot='#ff5728', white='#e8e7df', gray='#888b84'
const labels=['Bedrock','Fault','Mantle','Corona']
const names=['Basalt','Cold chamber','Twin suns','Porcelain','After Mara']
const saved:Record<string,Patch>=JSON.parse(localStorage.getItem('strata.user')||'{}')
let patch=preset(0), tables=patch.voices.map(v=>table(v.h)), selected=0, mode=0, spectrum=false, running=false
let audio:Awaited<ReturnType<typeof engine>>|undefined, ctx:AudioContext|undefined, recorder:MediaRecorder|undefined
const voice=()=>patch.voices[selected]
const menu=$<HTMLSelectElement>('#patch')
function list(){
  menu.replaceChildren()
  names.forEach((name,i)=>menu.add(new Option(String(i+1).padStart(2,'0')+'  /  '+name,''+i)))
  Object.keys(saved).forEach(name=>menu.add(new Option('•  '+name,name)))
}
list()
let original=structuredClone(voice().h)
let octave=0, note=0, hold=true
const glide=$<HTMLInputElement>('#glide')
const held=new Map<string,number>()
const transpose=()=>octave*12+note
const liveHz=(v:Voice)=>hz(v,transpose())
let active:Layer={patch,name:menu.value,octave,note,glide:glide.valueAsNumber,hold,waiting:false,muted:false,gate:true}
const layers=[active]
const drawMixer=mixer(layers,names,focusLayer,removeLayer,()=>{refresh();mix()})
function mix(){
  drawMixer(active)
  audio?.band.update(band,running)
  audio?.transport(running,layers.filter(l=>!l.muted&&l.gate&&l.patch.master>0).length)
}
function sync(changed=-1){
  Object.assign(active,{patch,name:menu.value,octave,note,glide:glide.valueAsNumber,hold,gate:!active.waiting&&(hold||held.size>0)})
  if(audio){
    for(const l of layers){
      if(l.channel&&l!==active)continue
      const init=!l.channel
      l.channel??=audio.channel()
      l.channel.update(l.patch,l===active?tables:l.patch.voices.map(v=>table(v.h)),init?-2:changed,l.octave*12+l.note,l.glide,l.gate,l.muted)
    }
  }
  mix()
}
function focusLayer(layer:Layer){
  if(active===layer)return
  held.clear()
  if(layers.includes(active))sync()
  active=layer
  patch=layer.patch;note=layer.note;octave=layer.octave;hold=layer.hold
  menu.value=layer.name
  glide.value=String(layer.glide)
  $('.expression output').textContent=glide.value+' ms'
  $('#hold').setAttribute('aria-pressed',String(hold))
  tables=patch.voices.map(v=>table(v.h))
  upload(tables);select(selected);sync()
}
function addLayer(){
  if(layers.length>=maxLayers){notify('Four layers active');return}
  // Leave the sounding graph intact. The new instrument waits for a note.
  if(held.size)hold=true
  held.clear();sync()
  const next:Layer={...active,patch:structuredClone(patch),muted:false,channel:undefined,hold:true,waiting:true,gate:false}
  layers.push(next);focusLayer(next)
}
function removeLayer(layer:Layer){
  if(layers.length===1)return
  const i=layers.indexOf(layer)
  layers.splice(i,1);layer.channel?.dispose()
  if(active===layer)focusLayer(layers[Math.max(0,i-1)])
  else mix()
}
$('#addLayer').onclick=addLayer
function load(){
  active.waiting=false
  held.clear();note=octave=0
  patch=menu.selectedIndex<names.length?preset(menu.selectedIndex):structuredClone(saved[menu.value])
  tables=patch.voices.map(v=>table(v.h))
  upload(tables)
  select(selected)
  sync(-2)
}
menu.onchange=load
function cycle(d:number){menu.selectedIndex=(menu.selectedIndex+d+menu.length)%menu.length;load()}
$('#prev').onclick=()=>cycle(-1)
$('#next').onclick=()=>cycle(1)
const dialog=$<HTMLDialogElement>('dialog'),nameInput=$<HTMLInputElement>('#name')
const stacks:Record<string,Layer[]>=JSON.parse(localStorage.getItem('strata.stacks')||'{}')
const velvetSettings:Record<string,typeof band>=JSON.parse(localStorage.getItem('strata.velvet')||'{}')
const rhythm=setupRhythm(async()=>{if(!running)await play()},()=>running,notify)
const rhythms:Record<string,ReturnType<typeof rhythm.save>>=JSON.parse(localStorage.getItem('strata.breaks')||'{}')
const recall=$<HTMLSelectElement>('#savedStacks')
$('#save').onclick=()=>{
  recall.replaceChildren(new Option('Open a saved stack…',''))
  Object.keys(stacks).forEach(name=>recall.add(new Option(name,name)))
  recall.hidden=recall.length===1
  nameInput.value='';dialog.showModal();nameInput.focus()
}
recall.onchange=()=>{
  if(!recall.value)return
  const restored=structuredClone(stacks[recall.value])
  layers.forEach(l=>l.channel?.dispose())
  layers.splice(0,layers.length,...restored)
  $('#strips').replaceChildren()
  if(frozen)$('#freeze').click()
  Object.assign(band,velvetSettings[recall.value]??{on:false,solo:false})
  updateBand()
  focusLayer(layers[0])
  rhythm.restore(rhythms[recall.value])
  dialog.close()
  notify('Opened '+recall.value)
}
$('#cancel').onclick=()=>dialog.close()
$('form').onsubmit=e=>{
  e.preventDefault()
  const name=nameInput.value.trim()
  if((e.submitter as HTMLButtonElement)?.value==='stack'){
    if(!name||name in stacks){notify('Choose a new stack name');return}
    stacks[name]=structuredClone(layers.map(({channel,...state})=>({...state,gate:state.hold&&!state.waiting})))
    velvetSettings[name]={...band,solo:false,pitch:0,on:band.on&&!frozen}
    rhythms[name]=rhythm.save()
    localStorage.setItem('strata.breaks',JSON.stringify(rhythms))
    localStorage.setItem('strata.velvet',JSON.stringify(velvetSettings))
    localStorage.setItem('strata.stacks',JSON.stringify(stacks))
    dialog.close();notify('Stack saved on this device')
    return
  }
  if(!name||name in saved||/^\d+$/.test(name)){notify('Choose a new patch name');return}
  saved[name]=structuredClone(patch)
  localStorage.setItem('strata.user',JSON.stringify(saved))
  list();menu.value=name;sync();dialog.close();original=[...voice().h];notify('Patch saved on this device')
}
let timer=0
function notify(msg:string){(dialog.open?dialog:document.body).append($('#notice'));$('#notice').textContent=msg;clearTimeout(timer);timer=window.setTimeout(()=>$('#notice').textContent='',2400)}
let busy=false
async function play(){
  if(busy)return
  busy=true
  try{
    ctx??=new AudioContext()
    await ctx.resume()
    if(!audio){audio=await engine(ctx);model=response(ctx);dirty=true}
    running=!running
    rhythm.transport(audio)
    if(!running)held.clear()
    showKeys()
    sync(-2)
    $('#play').textContent=running?'■ Stop':'▶ Start'
    $('#rate').textContent=(ctx.sampleRate/1000)+' kHz'
    if(!running&&recorder?.state==='recording')recorder.stop()
  }catch(e){notify('Audio unavailable · check browser permissions');console.error(e)}
  finally{busy=false}
}
$('#play').onclick=play
$('#rec').onclick=async()=>{
  if(recorder?.state==='recording'){recorder.stop();return}
  if(!running)await play()
  if(!audio||!running)return
  if(!window.MediaRecorder){notify('Recording unavailable in this browser');return}
  const rec=new MediaRecorder(audio.capture.stream), chunks:Blob[]=[]
  recorder=rec
  rec.ondataavailable=e=>chunks.push(e.data)
  rec.onstop=()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob(chunks,{type:rec.mimeType}))
    link.download='Strata-'+Date.now()+(rec.mimeType.includes('mp4')?'.m4a':rec.mimeType.includes('ogg')?'.ogg':'.webm')
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
    $('#rec').classList.remove('active');$('#rec').innerHTML='<i></i> REC'
  }
  rec.start(1000);$('#rec').classList.add('active');$('#rec').textContent='■ Save take'
}
// Last note priority keeps the readers moving through legato phrases.
const layout='AWSEDFTGYHUJK'
const keys=$('#keys')
const pads=Array.from(layout,(key,i)=>{
  const pad=document.createElement('button')
  pad.innerHTML='<span></span><small>'+key+'</small>'
  keys.append(pad)
  pad.onclick=e=>{if(!e.detail){press('assist',i);setTimeout(()=>release('assist'),400)}}
  return pad
})
function showKeys(){
  pads.forEach((pad,i)=>{
    const midi=33+patch.voices[0].pitch+octave*12+i
    const name=noteName(midi)
    pad.querySelector('span')!.textContent=name
    pad.classList.toggle('sharp',name.includes('♯'))
    pad.classList.toggle('sounding',note===i&&running&&!active.waiting&&(hold||held.size>0))
    pad.classList.toggle('root',i===0)
  })
  $('#octave').textContent='OCT '+(octave>0?'+':'')+octave
  $('#down').toggleAttribute('disabled',octave===-1)
  $('#up').toggleAttribute('disabled',octave===1)
}
function retune(){refresh();sync()}
function press(id:string,i:number){
  if(held.get(id)===i)return
  active.waiting=false
  held.delete(id);held.set(id,i);note=i
  retune()
  if(!running)void play()
}
function release(id:string){
  if(!held.delete(id))return
  note=Array.from(held.values()).at(-1)??note
  retune()
}
function shift(step:number){octave=clamp(octave+step,-1,1);retune()}
$('#up').onclick=()=>shift(1)
$('#down').onclick=()=>shift(-1)
$('#hold').onclick=()=>{
  hold=!hold
  $('#hold').setAttribute('aria-pressed',String(hold))
  retune()
}
glide.oninput=()=>{$('.expression output').textContent=glide.value+' ms';sync()}
function slide(e:PointerEvent){
  const rect=keys.getBoundingClientRect()
  press('pad'+e.pointerId,clamp(Math.floor((e.clientX-rect.left)*pads.length/rect.width),0,12))
}
keys.onpointerdown=e=>{
  if(e.button!==0)return
  e.preventDefault();keys.setPointerCapture(e.pointerId);slide(e)
}
keys.onpointermove=e=>{if(keys.hasPointerCapture(e.pointerId))slide(e)}
keys.onlostpointercapture=e=>release('pad'+e.pointerId)
addEventListener('keydown',e=>{
  if(e.repeat||e.metaKey||e.altKey||e.ctrlKey||dialog.open)return
  if(/^Digit[1-4]$/.test(e.code)){
    const layer=layers[Number(e.code.slice(-1))-1]
    if(layer)focusLayer(layer)
    return
  }
  if(!e.code.startsWith('Key'))return
  const key=e.code.slice(3), i=layout.indexOf(key)
  if(key==='L'){e.preventDefault();addLayer();return}
  if(i<0&&key!=='Z'&&key!=='X')return
  e.preventDefault()
  if(i>=0){
    if(e.shiftKey&&!active.waiting){
      if(layers.length===maxLayers){notify('Four layers active');return}
      addLayer()
    }
    press(e.code,i)
  }
  else shift(key==='Z'?-1:1)
})
addEventListener('keyup',e=>release(e.code))
addEventListener('blur',()=>{held.clear();retune()})

const bank=$('#bank')
const rows=labels.map((label,i)=>{
  const row=document.createElement('div')
  row.className='voice'
  row.innerHTML='<div class="row"><button class="title"><b>0'+(i+1)+'</b>'+label+'</button><div><button title="Mute '+label+'">M</button><button title="Solo '+label+'">S</button></div></div><canvas></canvas><div class="row"><span class="hz"></span><input type="range" aria-label="'+label+' volume" min="0" max="100"><span class="value"></span></div>'
  bank.append(row)
  const [title,mute,solo]=row.querySelectorAll('button')
  row.onclick=e=>{if(e.target!==mute&&e.target!==solo&&e.target!==input)select(i)}
  mute.onclick=()=>{patch.voices[i].mute=!patch.voices[i].mute;refresh();sync()}
  solo.onclick=()=>{patch.voices[i].solo=!patch.voices[i].solo;refresh();sync()}
  const input=row.querySelector('input')!
  input.oninput=()=>{patch.voices[i].volume=input.valueAsNumber;refresh();sync()}
  return {row,title,mute,solo,input,canvas:row.querySelector('canvas')!}
})
type Numeric<T> = {[K in keyof T]:T[K] extends number?K:never}[keyof T]
const controls:(()=>void)[]=[]
function slider<T extends object>(parent:string,label:string,get:()=>T,key:Numeric<T>,min:number,max:number,unit:string){
  const el=document.createElement('label')
  el.className='label'
  el.innerHTML='<span>'+label+'</span><input type="range" min="'+min+'" max="'+max+'"><output></output>'
  $(parent).append(el)
  const input=el.querySelector('input')!
  input.oninput=()=>{Object.assign(get(),{[key]:input.valueAsNumber});refresh();sync()}
  controls.push(()=>{
    const v=Number(get()[key]);input.value=String(v)
    el.querySelector('output')!.value=unit==='pan'?(v===0?'Center':(v<0?'L ':'R ')+Math.abs(v)):(min<0&&v>0?'+':'')+v+unit
  })
}
slider('#sliders','Pitch',voice,'pitch',-24,36,' st')
slider('#sliders','Fine',voice,'fine',-50,50,' ct')
slider('#sliders','Drift',voice,'drift',0,35,' ct')
slider('#sliders','Pan',voice,'pan',-100,100,'pan')
for(const key of ['drive','echo','space','master'] as const)slider('#effects',key==='master'?'Level':key[0].toUpperCase()+key.slice(1),()=>patch,key,0,100,'%')
function refresh(){
  showKeys()
  rows.forEach(({row,mute,solo,input,title},i)=>{
    const v=patch.voices[i]
    row.classList.toggle('chosen',i===selected)
    title.setAttribute('aria-pressed',String(i===selected))
    mute.classList.toggle('active',v.mute);solo.classList.toggle('active',v.solo)
    mute.setAttribute('aria-pressed',String(v.mute));solo.setAttribute('aria-pressed',String(v.solo))
    row.querySelector('.hz')!.textContent=liveHz(v).toFixed(2)+' Hz'
    input.value=String(v.volume);row.querySelector('.value')!.textContent=v.volume+'%'
  })
  controls.forEach(fn=>fn())
  $('#selected').textContent='0'+(selected+1)+' / '+labels[selected]
  $('#cut').textContent=Math.round(patch.cutoff)+' Hz  /  '+patch.resonance.toFixed(1)+' dB'
  dirty=true
}
function select(i:number){
  selected=i
  const base=menu.selectedIndex<names.length?preset(menu.selectedIndex):saved[menu.value]
  original=[...base.voices[i].h];refresh()
}
function change(){tables[selected]=table(voice().h);upload(tables);sync(selected);dirty=true}
buttons('#shapes').forEach((b,i)=>b.onclick=()=>{
  voice().h=original.map((x,j)=>i===0?Number(j===0):i===1?(j%2?0:1/(j+1)):i===2?1/(j+1):x)
  change()
})
const plot=$<HTMLCanvasElement>('#partials'), eq=$<HTMLCanvasElement>('#eq'),scope=$<HTMLCanvasElement>('#scope'),vis=$<HTMLCanvasElement>('#visual'),art=$<HTMLCanvasElement>('#art')
const {camera,render,upload}=sculpture(art)
upload(tables)
const viewButtons=buttons('nav')
const instructions=matchMedia('(pointer:coarse)').matches?'Drag to rotate':'Drag to rotate · Scroll to zoom'
vis.title=instructions
$('#legend').textContent=''
viewButtons.forEach((b,i)=>b.onclick=()=>{
  mode=i;vis.title=mode?'':instructions;viewButtons.forEach((el,k)=>el.classList.toggle('active',k===i))
  art.hidden=mode!==0;art.style.display=mode?'none':'block'
  $('#resetView').hidden=!!mode
  $('#legend').textContent=['','One cycle · 2,048 samples · Select a trace','Left × right · Post master','20 Hz – 20 kHz · 8 s history'][mode]
})
buttons('#meters').forEach((b,i)=>b.onclick=()=>{spectrum=!!i;buttons('#meters').forEach(el=>el.classList.toggle('active',el===b))})
const band={on:false,solo:false,low:560,high:3900,level:10,pan:0,pitch:0,soft:74,body:39,halo:65,swell:1.8,cycle:0,raw:false}
const toneControls=['soft','body','halo','swell','cycle'] as const
for(const key of toneControls){
  const input=$<HTMLInputElement>('#'+key)
  input.oninput=()=>{
    band[key]=input.valueAsNumber
    if(key==='cycle'&&band.cycle===1)band.cycle=2
    band.raw=false
    updateBand()
  }
}
let momentary=false
function breathe(on:boolean){
  band.on=on
  if(!on)band.solo=false
  updateBand()
  if(on&&!running)void play()
}
// Tap to latch, hold to phrase. Use pointer capture so sliding away still releases.
const velvetPad=$('#velvet')
let touchStart=0,pressed=false
velvetPad.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return
  velvetPad.setPointerCapture(e.pointerId)
  touchStart=e.timeStamp
  pressed=band.on
  if(!pressed)breathe(true)
}
velvetPad.onpointerup=e=>{
  if(!velvetPad.hasPointerCapture(e.pointerId))return
  if(pressed||e.timeStamp-touchStart>310)breathe(false)
}
velvetPad.onpointercancel=()=>breathe(false)
velvetPad.onclick=e=>{if(!e.detail)breathe(!band.on)}
$('#raw').onclick=()=>{band.raw=!band.raw;updateBand()}
function releaseBreath(){
  if(momentary){momentary=false;breathe(false)}
}
addEventListener('keydown',e=>{
  if(e.code!=='KeyB'||e.repeat||dialog.open||e.altKey||e.ctrlKey||e.metaKey)return
  e.preventDefault()
  momentary=true;breathe(true)
})
addEventListener('keyup',e=>{if(e.code==='KeyB')releaseBreath()})
addEventListener('blur',releaseBreath)
const bandPanel=$('#overtone')
const low=$<HTMLInputElement>('#low'),high=$<HTMLInputElement>('#high'),boost=$<HTMLInputElement>('#boost')
const position=(hz:number)=>Math.log(hz/20)/Math.log(1000)
function updateBand(){
  audio?.band.update(band,running)
  for(const [el,hz] of [[low,band.low],[high,band.high]] as const){
    el.value=String(position(hz)*1000)
    el.nextElementSibling!.textContent=hz>=1000?(hz/1000).toFixed(2)+'k':Math.round(hz)+' Hz'
  }
  boost.value=String(band.level)
  boost.nextElementSibling!.textContent=(band.level>0?'+':'')+band.level+' dB'
  for(const key of toneControls){
    const input=$<HTMLInputElement>('#'+key)
    input.value=String(band[key])
    input.nextElementSibling!.textContent=key==='cycle'&&!band.cycle?'Off':band[key]+(key==='cycle'||key==='swell'?' s':'%')
  }
  $('#velvet').setAttribute('aria-pressed',String(band.on))
  $('#raw').setAttribute('aria-pressed',String(band.raw))
  $('#soloBand').setAttribute('aria-pressed',String(band.solo))
  $('#muteBand').setAttribute('aria-pressed',String(!band.on))
  $('#band').textContent=(bandPanel.hidden?'+ ':'− ')+'Overtones'+(band.on&&band.solo?' · Solo':'')
  $('#band').setAttribute('aria-expanded',String(!bandPanel.hidden))
  $('#band').classList.toggle('active',!bandPanel.hidden)
}
updateBand()
$('#band').onclick=()=>{
  rhythm.close()
  bandPanel.hidden=!bandPanel.hidden
  if(!bandPanel.hidden)buttons('#meters')[1].click()
  updateBand()
}
$('#soloBand').onclick=()=>{band.solo=!band.solo;breathe(true)}
$('#muteBand').onclick=()=>breathe(!band.on)
low.oninput=()=>{band.low=Math.min(band.high/1.08,20*1000**(low.valueAsNumber/1000));updateBand()}
high.oninput=()=>{band.high=Math.max(band.low*1.08,20*1000**(high.valueAsNumber/1000));updateBand()}
boost.oninput=()=>{band.level=boost.valueAsNumber;updateBand()}
const bandPan=$<HTMLInputElement>('#bandPan'),bandPitch=$<HTMLInputElement>('#bandPitch')
bandPan.oninput=()=>{
  band.pan=bandPan.valueAsNumber
  bandPan.nextElementSibling!.textContent=band.pan?(band.pan<0?'L':'R')+Math.abs(band.pan):'0'
  updateBand()
}
bandPitch.oninput=()=>{
  band.pitch=bandPitch.valueAsNumber
  bandPitch.nextElementSibling!.textContent=(band.pitch>0?'+':'')+band.pitch+' st'
  updateBand()
}
let frozen=false
function captureBand(take?:AudioBuffer){
  if(!audio){notify('Start audio first');return}
  try{
    const length=audio.band.freeze(take)
    frozen=true;band.on=true
    $('#loopPitch').hidden=false
    band.pitch=0;bandPitch.value='0';bandPitch.nextElementSibling!.textContent='0 st'
    updateBand()
    $('#freeze').textContent='Unfreeze'
    $('#freeze').title='Return to live input'
    $('#freeze').setAttribute('aria-pressed','true')
    notify('Looping '+length.toFixed(1)+' seconds')
  }catch(e){notify((e as Error).message)}
}
$('#freeze').onclick=()=>{
  if(!frozen){captureBand();return}
  audio?.band.clear();frozen=false;$('#loopPitch').hidden=true
  $('#freeze').textContent='Freeze'
  $('#freeze').title='Loop the last eight seconds'
  $('#freeze').setAttribute('aria-pressed','false')
}
const takeInput=$<HTMLInputElement>('#take')
$('#import').onclick=()=>takeInput.click()
takeInput.onchange=async()=>{
  const file=takeInput.files?.[0]
  if(!file)return
  takeInput.value=''
  if(!running)await play()
  if(!ctx||!audio)return
  try{
    const take=await ctx.decodeAudioData(await file.arrayBuffer())
    captureBand(take)
  }catch{notify('Could not decode that recording')}
}
let lowerEdge=false
drag(scope,(x,y,first)=>{
  if(!spectrum||bandPanel.hidden)return
  const f=20*1000**clamp(x/scope.clientWidth)
  if(first)lowerEdge=f<Math.sqrt(band.low*band.high)
  if(lowerEdge)band.low=Math.min(f,band.high/1.08)
  else band.high=Math.max(f,band.low*1.08)
  updateBand()
})
$('#expand').onclick=()=>$('#center').classList.toggle('full')
$('#resetView').onclick=()=>Object.assign(camera,{x:.2,y:.86,z:1})
addEventListener('keydown',e=>{
  if(dialog.open)return
  if(e.key==='Escape')$('#center').classList.remove('full')
  if(e.code==='Space'&&!e.repeat&&!['BUTTON','SELECT','INPUT'].includes((e.target as HTMLElement).tagName)){e.preventDefault();play()}
})
function drag(canvas:HTMLCanvasElement,fn:(x:number,y:number,first:boolean)=>void){
  function point(e:PointerEvent,first:boolean){
    const r=canvas.getBoundingClientRect()
    fn(e.clientX-r.left,e.clientY-r.top,first)
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);point(e,true)}
  canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))point(e,false)}
}
plot.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault()
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')node=clamp(node+(e.key==='ArrowLeft'?-1:1),0,9)
  else voice().h[node]=clamp(voice().h[node]+(e.key==='ArrowUp'?.02:-.02))
  change()
}
eq.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault()
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')patch.cutoff=clamp(patch.cutoff*2**(e.key==='ArrowLeft'?-1/12:1/12),20,20000)
  else patch.resonance=clamp(patch.resonance+(e.key==='ArrowUp'?.5:-.5),-8,16)
  refresh();sync()
}
let ox=0,oy=0
drag(vis,(x,y,first)=>{
  if(mode===1&&first)select(clamp(Math.floor((y-52)/(vis.clientHeight-96)*4),0,3))
  if(!mode&&!first){camera.x+=(x-ox)*.011;camera.y+=(y-oy)*.011}
  ox=x;oy=y
})
vis.onwheel=e=>{if(!mode){e.preventDefault();camera.z=clamp(camera.z*Math.exp(-e.deltaY*.001),.45,2.6)}}
let node=0
drag(plot,(x,y,first)=>{
  if(first)node=Math.round(clamp((x-9)/(plot.clientWidth-18))*9)
  voice().h[node]=clamp(1-(y-15)/(plot.clientHeight-39))
  change()
})
drag(eq,(x,y)=>{
  patch.cutoff=20*1000**clamp((x-3)/(eq.clientWidth-6))
  patch.resonance=clamp(1-(y-7)/(eq.clientHeight-14))*24-8
  refresh();sync()
})
function canvas(el:HTMLCanvasElement){
  const w=el.clientWidth,h=el.clientHeight,d=Math.min(2,devicePixelRatio)
  if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d)}
  const c=el.getContext('2d')!
  c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);c.font='10px Mono';c.lineWidth=1
  return {c,w,h}
}
type C=CanvasRenderingContext2D
function line(c:C,x:number,y:number,a:number,b:number,color='#d8dbd01c'){
  c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
}
function dot(c:C,x:number,y:number,r:number,color:string){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
}
function grid(c:C,w:number,h:number,n:number,m:number){
  for(let i=0;i<=n;i++)line(c,w*i/n,0,w*i/n,h)
  for(let i=0;i<=m;i++)line(c,0,h*i/m,w,h*i/m)
}
function trace(c:C,arr:Float32Array,y:number,w:number,height:number,color:string,cycles=1){
  c.beginPath();c.strokeStyle=color;c.lineWidth=1.25
  for(let i=0;i<=w;i++)c.lineTo(i,y-arr[Math.floor(i/w*arr.length*cycles)%arr.length]*height)
  c.stroke();c.lineWidth=1
}
let model=response(new OfflineAudioContext(1,1,48000))
function drawControls(){
  rows.forEach(({canvas:el},i)=>{
    const {c,w,h}=canvas(el)
    line(c,0,h/2,w,h/2)
    c.globalAlpha=enabled(patch,patch.voices[i])?1:.25
    trace(c,tables[i],h/2,w,h*.43,i===selected?hot:white,2)
    c.globalAlpha=1
  })
  {
    const {c,w,h}=canvas(plot),a=voice().h
    const x=(i:number)=>9+i*(w-18)/9,y=(i:number)=>15+(1-a[i])*(h-39)
    c.textAlign='center'

    a.forEach((v,i)=>{
      line(c,x(i),15,x(i),h-24)
      c.fillStyle=gray;c.fillText(String(i+1),x(i),h-5)
    })
    c.beginPath();c.moveTo(x(0),y(0))
    for(let i=1;i<10;i++){const mid=(x(i-1)+x(i))/2;c.bezierCurveTo(mid,y(i-1),mid,y(i),x(i),y(i))}
    c.strokeStyle=white;c.lineWidth=1.2;c.stroke()
    c.lineTo(w-9,h-24);c.lineTo(9,h-24);c.fillStyle='#ffffff10';c.fill()
    a.forEach((v,i)=>dot(c,x(i),y(i),3.6,i===node?hot:white))
    c.fillStyle=hot;c.fillText(a[node].toFixed(2),clamp(x(node),14,w-14),y(node)-8)
  }
  {
    const {c,w,h}=canvas(eq)
    for(let i=1;i<3;i++)line(c,w*i/3,0,w*i/3,h)
    const freq=Float32Array.from({length:w},(_,i)=>20*1000**(i/w))
    const mag=new Float32Array(w)
    model.frequency.value=patch.cutoff;model.Q.value=patch.resonance
    model.getFrequencyResponse(freq,mag,new Float32Array(w))
    c.beginPath()
    mag.forEach((a,i)=>c.lineTo(i,h*clamp((18-20*Math.log10(a))/54)))
    c.strokeStyle=white;c.stroke();c.lineTo(w,h);c.lineTo(0,h);c.fillStyle='#ffffff0c';c.fill()
    const x=3+Math.log(patch.cutoff/20)/Math.log(1000)*(w-6),y=7+(1-(patch.resonance+8)/24)*(h-14)
    line(c,x,0,x,h,'#ff57288a');dot(c,x,y,4.5,hot)
  }
}
let dirty=true
new ResizeObserver(()=>dirty=true).observe($('main'))
for(const el of [plot,eq,rows[0].canvas])new ResizeObserver(()=>dirty=true).observe(el)
if(new URLSearchParams(location.search).get('patch')==='twin-suns'){menu.selectedIndex=2;load()}
else {refresh();mix()}
const l=new Float32Array(8192),r=new Float32Array(8192),bins=new Float32Array(4096),rightBins=new Float32Array(4096)
// Store peak bins in logarithmic intervals so narrow partials survive
// downsampling. The front trace is the most recent 100 ms slice.
const historyRows=Array.from({length:80},()=>new Float32Array(300))
let nextSlice=0
function bin(x:number){
  return clamp(Math.round(20*1000**x*8192/(ctx?.sampleRate??48000)),0,4095)
}
function magnitude(i:number){
  return clamp(1+Math.max(bins[i],rightBins[i])/90)
}
function captureSlice(now:number){
  const row=historyRows.pop()!
  historyRows.unshift(row)
  row.fill(0)
  if(audio&&running){
    for(let i=0;i<row.length;i++){
      const end=bin((i+1)/row.length)
      for(let j=bin(i/row.length);j<=end;j++)row[i]=Math.max(row[i],magnitude(j))
    }
  }
  nextSlice=now+99
}
function historyView(c:C,w:number,h:number){
  const span=w*.74
  for(let i=79;i>=0;i--){
    const depth=i/79,x=w*.055+depth*w*.15,y=h-72-depth*(h-186)
    c.beginPath()
    historyRows[i].forEach((v,j)=>c.lineTo(x+span*j/299,y-v*(h-155)*.19))
    c.strokeStyle=i===0?hot:'rgba(232,231,223,'+(.78-depth*.62)+')'
    c.stroke()
    c.lineTo(x+span,y);c.lineTo(x,y);c.fillStyle='#050605e0';c.fill()
  }
  c.fillStyle=gray
  ;['20','200','2k','20k Hz'].forEach((s,i)=>c.fillText(s,w*.055+span*i/3,h-55))
  if(!running){c.fillStyle=white;c.textAlign='center';c.fillText('Start audio to trace the spectrum',w/2,h/2)}
}
let last=0,level=0,clock=0
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
function frame(now:number){
  requestAnimationFrame(frame)
  const dt=Math.min(.05,(now-last)*.001)
  last=now
  if(!reduced.matches)clock+=dt*(running?1:.38)
  if(dirty){drawControls();dirty=false}
  let peak=0,power=0
  if(audio){
    audio.analysers[0].getFloatTimeDomainData(l);audio.analysers[1].getFloatTimeDomainData(r)
    for(let i=6144;i<8192;i++){peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));power+=l[i]**2+r[i]**2}
  }
  if(audio&&(spectrum||now>=nextSlice)){
    audio.analysers[0].getFloatFrequencyData(bins);audio.analysers[1].getFloatFrequencyData(rightBins)
  }
  if(now>=nextSlice)captureSlice(now)
  level+=(Math.sqrt(power/4096)-level)*.22
  $('#peak').textContent=peak>.0001?(20*Math.log10(peak)).toFixed(1)+' dB':'−∞ dB'
  const {c,w,h}=canvas(vis)
  const weights=patch.voices.map(v=>enabled(patch,v)?v.volume/100*(.65+v.h.reduce((a,b)=>a+b)*.13):0)
  if(!mode){
    render(clock,level*3+(reduced.matches?0:rhythm.pulse(dt)*.48),weights)
  }else if(mode===1){
    const height=(h-96)/4
    tables.forEach((wave,i)=>{
      const v=patch.voices[i]
      c.save();c.translate(26,52+i*height)
      grid(c,w-52,height,8,2)
      const color=selected===i?hot:white
      c.fillStyle=color;c.fillText('0'+(i+1)+'   '+labels[i]+'   '+liveHz(v).toFixed(2)+' Hz'+(enabled(patch,v)?'':'   OFF'),7,15)
      c.globalAlpha=enabled(patch,v)?1:.25
      trace(c,wave,height*.54,w-52,height*.36,color)
      c.restore()
    })
  }else if(mode===3){
    historyView(c,w,h)
  }else{
    const s=Math.min(w*.8,h-145)
    c.save();c.translate(w/2,h/2)
    c.rotate(-Math.PI/4);c.scale(.707,.707);c.translate(-s/2,-s/2);grid(c,s,s,4,4);c.restore()
    c.fillStyle=gray;c.textAlign='center';c.fillText('L',w/2-s*.28,h/2-s*.28);c.fillText('R',w/2+s*.28,h/2-s*.28)
    c.strokeStyle='#ff7447a0';c.beginPath()
    for(let j=0;j<l.length;j++)c.lineTo(w*.5+(r[j]-l[j])*s*.5,h*.5-(l[j]+r[j])*s*.5)
    c.stroke()
  }
  const {c:m,w:width,h:height}=canvas(scope)
  if(spectrum)for(let i=1;i<3;i++)line(m,width*i/3,0,width*i/3,height)
  if(spectrum){
    if(!bandPanel.hidden){
      const x=position(band.low)*width,end=position(band.high)*width
      m.fillStyle='#ff65271a';m.fillRect(x,0,end-x,height)
      line(m,x,0,x,height,hot);line(m,end,0,end,height,hot)
    }
    if(audio){
      m.beginPath()
      for(let i=0;i<width;i++){
        const index=bin(i/width)
        m.lineTo(i,height*(1-magnitude(index)))
      }
      m.strokeStyle=hot;m.stroke();m.lineTo(width,height);m.lineTo(0,height);m.fillStyle='#ff572820';m.fill()
    }
    m.fillStyle=gray;['20','200','2k','20k Hz'].forEach((s,i)=>m.fillText(s,4+(width-44)*i/3,height-5))
  }else{
    for(const channel of [r,l]){
      m.beginPath();m.strokeStyle=channel===l?white:hot
      for(let i=0;i<width;i++)m.lineTo(i,height*(.5-channel[8191-Math.floor((1-i/width)*4096)]*.78))
      m.stroke()
    }
    m.fillStyle=gray;m.fillText(ctx?(4096/ctx.sampleRate*1000).toFixed(1)+' ms':'L + R',6,height-7)
  }
}
requestAnimationFrame(frame)
