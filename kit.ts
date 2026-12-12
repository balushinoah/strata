import kitUrl from './kit.wav?url'

// Six articulations with two recorded takes each. decodeAudioData resamples
// the whole reel to the device clock, so round absolute boundaries once.
export async function makeKit(context:AudioContext){
  const response=await fetch(kitUrl)
  if(!response.ok)throw new Error('Could not load the drum kit')
  const audio=await context.decodeAudioData(await response.arrayBuffer())
  const close=audio.getChannelData(0),breaks=audio.getChannelData(1)
  // Keep a clean low fundamental. The snares and hats mostly come from
  // the break, with a little close mic to restore the leading edge.
  const dry=[.97,.4,.19,.23,.22,.28]
  const wet=[.4,.55,.39,.41,.35,.65]
  const edge=(i:number)=>Math.round(i*.375*audio.sampleRate)
  return Array.from({length:6},(_,type)=>[0,1].map(take=>{
    const i=type*2+take
    const start=edge(i),samples=close.slice(start,edge(i+1))
    for(let j=0;j<samples.length;j++)samples[j]=samples[j]*dry[type]+breaks[start+j]*wet[type]
    return samples
  }))
}
