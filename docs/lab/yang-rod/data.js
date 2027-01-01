// Tomanek & Stutts, Mendeley Data v1, CC BY 4.0. See NOTICE.md for changes.
export const article='https://x.com/jw2yang4ai/status/2138908009334284781';
export const measurements='https://data.mendeley.com/datasets/sbcf36976g/1';
export const paper='https://doi.org/10.1016/j.dib.2021.107632';
export const license='https://creativecommons.org/licenses/by/4.0/';
export const fingerprint='22561d286ed57a1107b49c892f710f84e90f0ea1ecc45734557a7b26948c3745';
export const names=[50,75,100].flatMap(c=>[1,2,3].map(r=>c+'al'+r));
export const methods=['none','proportional','constant'];
export const DEFAULT='proportional';

// Independent SciPy coefficients, fitted only to the six 50 °C and 75 °C runs.
// k and β are rates. c is a temperature drop per second.
const fits={
  5:[[.10673533628949386],[.6605153729174313,.06729771668019877],[6.121457873025904,13.427567199250682]],
  1:[[.10668893985800422],[.6613085215252406,.06738618515869621],[1158767.9231343507,2558888.2899896665]]
};
export function reference(hz){
  return Object.fromEntries(methods.map((law,j)=>{
    const [k,loss=0]=fits[hz][j];
    return [law,{law,k,loss}];
  }));
}
export async function decode(buffer){
  if(buffer.byteLength!==162108)throw Error('Unexpected sensor count');
  const hash=await crypto.subtle.digest('SHA-256',buffer);
  const got=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(got!==fingerprint)throw Error('Measurement checksum mismatch');
  const view=ArrayBuffer.isView(buffer)?new DataView(buffer.buffer,buffer.byteOffset,buffer.byteLength):new DataView(buffer);
  const values=Float64Array.from({length:buffer.byteLength/2},(_,i)=>view.getInt16(i*2,true)/100);
  return function run(name,hz){
    if(!names.includes(name)||![1,5].includes(hz))throw Error('Unknown trial or sample rate');
    const id=names.indexOf(name),step=5/hz,count=300*hz;
    const offset=n=>{
      if(!Number.isInteger(n)||n<0||n>count)throw Error('Invalid time');
      return (id*1501+n*step)*6;
    };
    function ends(n){const i=offset(n);return [values[i],values[i+5]]}
    function inside(n){const i=offset(n);return Array.from(values.subarray(i+1,i+5))}
    return {name,id,count,hz,dt:1/hz,train:id<6,ends,inside};
  };
}
export async function dataset(signal){
  const response=await fetch(new URL('aluminum.bin',import.meta.url),{signal});
  if(!response.ok)throw Error('HTTP '+response.status);
  return decode(await response.arrayBuffer());
}
