import {inputs} from '../commands/inputs.js';
import {decode} from '../commands/index.js';
import {verified} from '../upstream.js';

export const hz=16000,hop=480;
const names=inputs.labels;
export const examples=inputs.examples.map(({file,sha},i)=>{
  const id=names[i%names.length]+(i>=names.length?'-miss':'');
  return {id,file,sha,key:file.split('/')[0],take:i>=names.length?2:1};
});

export function trim(pcm){
  const n=Math.min(pcm.length,12*hz);
  if(n<hop)throw Error('Short WAV');
  return pcm.subarray(0,n-n%hop);
}

async function sample(id,signal){
  const {sha}=examples.find(e=>e.id===id);
  const res=await fetch(new URL('../commands/'+id+'.wav?v='+sha.slice(0,12),import.meta.url),{signal});
  if(!res.ok)throw Error('WAV '+res.status);
  return decode(await verified(await res.arrayBuffer(),sha));
}

export async function recording(id,signal){
  if(id!=='pair')return trim(await sample(id,signal));
  const [a,b]=await Promise.all(['yes','up'].map(k=>sample(k,signal)));
  const joined=new Int16Array(a.length+b.length);
  joined.set(a);joined.set(b,a.length);
  return trim(joined);
}

export async function local(file){
  if(file.size>16e6)throw Error('File size');
  return trim(decode(await file.arrayBuffer(),12*hz));
}

// Listen to the same input at sample speed, or mute the frames rejected by
// either program without shifting any time boundaries.
export function sound(){
  let context,source;
  function stop(){
    if(!source)return;
    source.onended=null;
    source.stop();
    source.disconnect();
    source=null;
  }
  return {
    stop,
    close(){stop();context?.close()},
    async listen(pcm,frames,side,from,done){
      stop();
      context??=new AudioContext();
      const buffer=context.createBuffer(1,pcm.length,hz);
      const values=buffer.getChannelData(0);
      for(let i=0;i<pcm.length;i++){
        if(side<0||frames[Math.floor(i/hop)][side].score>0)values[i]=pcm[i]/32768;
      }
      source=context.createBufferSource();
      const active=source;
      source.buffer=buffer;source.connect(context.destination);
      await context.resume();
      if(active!==source)return;
      const start=context.currentTime;
      source.onended=done;
      source.start(0,from*.03);
      return ()=>from+Math.floor((context.currentTime-start)/.03);
    }
  };
}
