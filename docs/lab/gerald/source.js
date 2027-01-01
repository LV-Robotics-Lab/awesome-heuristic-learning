import {appearanceRev} from './looks.js';
import {entered} from '../calls.js';
import {runtime} from '../jepa2265/source.js';
import {exact,fixed} from '../jepa2265/simulation.js';

const pin='4da5b97aa21bb40cde0b867089b57970fafcbe5c';
const base='https://github.com/geraldpeng6/robot-homework/blob/'+pin+'/five/';
const maskedURL='https://github.com/geraldpeng6/robot-homework/blob/21f4af9597efe9c5c91ef3aadb678a3f53ba3d5c/five/robust.py';
const adaptURL='https://github.com/geraldpeng6/robot-homework/blob/'+appearanceRev+'/five/robust.py';
export const programs={
  adapt:{bytes:2974,length:6696,sha:'5b50f9c9ed31cd57469b0917585d1b47020424eb964e77ab9e0cab8720db6b41',
    plain:'2afb726a2643de1ffdde8bcc6a31c73bfa657a5f4c541147dfd93ae4088ea45b'},
  masked:{bytes:2880,length:6606,sha:'ce2e8cc9e4225e60e306e78bd40282f64a3b69e908156361d2a971b1c5a38443',
    plain:'f155632aa4f43c2181fee4213a69c68dba07e3df0ae23f5318dffd86c299276b'},
  small:{bytes:1827,length:3711,sha:'ca5ff64d1abee98a46ec3494770679274a78690bc546c7743df724a222765e29',
    plain:'d03ae027d15048d476ade06b8504de695555524c4c428ad58389e6e899a071e7'},
  robust:{bytes:2862,length:6571,sha:'1de2167cac72ecf3bd4d90009ce6eaccdeeb5fd2b9387720eed71248c8182d23',
    plain:'57fd5857e4c7402a7b3e6f4e1a61e76ae6b2ef0c1963bf070f0ee131ff92c79c'}
};

// Parse the only escapes used by these checksummed Latin-1 string literals.
// Do not interpret the Python wrapper or re-encode binary bytes as UTF-8.
export async function plaintext(revision,signal){
  if(!Object.hasOwn(programs,revision))throw Error('Unexpected program');
  const spec=programs[revision];
  const response=await fetch(new URL(revision+'.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('Policy HTTP '+response.status);
  const raw=await exact(response.body,spec.bytes,spec.sha);
  const start="#coding:latin1\nimport zlib\nexec(zlib.decompress(".length;
  const end=raw.length-".encode('latin1'),-15))".length-1;
  const quote=raw[start],body=[];
  if(![34,39].includes(quote)||quote!==raw[end])throw Error('Corrupt literal');
  for(let i=start+1;i<end;i++){
    if(raw[i]!==92){body.push(raw[i]);continue}
    const next=raw[++i];
    if(next===quote||next===92)body.push(next);
    else if(next===110||next===114||next===48)body.push(next===110?10:next===114?13:0);
    else throw Error('Unknown policy escape');
  }
  const stream=new Blob([new Uint8Array(body)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new TextDecoder('utf-8',{fatal:true}).decode(await exact(stream,spec.length,spec.plain));
}

export async function controller(revision,signal,inspectMasks=revision==='adapt'){
  const [py,code,bridge,setup,observer]=await Promise.all([
    runtime(),plaintext(revision,signal),
    fixed(new URL('../jepa2265/bridge.py',import.meta.url),
      'da4db40d4fc9624179a429ff030f379dc0a61b73113da503150a3dd1b8890415',signal),
    fixed(new URL('randomize.py',import.meta.url),'727477a07fd937701a1c4baf3cf1c2c9dd76a73a95d085c4f4fe0432af0c60ba',signal),
    inspectMasks?fixed(new URL('look.py',import.meta.url),'da681fc08cf22330607a2376eb15be02aa0566b86bc9ac580919d7e79dcfa8df',signal):''
  ]);
  signal.throwIfAborted();
  py.FS.writeFile('/program.py',code);
  globalThis.jepa_enter=entered;
  let sample=null;
  if(inspectMasks)globalThis.gerald_masks=(pixels,detail)=>{
    const buffer=pixels.getBuffer('u8');
    try{sample={...JSON.parse(detail),bits:buffer.data.slice()}}finally{buffer.release()}
  };
  py.runPython(bridge+'\n'+setup+'\n'+observer);
  const [reset,resume,expose,lighting,random,packet,inspect]=['reset','checked_resume','expose',
    'lighting','random_shift','parameter_packet','wrist_inspection'].map(k=>py.globals.get(k));
  return {
    code,source:revision==='adapt'?adaptURL:revision==='masked'?maskedURL:base+revision+'.py',random,
    modelDraws(...args){return JSON.parse(packet(...args))},
    takeMask(){const data=sample;sample=null;return data},
    reset(meta){sample=null;reset(meta.seed,meta.rng?JSON.stringify(meta.rng):'')},
    wrist(){return JSON.parse(inspect())},
    resume(){return JSON.parse(resume())},
    lighting(){return JSON.parse(lighting())},
    expose(raw){
      const frame=expose(raw),buffer=frame.getBuffer('u8');
      try{return buffer.data.slice()}finally{buffer.release();frame.destroy()}
    },
    dispose(){
      for(const fn of [reset,resume,expose,lighting,random,packet,inspect])fn.destroy();
      delete globalThis.jepa_enter;
      if(inspectMasks)delete globalThis.gerald_masks;
    }
  };
}
