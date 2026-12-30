import {basisEnd,priceEnd,pages,lines,classes,detail} from './core.js';
import {source,vision,matrix,modelLink} from './data.js';

export const clamp=(value,min,max)=>Math.max(min,Math.min(max,Math.round(+value)||0));
const hex=data=>Array.from(data,b=>b.toString(16).padStart(2,'0')).join(' ');
const signed=x=>(x<0?' − ':' + ')+Math.abs(x);

export function inspector(box,names,t,model,seek,changed){
  const {weights}=model;
  const sheet=document.createElement('section');
  sheet.className='cr-sheet';sheet.hidden=true;
  sheet.setAttribute('aria-label',t('Inspect a learned choice','检查学习参数'));
  sheet.innerHTML=`
    <div class="cr-inline"><strong></strong><button class="cr-close">${t('Back to photo','返回图片')}</button></div>
    <div class="cr-selects">
      <label>${t('Class','类别')} <select class="cr-class"></select></label>
      <label>${t('Row','行')} <select class="cr-row"></select></label>
    </div>
    <label class="cr-page"><span></span><input type="range" min="1" max="${pages}" aria-label="${t('Inspect page','检查页码')}"></label>
    <div class="cr-byte"></div>
    <div class="cr-options">${'<code></code>'.repeat(16)}</div>
    <p class="cr-eq"></p><p class="cr-bias"></p>
    <details><summary>${t('Inspect all 1,616,308 bytes','查看全部 1,616,308 字节')}</summary>
      <label>${t('Byte offset','字节位置')} <input type="number" min="0" max="${weights.length-1}" step="1"></label>
      <pre></pre>
    </details>
    <div class="cr-links">
      <a class="cr-download" download="cifar100-rules.bin">${t('Weights','权重')} ↓</a>
      <a href="${modelLink}" target="_blank" rel="noopener noreferrer">${t('Model','模型')} ↗</a>
      <a href="${source}" target="_blank" rel="noopener noreferrer">${t('Training','训练')} ↗</a>
      <a href="${vision}" target="_blank" rel="noopener noreferrer">${t('Vision','视觉')} ↗</a>
      <a href="${matrix}" target="_blank" rel="noopener noreferrer">${t('Matrix','矩阵')} ↗</a>
    </div>`;
  box.append(sheet);
  const q=s=>sheet.querySelector(s),row=q('.cr-row'),cls=q('.cr-class');
  const offset=q('input[type=number]'),range=q('input[type=range]'),close=q('.cr-close');
  const objURL=URL.createObjectURL(new Blob([weights],{type:'application/octet-stream'}));
  q('.cr-download').href=objURL;
  for(let j=0;j<classes;j++)cls.add(new Option(j+' · '+names[j],j));
  for(let j=1;j<=lines;j++)row.add(new Option(j,j));
  const picks=Array.from(sheet.querySelectorAll('.cr-options code'));
  let current;
  function bytes(){
    let start=clamp(offset.value,0,weights.length-1);
    const block=[];
    for(let i=start;i<Math.min(weights.length,start+64);i+=8){
      block.push(i.toString(16).padStart(6,'0')+'  '+hex(weights.subarray(i,i+8)));
    }
    q('pre').textContent=block.join('\n');
  }
  function show(s){
    if(sheet.hidden||!s.applied)return;
    current=s;
    const page=s.applied-1,r=+row.value-1,c=+cls.value;
    const {start,end,word,shift,slot,x,contribution}=detail(model,page,s.out,r,c);
    let after=s.scores[c];
    for(let j=lines-1;j>r;j--)after-=detail(model,page,s.out,j,c).contribution;
    range.value=s.applied;
    q('.cr-page span').textContent=t('Page ','第 ')+s.applied+' / '+pages;
    q('strong').textContent=t('Choice #','选择项 #')+((page*lines+r)*classes+c+1).toLocaleString('en-US');
    q('.cr-byte').textContent='['+start+', '+end+')  '+hex(weights.subarray(start,end))+
      ' · '+t('bit ','起始位 ')+shift+' → '+word.toString(2).padStart(5,'0');
    for(let j=0;j<picks.length;j++){
      const pick=picks[j];
      pick.textContent=s.out[r*16+j];
      pick.title='q['+j+']';
      pick.classList.toggle('picked',j===slot);
    }
    q('.cr-eq').textContent=(word<16?t('Add ','加上 '):t('Subtract ','减去 '))+'q['+slot+'] ('+x+') · '+
      (after-contribution)+signed(contribution)+' = '+after;
    q('.cr-bias').textContent=t('Bias ','初始分 ')+model.opening[c]+' @ '+(priceEnd+4*c)+
      ' · '+t('Page scale ','页倍率 ')+model.price[page].toPrecision(7)+' @ '+(basisEnd+4*page);
    offset.value=start;
    if(q('details').open)bytes();
  }
  function hide(){
    if(sheet.hidden)return;
    sheet.hidden=true;current=null;
  }
  function open(s,line,category,focus=true){
    row.value=clamp(line,1,lines);cls.value=clamp(category,0,classes-1);
    sheet.hidden=false;sheet.scrollTop=0;show(s);
    if(focus)close.focus({preventScroll:true});
  }
  const selection=()=>sheet.hidden?null:{row:+row.value,cls:+cls.value};
  close.onclick=()=>{hide();changed();box.querySelector('.cr-inspect').focus({preventScroll:true})};
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close.click()}};
  range.oninput=()=>seek(+range.value);
  row.onchange=cls.onchange=()=>{if(current)show(current);changed()};
  offset.oninput=bytes;
  q('details').ontoggle=()=>{if(q('details').open)bytes()};
  return {open,hide,show,selection,destroy(){URL.revokeObjectURL(objURL)}};
}
