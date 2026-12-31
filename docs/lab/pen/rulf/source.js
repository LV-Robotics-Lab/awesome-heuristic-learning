import {original,verified} from '../../upstream.js';
import {runtime} from '../../jepa2265/source.js';
import {unpack} from './engine.js';
import {pairs,revision} from './options.js';

const program='44336f5f8e32e8f5eceaa0714cbf29ba3c8e930276c8d9a1c3bd4d9cbb5384e5';
const observer='bb483b76979c55d63c04efae5be6468acea268feab4eca1cda1bd21dca6a78d2';
const decoder=new TextDecoder('utf-8',{fatal:true});

async function opening(signal){
  const bytes=await original({repo:'Trinkle23897/beating-neural-nets',
    sha:'bbf62bc062c414a93d293769867ca0a9adfae2ae',path:'unitree/365b.py',file:'365b.py.txt',
    digest:'03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b',signal});
  // Same local conversion as prepare.adapt. Neither motion text is bundled.
  const [head,codes,tail]=decoder.decode(bytes).split("'");
  const table=[...codes];
  for(const [index,delta] of [[141,-1],[142,3]]){
    const v=(table[index].codePointAt(0)+delta)%226;
    table[index]=String.fromCodePoint(v<=31||[39,92,127].includes(v)?v+226:v);
  }
  const result=head+"'"+table.join('')+"'"+tail.replace('+18.299+i','+17.549+i');
  await verified(new TextEncoder().encode(result),
    '368f884395b913b64ce7be47b8584a9b9366d20922ba7a3625e54c3f72422f5e');
  return result;
}

export async function controller(signal){
  const [py,bundle,bridge,start]=await Promise.all([
    runtime(['numpy']),unpack('./program.bin',program,signal),fetch(new URL('./runner.py.txt?v='+observer.slice(0,12),import.meta.url),{signal})
      .then(r=>r.arrayBuffer()).then(b=>verified(b,observer)),opening(signal)
  ]);
  const text=decoder.decode(bundle),data=JSON.parse(text);
  if(data.revision!==revision)throw Error('Rulf revision mismatch');
  signal.throwIfAborted();
  py.runPython(decoder.decode(bridge));
  const [install,begin,next,audit]=['install','begin','next_call','audit_report'].map(s=>py.globals.get(s));
  const versions=install(text,start);
  install.destroy();
  return {
    versions,texts:data.texts,start,
    reset(config,seed,sim){
      const pair=pairs.find(v=>v[1]===Number(seed))?.[0];
      const row=data.drops[config.scene][pair];
      if(!row||row.seed!==Number(seed))throw Error('Unknown Rulf release');
      sim.reset(row.q);
      begin(config.scene,config.version,JSON.stringify(row.eye),sim);
      return {pair,eye:row.eye,seed:row.seed};
    },
    next(){return JSON.parse(next())},
    audit(){return JSON.parse(audit())},
    destroy(){begin.destroy();next.destroy();audit.destroy()}
  };
}
