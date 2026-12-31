import {verified} from '../upstream.js';

const origin='https://storage.googleapis.com/storage/v1/b/cvdf-datasets/o/mnist%2F';
async function idx(name,hash,offset,length,signal){
  const paths=[origin+name+'?alt=media','https://raw.githubusercontent.com/fgnt/mnist/master/'+name];
  for(const path of paths){
    try{
      const reply=await fetch(path,{credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])});
      if(!reply.ok)continue;
      const bytes=await verified(new Uint8Array(await reply.arrayBuffer()),hash);
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const data=new Uint8Array(await new Response(stream).arrayBuffer()).subarray(offset);
      if(data.length===length)return data;
    }catch{signal.throwIfAborted()}
  }
  throw Error('Could not verify '+name);
}

export async function dataset(signal){
  const [images,labels]=await Promise.all([
    idx('t10k-images-idx3-ubyte.gz','8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6',16,7840000,signal),
    idx('t10k-labels-idx1-ubyte.gz','f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6',8,10000,signal)
  ]);
  return {images,labels};
}

// A single image always runs in the visible stepper. Summary statistics and
// the two jump buttons are computed independently from worker predictions.
export function testSet({root,programs,tr,select,examples,signal}){
  const head=root.closest('.stage').querySelector('.stage-head');
  const slot=document.createElement('div');
  slot.className='d-dataset';
  slot.innerHTML='<button class="d-full"></button><label hidden># <input class="d-number" type="number" inputmode="numeric" min="0" max="9999" step="1" required></label>';
  head.querySelector('strong').after(slot);
  const toggle=slot.firstElementChild,input=slot.querySelector('input');
  input.setAttribute('aria-label',tr('MNIST test index, 0 to 9999','测试集编号，0 至 9999'));
  input.title=tr('Enter an index from 0 to 9999','输入 0 到 9999 之间的编号');
  const bar=document.createElement('div');
  bar.className='d-batch';bar.hidden=true;
  bar.innerHTML='<div class="d-count" role="status"></div><progress max="10000" value="0"></progress>'+
    '<button class="d-miss">'+tr('Next error','下一错例')+'</button>'+
    '<button class="d-split">'+tr('Disagreement','不同预测')+'</button><button class="d-run"></button>';
  root.appendChild(bar);
  const msg=bar.firstElementChild,progress=bar.querySelector('progress'),run=bar.querySelector('.d-run');
  const miss=bar.querySelector('.d-miss'),split=bar.querySelector('.d-split');
  const strip=root.querySelector('.d-strip');
  let set,controller,worker,stats,error='',full=false,current=0,variant=0;
  const format=n=>n.toLocaleString('en-US');
  const pixelRow=i=>({index:i,label:set.labels[i],pixels:set.images.subarray(i*784,(i+1)*784)});
  const buttonText=()=>controller?tr('Cancel','取消'):full?tr('Examples','示例'):tr('Test 10,000','测试 1 万张');
  function paint(){
    toggle.textContent=buttonText();
    toggle.title=controller?tr('Cancel download','取消下载'):full?tr('Back to 15 examples','返回 15 张示例'):
      tr('Load the official test set (1.6 MB) and run every program','加载官方测试集（1.6 MB），运行全部程序');
    slot.lastElementChild.hidden=!full;
    bar.hidden=!(full||controller||error);
    strip.hidden=!bar.hidden;
    progress.hidden=!worker;
    miss.hidden=split.hidden=!stats;
    run.hidden=!full;
    if(controller){
      msg.textContent=tr('Loading test images…','正在加载测试图像…');
    }else if(error){
      msg.textContent=error;
    }else if(stats){
      const {correct,errors}=stats.byProgram[variant];
      msg.innerHTML='<b>'+(correct/100).toFixed(2)+'%</b> <span>'+format(correct)+' / 10,000</span>';
      miss.title=tr('Next mistake by this program','本程序预测错误的下一张')+' · '+format(errors.length);
      split.title=tr('Next image where programs disagree','各程序预测不一致的下一张')+' · '+format(stats.different.length);
    }else{
      msg.textContent=worker?programs.length+tr(' programs',' 个程序')+' · '+Math.floor(progress.value/100)+'%':tr('10,000 test images','10,000 张测试图');
    }
    run.textContent=worker?tr('Stop','停止'):stats?'↻':tr('Test all','运行全部程序');
    run.title=run.ariaLabel=stats?tr('Run all programs again','重新测试全部程序'):run.textContent;
  }
  function update(i,v){
    variant=v;
    if(full){
      current=i;
      if(document.activeElement!==input)input.value=i;
    }
    paint();
  }
  function jump(i){
    current=i;
    input.value=i;
    select(pixelRow(i));
  }
  function advance(list){
    if(list.length)jump(list.find(i=>i>current)??list[0]);
  }
  input.onchange=()=>{
    if(input.validity.valid)jump(input.valueAsNumber);
    else input.value=current;
  };
  input.onkeydown=e=>{
    if(e.key==='Enter'){
      e.preventDefault();
      if(input.reportValidity())input.blur();
    }else if(e.key==='Escape'){input.value=current;input.blur()}
  };
  miss.onclick=()=>advance(stats.byProgram[variant].errors);
  split.onclick=()=>advance(stats.different);
  function stop(){
    controller?.abort();controller=null;
    worker?.terminate();worker=null;
  }
  function compare(){
    stop();error='';stats=null;progress.value=0;
    const fail=()=>{stop();error=tr('Test interrupted','测试中断');paint()};
    try{
      const w=worker=new Worker(new URL('./test-worker.js?v=readout',import.meta.url),{type:'module'});
      w.onerror=e=>{e.preventDefault();if(w===worker)fail()};
      w.onmessage=({data})=>{
        if(worker!==w)return;
        if(data.completed){
          progress.value=data.completed;
          progress.setAttribute('aria-label',format(data.completed)+' / 10,000');
          if(data.completed%500===0)paint();
          return;
        }
        const byProgram=data.all.map(pred=>{
          const errors=[];
          for(const [i,digit] of pred.entries())if(digit!==set.labels[i])errors.push(i);
          return {correct:set.labels.length-errors.length,errors};
        });
        const different=[];
        for(let i=0;i<set.labels.length;i++)if(data.all.some(pred=>pred[i]!==data.all[0][i]))different.push(i);
        stats={byProgram,different};stop();paint();
      };
      w.postMessage({images:set.images,programs});
      paint();
    }catch{fail()}
  }
  function leave(){
    stop();full=false;error='';paint();
  }
  async function open(index,runNow){
    error='';
    if(!set){
      const request=controller=new AbortController();
      paint();
      try{
        const data=await dataset(request.signal);
        if(request!==controller||signal.aborted)return;
        set=data;
      }catch{
        if(request!==controller||signal.aborted)return;
        error=tr('Download failed. Retry above.','下载失败，请点击上方重试。');
        controller=null;paint();return;
      }
      controller=null;
    }
    full=true;jump(index);
    if(runNow&&!stats)compare();
  }
  run.onclick=()=>{if(worker){stop();paint()}else compare()};
  toggle.onclick=()=>{
    if(controller){leave();return}
    if(full){leave();examples();return}
    open(current,true);
  };
  signal.addEventListener('abort',stop,{once:true});
  paint();
  return {open,leave,update,next:()=>jump((current+1)%10000),destroy(){stop();slot.remove()}};
}
