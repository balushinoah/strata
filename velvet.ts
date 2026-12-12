// The material is always the actual stereo band cut from the mix. No
// oscillator or stored take supplies the pitch, beating or stereo motion.
export type Velvet = {soft:number,body:number,halo:number,swell:number,cycle:number,raw:boolean}
export function velvet(a:AudioContext,band:AudioNode,room:AudioBuffer){
  const input=a.createGain(),direct=a.createGain(),lower=a.createGain(),air=a.createGain()
  const mix=a.createGain(),envelope=a.createGain(),breath=a.createGain(),depth=a.createGain()
  const source=new AudioWorkletNode(a,'strata-understudy',{outputChannelCount:[2]})
  const shade=a.createBiquadFilter(),warm=a.createBiquadFilter(),damp=a.createBiquadFilter()
  shade.type='highshelf';shade.frequency.value=970
  warm.frequency.value=980;warm.Q.value=-4
  damp.frequency.value=1550;damp.Q.value=-5
  const smooth=a.createDynamicsCompressor()
  smooth.threshold.value=-24;smooth.knee.value=18;smooth.ratio.value=2.6
  smooth.attack.value=.028;smooth.release.value=.34
  const diffusion=a.createConvolver()
  diffusion.buffer=room
  // Compress the reflections and octave only. The middle path keeps the
  // fluctuations of nearby upper partials at their original speed.
  band.connect(input).connect(shade).connect(direct).connect(mix)
  shade.connect(smooth).connect(source).connect(warm).connect(lower).connect(mix)
  smooth.connect(damp).connect(diffusion).connect(air).connect(mix)
  const motion=a.createOscillator()
  motion.connect(depth).connect(breath.gain)
  motion.start()
  envelope.gain.value=0;depth.gain.value=0
  mix.connect(breath).connect(envelope)
  let lastGate=false
  function update(v:Velvet,gate:boolean,running:boolean){
    const set=(p:AudioParam,value:number,t=.06)=>p.setTargetAtTime(value,a.currentTime,t)
    const s=v.raw?0:v.soft/100
    set(shade.gain,-12*s)
    set(direct.gain,1-.61*s)
    set(lower.gain,v.raw?0:v.body*.0042)
    set(air.gain,v.raw?0:v.halo*.006)
    const d=v.cycle&&!v.raw?.45:0
    set(motion.frequency,1/Math.max(2,v.cycle))
    set(depth.gain,d,.2);set(breath.gain,1-d,.2)
    const open=running&&gate
    if(open!==lastGate||!running){
      const tau=!running||v.raw?.035:v.swell*(open?.28:.48)
      set(envelope.gain,open?1:0,tau)
      lastGate=open
    }
  }
  return {output:envelope,update}
}
