import {github} from './assets.js';
import {upstream} from './sources.js';

// Only digest-matched local bytes are read. No file is transmitted.
export function askMissing(loader,box,signal,t){
  return new Promise(resolve=>{
    const msg=document.createElement('span');
    box.replaceChildren(msg);
    const group=document.createElement('div');
    box.classList.add('bh-missing');
    box.append(group);
    function refresh(){
      const gaps=loader.missing();
      if(!gaps.length){resolve();return}
      msg.textContent=loader.ledger?t('Choose the original trial_14 directory to include the Rust log and all 250 images. Everything stays in this browser.',
          '选择原始 trial_14 文件夹以核对 Rust 日志和全部 250 幅照片。文件只在此浏览器读取。')+' · '+gaps.length+t(' pending',' 项待选'):
        t('Unavailable or changed files. Select the matching originals from your computer. They stay here.',
          '部分文件无法读取或校验不符。可选择本机的原文件，仅在浏览器中读取。');
      group.replaceChildren();
      const folder=document.createElement('label'),files=document.createElement('label');
      group.append(folder,files);
      const back=document.createElement('a');
      const url=new URL(location.href);url.searchParams.delete('ledger');
      if(!loader.ledger)for(const key of ['sight','jpeg','rect'])url.searchParams.delete(key);
      back.href=url.href;
      back.textContent=loader.ledger?t('Use 10 input photos','仅用 10 幅决策图像'):t('Back to simulation','返回仿真');
      group.append(back);
      for(const node of [folder,files]){
        node.textContent=node===folder?t('Choose folder','选择目录'):t('Choose files','选择文件');
        const picker=document.createElement('input');
        picker.type='file';picker.multiple=true;
        if(node===folder)picker.webkitdirectory=true;
        picker.onchange=async()=>{
          const before=gaps.length;
          try{await loader.add(picker.files)}
          catch{if(signal.aborted)return}
          finally{
            refresh();
            if(before===loader.missing().length)msg.textContent=t('No missing file matched its pinned digest.','所选文件与缺失文件的校验值不符。');
          }
        };
        node.append(picker);
      }
      const rows=document.createElement('div');
      for(const [name,file] of gaps.slice(0,12)){
        const a=document.createElement('a');
        a.href=github+upstream.trial+'/'+name;
        a.textContent=name+' · '+file.sha.slice(0,10);
        a.title='SHA-256 '+file.sha;
        a.target='_blank';a.rel='noopener noreferrer';
        rows.append(a);
      }
      if(gaps.length>12){
        const link=document.createElement('a');
        link.href=github.replace('/blob/','/tree/')+upstream.trial;
        link.textContent=t('View the original folder','查看原始文件夹');
        link.target='_blank';link.rel='noopener noreferrer';
        rows.append(link);
      }
      group.append(rows);
    }
    refresh();
    signal.addEventListener('abort',()=>resolve(),{once:true});
  });
}
