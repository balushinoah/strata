import {velvet,type Velvet} from './velvet'
export type Band=Velvet & {on:boolean,solo:boolean,low:number,high:number,level:number,pan:number,pitch:number}
export function overtones(a:AudioContext,source:AudioNode,room:AudioBuffer){
  const tap=new AudioWorkletNode(a,'strata-tap',{numberOfOutputs:0})
  const blocks:Float32Array[]=[]
  let running=false, loop:AudioBufferSourceNode|undefined
  source.connect(tap)
  tap.port.onmessage=({data})=>{
    if(!running)return
    blocks.push(data)
    if(blocks.length>Math.ceil(a.sampleRate*8/4096))blocks.shift()
  }
  const dry=a.createGain(),live=a.createGain(),send=a.createGain(),wet=a.createGain(),out=a.createWaveShaper()
  wet.gain.value=0
  // Preserve the original dry mix below the output ceiling.
  out.curve=Float32Array.from({length:8193},(_,i)=>{
    const x=(i/4096-1)*4
    return Math.abs(x)<.75?x:Math.sign(x)*(.75+.23*Math.tanh((Math.abs(x)-.75)/.23))
  })
  const sum=a.createGain(),pan=a.createStereoPanner()
  sum.gain.value=.25
  sum.connect(out)
  source.connect(dry).connect(sum)
  source.connect(live).connect(send)
  function pair(type:BiquadFilterType){
    return [-5.33,2.32].map(q=>{
      const f=a.createBiquadFilter()
      f.type=type;f.Q.value=q
      return f
    })
  }
  const highpass=pair('highpass'),lowpass=pair('lowpass')
  send.connect(highpass[0]).connect(highpass[1]).connect(lowpass[0]).connect(lowpass[1])
  const layer=velvet(a,lowpass[1],room)
  layer.output.connect(wet).connect(pan).connect(sum)
  const set=(p:AudioParam,x:number)=>p.setTargetAtTime(x,a.currentTime,.035)
  function update(b:Band,playing:boolean){
    if(playing&&!running)blocks.length=0
    running=playing
    highpass.forEach(f=>set(f.frequency,b.low))
    lowpass.forEach(f=>set(f.frequency,b.high))
    set(pan.pan,b.pan/100)
    if(loop)set(loop.playbackRate,2**(b.pitch/12))
    set(dry.gain,b.on&&b.solo?0:1)
    layer.update(b,b.on,playing)
    set(wet.gain,playing?10**(b.level/20):0)
  }
  let loopGain:GainNode|undefined
  function clear(){
    if(loop&&loopGain){
      set(loopGain.gain,0)
      loop.stop(a.currentTime+.28)
      loop=undefined
      loopGain=undefined
    }
    set(live.gain,1)
  }
  function freeze(recording?:AudioBuffer){
    const length=recording?recording.length:blocks.length*4096
    if(length<a.sampleRate*.45)throw Error('Play for a moment before freezing')
    // Equal-power overlap between the end and start keeps both channels in sync.
    const fade=Math.min(Math.round(a.sampleRate*.16),Math.floor(length/5))
    const buffer=a.createBuffer(2,length-fade,a.sampleRate)
    for(let c=0;c<2;c++){
      const samples=recording?.getChannelData(Math.min(c,recording.numberOfChannels-1))
      const read=(i:number)=>samples?samples[i]:blocks[i>>12][(i&4095)*2+c]
      const ch=buffer.getChannelData(c)
      for(let i=0;i<ch.length;i++){
        if(i>=fade)ch[i]=read(i)
        else{
          const theta=i/fade*Math.PI*.5
          ch[i]=read(ch.length+i)*Math.cos(theta)+read(i)*Math.sin(theta)
        }
      }
    }
    clear()
    loop=a.createBufferSource()
    loop.buffer=buffer;loop.loop=true
    loopGain=a.createGain();loopGain.gain.value=0
    loop.connect(loopGain).connect(send)
    loop.start()
    set(loopGain.gain,1);set(live.gain,0)
    return buffer.duration
  }
  return {out,update,freeze,clear}
}
