import {tag} from '../program-view/view.js';
import {nameOf} from './labels.js';
import {put} from './ui.js';

// Only this gallery's recorded RMSE values. These never enter the worker.
let saved;
export function records(signal){
  if(saved)return saved;
  saved=fetch(new URL('comparison.json',import.meta.url),{signal}).then(async r=>{
    if(!r.ok)throw Error();
    const data=await r.json();
    if(!Array.isArray(data)||data.length!==128||
      !data.every(p=>p?.length===2&&p.every(Number.isFinite)))throw Error();
    return data;
  }).catch(e=>{saved=null;throw e});
  return saved;
}

export function report(ctx,actions){
  const {panel,tr:t,signal}=ctx;
  const $=s=>panel.querySelector(s);
  const popup=$('.ant-report'),note=$('.ant-report-note'),stats=$('.ant-report-stats');
  const sort=$('.ant-sort'),sweep=$('.ant-sweep'),table=$('.ant-table');
  let measured,local,step=0,running=false,dev=0,order;
  function update(){
    if(!measured)return;
    const data=local||measured;
    const done=local?Math.floor(step/2):128;
    const heading=t('Paired masks','配对测试板')+' '+done+' / 128';
    put(note,local?heading+' · '+t('This browser','当前浏览器')+' · max |Δ| '+dev.toExponential(1):
      t('Recorded Chrome results. Choose a board to compute both models locally.',
        '表格为 Chrome 复测数据，选择测试板可在本机重算两版。'));
    put(sweep,running?t('Stop','停止'):local?t('Show records','查看复测记录'):t('Rerun 128','重跑 128 块'));
    sweep.disabled=!actions.ready()&&!local;
    sweep.title=actions.ready()?'':t('Load both models first','先加载两个模型');
    stats.replaceChildren();
    for(const [label,lo,hi] of [[t('Original','原测试'),0,64],[t('New','新测试'),64,128],[t('All','全部'),0,128]]){
      const set=data.slice(lo,Math.min(hi,done)),row=tag(stats,'div');
      tag(row,'span','',label+' · '+set.length);
      for(const n of [0,1]){
        const sum=set.reduce((a,b)=>a+b[n],0),low=set.filter(x=>x[n]<.1).length;
        tag(row,'strong','','H'+(9+n)+'  '+(set.length?(sum/set.length).toFixed(5):'—'));
        tag(row,'small','',t('Below 0.1','低于 0.1')+'   '+low+'/'+set.length);
      }
    }
    if(!running||!order){
      order=Array.from({length:128},(_,i)=>i);
      const key=i=>sort.value==='1'?-measured[i][1]:sort.value==='2'?measured[i][1]-measured[i][0]:i;
      order.sort((a,b)=>key(a)-key(b));
      sort.disabled=running||!!local;
    }
    const labels=actions.labels();
    if(!running||table.children.length<129){
      table.replaceChildren(table.firstElementChild);
      for(const i of order){
        const line=tag(table,'button');line.dataset.board=i;
        line.disabled=running;
        const label=labels?nameOf(t,labels[i]):(i<64?t('Original','原'):t('New','新'))+' '+(i%64);
        tag(line,'span','',label);
        tag(line,'span');tag(line,'span');tag(line,'span');
        line.onclick=()=>{popup.close();actions.open(i)};
      }
    }
    const range=running&&step>2?order.slice(Math.max(0,done-1),done):order;
    for(const i of range){
      const line=table.children[order.indexOf(i)+1],a=data[i]||[];
      for(let n=0;n<3;n++){
        const cur=line.children[n+1],x=n===2?a[0]-a[1]:a[n];
        put(cur,Number.isFinite(x)?x.toFixed(5):'—');
        cur.classList.toggle('ant-miss',n<2&&x>=.1);
      }
    }
  }
  async function open(){
    actions.pause();if(!popup.open)popup.showModal();
    if(!measured)try{
      measured=await records(signal);
    }catch{
      measured=null;put(note,t('Could not load the comparison. See the CSV or try again.','无法加载对照表，可查看 CSV 或重试。'));
      sweep.disabled=true;return;
    }
    update();
  }
  function stop(){
    running=false;actions.cancel();
    update();
  }
  function advance(){
    if(!running)return;
    if(step===256){stop();return}
    actions.score(step>>1,9+step%2);
  }
  function receive({index,version,metrics}){
    if(!running||index!==(step>>1)||version!==9+step%2)return;
    const a=metrics[0];
    local[index][version-9]=a;
    dev=Math.max(dev,Math.abs(measured[index][version-9]-a));
    step++;
    if(step%2===0)update();
    advance();
  }
  sort.onchange=update;
  sweep.onclick=()=>{
    if(running){stop();return}
    if(local){local=null;update();return}
    local=Array.from({length:128},()=>[]);order=null;step=0;dev=0;sort.value='0';
    table.replaceChildren(table.firstElementChild);
    running=true;update();advance();
  };
  $('.ant-all').onclick=open;
  $('.ant-close').onclick=()=>popup.close();
  popup.addEventListener('close',()=>{if(running)stop()});
  signal.addEventListener('abort',()=>{running=false;popup.close()},{once:true});
  return {receive,fail(){if(running)stop();popup.close()},open:()=>popup.open};
}
