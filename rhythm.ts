import type {engine} from './audio'
type Graph=Awaited<ReturnType<typeof engine>>
// 0 is a rest, 1–9 is velocity. A full-strength hat opens until the next hat.
const grooves=[
  ['Crosscut',162,'9000 0060 0090 0005 9000 0070 0900 0050','0000 9020 0300 9000 0020 9003 0000 8030','7043 6052 8040 6053 7042 6060 7043 6090','0005 0000 0040 0000 0000 0400 3000 0004'],
  ['Slipstream',136,'9000 0008 0090 0000 9000 0050 9006 0000','0000 9000 0300 8003 0000 8000 0000 9000','3080 4072 4090 4070 3080 4070 3093 4073','0003 0000 0000 0400 0000 0030 0040 0000'],
  ['Half light',148,'9000 0060 0000 0900 9005 0000 0007 0060','0000 0300 9000 0003 0000 0030 9000 0400','7053 6040 7030 4090 7050 6043 7034 8090','0000 5000 0000 0040 0000 5000 0000 4000'],
  ['Razor',174,'9000 0000 0090 0000 9000 0070 0090 0007','0000 9003 0000 9030 0003 9000 0300 9000','8050 7054 7090 7050 8052 7050 8060 7043','0000 0060 0000 0004 0000 0004 0000 0050'],
  ['Low tide',98,'9005 0000 8006 0000 9000 0050 8090 0000','0000 9000 0030 9003 0000 9020 0000 9000','6070 5043 7050 6040 6050 7090 7062 5043','0000 0030 0000 0000 0040 0000 0000 0030']
] as const
// Trims follow kit order: kick, snare, closed hat, rim, open hat, ghost.
const mixes={
  'Crosscut':   {level:66,duck:48,tone:68,trim:[.94,.88,.95,.86,.92,1],   room:.30,release:.078},
  'Slipstream': {level:68,duck:43,tone:59,trim:[.94,.85,.98,.91,.84,.98],room:.42,release:.102},
  'Half light': {level:69,duck:53,tone:63,trim:[.96,.91,.94,.91,.86,1.06],room:.48,release:.11},
  'Razor':      {level:65,duck:56,tone:78,trim:[.96,.85,.83,.82,.81,.96],room:.23,release:.065},
  'Low tide':   {level:68,duck:39,tone:52,trim:[.9,.86,1,.92,.91,1],      room:.4,release:.135}
}
function recipe(index:number){
  const [name,bpm,...rows]=grooves[index]
  const {level,duck,tone}=mixes[name]
  return {name,level,duck,tone,bpm:Number(bpm),pattern:rows.map(row=>row.replaceAll(' ','').split('').map(Number))}
}
export function setupRhythm(ensure:()=>Promise<void>,isRunning:()=>boolean,notify:(message:string)=>void){
  const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
  const toggle=get('breakToggle'),panel=get('breakEditor'),menu=get<HTMLSelectElement>('groove')
  const beat=new URLSearchParams(location.search).get('beat')
  const initial=grooves.findIndex(([name])=>name.toLowerCase().replaceAll(' ','-')===beat)
  const state={...recipe(Math.max(0,initial)),enabled:false,swing:8,evolve:true,solo:false,fill:false,cut:false}
  let graph:Graph|undefined,node:AudioWorkletNode|undefined,loading=false,current=-1
  let pulse=0
  const beats=get('beats')
  function open(show:boolean){
    if(show)get('overtone').hidden=true
    panel.hidden=!show
    beats.classList.toggle('active',show)
    beats.setAttribute('aria-expanded',String(show))
  }
  beats.onclick=()=>open(!!panel.hidden)
  get('closeBeat').onclick=()=>open(false)
  const controls=get('beatControls')
  const values=[['bpm',65,210],['swing',0,38],['tone',0,100],['duck',0,100],['level',0,100]] as const
  const sliders=values.map(([key,min,max])=>{
    const label=document.createElement('label')
    label.innerHTML='<span>'+key+'</span><input type="range" min="'+min+'" max="'+max+'"><output></output>'
    controls.append(label)
    const input=label.querySelector('input')!
    input.oninput=()=>{state[key]=input.valueAsNumber;sync()}
    return {input,key,out:label.querySelector('output')!}
  })
  const cut=document.createElement('button')
  cut.id='slice';cut.textContent='Cut · C';cut.title='Hold C to catch and repeat an eighth note'
  controls.append(cut)
  const steps:HTMLButtonElement[][]=[]
  for(const [track,title] of ['Kick','Snare','Hat','Rim'].entries()){
    const row=document.createElement('div')
    row.innerHTML='<span>'+title+'</span>'
    get('sequence').append(row)
    const pads=Array.from({length:32},(_,i)=>{
      const pad=document.createElement('button')
      pad.setAttribute('aria-label',title+' step '+(i+1))
      pad.innerHTML='<i></i>'
      row.append(pad)
      let startY=0,start=0,moved=false
      pad.onpointerdown=e=>{
        pad.setPointerCapture(e.pointerId)
        startY=e.clientY;start=state.pattern[track][i];moved=false
      }
      pad.onpointermove=e=>{
        if(!pad.hasPointerCapture(e.pointerId)||Math.abs(e.clientY-startY)<3)return
        moved=true
        state.pattern[track][i]=Math.max(0,Math.min(9,start+Math.round((startY-e.clientY)/4)))
        sync()
      }
      pad.onclick=e=>{
        if(moved&&e.detail)return
        const lane=state.pattern[track]
        lane[i]=e.shiftKey?3:lane[i]?0:track===2?6:9
        sync()
      }
      return pad
    })
    steps.push(pads)
  }
  function mark(i:number){
    for(const row of steps){row[current]?.classList.remove('now');row[i]?.classList.add('now')}
    current=i
  }
  function sync(){
    const playing=state.enabled&&isRunning()
    if(!playing)mark(-1)
    toggle.setAttribute('aria-pressed',String(state.enabled))
    for(const [id,value] of [['drumSolo',state.solo],['roll',state.fill],['slice',state.cut],['evolve',state.evolve]] as const)get(id).setAttribute('aria-pressed',String(value))
    menu.value=state.name
    sliders.forEach(({input,key,out})=>{input.value=String(state[key]);out.value=state[key]+(key==='bpm'?'':'%')})
    steps.forEach((row,k)=>row.forEach((pad,i)=>{
      const v=state.pattern[k][i]
      pad.style.setProperty('--v',String(v))
      pad.setAttribute('aria-pressed',String(v>0))
      pad.title='Velocity '+v+' / 9 · Drag vertically'
    }))
    if(playing&&graph&&!node&&!loading){
      loading=true
      graph.rhythm().then(n=>{
        node=n
        n.port.onmessage=({data})=>{
          if(!state.enabled||!isRunning())return
          mark(data.step);pulse=Math.max(pulse,data.kick,data.snare*.62)
        }
        sync()
      }).catch(e=>{state.enabled=false;notify('Could not load drums');console.error(e);sync()}).finally(()=>loading=false)
    }
    node?.port.postMessage({...state,playing,mix:mixes[state.name]??mixes.Crosscut})
  }
  async function toggleBeat(){
    state.enabled=!state.enabled
    if(state.enabled){open(true);await ensure()}
    sync()
  }
  toggle.onclick=toggleBeat
  grooves.forEach(([name])=>menu.add(new Option(name,name)))
  menu.onchange=()=>{Object.assign(state,recipe(menu.selectedIndex));sync()}
  get('shuffleBeat').onclick=()=>{
    const {pattern}=recipe(menu.selectedIndex)
    // Keep the groove's anchors; displace pickups and write new ghost strokes.
    for(let base=0;base<32;base+=8){
      const pick=(a:number[])=>base+a[Math.floor(Math.random()*a.length)]
      pattern[0][pick([2,3,6,7])]=5+Math.floor(Math.random()*4)
      const ghost=pick([1,3,5,7])
      if(!pattern[1][ghost])pattern[1][ghost]=3
      pattern[2][pick([2,6])]=Math.random()<.4?9:5
      pattern[3][pick([1,3,5,7])]=4
    }
    state.pattern=pattern;sync()
  }
  get('evolve').onclick=()=>{state.evolve=!state.evolve;sync()}
  get('drumSolo').onclick=()=>{state.solo=!state.solo;if(!state.enabled)void toggleBeat();else sync()}
  function slice(on:boolean){
    if(state.cut===on)return
    state.cut=on;sync()
  }
  cut.onpointerdown=e=>{cut.setPointerCapture(e.pointerId);slice(true)}
  cut.onlostpointercapture=()=>slice(false)
  function fill(on:boolean){
    if(state.fill===on)return
    state.fill=on;sync()
  }
  const roll=get('roll')
  roll.onpointerdown=e=>{roll.setPointerCapture(e.pointerId);fill(true)}
  roll.onlostpointercapture=()=>fill(false)
  addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]'))return
    if(e.code==='KeyN'){e.preventDefault();void toggleBeat()}
    if(e.code==='KeyC'){e.preventDefault();slice(true)}
    if(e.code==='KeyR'){e.preventDefault();fill(true)}
  })
  addEventListener('keyup',e=>{if(e.code==='KeyR')fill(false);if(e.code==='KeyC')slice(false)})
  addEventListener('blur',()=>{fill(false);slice(false)})
  sync()
  const defaults=structuredClone(state)
  return {
    transport(audio:Graph|undefined){graph=audio;sync()},
    close:()=>open(false),
    save:()=>structuredClone({...state,solo:false,fill:false,cut:false}),
    restore(value:typeof state|undefined){Object.assign(state,structuredClone(value??defaults));sync()},
    pulse(dt:number){pulse*=Math.exp(-dt*14);return pulse}
  }
}
