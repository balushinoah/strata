// A folded torus sampled in two families of fine strands. The light comes
// through the folds by additive accumulation, without a screen-space blur.
export function sculpture(canvas:HTMLCanvasElement){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false})!
  const p=gl.createProgram()!
  for(const [type,code] of [[gl.VERTEX_SHADER,`#version 300 es
precision highp float;
uniform vec2 res,angle;
uniform vec4 weight;
uniform highp sampler2D tables;
uniform float zoom,t,pulse,dpr;
out vec3 color;
float hash(float n){return fract(sin(n*.1361)*43758.545);}
mat2 turn(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
void main(){
 float id=float(gl_VertexID),r=hash(id),j=hash(id+31.71);
 float u=6.2831853*(mod(id,768.)+r*.7)/768.;
 float v=6.2831853*(floor(id/768.)+j*.65)/512.;
 float a=u+.24*sin(3.*v+u+t*.19);
 float fold=sin(3.*u+t*.21)+.39*cos(5.*u-t*.22)+.21*sin(9.*u+v);
 float ripple=.014*sin(37.*u+v*9.+t*.3)+.007*cos(71.*v+23.*u);
 float wall=v+u*2.+.65*sin(3.*u+.4*t)+.4*cos(2.*v+u);
 // Each row of the texture is the exact PCM cycle sent to the worklet.
 vec4 displacement;
 for(int i=0;i<4;i++)displacement[i]=texelFetch(tables,ivec2(int(fract((u*float(i+2)+v+t*.08)/6.2831853)*2048.),i),0).r;
 ripple+=dot(displacement,weight)*.047;
 float radius=.57+(.245+weight.x*.058)*cos(wall)+.095*fold+.047*sin(v*5.+2.*u)+ripple;
 vec3 q=vec3(radius*cos(a),radius*sin(a),(.32+weight.y*.1)*sin(wall)+(.24+.11*weight.z)*fold);
 q.y+=.10*sin(2.*a+v+t*.24);
 q.xy*=1.+.06*sin(4.*v+3.*a+t*.17)+pulse*.1;
 float dust=pow(j,14.)*(hash(id+13.)-.45);
 q*=1.+dust*.38;
 q.z+=.03*cos(u*13.+v*7.)+dust*.36;
 q.yz=turn(angle.y+.12*sin(t*.17))*q.yz;
 q.xz=turn(angle.x+t*.093)*q.xz;
 q.xy=turn(-.42+.12*sin(t*.2))*q.xy;
 float z=3.6/(3.6-q.z);
 gl_Position=vec4(q.xy*z*zoom*min(res.x,res.y)/res,0.,1.);
 float rim=pow(.5+.5*cos(wall*2.+u*3.),4.);
 float strands=.27+.73*pow(.5+.5*cos(v*69.+u*2.),2.);
 float fire=smoothstep(.2,.88,cos(wall+.55)+.47*fold+weight.w*.24);
 vec3 col=mix(vec3(.85,.86,.81),vec3(1.,.115,.021),fire);
 color=col*(.16+.57*rim+.24*r)*strands*(.57+.45*q.z+.65*fire+.45*pulse)*(.95-.6*abs(dust));
 gl_PointSize=dpr*(.79+.65*r+.5*rim)*z*clamp(min(res.x,res.y)/(dpr*570.),.73,1.25);
}`],[gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
in vec3 color;out vec4 frag;
void main(){vec2 p=gl_PointCoord*2.-1.;frag=vec4(color*(1.-smoothstep(.0,1.,dot(p,p))),1.);}`]] as const){
    const shader=gl.createShader(type)!
    gl.shaderSource(shader,code);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)!)
    gl.attachShader(p,shader)
  }
  gl.linkProgram(p);gl.useProgram(p)
  const loc=(name:string)=>gl.getUniformLocation(p,name)
  const angle=loc('angle'),size=loc('res'),time=loc('t'),zoom=loc('zoom'),pulse=loc('pulse'),weight=loc('weight'),ratio=loc('dpr')
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
  gl.clearColor(.019,.023,.019,1)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.R32F,2048,4)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  function upload(tables:Float32Array[]){
    tables.forEach((v,i)=>gl.texSubImage2D(gl.TEXTURE_2D,0,0,i,2048,1,gl.RED,gl.FLOAT,v))
  }
  const camera={x:.2,y:.86,z:1}
  function render(t:number,level:number,w:number[]){
    const d=Math.min(devicePixelRatio,2),width=Math.round(canvas.clientWidth*d),height=Math.round(canvas.clientHeight*d)
    if(width!==canvas.width||height!==canvas.height){canvas.width=width;canvas.height=height;gl.viewport(0,0,width,height)}
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(size,width,height);gl.uniform2f(angle,camera.x,camera.y)
    gl.uniform1f(time,t);gl.uniform1f(zoom,camera.z*(width/d<500?.71:.805));gl.uniform1f(pulse,level)
    gl.uniform4fv(weight,w);gl.uniform1f(ratio,d)
    gl.drawArrays(gl.POINTS,0,768*512)
  }
  return {camera,render,upload}
}
