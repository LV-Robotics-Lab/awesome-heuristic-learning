import {createWorld} from './engine.js';
import {loadPyodide} from '../pybot/python/pyodide.mjs';

const url = path => new URL(path,import.meta.url).href;
async function read(path) {
  const r = await fetch(url(path));
  if (!r.ok) throw Error(path+' · HTTP '+r.status);
  return r;
}

async function checked(path,expected) {
  const bytes = new Uint8Array(await (await read(path)).arrayBuffer());
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  if (Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')!==expected) {
    throw Error('PixelCodePolicy · SHA-256 · '+path);
  }
  return bytes;
}

export async function release() {
  const index = await (await read('./release.json')).json();
  const rows = Object.entries(index.files), files = new Map();
  const get = async () => {
    while (rows.length) {
      const [path, meta] = rows.shift();
      files.set(path,await checked(path,meta.sha256));
    }
  };
  await Promise.all([get(),get(),get()]);
  return {index,files};
}

async function interpreter(progress) {
  const py = await loadPyodide({indexURL:url('../pybot/python/'),
    packageBaseUrl:url('../hlimage/wheels/'),stdout:()=>{},stderr:()=>{}});
  progress('packages');
  await py.loadPackage(['opencv-python','scipy','imageio'],{checkIntegrity:true,
    messageCallback:()=>{},errorCallback:message=>{throw Error(message)}});
  progress('importing');
  return py;
}

export async function install(progress=()=>{}) {
  const [py,{files,index}] = await Promise.all([interpreter(progress),release()]);
  for (const [path,data] of files) {
    const target = '/pixel/'+index.files[path].path;
    py.FS.mkdirTree(target.slice(0,target.lastIndexOf('/')));
    py.FS.writeFile(target,data);
  }
  return {py,files,index};
}

export async function controller(progress=()=>{},tracing=false) {
  const [{py,files,index},world,bridge]=await Promise.all([
    install(progress),checked('./world.wasm','d6281189fffa350fc724e0eb198d0d85de28726782bcb92176c3d534d8d43649').then(createWorld),
    read('./evaluate.py').then(r=>r.text())]);
  py.FS.writeFile('/pixel/evaluate.py',bridge);
  if(tracing)py.FS.writeFile('/pixel/observe.py',await (await read('./observe.py')).text());
  const versions=JSON.parse(py.runPython(bridge,{filename:'/pixel/evaluate.py'}));
  const Session=py.globals.get('Session');
  const instance=Session(world,tracing);
  const reset=instance.reset,next=instance.advance;
  return {
    versions,world,files,index,
    reset:seed=>JSON.parse(reset(seed)),
    advance:()=>JSON.parse(next())
  };
}
