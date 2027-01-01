import {lab,vmRoot} from './options.js';
import {inputs} from './inputs.js';
import {verified} from '../../upstream.js';

export const set=(el,v)=>{if(el.textContent!==v)el.textContent=v};
export const num=(v,n=3)=>v==null?'—':v.toFixed(n);
export const sec=tick=>num(tick*.005)+' s';
export const pose=p=>p==null?'—':'P'+(p+1);
export const fileLink=(cfg,f)=>f===cfg.file?cfg.weng+f:f.endsWith('.noe')?vmRoot+'examples/'+f:lab+f;
export const url=(link,label)=>{
  const a=document.createElement('a');a.href=link;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label+' ↗';
  return a;
};

// Last option for readers who have the official file but no GitHub CDN.
// No user-provided program is admitted without an exact SHA-256 match.
export function fileFallback(stage,cfg,t){
  if(typeof BroadcastChannel==='undefined')return ()=>{};
  const sha=inputs.weng[cfg.file];
  const channel=new BroadcastChannel('pen-paired-'+sha);
  let panel;
  const observe=new MutationObserver(()=>{
    if(!stage.isConnected||panel&&!panel.isConnected)close();
  });
  function close(){observe.disconnect();channel.close();panel?.remove()}
  observe.observe(stage.closest('.bench').parentElement,{childList:true,subtree:true});
  channel.onmessage=({data})=>{
    if(panel||!stage.isConnected||data?.need!==cfg.file)return;
    const el=panel=document.createElement('div');
    el.className='pp-offline';el.setAttribute('role','status');
    const copy=document.createElement('span'),picker=document.createElement('input');
    set(copy,t('The source hosts did not respond. Select the original 365-byte file to continue. It stays on your device.',
      '未能从源站取得文件。可选择作者的 365 字节原件继续，仅在本机校验并运行。'));
    picker.type='file';picker.setAttribute('aria-label',cfg.file);
    picker.onchange=async()=>{
      const file=picker.files[0];if(!file)return;
      try{
        if(file.size!==365)throw Error('size');
        const source=await verified(await file.arrayBuffer(),sha);
        channel.postMessage({source});close();
      }catch{
        set(copy,t('The length or digest differs. Choose the exact file.','长度或摘要不符，请选择原始文件。'));
        picker.value='';
      }
    };
    el.append(copy,url(cfg.weng+cfg.file,cfg.file),picker);
    stage.append(el);
  };
  return close;
}

export function reader(raw,scroll,task,cfg,t){
  const {originals,primary}=task.guide;
  const root=document.createElement('span'),tools=document.createElement('span'),code=document.createElement('span');
  const choice=document.createElement('select'),open=url(cfg.source,t('Source','出处'));
  const info=document.createElement('span'),copy=document.createElement('button');
  choice.setAttribute('aria-label',t('Show source file','选择源文件'));
  choice.add(new Option(t('Follow execution','跟随执行'),''));
  for(const name of Object.keys(originals))choice.add(new Option(name,name));
  copy.type='button';set(copy,t('Copy','复制'));
  tools.className='pp-reader';info.className='pp-file';code.className='pp-raw';
  tools.append(choice,open,copy);
  root.append(tools,info,code);
  raw.replaceChildren(root);
  let current,parts=[],glyphs,last,k='';
  function show(file){
    current=file;k='';
    open.href=fileLink(cfg,file);
    set(copy,t('Copy','复制'));
    const src=originals[file];
    set(info,file+'  ·  '+new TextEncoder().encode(src).length.toLocaleString('en-US')+' B');
    code.replaceChildren();
    glyphs=null;
    parts=src.split('\n').map((row,i)=>{
      if(i)code.append('\n');
      const el=document.createElement('span');
      el.dataset.ln=i+1;
      code.append(el);
      if(file===cfg.file&&i===0){
        const index=row.indexOf(task.packed);
        if(index<0||task.packed.length!==176)throw Error('Incorrect Python data');
        el.append(row.slice(0,index));
        glyphs=Array.from(task.packed,(c,j)=>{
          const x=document.createElement('span');x.textContent=c;
          x.title=pose(j%8)+' · q['+Math.floor(j/8)+'] · ord = '+c.codePointAt(0)+' → '+task.weights[j];
          el.append(x);return x;
        });
        el.append(row.slice(index+task.packed.length));
      }else if(file.endsWith('.noe')&&i===1){
        const k=row.indexOf('|')+1;
        el.append(row.slice(0,k));
        glyphs=Array.from({length:44},(_,j)=>{
          const x=document.createElement('span');x.textContent=row.slice(k+j*5,k+j*5+5);
          x.title='Base85 → ['+(j*4)+' … '+(j*4+3)+']';
          el.append(x);return x;
        });
      }else el.textContent=row;
      return el;
    });
    if(code.textContent!==src)throw Error('Source was changed by formatting');
    scroll.scrollTop=0;
  }
  function update(r,q){
    if(!r||raw.hidden)return;
    last=[r,q];
    const p=r.mode==='physics'?r.actual?.pose:null;
    const data=cfg.seven||cfg.base?cfg.file:cfg.noe;
    const file=r.span?.[0]??(p==null?null:data);
    const name=choice.value||file||current||primary;
    if(name!==current)show(name);
    const active=!!file&&name===file;
    const [a,b]=active&&r.span?r.span.slice(1):[0,0];
    const marker=active?p:null,key=name+'/'+a+'/'+b+'/'+marker;
    if(k!==key){
      k=key;
      for(let j=0;j<parts.length;j++)parts[j].className=j>=a-1&&j<b?'ws-hot':'';
      glyphs?.forEach((x,j)=>{
        // Each Base85 group spans four payload bytes. Adjacent 22-byte
        // poses may share a group. Highlight all groups covering the pose.
        const match=name===cfg.file?j%8===marker:4*j<22*(marker+1)&&4*j+4>22*marker;
        x.classList.toggle('ws-data',marker!=null&&match);
      });
      const target=parts[(a||0)-1]??(marker==null?null:parts[name===cfg.file?0:1]);
      if(target){
        const box=scroll.getBoundingClientRect(),start=target.getBoundingClientRect();
        const end=(b?parts[b-1]:target).getBoundingClientRect();
        if(start.top<box.top+40||end.bottom>box.bottom)
          scroll.scrollTop+=start.top-box.top-tools.offsetHeight-30;
      }
    }
    const stamp=r.span?r.span[0]+' · L'+r.span[2]:p!=null?
      pose(p)+(data===cfg.file?t(' · 22 characters',' · 22 字符'):t(' · Base85 groups',' · Base85 分组')):
      t('Evaluator / checks','评测与核对');
    set(q('.watch output'),stamp);
  }
  choice.onchange=()=>{if(choice.value)show(choice.value);if(last)update(...last)};
  copy.onclick=async()=>{
    const name=current;
    try{await navigator.clipboard.writeText(originals[name]);if(current===name)set(copy,t('Copied','已复制'))}
    catch{
      const r=document.createRange();
      r.selectNodeContents(code);getSelection().removeAllRanges();getSelection().addRange(r);
    }
  };
  show(primary);
  return update;
}
