import {overtones} from './overtones'
import drums from './breaks.js?url'
import {makeKit} from './kit'
import processor from './osc.js?url'
export type Voice = { pitch:number, fine:number, pan:number, drift:number, volume:number, mute:boolean, solo:boolean, h:number[] }
export type Patch = { voices:Voice[], cutoff:number, resonance:number, drive:number, echo:number, space:number, master:number }
export const hz = (v:Voice, transpose=0) => 55 * 2**((v.pitch+transpose+v.fine/100)/12)
export function table(h:number[]) {
  const wave = new Float32Array(2048)
  let peak=0
  for(let i=0;i<wave.length;i++){
    const p=2*Math.PI*i/wave.length
    for(let j=0;j<h.length;j++)wave[i]+=h[j]*Math.sin((j+1)*p)
    peak=Math.max(peak,Math.abs(wave[i]))
  }
  const norm=Math.max(1,peak)
  for(let i=0;i<wave.length;i++)wave[i]/=norm
  return wave
}
export const enabled=(p:Patch,v:Voice)=>!v.mute && (v.solo||!p.voices.some(o=>o.solo))
export function preset(n:number):Patch {
  const pitches=[[0,7,12,19],[-5,2,10,21],[2,2,9,14],[-1,11,18,25],[0,3,10,17]][n]
  const shapes=[[1,.42,.32,.08,.18,.12,.03,.07,.02,.04],[.78,.13,.51,.26,.09,.34,.12,.02,.13,.03],[.86,.68,.22,.06,.32,.2,.04,.08,.12,.01],[.67,.06,.13,.41,.15,.04,.06,.21,.14,.08]]
  return {voices:pitches.map((pitch,i)=>({pitch,fine:[0,-5,4,8][i],pan:[0,-48,32,64][i],drift:[3,7,5,11][i]+n,volume:[82,51,37,26][i],mute:false,solo:false,h:shapes[(i+n)%4].map((x,j)=>j?x*(1-.08*n):x)})),
    cutoff:[1380,640,890,2800,1100][n],resonance:[4,7,1,5,8][n],drive:[32,49,67,20,42][n],echo:[24,37,13,32,18][n],space:[46,63,29,74,51][n],master:56}
}
export function response(ctx:BaseAudioContext) {
  const f=ctx.createBiquadFilter()
  f.type='lowpass'
  return f
}
export async function engine(a:AudioContext){
  await a.audioWorklet.addModule(processor)
  // Decorrelated, damped stereo impulse with a short predelay.
  const impulse=a.createBuffer(2,Math.floor(a.sampleRate*3.7),a.sampleRate)
  let seed=9431
  for(let c=0;c<2;c++){
    const samples=impulse.getChannelData(c)
    let y=0
    for(let j=Math.floor(.027*a.sampleRate);j<samples.length;j++){
      seed=Math.imul(16807,seed)>>>0
      const t=j/samples.length
      y+=(seed/2147483648-1-y)*(.34-.3*t)
      samples[j]=y*Math.exp(-6*t)
    }
  }
  const limit=a.createWaveShaper()
  limit.curve=Float32Array.from({length:4097},(_,i)=>.92*Math.tanh((i/2048-1)*1.1))
  const bus=a.createGain()
  bus.gain.value=0
  bus.connect(limit)
  const band=overtones(a,limit,impulse)
  // The kick sidechain ducks the drones after the overtone tap. Drum
  // transients stay out of Velvet and the combined signal reaches REC.
  const bed=a.createGain(),sum=a.createGain(),output=a.createWaveShaper()
  sum.gain.value=.5
  output.curve=Float32Array.from({length:8193},(_,i)=>{
    const x=(i/4096-1)*2
    return Math.abs(x)<.7?x:Math.sign(x)*(.7+.25*Math.tanh((Math.abs(x)-.7)/.25))
  })
  band.out.connect(bed).connect(sum).connect(output).connect(a.destination)
  async function rhythm(){
    const [kit]=await Promise.all([makeKit(a),a.audioWorklet.addModule(drums)])
    const node=new AudioWorkletNode(a,'strata-breaks',{channelCount:2,channelCountMode:'explicit',numberOfOutputs:3,outputChannelCount:[2,2,2]})
    node.port.postMessage({kit})
    node.connect(sum,0)
    // Keep the dry path intact. Output 1 adds only the difference while playing.
    band.out.connect(node)
    node.connect(bed,1)
    // A separate, bass-free room for the kit. Normalize each wall response
    // to unit energy so the sends translate between device sample rates.
    const walls=a.createBuffer(2,Math.ceil(a.sampleRate*.78),a.sampleRate)
    for(let c=0;c<2;c++){
      const data=walls.getChannelData(c)
      let energy=0
      for(let i=Math.floor(a.sampleRate*.012);i<data.length;i++){
        seed=Math.imul(16807,seed)>>>0
        data[i]=(seed/2147483648-1)*Math.exp(-8*i/a.sampleRate)
        energy+=data[i]**2
      }
      for(let i=0;i<data.length;i++)data[i]/=Math.sqrt(energy)
    }
    const room=a.createConvolver(),hp=response(a),lp=response(a)
    room.normalize=false;room.buffer=walls
    hp.type='highpass';hp.frequency.value=420;hp.Q.value=-3
    lp.frequency.value=8700;lp.Q.value=-3
    node.connect(hp,2).connect(room).connect(lp).connect(sum)
    return node
  }
  const capture=a.createMediaStreamDestination()
  output.connect(capture)
  const split=a.createChannelSplitter(2)
  output.connect(split)
  const analysers=[0,1].map(i=>{
    const node=a.createAnalyser()
    node.fftSize=8192
    node.smoothingTimeConstant=.76
    split.connect(node,i)
    return node
  })
  function channel(){
    const bank=new AudioWorkletNode(a,'strata-bank',{numberOfInputs:0,outputChannelCount:[2]})
    const drive=a.createGain(),sat=a.createWaveShaper(),filter=response(a),master=a.createGain()
    sat.curve=Float32Array.from({length:4097},(_,i)=>Math.tanh((i/2048-1)*2))
    sat.oversample='2x'
    master.gain.value=0
    bank.connect(drive).connect(sat).connect(filter).connect(master)
    const delay=a.createDelay(), feedback=a.createGain(), shade=response(a), echo=a.createGain()
    delay.delayTime.value=.437
    feedback.gain.value=.47
    shade.frequency.value=1250
    shade.Q.value=-5
    filter.connect(delay).connect(shade).connect(feedback).connect(delay)
    shade.connect(echo).connect(master)
    const room=a.createConvolver(), wet=a.createGain()
    room.buffer=impulse
    filter.connect(room).connect(wet).connect(master)
    master.connect(bus)
    function update(p:Patch,tables:Float32Array[],changed:number,transpose:number,glide:number,gate:boolean,muted:boolean){
      p.voices.forEach((v,i)=>bank.port.postMessage({i,hz:hz(v,transpose),glide,drift:v.drift,pan:v.pan/100,gain:gate&&enabled(p,v)?v.volume*.0024:0,table:changed===i||changed===-2?tables[i]:undefined}))
      const set=(param:AudioParam,x:number,t=.035)=>param.setTargetAtTime(x,a.currentTime,t)
      set(filter.frequency,p.cutoff);set(filter.Q,p.resonance)
      set(drive.gain,.48+p.drive*.025);set(echo.gain,p.echo*.006)
      set(wet.gain,p.space*.007)
      set(master.gain,muted?0:p.master*.008,.06)
    }
    function level(value:number){master.gain.setTargetAtTime(value*.008,a.currentTime,.04)}
    function dispose(){
      level(0)
      setTimeout(()=>{
        bank.port.postMessage({stop:true})
        bank.disconnect()
        feedback.disconnect()
        master.disconnect()
      },300)
    }
    return {update,level,dispose}
  }
  function transport(running:boolean,count:number){
    // Leave headroom for the sum while keeping one layer at the original gain.
    bus.gain.setTargetAtTime(running?1/Math.sqrt(Math.max(1,count)):0,a.currentTime,running?.14:.045)
  }
  return {channel,transport,analysers,capture,band,rhythm}
}
