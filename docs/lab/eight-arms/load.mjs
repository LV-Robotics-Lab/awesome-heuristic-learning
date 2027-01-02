import {assets,cell} from './cell.mjs'
const here=file=>new URL(file,import.meta.url)
export async function get(file,signal){
  const r=await fetch(here(file),{signal})
  if(!r.ok)throw Error(file+' · HTTP '+r.status)
  return r
}

export function loader(signal) {
  let cached=null,code=null,visual=null
  const read=async file=>{
    if(cached?.file===file)return cached.bytes
    const body=(await get('data/'+file,signal)).body
    const stream=body.pipeThrough(new DecompressionStream('gzip'))
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
    if(file.startsWith('model'))cached={file,bytes}
    return bytes
  }
  async function world(key){
    const [mod,job]=await Promise.all([
      code||=(get('engine.bin',signal).then(r=>r.arrayBuffer()).then(b=>WebAssembly.compile(b))),
      assets(key,read)])
    if(signal?.aborted)throw new DOMException('Aborted','AbortError')
    return cell(mod,job)
  }
  return {world,read,visual:()=>visual||=read('panda.bin')}
}
