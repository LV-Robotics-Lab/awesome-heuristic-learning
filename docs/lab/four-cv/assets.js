// Only the two model files and the selected image cross the worker boundary.
// The held-out labels and PyTorch rankings are for the comparison panel.
const pin='03d967bee58caa0905c6925443251a72d97fabfd';
const root='Trinkle23897/beating-neural-nets/'+pin+'/four-cv-tasks/';
export const github='https://github.com/Trinkle23897/beating-neural-nets/blob/'+pin+'/four-cv-tasks/';
const data='https://raw.githubusercontent.com/zalandoresearch/fashion-mnist/master/data/fashion/';
const archive='https://media.githubusercontent.com/media/'+root+'predictions/fashion/';
const source='https://raw.githubusercontent.com/'+root;
export const files={
  dictionary:[archive+'dictionary.npz','77298800aa6e9a35692ac3528421548b62deffb78991f0d3719999e64a8b2851'],
  linear:[archive+'linear.npz','c3246ffc27aac69965f32555a0da68b077b84d2c73fc285a1bd24a73b4a7bf70'],
  reference:[archive+'reference.npz','f23719524b783473768bd98faed92766fec2ae0c7c0bc92c5293905282c7ad6b'],
  images:[data+'t10k-images-idx3-ubyte.gz','346e55b948d973a97e58d2351dde16a484bd415d4595297633bb08f03db6a073'],
  labels:[data+'t10k-labels-idx1-ubyte.gz','67da17c76eaffca5446c3361aaab5c3cd6d1c2608764d35dfb1850b086bf8dd5'],
  'model.py':[source+'author/model.py','8477606c23d3047f92e2c13191dede42c3afb5959b87e6d4739bc55f2e7d78ca'],
  'class_controls.py':[source+'class_controls.py','640f4ea2975b1e6025ee3be1a57f634164de8fbc23862fe712b9fe6600407a59']
};
export async function verify(bytes,expected){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const value=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  if(value!==expected)throw Error('SHA-256 mismatch');
  return bytes;
}
export async function get(name,signal){
  const [url,hash]=files[name];
  const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])});
  if(!res.ok)throw Error(name+' · HTTP '+res.status);
  const bytes=await verify(new Uint8Array(await res.arrayBuffer()),hash);
  if(!url.endsWith('.gz'))return bytes;
  const raw=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(raw).arrayBuffer());
}
export function published(bytes,id){
  // little-endian int16 array top5.npy after the verified archive and NPY headers
  const row=new DataView(bytes.buffer,bytes.byteOffset+840371+id*10,10);
  return Array.from({length:5},(_,j)=>row.getInt16(2*j,true));
}
