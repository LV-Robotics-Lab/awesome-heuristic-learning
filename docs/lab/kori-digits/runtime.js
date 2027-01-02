import {parsePrograms,revision,source} from '../mnist/engine.js?v=fold1';
import {referenceFile} from '../reference.js';
import {verified} from '../upstream.js';
const asset=n=>new URL(n,import.meta.url).href;
const prefix='https://github.com/koriyoshi2041/heuristic-learning-experiments/blob/1eee18e784b768a96a762386da5f245502f4fa72/extensions/digits/';
export const centerURL=prefix+'center.py';
export async function boot(){
  const [py,center,driver,programs]=await Promise.all([
    import('../pybot/python/pyodide.mjs').then(async({loadPyodide})=>{
      const py=await loadPyodide({indexURL:asset('../pybot/python/'),packageBaseUrl:asset('../hlimage/wheels/')});
      await py.loadPackage('numpy',{checkIntegrity:true,messageCallback(){},errorCallback:m=>{throw Error(m)}});
      return py;
    }),
    fetch(asset('center.py')).then(r=>r.arrayBuffer()).then(buf=>verified(buf,'7f4c6c1af94defc77ec96daf857891a0c578c2fc0a7855ff51e3c553a48f027c')),
    fetch(asset('observe.py')).then(r=>r.text()),
    (async()=>{
      for(const url of ['https://raw.githubusercontent.com/'+revision,
        'https://cdn.jsdelivr.net/gh/'+revision.replace('bench/','bench@'),
        'https://api.github.com/repos/paperpaper886/mnist-byte-golf-bench/contents/data.js?ref='+revision.split('/')[2]]){
        try{
          const r=await referenceFile(url,{credentials:'omit',signal:AbortSignal.timeout(9500),headers:url.includes('api.github')?{Accept:'application/vnd.github.raw+json'}:{}});
          if(r.ok)return await parsePrograms(await r.text());
        }catch{}
      }
      throw Error('MNIST program SHA-256');
    })()
  ]);
  const files={'center.py':{text:new TextDecoder().decode(center),link:centerURL}};
  py.FS.writeFile('center.py',new Uint8Array(center));py.FS.writeFile('observe.py',driver);
  for(const {raw,size} of programs.slice(0,2)){
    const key=size+'.py';
    py.FS.writeFile(key,raw);
    files[key]={text:raw,link:source,archive:true};
  }
  py.runPython('import observe');
  return {py,files,trace:py.runPython('observe.trace')};
}
