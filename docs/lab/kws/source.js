import {names,prettyNumber as number,source,repo} from './program.js';
import {digests,tree} from './manifest.js';

const ext=' target="_blank" rel="noopener noreferrer"';
export function originals(root,t,signal,query,follow){
  const $=s=>root.querySelector(s);
  const local=k=>new URL(k,import.meta.url).href;
  root.innerHTML='<div class="kw-files">'+
    '<button data-file="code" aria-pressed="true">kws.py</button>'+
    '<button data-file="model" aria-pressed="false">model.npz</button>'+
    '<button class="kw-copy">'+t('Copy','复制')+'</button>'+
    '<a class="kw-save" download="model.npz" hidden href="'+local('model.npz')+'">'+t('Save','下载')+' ↓</a>'+
    '<a href="'+local('LICENSE')+'"'+ext+'>MIT ↗</a></div>'+
    '<pre class="kw-source" tabindex="0"></pre>'+
    '<div class="kw-model" hidden>'+
    '<p>'+t('Select one element of either trained matrix. The first index is the input and the second is the output. The product below is one term of the sum.','两张训练矩阵均可逐项查看。第一个下标是输入，第二个下标是输出。下面显示的乘积是求和中的一项。')+'</p>'+
    '<label>'+t('Matrix','矩阵')+' <select class="kw-matrix"><option value="project">project · 8,036 × 340</option>'+
    '<option value="weights">weights · 58,311 × 12</option></select></label>'+
    '<div class="kw-index"><label>'+t('Row','行')+' <input type="number" min="0" value="0"></label>'+
    '<label>'+t('Column','列')+' <input type="number" min="0" value="0"></label></div>'+
    '<canvas class="kw-bars" role="img" tabindex="0" aria-label="'+t('Weights across a row. Select a column with left and right.','权重矩阵的一行。左右方向键可选择列。')+'"></canvas>'+
    '<output class="kw-weight"></output><p class="kw-effect"></p><p class="kw-mean"></p>'+
    '<p>'+t('The projection and classifier are stored as float16 and read as float32. The other arrays store 340 means, a common scale and the swing threshold.','投影和分类器以 float16 存储，按 float32 读取。其余参数为 340 个均值、公共尺度和响度起伏阈值。')+'</p>'+
    '<p class="kw-runtime"></p><p>6,370,477 B · SHA-256<br><code>'+digests['model.npz']+'</code></p>'+
    '<p><a href="'+repo+'/blob/main/train.py"'+ext+'>train.py ↗</a> · <a href="'+source+'"'+ext+'>kws.py ↗</a></p>'+
    '<p>swagshaw · <a href="https://api.github.com/repos/swagshaw/kws-without-neural-nets/git/trees/'+tree+'"'+ext+'>'+tree.slice(0,12)+' ↗</a></p></div>';
  const pre=$('.kw-source'),model=$('.kw-model'),matrix=$('.kw-matrix');
  const copy=$('.kw-copy'),save=$('.kw-save'),bars=$('.kw-bars');
  const [row,col]=model.querySelectorAll('input');
  const files=[...root.querySelectorAll('[data-file]')];
  let info,program=null,index=0,choice=0,ticket=0,active=null,values=null,find=()=>null,selected=null;
  const key=()=>matrix.value;
  function barChart(){
    if(!values||model.hidden||root.hidden)return;
    const dpr=Math.min(2,devicePixelRatio||1),w=bars.clientWidth,h=bars.clientHeight;
    if(w<1||h<1)return;
    bars.width=w*dpr;bars.height=h*dpr;
    const g=bars.getContext('2d');g.scale(dpr,dpr);
    const step=w/values.length,mid=h/2;
    const max=Math.max(1e-10,...values.map(Math.abs));
    g.fillStyle='#3b4a45';g.fillRect(0,mid,w,1);
    g.fillStyle='#ff9350';g.fillRect(choice*step,0,Math.max(step,2),h);
    values.forEach((v,k)=>{
      g.fillStyle=choice===k?'#fef4de':v>=0?'#7fd1b9':'#5899bb';
      g.fillRect(k*step,mid,Math.max(1,step-.5),-v/max*(mid-3));
    });
  }
  function render(){
    if(!info||!values||root.hidden||model.hidden)return;
    const project=key()==='project',name=key()+'['+index+', '+choice+']';
    const w=values[choice];
    const input=project?'d['+index+']':index===0?'1':index<=340?'z['+(index-1)+']':
      'z['+active.pair[0]+'] × z['+active.pair[1]+'] / √340';
    $('.kw-weight').textContent=name+' = '+w+(project?'':' · '+names(choice,t));
    const measured=find(project?'desc':'basis');
    $('.kw-effect').textContent=input+'  ·  '+(measured?
      number(measured.data[index])+' × '+number(w)+' = '+number(measured.data[index]*w):
      t('Waiting for this input','等待程序算出该输入'));
    $('.kw-mean').textContent=project?'mean['+choice+'] = '+info.mean[choice]+' · scale = '+info.scale:
      t('Silence threshold ','静音阈值 ')+info.swing;
    follow(key(),index,choice);
    barChart();
  }
  function move(n){
    choice=Math.max(0,Math.min(+col.max,Math.floor(n)||0));col.value=choice;render();
  }
  function fetchRow(){
    if(!info||model.hidden)return;
    const project=key()==='project';
    row.max=project?8035:58310;col.max=project?339:11;
    index=Math.max(0,Math.min(+row.max,Math.floor(+row.value)||0));
    row.value=index;values=active=null;
    move(col.value);
    $('.kw-weight').textContent='…';$('.kw-effect').textContent=$('.kw-mean').textContent='';
    bars.getContext('2d').clearRect(0,0,bars.width,bars.height);
    query({action:'weight',ticket:++ticket,name:key(),index});
  }
  function focus(){
    if(!selected||root.hidden||pre.hidden)return;
    const area=root.closest('.scrollcode'),box=area.getBoundingClientRect(),line=selected.getBoundingClientRect();
    if(line.top<box.top+40||line.bottom>box.bottom)
      area.scrollTop+=line.top-box.top-area.clientHeight*.40;
  }
  function tab(name){
    const isCode=name==='code';
    for(const el of files)el.setAttribute('aria-pressed',String(el.dataset.file===name));
    pre.hidden=copy.hidden=!isCode;model.hidden=save.hidden=isCode;
    root.closest('.scrollcode').scrollTop=0;
    if(isCode)focus();else fetchRow();
  }
  copy.onclick=async()=>{
    if(!program)return;
    try{await navigator.clipboard.writeText(program);copy.textContent=t('Copied','已复制')}
    catch{
      const r=document.createRange();r.selectNodeContents(pre);
      const sel=getSelection();sel.removeAllRanges();sel.addRange(r);
      copy.textContent=t('Selected','已选中');
    }
  };
  files.forEach(b=>b.onclick=()=>tab(b.dataset.file));
  row.onchange=fetchRow;col.onchange=()=>move(col.value);
  matrix.onchange=()=>{row.value=key()==='project'?0:341;col.value=0;fetchRow()};
  bars.onpointerdown=ev=>{
    const box=bars.getBoundingClientRect();
    move((ev.clientX-box.left)/box.width*(+col.max+1));
  };
  bars.onkeydown=ev=>{
    if(ev.key!=='ArrowRight'&&ev.key!=='ArrowLeft')return;
    ev.preventDefault();move(choice+(ev.key==='ArrowRight'?1:-1));
  };
  const ro=new ResizeObserver(barChart);ro.observe(bars);
  signal.addEventListener('abort',()=>ro.disconnect(),{once:true});
  pre.textContent=t('Verifying kws.py…','正在校验 kws.py…');copy.disabled=true;
  return {
    init(raw,v){
      info=v;program=raw;copy.disabled=false;
      $('.kw-runtime').textContent='Python '+v.python+' · NumPy '+v.numpy;
      const fragment=document.createDocumentFragment(),lines=raw.split('\n');
      lines.forEach((str,i)=>{
        const span=document.createElement('span');
        span.dataset.n=i+1;span.textContent=str+(i===lines.length-1?'':'\n');fragment.append(span);
      });
      pre.replaceChildren(fragment);fetchRow();
    },
    inspect(name,i,j){
      matrix.value=name;row.value=i;col.value=j;tab('model');
    },
    received(packet){
      if(packet.ticket!==ticket||packet.index!==index||packet.name!==key())return;
      active=packet;values=packet.row;render();
    },
    position(line,latest){
      find=latest;
      selected?.classList.remove('kw-active');
      selected=pre.querySelector('[data-n="'+line+'"]');
      selected?.classList.add('kw-active');
      focus();render();
    }
  };
}
