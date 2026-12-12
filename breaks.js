// Fixed voice pool. Timing is counted in samples, including fractional
// carry between sixteenths. The UI only receives playhead notifications.
class Breaks extends AudioWorkletProcessor {
  constructor(){
    super()
    this.pool=Array.from({length:32},()=>({sample:null}))
    this.cursor=0
    this.takes=new Uint8Array(6)
    this.step=0
    this.wait=0
    this.activity=0
    this.level=0
    this.duck=0
    this.solo=0
    this.tone=[0,0]
    this.envelope=0
    this.attack=1-Math.exp(-1/(sampleRate*.003))
    this.recover=1-Math.exp(-1/(sampleRate*.082))
    // Capture the next eighth note, then halve its length on the grid.
    this.slice=new Float32Array(Math.ceil(sampleRate*.5)*2)
    this.cutStep=-1
    this.cutMix=0
    this.splice=0
    this.prevL=0;this.prevR=0
    this.at=0;this.length=1;this.loop=1
    this.duckMix=0
    this.blend=this.send=this.bass=this.sideBass=0
    // Constant-peak bandpass for the low-mid pocket in the centre.
    const w=2*Math.PI*185/sampleRate,alpha=Math.sin(w)/(2*.83)
    this.b=alpha/(1+alpha)
    this.a1=-2*Math.cos(w)/(1+alpha)
    this.a2=(1-alpha)/(1+alpha)
    this.z1=this.z2=0
    this.low=1-Math.exp(-2*Math.PI*145/sampleRate)
    this.port.onmessage=({data})=>{
      if(data.kit){this.kit=data.kit;return}
      if(data.playing&&!this.state?.playing){
        this.step=0;this.wait=0;this.cutStep=-1;this.cutMix=0;this.activity=this.duck=0
        for(const v of this.pool)v.sample=null
      }
      this.state=data
    }
  }
  strike(type,amp,delay,pitch=1){
    if(amp<=0)return
    const v=this.pool[this.cursor++%this.pool.length]
    const variant=this.takes[type]++%2
    v.sample=this.kit[type][variant]
    v.delay=Math.round(delay*sampleRate)
    v.pos=0
    v.type=type
    // Varispeed the upper slices with tempo, keeping the kick in tune.
    const speed=Math.max(.87,Math.min(1.16,this.state.bpm/148))
    v.speed=pitch*(type===0?1:speed*(.96+.04*amp))
    v.velocity=amp*this.state.mix.trim[type]
    v.gain=v.velocity*[1.09,1.04,.52,.55,.45,.83][type]
    v.pan=type===0?0:[0,-.045,.32,-.45,.4,-.16][type]+(variant-.5)*.085
    v.fade=1
    v.choke=false
  }
  tick(){
    const s=this.state, n=this.step%32, bar=Math.floor(this.step/16), i=n%16
    const beat=15/s.bpm
    const duration=beat*(1+(n%2?-1:1)*s.swing/100)
    this.wait+=duration*sampleRate
    if(s.cut){
      this.cutStep++
      if(this.cutStep===0)this.at=0
      if(this.cutStep===2)this.length=Math.max(1,this.at)
      if(this.cutStep>=2){
        const divisor=this.cutStep<4?1:this.cutStep<6?2:4
        if(divisor>1||this.cutStep===2){
          this.loop=Math.max(1,Math.round(this.length/divisor))
          this.at=0;this.splice=1
        }
      }
    }
    const fill=s.fill||(s.evolve&&bar%8===7&&i>=12)
    const alt=s.evolve&&bar%4===3
    const kick=s.pattern[0][n]/9,snare=s.pattern[1][n]/9,hat=s.pattern[2][n]/9,rim=s.pattern[3][n]/9
    if(kick)this.strike(0,kick,0)
    if(snare)this.strike(snare<.55?5:1,snare,.003)
    if(hat){
      for(const v of this.pool)if(v.sample&&v.type===4)v.choke=true
      this.strike(hat===1?4:2,hat,.001+(i%3)*.0014)
    }
    if(rim)this.strike(3,rim,.005,bar%2?.93:1.04)
    if(alt&&!fill){
      if(i===7&&!snare)this.strike(5,.34,.003)
      if(i===14)this.strike(2,.35,duration*.5)
      if(i===15&&!kick)this.strike(0,.6,0)
    }
    if(fill){
      const slot=i%8
      if(!snare&&slot!==2)this.strike(slot===5?3:5,[.72,.39,0,.61,.88,.45,.58,.7][slot],.002)
      if(slot===2||slot===6)this.strike(0,.68,duration*.5,.94)
      if(slot===1||slot===3||slot===7)this.strike(5,.45,duration*.5,1.09)
      if(slot===7)this.strike(1,.53,duration*.77,1.18)
      if(slot===4)this.strike(2,.54,duration*.5)
    }
    this.port.postMessage({step:n,kick,snare,fill})
    this.step++
  }
  process([input], [out,correction,room]){
    const s=this.state
    if(!this.kit||!s)return true
    if(!s.playing&&this.level<.00001&&this.solo<.00001&&this.blend<.00001)return true
    if((!s.cut||!s.playing)&&this.cutStep>=0)this.cutStep=-1
    const [l,r]=out
    const smooth=1/(sampleRate*.012),release=Math.exp(-1/(sampleRate*s.mix.release))
    const color=1-Math.exp(-6.283*1800*Math.pow(9,s.tone/100)/sampleRate)
    for(let j=0;j<l.length;j++){
      if(s.playing&&this.wait--<=0)this.tick()
      let x=0,y=0
      for(let k=0;k<this.pool.length;k++){
        const v=this.pool[k]
        if(!v.sample||v.delay-->0)continue
        if(v.pos===0&&v.type===0)this.activity=Math.max(this.activity,v.velocity)
        const i=v.pos|0
        if(v.choke)v.fade*=.989
        const z=(v.sample[i]+(v.sample[i+1]-v.sample[i])*(v.pos-i))*v.gain*v.fade
        x+=z*(1-v.pan);y+=z*(1+v.pan)
        v.pos+=v.speed
        if(v.pos>=v.sample.length-1||v.fade<.0001)v.sample=null
      }
      this.activity*=release
      this.duck+=(this.activity-this.duck)*.006
      this.solo+=((s.solo&&s.playing?1:0)-this.solo)*smooth
      this.level+=((s.playing?s.level*.0073:0)-this.level)*smooth
      this.duckMix+=((s.playing?s.duck*.009*s.level/100:0)-this.duckMix)*smooth
      this.blend+=((s.playing?Math.min(1,s.level/65):0)-this.blend)*smooth*.35
      this.send+=(s.mix.room-this.send)*smooth
      const a=input[0]?.[j]??0,b=input[1]?.[j]??a
      const mid=(a+b)*.5,side=(a-b)*.5
      const pocket=this.b*mid+this.z1
      this.z1=this.z2-this.a1*pocket
      this.z2=-this.b*mid-this.a2*pocket
      this.bass+=this.low*(mid-this.bass)
      this.sideBass+=this.low*(side-this.sideBass)
      // Narrow the sub, leave the upper stereo field breathing. Most of
      // the detector's gain reduction follows the bass of the drone.
      const dip=this.duck*this.duckMix
      const m=mid-this.blend*(.055*mid+.41*pocket)-dip*(.21*mid+.79*this.bass)
      const width=side+this.blend*(.09*side-.88*this.sideBass)
      correction[0][j]=(1-this.solo)*(m+width)-a
      correction[1][j]=(1-this.solo)*(m-width)-b
      this.tone[0]+=(x-this.tone[0])*color
      this.tone[1]+=(y-this.tone[1])*color
      // One linked compressor before the slice recorder. The first few
      // milliseconds pass, then the cymbal spill swells back into the gaps.
      const peak=Math.max(Math.abs(x),Math.abs(y))
      this.envelope+=(peak-this.envelope)*(peak>this.envelope?this.attack:this.recover)
      const drive=2.65/(1+1.55*this.envelope)
      let left=Math.tanh(this.tone[0]*drive),right=Math.tanh(this.tone[1]*drive)
      if(this.cutStep===0||this.cutStep===1){
        this.slice[this.at*2]=left;this.slice[this.at*2+1]=right
        this.at++
      }else if(this.cutStep>=2||this.cutMix>0){
        this.cutMix=Math.max(0,Math.min(1,this.cutMix+(this.cutStep>=2?1:-1)/(sampleRate*.006)))
        if(this.at>=this.loop){this.at=0;this.splice=1}
        if(this.splice===1){this.fromL=this.prevL;this.fromR=this.prevR}
        const blend=this.cutMix
        left+=(this.slice[2*this.at]-left)*blend
        right+=(this.slice[2*this.at+1]-right)*blend
        if(this.splice>0){
          left+=(this.fromL-left)*this.splice
          right+=(this.fromR-right)*this.splice
          this.splice=Math.max(0,this.splice-1/(sampleRate*.0015))
        }
        this.at++
      }
      this.prevL=left;this.prevR=right
      l[j]=left*this.level;r[j]=right*this.level
      room[0][j]=l[j]*this.send;room[1][j]=r[j]*this.send
    }
    return true
  }
}
registerProcessor('strata-breaks',Breaks)
