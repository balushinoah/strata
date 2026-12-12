import {engine,type Patch} from './audio'

export type Layer = {
  patch:Patch, name:string, octave:number, note:number, glide:number, hold:boolean,
  waiting:boolean, muted:boolean, gate:boolean,
  channel?:ReturnType<Awaited<ReturnType<typeof engine>>['channel']>
}

export const maxLayers=4
const notes=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
export function noteName(midi:number){
  return notes[(midi+12)%12]+(Math.floor(midi/12)-1)
}

export function mixer(layers:Layer[],names:string[],select:(layer:Layer)=>void,remove:(layer:Layer)=>void,change:()=>void){
  const rack=document.querySelector<HTMLElement>('#strips')!
  const add=document.querySelector<HTMLButtonElement>('#addLayer')!
  function rebuild(){
    rack.replaceChildren()
    add.disabled=layers.length>=maxLayers
    layers.forEach((layer,i)=>{
      const strip=document.createElement('div')
      strip.className='strip'
      strip.innerHTML='<button class="pick"><b>0'+(i+1)+'</b><span></span><em></em></button><input type="range" min="0" max="100" aria-label="Layer '+(i+1)+' level"><button class="mute" aria-label="Mute layer '+(i+1)+'">M</button><button class="remove" aria-label="Remove layer '+(i+1)+'">×</button>'
      strip.querySelector('button')!.onclick=()=>select(layer)
      const level=strip.querySelector('input')!
      level.oninput=()=>{
        layer.patch.master=level.valueAsNumber
        layer.channel?.level(layer.muted?0:layer.patch.master)
        change()
      }
      strip.querySelector<HTMLButtonElement>('.mute')!.onclick=()=>{
        layer.muted=!layer.muted
        layer.channel?.level(layer.muted?0:layer.patch.master)
        change()
      }
      const del=strip.querySelector<HTMLButtonElement>('.remove')!
      del.disabled=layers.length===1
      del.onclick=()=>remove(layer)
      rack.append(strip)
    })
  }
  function draw(active:Layer){
    if(rack.children.length!==layers.length)rebuild()
    layers.forEach((layer,i)=>{
      const strip=rack.children[i]
      strip.classList.toggle('current',active===layer)
      strip.querySelector('.pick')!.setAttribute('aria-pressed',String(active===layer))
      strip.querySelector('span')!.textContent=names[Number(layer.name)]??layer.name
      strip.querySelector('em')!.textContent=layer.waiting?'Play a note':noteName(33+layer.patch.voices[0].pitch+layer.octave*12+layer.note)
      strip.querySelector('input')!.value=String(layer.patch.master)
      strip.querySelector('.mute')!.setAttribute('aria-pressed',String(layer.muted))
      strip.querySelector('input')!.title='Level '+layer.patch.master+'%'
    })
  }
  return draw
}
