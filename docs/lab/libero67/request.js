import {source} from './assets.js';
import {cover} from './layout.js';

// Only digest-matched local bytes are read. No file is transmitted.
export function askMissing(loader,box,signal,t,demo){
  return new Promise(resolve=>{
    const msg=cover(box,t,demo,'');
    const group=document.createElement('div');
    box.classList.add('l67-missing');
    box.append(group);
    function refresh(){
      const gaps=loader.need();
      if(!gaps.length){resolve();return}
      msg.textContent=t('Unavailable or changed files. Select the matching originals from your computer. They stay here.',
          '部分文件无法读取或校验不符。可选择本机的原文件，仅在浏览器中读取。');
      group.replaceChildren();
      const folder=document.createElement('label'),files=document.createElement('label');
      group.append(folder,files);
      for(const node of [folder,files]){
        node.textContent=node===folder?t('Choose folder','选择目录'):t('Choose files','选择文件');
        const picker=document.createElement('input');
        picker.type='file';picker.multiple=true;
        if(node===folder)picker.webkitdirectory=true;
        picker.onchange=async()=>{
          const before=gaps.length;
          try{await loader.add(picker.files)}
          finally{
            refresh();
            if(before===loader.need().length)msg.textContent=t('No missing file matched its pinned digest.','所选文件与缺失文件的校验值不符。');
          }
        };
        node.append(picker);
      }
      const rows=document.createElement('div');
      for(const [,file] of gaps){
        const a=document.createElement('a');
        a.href=source(file.upstream,file.path);
        a.textContent=file.path+' · '+file.digest.slice(0,10);
        a.title='SHA-256 '+file.digest;
        a.target='_blank';a.rel='noopener noreferrer';
        rows.append(a);
      }
      group.append(rows);
    }
    refresh();
    signal.addEventListener('abort',()=>resolve(),{once:true});
  });
}
