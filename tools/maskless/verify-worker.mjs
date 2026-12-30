// Tests only. The UI worker and controller cannot read the validation references.
import {controller} from '/lab/maskless/controller.js';

const assert=(flag,s)=>{if(!flag)throw Error(s)};
async function check(model,clip,variant,limit){
  const key=clip+'-'+variant;
  const s=await model.start(clip,variant);
  const n=(s.objects+1)*480*270,pixels=s.width*s.height;
  assert(s.seed.length===pixels&&s.rgb.length===pixels*3,key+' input length');
  let index=0,outputs=0,different=0,exact=0,worst=0,ss=0,total=0,steps=0;
  const masks=[],rows=[];
  while(index<=limit){
    let e,search=0,posterior=0,output=0;
    do{
      e=await model.next();
      if(index===1&&limit===1)console.log(e.kind+' '+e.source+' '+e.visual+' '+(e.view?.length||0)+' '+JSON.stringify(e.calls.slice(0,3)));
      assert(e.frame===index,key+' frame mismatch '+index+' vs '+e.frame);
      steps++;
      if(e.kind==='search'){
        search++;assert(e.count===search*11,key+' bad search');
      }
      if(e.visual==='posterior'){
        posterior++;
        assert(e.view.length===s.objects*480*270,key+' bad map');
      }
      if(e.kind!=='output')continue;
      outputs++;output++;
      assert(e.full.length===n*4&&e.mask.length===pixels&&posterior===1,key+' bad output size');
      const r=await fetch('/_truth/'+key+'/'+index+'.z');
      if(!r.ok)throw Error('Set MASKLESS_REFERENCE to the native.py output directory');
      const bytes=await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
      assert(bytes.byteLength===n*4+pixels*2,key+' bad native reference');
      const pred=new Float32Array(e.full.buffer,e.full.byteOffset,n),ref=new Float32Array(bytes,0,n);
      const mask=new Uint8Array(bytes,n*4,pixels);
      let max=0,err=0,changed=0;
      for(let k=0;k<n;k++){
        const d=pred[k]-ref[k];
        max=Math.max(Math.abs(d),max);err+=d*d;
      }
      assert(Number.isFinite(max),key+' nonfinite result');
      const changes=[];
      let last=0;
      for(let k=0;k<pixels;k++){
        if(e.mask[k]!==mask[k])changed++;
        if(e.mask[k]!==last){changes.push(k,e.mask[k]);last=e.mask[k]}
      }
      masks.push(changes);
      rows.push({frame:index,max,rms:Math.sqrt(err/n),changed});
      ss+=err;total+=n;different+=changed;exact+=Number(!changed);worst=Math.max(worst,max);
      if(index%10===0)console.log(key+' '+index+' frames, max '+worst+', '+different+' changed pixels');
    }while(e.kind!=='previous');
    assert(search===(index?11:0)&&output===(index?1:0),key+' missing events');
    if(index===59)assert(e.last,key+' not complete');
    index++;
  }
  return {key,masks,stats:{steps,outputs,values:total,max:worst,rms:Math.sqrt(ss/total),
    pixels:outputs*pixels,different,exact},rows};
}
self.onmessage=async({data:{clips,limit}})=>{
  try{
    const model=await controller(new AbortController().signal,true);
    postMessage({type:'versions',versions:model.versions});
    for(const key of clips){
      const [clip,variant]=key.split('-');
      postMessage({type:'run',...await check(model,clip,variant,limit)});
    }
    model.close();postMessage({type:'done'});
  }catch(e){postMessage({type:'error',message:String(e)+'\n'+e.stack})}
};
