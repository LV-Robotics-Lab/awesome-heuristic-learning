import {verified} from '../upstream.js';
export const commit='def58a55827b4f164a43f873cc81789b8b82a093';
export const repo='https://github.com/the0cp/anonymous-cube/blob/'+commit+'/';
const members={
  cube:'8c35876e58cccd75d02bbc6e7548d0ef0ea73f439d92778b64784ec285bd2d48',
  small:'5db1038a452b78442d591a4372391bdfee4ddfd48e9e6a7686076d31e55bb897',
  demo:'fb277e56bc968d2fb0e12945a85e90a572ed74ca03ed63a52f9e994d5aa2dbb2'
};
async function read(url){
  const r=await fetch(url);
  if(!r.ok)throw Error('Cube source HTTP '+r.status);
  return r.arrayBuffer();
}
export async function boot(py,load=read){
  const decoder=new TextDecoder('utf-8',{fatal:true});
  const files={};
  for(const [name,hash] of Object.entries(members)){
    const data=await load(new URL('upstream/'+name+'.py.txt',import.meta.url));
    files[name]=decoder.decode(await verified(data,hash));
  }
  py.runPython(decoder.decode(await load(new URL('observe.py.txt',import.meta.url))));
  const install=py.globals.get('install');
  install(JSON.stringify(files));install.destroy();
  const start=py.globals.get('start'),step=py.globals.get('step');
  return {files,start,step:()=>JSON.parse(step())};
}
