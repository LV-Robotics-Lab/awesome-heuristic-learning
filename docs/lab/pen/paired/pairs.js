// A UI-only reference table with measured scalar outcomes. No commands,
// release parameters, trajectories or policy decisions are stored here.
import {verified} from '../../upstream.js';
import {set,num,sec} from './reader.js';
import {digest} from './table.js';

let data;
const runs=new Map();
const codes={'seven-base':'b',seven:'s','seven-early':'e','seven-third':'c','seven-hour-base':'j','seven-hour':'h',
  noesis:'n','noesis-wide':'w','noesis-base':'p','noesis-wide-base':'q'};
async function retrieve(){
  const r=await fetch(new URL('./bench.json?v='+digest.slice(0,12),import.meta.url));
  if(!r.ok)throw Error('Scores HTTP '+r.status);
  return JSON.parse(new TextDecoder().decode(await verified(await r.arrayBuffer(),digest)));
}
function result(row,hour,t){
  if(!row)return '—';
  const [passed,turns,floor,min]=row,mark=passed?'✓ ':'× ';
  return mark+(floor!=null?sec(floor):num(hour?min:turns,2));
}

export function comparison(caption,cfg,seed,t,change){
  const order=cfg.seven?cfg.hour?['seven-hour-base','seven-hour']:['seven-base','seven','seven-early','seven-third']:
    ['noesis-base','noesis','noesis-wide-base','noesis-wide'];
  const labels=cfg.seven?cfg.hour?[t('8 poses','八姿'),t('7 poses','七姿')]:
    [t('8 poses','八姿'),t('7 late','七姿后换'),t('7 early','七姿早换'),'P3→P2']:['16 · 365 B','16 · VM','17.6 · 365 B','17.6 · VM'];
  const head=[String(seed),...cfg.seven?[t('Author','原作')]:[],t('Mac','Mac'),t('Chrome','Chrome'),t('Here','本次')];
  const box=document.createElement('aside');box.className='ws-pair pp-pair';box.hidden=true;
  caption.after(box);
  let old=null;
  async function show(){
    const seen=runs.get(seed);
    if(!seen||!order.some(g=>seen[g]))return;
    let table;
    try{
      data??=retrieve();
      table=(await data)[seed];
    }catch{data=null}
    if(!box.isConnected)return;
    const intro=document.createElement('p'),rows=document.createElement('table'),footer=document.createElement('p');
    set(intro,cfg.hour?t('Hour check · lowest 10 s score or time of first floor hit',
      '一小时追加判定 · 十秒最低净圈数或首次触地时间'):
      t('60 s · effective turns or time of first floor hit','一分钟原判 · 有效净圈数或首次触地时间'));
    const row=rows.createTHead().insertRow();
    for(const name of head){
      const cell=document.createElement('th');cell.scope='col';set(cell,name);row.append(cell);
    }
    const body=rows.createTBody();
    for(const [i,g] of order.entries()){
      const tr=body.insertRow(),name=document.createElement('th');
      name.scope='row';tr.append(name);
      const pick=document.createElement('button');
      pick.type='button';set(pick,labels[i]);pick.disabled=g===cfg.grip;
      if(pick.disabled)tr.dataset.selected='';else pick.onclick=()=>change(g);
      name.append(pick);
      const [original,native,chrome]=table?.[codes[g]]??[];
      for(const sample of [...cfg.seven?[original]:[],native,chrome,seen[g]]){
        const c=tr.insertCell();
        set(c,result(sample,cfg.hour,t));
        if(sample)c.dataset.pass=String(!!sample[0]);
      }
    }
    const missing=t('A dash means no independent run is listed.','横线表示没有单独列出复测。');
    const select=t('Select another row to run it.','可点击其他行切换实跑。');
    set(footer,table?select+' '+missing+(cfg.hour?t(' Checks start after the shared cut.',' 从公共切换点开始算一小时。'):
      cfg.seven?t(' Mac and Chrome use the same targets.',' Mac 与 Chrome 使用相同目标。'):
      t(' VM is Noesis. Diameter in mm and grip change together. Each trial compares all 1,056 target angles before motion.',
        ' VM 指 Noesis。笔径单位为毫米，抓握参数随笔径切换。每局在运动前核对 1,056 个目标角。')):
      t('The reference table could not be verified. Showing your runs only.','参照表未通过校验，仅显示本次运行结果。'));
    box.hidden=false;
    box.replaceChildren(intro,rows,footer);
  }
  void show();
  return r=>{
    const key=[r.score.passed,r.score.turns,r.score.active].join('/');
    if(old===key)return;
    old=key;
    const seen=runs.get(seed)||{};
    seen[cfg.grip]=[cfg.hour?r.score.active:r.score.passed,r.score.turns,r.score.floor,r.window.min];
    runs.set(seed,seen);void show();
  };
}
