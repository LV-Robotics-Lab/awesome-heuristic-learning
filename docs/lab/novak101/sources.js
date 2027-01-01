// Only reviewed, SHA-256-pinned simulation files are requested. No hardware
// library, serial interface, user camera, operator address or credential.
const source=()=>import('../upstream.js');

export const repo='AidenNovak/so101-hl-sim2real';
export const home='https://github.com/'+repo;
const fixed={
  'mujoco.py':'f81631a5361034e8f18cc07e7dd4ac0e07f0195494568bcc2d1952dfb6e00e5c',
  'stops.py':'5a34e61c374a7cbbf35ff9ab3c3d2a82448a90fa122fbb240be21782d7edc955',
  'reference.json':'cb97071453dd05821c16a2777c10ef41425ea7a1c37bd8e986f3b43795160b2d',
  'pins.json':'8218402eb787d4f85507613369ba3130312d9da047d47de5aa09dfb8e6015eab',
  'models.json':'6eb972a1610de81fa8a43b8a2720ed0f56e967ee12375a27f006a9c159c43065',
  'so101_new_calib_camera.xml':'67fa9fb658242a3d3fe0984a0401a6782c215e658880087a42914d7b9addd65c'
};
export const text=value=>new TextDecoder('utf-8',{fatal:true}).decode(value);
export async function asset(name,signal,hash=fixed[name]){
  const {verified}=await source();
  const r=await fetch(new URL(name+(hash?'?v='+hash.slice(0,10):''),import.meta.url),{signal});
  if(!r.ok)throw Error('SO-101 · '+name+' · HTTP '+r.status);
  let b=new Uint8Array(await r.arrayBuffer());
  if(b[0]===31&&b[1]===139){
    const dec=new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'));
    b=new Uint8Array(await new Response(dec).arrayBuffer());
  }
  return hash?verified(b,hash):b;
}
export const manifest=async(name,signal)=>JSON.parse(text(await asset(name+'.json',signal)));

export function selection(releases){
  const items=[];
  for(const [tag,r] of Object.entries(releases)){
    for(const [path,digest] of Object.entries(r.files)){
      if(tag==='v1'&&releases.v2.files[path]===digest)continue;
      items.push({repo,path,digest,sha:r.revision,name:tag+'/'+path,file:'novak101/'+tag+'/'+path});
    }
  }
  const path='desk_tex.png';
  items.push({repo,path,sha:releases.v2.revision,name:'v2/'+path,file:'novak101/v2/'+path,
    digest:'6ffd274b419a6cb09eb9292940f9aacd6123d47c2f11098b6ff8690de5283937'});
  return items;
}
export async function originals(signal){
  const {verified,original}=await source();
  const list=selection(await manifest('pins',signal)),files={};
  const missing=()=>list.filter(x=>!files[x.name]);
  return {
    missing,
    async remote(){
      await Promise.all(missing().map(async x=>{
        try{files[x.name]=new Uint8Array(await original({...x,signal,timeout:12500}))}
        catch{/* report the complete missing list after both mirrors */}
      }));
      signal.throwIfAborted();
    },
    async local(choices){
      // A verified byte string is authoritative. A file name alone is not.
      for(const file of choices){
        if(!file.size||file.size>(file.name==='desk_tex.png'?900000:12500))continue;
        for(const x of missing().filter(x=>x.path===file.name)){
          try{files[x.name]=await verified(new Uint8Array(await file.arrayBuffer()),x.digest)}
          catch{/* another revision or a non-matching file */}
        }
      }
    },
    files
  };
}
export async function inspected(bytes,signal){
  const {verified}=await source();
  const list=selection(await manifest('pins',signal)),files={};
  for(const {name,sha,path,digest} of list){
    const b=bytes?.[name];
    if(path==='desk_tex.png'){
      if(!(b instanceof Uint8Array)||b.length!==856532)throw Error('SO-101 · desk');
      await verified(b,digest);continue;
    }
    if(!(b instanceof Uint8Array)||b.length>12500)throw Error('SO-101 · '+name);
    files[name]={text:text(await verified(b,digest)),link:home+'/blob/'+sha+'/'+path};
  }
  return files;
}
