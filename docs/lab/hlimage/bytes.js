// The only external inputs are revision-pinned files with known digests.
const root='https://raw.githubusercontent.com/';
export async function read(url){
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('HTTP '+response.status+' '+url);
  return response;
}
async function bytes(url,digest){
  let data;
  for(let i=0;i<3;i++){
    try{
      const response=await read(url);
      data=new Uint8Array(await response.arrayBuffer());
      break;
    }catch(error){
      if(i===2)throw error;
      await new Promise(resolve=>setTimeout(resolve,400*(i+1)));
    }
  }
  const hash=await crypto.subtle.digest('SHA-256',data);
  if(Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')!==digest)
    throw Error('File integrity check failed for '+url);
  return data;
}
export const program=(manifest,path)=>bytes(root+'xisen-w/hl-imagenet/'+manifest.revision+'/'+path,manifest.files[path]);
export const jpeg=(file,sha)=>bytes(root+'KKaanDurmaz/tiny-imagenet-200/0056d67b3817e421ae001079c2372f82979eb003/train/'+file.split('_')[0]+'/images/'+file,sha);
