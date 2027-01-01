import {program,revisions,sizes} from './inputs.js';

// Keep successful source bytes in the tab. A new Worker checks the digest
// again before compiling. No uploaded data leaves the page.
const seen=new Map();
export async function request(options,loading,t,change,signal){
  const {revision}=options;
  if(revision==='yq')return;
  if(seen.has(revision))return seen.get(revision);
  const title=loading.textContent;
  loading.textContent=t('Checking ','正在核对 ')+revision+'.py …';
  try{
    const {bytes}=await program(revision,signal);
    seen.set(revision,bytes);
    loading.textContent=title;
    return bytes;
  }catch(e){
    if(signal.aborted)throw e;
  }
  return new Promise((resolve,reject)=>{
    const text=document.createElement('div'),upload=document.createElement('input');
    const baseline=document.createElement('button'),link=document.createElement('a');
    const file=revision+'.py';
    text.textContent=t('Could not verify '+file+'. Choose the original file locally or run YQ.',
      '未能核对 '+file+'。可在本机选择原文件，或运行 YQ 基线。');
    link.textContent=t('View pinned source','查看指定版本');
    link.href='https://github.com/SatoriYoukai/heuristic-learning-studies/blob/a7840d81a6b70946462dbfd37bf03eb76f6cdbc7/green-j/edits/'+file;
    link.target='_blank';link.rel='noopener noreferrer';
    baseline.type='button';baseline.textContent=t('Use bundled YQ','使用内置 YQ');
    baseline.onclick=()=>change('revision','yq');
    upload.type='file';upload.accept='.py';upload.setAttribute('aria-label',t('Open ','打开 ')+file);
    upload.onchange=async()=>{
      const selected=upload.files[0];
      if(!selected)return;
      try{
        if(selected.size!==sizes[revisions.indexOf(revision)])throw Error('Size mismatch');
        const {bytes}=await program(revision,signal,await selected.arrayBuffer());
        seen.set(revision,bytes);
        loading.classList.remove('gj-source');
        loading.textContent=title;
        resolve(bytes);
      }catch{
        text.textContent=t('File rejected. SHA-256 must match ','文件校验未通过，SHA-256 必须匹配 ')+file;
        upload.value='';
      }
    };
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    loading.classList.add('gj-source');
    loading.replaceChildren(text,link,upload,baseline);
  });
}
