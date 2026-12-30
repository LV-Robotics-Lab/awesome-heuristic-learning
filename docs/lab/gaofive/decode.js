// Read-only glyph grouping based on YQ's verified image probe. No source
// text is embedded here. Only the fixed, hash-checked JPEG is accepted.
import {verified} from '../upstream.js';
import {LZMA} from './lzma.js';

const glyphs="0stTYR9|NC{S-`Z+X(1!gqw?~vB@L3A=Eiey#<;pKrJ2aFG$)OIknf*^u>&Mm8zjVxdb45PQlcU%7hWHDo_}6`";
const base85="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~";
const digest='30a532c19f684ade7fa4c35daf10e6611bf509d29b1ed4a11a038cab75569aee';
function compressed(text){
  const out=new Uint8Array(Math.floor(text.length*4/5));
  let p=0;
  for(let i=0;i<text.length;i+=5){
    let value=0;
    for(let k=0;k<5;k++)value=value*85+(i+k<text.length?base85.indexOf(text[i+k]):84);
    if(value>0xffffffff)throw Error('Invalid code group');
    for(let j=3;j>=0&&p<out.length;j--)out[p++]=value>>>(j*8);
  }
  return out;
}
function readGrid(rgba){
  const templates=[],top=new Uint8Array(56),cell=new Float32Array(1400);
  let text='';
  for(let row=0;row<41;row++)for(let col=0;col<117;col++){
    let n=0,peak=0;
    for(let y=0;y<50;y++){
      let p=((row*50+y)*3276+28*col)*4;
      for(let x=0;x<28;x++,p+=4){
        const intensity=Math.round(.299*rgba[p]+.587*rgba[p+1]+.114*rgba[p+2]);
        if(n<56)top[n]=intensity;
        cell[n++]=intensity;
        if(intensity>peak)peak=intensity;
      }
    }
    top.sort();
    const bg=(top[27]+top[28])*.5;
    if(peak-bg<=19)continue;
    let norm=0;
    for(let k=0;k<n;k++){cell[k]-=bg;norm+=cell[k]*cell[k]}
    norm=Math.sqrt(norm);
    for(let k=0;k<n;k++)cell[k]/=norm;
    let id=0;
    for(;id<templates.length;id++){
      const a=templates[id];let dot=0;
      for(let k=0;k<n;k++)dot+=cell[k]*a[k];
      if(dot>.972)break;
    }
    if(id===templates.length)templates.push(cell.slice());
    if(id>=glyphs.length)throw Error('Unexpected glyph '+id);
    text+=glyphs[id];
  }
  if(text.length!==3063||templates.length!==glyphs.length)throw Error('Different image grid');
  return text;
}
export async function decode(bytes){
  await verified(bytes,'cabe169c824effaf5db4d504fab48113deda64c04d7f909e6e5961ecb7b8d003');
  const image=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}),{colorSpaceConversion:'none'});
  const canvas=new OffscreenCanvas(3276,2050),ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,-90,-321);image.close();
  const packed=compressed(readGrid(ctx.getImageData(0,0,3276,2050).data));
  await verified(packed.buffer,'d0949c9f79dbb11618b3fc1846c9730c84bccc6eaef587a4b6f33ab2399ce98f');
  const data=LZMA.decompress(Array.from(packed));
  const original=typeof data==='string'?new TextEncoder().encode(data):Uint8Array.from(data);
  return verified(original.buffer,digest);
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=async({data})=>{
    try{const payload=await decode(data);postMessage({payload},[payload])}
    catch(e){postMessage({error:String(e)})}
  };
}
