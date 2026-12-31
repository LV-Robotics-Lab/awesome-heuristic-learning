import {menus,inset} from '../jepa2265/controls.js';
import {sourceTrace} from '../jepa2265/trace.js?v=monitor';
import {cases} from './cases.js';
import {modes,methods,dynamic,moduleFile} from './options.js';
export {settings} from './options.js';

function node(parent,tag,cls='',value=''){
  const el=document.createElement(tag);
  if(cls)el.className='rail-'+cls;
  el.textContent=value;
  if(tag==='button')el.type='button';
  parent.append(el);
  return el;
}

// Pixels are copies of the actual camera tensors. The separately drawn rail
// below the cameras is the evaluator's view, never a fourth input frame.
function patch(parent,x,y,w,h,text){
  const canvas=node(parent,'canvas');
  canvas.width=w;canvas.height=h;canvas.setAttribute('aria-label',text);
  const ctx=canvas.getContext('2d',{alpha:false}),buffer=ctx.createImageData(w,h);
  return rgb=>{
    canvas.hidden=!rgb;
    if(!rgb){ctx.clearRect(0,0,w,h);return}
    const pixels=buffer.data;
    for(let j=0,k=0;j<h;j++){
      let u=((y+j)*320+x)*3;
      for(let i=0;i<w;i++){
        pixels[k++]=rgb[u++];pixels[k++]=rgb[u++];pixels[k++]=rgb[u++];pixels[k++]=255;
      }
    }
    ctx.putImageData(buffer,0,0);
  };
}
const number=n=>(n>0?'+':'')+n.toFixed(2).replace('-','−');
const sign=n=>n>0?'+'+n:String(n).replace('-','−');
function track(root,t){
  const rubric=node(root,'div','rubric');
  node(rubric,'span','tag',t('Guide camera','导轨相机'));
  const status=node(rubric,'span','phase');
  const film=node(root,'div','film');
  const frames=[-240,-120,0].map(ms=>{
    const unit=node(film,'figure'),when=sign(ms)+' ms';
    const put=patch(unit,0,0,320,240,t('Rail camera at ','导轨相机 ')+when);
    const label=node(unit,'figcaption','',when);
    return image=>{put(image);unit.classList.toggle('seen',!!image);label.textContent=when};
  });
  const range=node(root,'div','range');
  const track=node(range,'div','axis');
  const ticks=node(track,'div','ticks');
  for(const n of [-20,-10,0,10,20])node(ticks,'span','',sign(n));
  const slug=node(track,'div','slug'),guess=node(track,'div','guess');
  const readings=node(root,'div','readings');
  const field=(label,color)=>{
    const cell=node(readings,'div',color);
    node(cell,'small','',label);
    const output=node(cell,'b');
    let last;
    return n=>{
      const value=n==null?'—':number(n)+' mm';
      if(value!==last)output.textContent=last=value;
    };
  };
  const predicted=field(t('Forecast','预测位置'),'forecast'),actual=field(t('Position','实际位置'),'actual'),
    error=field(t('Absolute error','绝对误差'),'error');
  const place=(el,n)=>{
    el.hidden=n==null;
    if(n!=null)el.style.left=(50+2.5*n)+'%';
  };
  return m=>{
    if(m.images)frames.forEach((f,i)=>f(m.images.past[i]));
    const revealed=m.truth!=null,hidden=m.k>120&&!revealed;
    film.dataset.at=m.seen;
    status.textContent=revealed?t('Revealed at +240 ms','揭晓 +240 ms'):hidden||m.seen===3?t('Camera off','相机已关闭'):
      t('Observing','采样中')+' · '+m.seen+'/3';
    const x=revealed?m.truth:m.seen&&m.k<=120?m.x:null;
    place(slug,x);place(guess,m.estimate);
    predicted(m.estimate);actual(x);error(revealed?Math.abs(m.truth-m.estimate):null);
  };
}

function parameters(parent,t,opts){
  const holder=node(parent,'div','params');
  const open=node(holder,'button','button',t('Weights','权重'));
  open.hidden=true;
  const modal=node(holder,'dialog','sheet');
  const top=node(modal,'div','top');
  const title=node(top,'strong','',t('Model weights','模型权重'));
  modal.setAttribute('aria-label',title.textContent);
  const close=node(top,'button','button',t('Close','关闭'));
  const desc=node(modal,'p'),body=node(modal,'div');
  close.onclick=()=>modal.close();
  modal.onclick=e=>{if(e.target===modal&&e.offsetX<0)modal.close()};
  open.onclick=()=>{modal.showModal();modal.scrollTop=0;close.focus({preventScroll:true})};
  return params=>{
    open.hidden=!params;
    if(!params)return;
    const compact=opts.method==='jepa';
    const groups={
      rgb:t('Map RGB to two coordinates','把 RGB 投影到两个坐标'),
      action:t('Expected changes for J, E, P, A','依次为 J、E、P、A 的预期变化'),
      guide:t('Orange channel weights','提取橙色的通道权重'),
      projection:t('Three times × eight features','三个时刻 × 八个特征'),
      bias:t('Tanh offsets ÷ 1,000','tanh 偏置 ÷ 1,000'),
      output:t('Output weights ÷ 100','输出权重 ÷ 100')
    };
    desc.textContent=compact?t('14 numbers choose the slots. The other 43 predict the motion. The policy divides the projected moments by 2 × 10¹³. All values below appear in the Python file.',
      '14 个数负责选格，另外 43 个数负责预测位置。投影后的颜色矩除以 2 × 10¹³。以下数值都写在 Python 文件中。'):
      opts.kind==='check'||opts.method==='forward'||opts.method==='direct'?t('The model loads these arrays from weights.npz. The forward and inverse models share an encoder. Expand any matrix to inspect its full contents.','这些数组从 weights.npz 载入。正向和逆向模型共用一个编码器。展开矩阵可查看所有数值。'):
      t('The baseline uses these template pixels and any coefficients below.','对照策略使用下列模板像素和相应系数。');
    body.replaceChildren();
    for(const [name,values] of Object.entries(params)){
      const group=node(body,'details'),shape=[];
      for(let v=values;Array.isArray(v);v=v[0])shape.push(v.length);
      const summary=node(group,'summary','',name+'  ·  '+shape.join(' × '));
      if(compact){node(summary,'span','',groups[name]);group.open=true}
      node(group,'pre','',Array.isArray(values?.[0])?values.map(v=>JSON.stringify(v)).join('\n'):JSON.stringify(values));
    }
  };
}

export function controls(ctx){
  const {panel,options,t,reload}=ctx,{layout,kind,twin,method}=options;
  const moving=dynamic(kind),bench=panel.querySelector('.bench');
  bench.classList.add('motion');
  const change=(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.delete('task');p.delete('line');
    const next=key==='kind'?value:kind;
    p.set('layout',key==='kind'?cases.find(r=>r[1]===next)[0]:key==='layout'?value:layout);
    const group=methods(next);
    p.set('revision',key==='revision'?value:group.includes(method)?method:group[0]);
    if(dynamic(next))p.set('pair',key==='pair'?value:String(twin));
    else p.delete('pair');
    history.replaceState(null,'',url);reload();
  };
  const select=menus(ctx,change);
  const kinds=[t('Preload','预载'),t('Velocity','速度'),t('Impact','撞限位'),t('Still row','静止行'),t('Goal photo','目标照片'),t('Recheck','再检查')];
  const labels={adaptive:t('Early stop','提前停止'),full:t('Full scan','完整检查'),softmax:t('Softmax','归一化'),jepa:'Tiny JEPA',rgb:t('Photo only','仅照片'),latest:t('Last frame','末帧'),constant:t('Velocity','匀速外推'),
    linear:t('Linear','线性'),clipped:t('Clipped fit','截断拟合'),forward:t('Forward','正向'),direct:t('Inverse','逆向'),
    template:t('Template','模板'),fixed:t('Fixed','固定顺序')};
  select('kind',t('Scene','场景'),modes.map((v,i)=>[v,kinds[i]]),kind);
  select('revision',t('Policy','策略'),methods(kind).map(k=>[k,labels[k]]),method);
  select('layout',t('Start · ↝ includes two disturbances','起点 · ↝ 表示两次干扰'),
    cases.filter(row=>row[1]===kind).map(([key,,push])=>[key,'#'+key.replace(/^[gc]/,'')+(push?' ↝':'')]),layout);
  const size=panel.querySelector('.program-size');
  size.textContent=method==='jepa'?'1,951 B':method==='fixed'?'1,593 B':labels[method];
  if(method==='jepa'||method==='fixed')size.title=t('Size of the compressed submission. Original shows the Python body used here.','压缩提交的字节数。原始代码页显示此处执行的 Python 正文。');
  panel.querySelector('.blurb').textContent=(moving?t(
    'Switch A and B to change the spring while keeping the same last image. The orange slider sets the center of the target row 240 ms later. The arms start after the forecast.',
    '切换 A、B，最后一帧不变，弹簧的运动不同。橙色滑块在 240 毫秒后的位置决定整行字母的中心，预测完双臂才动作。'):
    t('The strip shows the four target slots cropped from the goal photograph. Compare the chosen slot with the final placement.',
      '小窗展示目标照片中的四个格子。可以对照程序选中的位置和最后摆放的效果。'))+
    (method==='jepa'?t(' A trained model chooses the slots. Programmed geometry moves the arms.',' 选格使用训练得到的参数，手臂运动由几何程序控制。'):'');
  const deck=document.createElement('div');deck.className='rail-deck';
  const top=node(deck,'div','top');
  if(moving){
    const pair=node(top,'div','pair');
    pair.setAttribute('role','group');pair.setAttribute('aria-label',t('Pair','配对'));
    for(const i of [0,1]){
      const b=node(pair,'button','button','AB'[i]);
      b.setAttribute('aria-pressed',String(twin===i));
      b.title=t('Run start ','运行起点 ')+b.textContent;
      b.onclick=()=>{if(i!==twin)change('pair',String(i))};
    }
  }
  const goal=node(top,'div','goal');
  node(goal,'span','',t('Goal','目标'));
  const strip=node(goal,'div','strip');
  const crop=patch(strip,80,192,160,40,t('Goal photo, target row','目标照片中的字母行'));
  const cursor=node(strip,'i');
  const putParams=parameters(top,t,options);
  const replay=moving?node(top,'button','button',t('Camera','相机')):null;
  const sheet=moving?node(deck,'div','scope'):null;
  const putRail=moving?track(sheet,t):null;
  const insetCam=inset(panel,t);
  const camera={head:t('Head','头部'),wrist0:t('Left','左腕'),wrist1:t('Right','右腕')};
  const mark=sourceTrace(panel,t,moduleFile(method),kind==='check'||['forward','direct'].includes(method)?'model.py':
    moduleFile(method)==='template.py'||method==='template'?'bridge.py':'',kind==='check'?'adaptive.py':'');
  let expanded=false,ready=false;
  function expand(show){
    if(!moving)return;
    expanded=show;
    sheet.hidden=ready&&!show;
    deck.classList.toggle('open',!sheet.hidden);
    replay.hidden=!ready;
    replay.setAttribute('aria-expanded',String(!sheet.hidden));
    replay.textContent=show?t('Arms','双臂'):t('Guide','导轨');
  }
  if(moving)replay.onclick=()=>expand(!expanded);
  return {
    liveSource:true,
    mount(){const view=panel.querySelector('.viewport');view.append(deck);insetCam.mount()},
    hide(){insetCam.hide();expand(false)},
    paint(s){
      const m=s.motion,p=s.paired;
      if(s.start)putParams(s.params);
      if(s.reset){insetCam.clear();expanded=false}
      const entered=ready!==m.ready;
      if(entered||s.reset){ready=m.ready;expand(false)}
      if(m.images)crop(m.images.photo);
      const last=m.slots.at(-1);
      cursor.hidden=!last;
      if(last)cursor.style.left=25*last[1]+'%';
      if(putRail&&(entered||!m.ready||s.reset||m.images||m.stage==='scene'))putRail(m);
      if(p.pixels)insetCam.paint(p.pixels,camera[p.which]+' · '+(p.at*.002).toFixed(3)+' s');
      const current=m.ready?p:m.cursor;
      mark(current?.visits,current?.line);
    }
  };
}
