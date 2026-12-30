// A single lazy interpreter serves only the pinned four programs. The caller
// owns its two episode generators and releases them when the gallery switches.
import {loadPyodide} from '../pybot/python/pyodide.mjs';
import {release} from './release.js';

let pending;
const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);

async function read(path,hash){
  const response=await fetch(new URL('./'+path,import.meta.url));
  if(!response.ok)throw Error('Missing Loopback file '+path);
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(hash){
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==hash)
      throw Error('Different Loopback release file '+path);
  }
  return [path,bytes];
}

async function load(){
  const [py,files]=await Promise.all([
    loadPyodide({indexURL:new URL('../pybot/python/',import.meta.url).href}),
    Promise.all(Object.entries({...release.files,'observe.py':null,'bridge.py':null})
      .map(([name,hash])=>read(name,hash)))
  ]);
  py.FS.mkdirTree('/loopback/loopback_hl');
  py.FS.mkdirTree('/loopback/programs');
  const text={};
  for(const [name,bytes] of files){
    py.FS.writeFile('/loopback/'+name,bytes);
    text[name.split('/').at(-1)]=decode(bytes);
  }
  py.runPython("import sys\nsys.path.insert(0, '/loopback')\nfrom bridge import Session");
  const Session=py.globals.get('Session');
  return {text,start(){return Session()}};
}

export async function open(){
  if(!pending)pending=load().catch(e=>{pending=null;throw e});
  const {text,start}=await pending;
  const session=start();
  return {
    text,reset(bench,controller,stress,seed){
      return JSON.parse(session.reset(bench,controller,stress,seed));
    },
    resume(){return JSON.parse(session.resume())},
    direct(bench,controller,stress,seed){return session.direct(bench,controller,stress,seed)},
    audit(bench,controller){return JSON.parse(session.audit(bench,controller))},
    close(){session.close();session.destroy()}
  };
}
