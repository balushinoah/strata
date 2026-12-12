// Four independent readers. A change of table crossfades at the current
// phase, even if the next pointer event arrives before this fade finishes.
class Bank extends AudioWorkletProcessor {
  constructor() {
    super()
    this.voices = Array.from({length:4},()=>({
      phase:0, gain:0, freq:0, pan:0, mix:1, old:new Float32Array(2048), table:new Float32Array(2048)
    }))
    this.port.onmessage = ({data}) => {
      if(data.stop){this.stopped=true;return}
      const v = this.voices[data.i]
      if (data.table) {
        for(let j=0;j<2048;j++) v.old[j] += (v.table[j]-v.old[j])*v.mix
        v.table = data.table
        v.mix = 0
      }
      if (!v.freq) v.freq = data.hz
      v.target = data
    }
  }
  process(_, [out]) {
    if(this.stopped)return false
    const [l,r] = out
    const rate = 1/(sampleRate*.025)
    for (let k=0;k<4;k++){
      const v=this.voices[k], t=v.target
      if (!t) continue
      // Glide to within 1% of the target in the displayed time.
      const glideRate=1-Math.exp(-4.605/(sampleRate*Math.max(.004,t.glide*.001)))
      const freq=t.hz * Math.pow(2,t.drift/1200 * (.66*Math.sin(currentTime*(.35+.13*k)+k)+.34*Math.sin(currentTime*.91+k*3)))
      for(let j=0;j<l.length;j++){
        v.gain += (t.gain-v.gain)*rate
        v.freq += (freq-v.freq)*glideRate
        v.pan += (t.pan-v.pan)*rate
        v.mix = Math.min(1,v.mix+rate)
        const i=v.phase|0, n=(i+1)&2047, f=v.phase-i
        const a=v.old[i]+f*(v.old[n]-v.old[i]), b=v.table[i]+f*(v.table[n]-v.table[i])
        const x=(a+v.mix*(b-a))*v.gain
        l[j]+=x*Math.sqrt((1-v.pan)*.5)
        r[j]+=x*Math.sqrt((1+v.pan)*.5)
        v.phase = (v.phase+v.freq*2048/sampleRate)%2048
      }
    }
    return true
  }
}
registerProcessor('strata-bank',Bank)

// Copy stereo audio in short blocks for a retrospective capture. This tap
// precedes the overtone return so the loop can never feed back into itself.
class Tap extends AudioWorkletProcessor {
  constructor(){
    super()
    this.data=new Float32Array(8192)
    this.offset=0
  }
  process([input]){
    if(!input.length)return true
    const [l,r=l]=input
    for(let j=0;j<l.length;j++){
      this.data[this.offset++]=l[j]
      this.data[this.offset++]=r[j]
      if(this.offset===this.data.length){
        this.port.postMessage(this.data)
        this.offset=0
      }
    }
    return true
  }
}
registerProcessor('strata-tap',Tap)

// Two overlapping half-speed read heads give the filtered mix a quiet lower
// register. Both channels share the same read positions and gain envelope.
class Understudy extends AudioWorkletProcessor {
  constructor(){
    super()
    this.length=Math.round(.091*sampleRate)
    this.ring=[new Float32Array(this.length+4),new Float32Array(this.length+4)]
    this.write=0
    this.phase=0
  }
  process([input],[out]){
    if(!input.length)return true
    const n=this.ring[0].length
    for(let i=0;i<out[0].length;i++){
      const f=this.phase, g=f<.5?f+.5:f-.5
      const a=(this.write-2-f*this.length+n)%n,b=(this.write-2-g*this.length+n)%n
      const u=Math.floor(a),v=Math.floor(b),w=.5-.5*Math.cos(2*Math.PI*f)
      for(let c=0;c<2;c++){
        const x=this.ring[c]
        x[this.write]=(input[c]||input[0])[i]
        const l=x[u]+(x[(u+1)%n]-x[u])*(a-u)
        const r=x[v]+(x[(v+1)%n]-x[v])*(b-v)
        out[c][i]=l*w+r*(1-w)
      }
      this.write=(this.write+1)%n
      this.phase=(this.phase+.5/this.length)%1
    }
    return true
  }
}
registerProcessor('strata-understudy',Understudy)
