import {sourceTrace} from './trace.js';
import {layouts,settings} from './trials.js';
export {settings};

export function menus({panel,t},change){
  const stage=panel.querySelector('.stage-head');
  panel.querySelector('.bench').classList.add('tabletop','piper');
  stage.querySelector('strong')?.remove();
  return (key,label,choices,value)=>{
    const select=document.createElement('select');
    select.className='table-'+key;
    select.setAttribute('aria-label',label);select.title=label;
    for(const [id,name] of choices)select.add(new Option(name,id));
    select.value=String(value);select.onchange=()=>change(key,select.value);
    stage.insertBefore(select,panel.querySelector('.elapsed'));
    return select;
  };
}
export function inset(panel,t,width=320,height=240){
  const button=document.createElement('button'),canvas=document.createElement('canvas');
  const caption=document.createElement('span');
  button.type='button';button.hidden=true;button.className='piper-camera';
  canvas.width=width;canvas.height=height;canvas.style.aspectRatio=width+'/'+height;
  const ctx=canvas.getContext('2d',{alpha:false}),frame=ctx.createImageData(width,height);
  button.append(canvas,caption);
  function expand(on){
    button.setAttribute('aria-expanded',String(on));
    button.title=on?t('Shrink camera image','缩小相机图像'):t('Last image sent to Python','最近传入 Python 的图像');
  }
  expand(false);
  button.onclick=()=>expand(button.getAttribute('aria-expanded')!=='true');
  button.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();expand(false)}};
  return {
    mount(){panel.querySelector('.viewport').append(button)},
    hide(){expand(false)},
    clear(){button.hidden=true;expand(false)},
    paint(pixels,text){
      if(!pixels)return;
      const out=frame.data;
      for(let i=0,k=0;i<pixels.length;){
        out[k++]=pixels[i++];out[k++]=pixels[i++];out[k++]=pixels[i++];out[k++]=255;
      }
      ctx.putImageData(frame,0,0);
      button.hidden=false;caption.textContent=text;
      button.setAttribute('aria-label',t('Last camera image, ','最近相机图像，')+text);
    }
  };
}

export function controls(ctx){
  const {panel,options,t,reload}=ctx,{task,layout,revision}=options;
  const select=menus(ctx,(key,value)=>{
    const url=new URL(location.href),p=url.searchParams;
    p.set('task',task);p.set('revision',revision);p.set('layout',layout);
    p.set(key,value);p.delete('line');
    if(key==='task')p.set('layout',layouts[value][0]);
    history.replaceState(null,'',url);reload();
  });
  const names={
    jepa:t('Letters','拼字'),cube_turn:t('Cube','转方块'),marker_insertion:t('Markers','笔入杯'),
    airpods_insertion:t('Earbuds','耳机入盒'),jepa_perturbation:t('Recovery','拼字恢复')
  };
  select('task',t('Task','任务'),Object.entries(names),task);
  select('revision',t('Program','程序'),[['brian','Brian'],['release','JEPA RGB']],revision);
  const group=n=>n===1481||n===layouts[task][1]?t('Shifted','偏移'):
    n===layouts[task][0]?t('Standard','标准'):task==='airpods_insertion'?t('Earbud','耳机'):t('Recovery','恢复');
  const start=select('layout',t('Paired trial','配对样本'),layouts[task].map(n=>[n,'#'+n+' · '+group(n)]),layout);
  const size=panel.querySelector('.program-size');
  size.textContent=revision==='brian'?'2,265 B':'1,593 B';
  size.title=t('Packed entry size. Original shows the reviewed, readable Python run here.',
    '字节数指打包提交。原始代码页显示实际执行并已核对的 Python 明文。');
  const note={
    jepa:t('Watch which wrist takes a closer look at each letter.','看看程序用哪只手腕近距离观察每个字母。'),
    cube_turn:t('Watch both grippers during the turn.','观察转动时两只夹爪的配合。'),
    marker_insertion:t('Can both markers reach the cup upright?','两支笔能竖直放入杯中吗？'),
    airpods_insertion:t('One earbud is already seated. Which slot is empty?','一只耳机已放好，哪个槽是空的？'),
    jepa_perturbation:t('An outside hand can move one letter twice. Watch for new wrist images.','外来人手会两次移动同一个字母。留意新的腕部图像。')
  }[task];
  panel.querySelector('.blurb').textContent=note+t(
    ' Switch programs to repeat the same start. Only camera images enter Python. Click the inset to inspect the last frame.',
    '切换程序可对比同一起点。Python 仅接收相机图像，点击小窗可查看最近一帧。');
  const sensor=inset(panel,t);
  const camera={head:t('Head','头部'),wrist0:t('Left','左腕'),wrist1:t('Right','右腕')};
  const mark=sourceTrace(panel,t,revision==='brian'?t('Unpacked','明文'):'compact.py');
  return {
    liveSource:true,
    mount:sensor.mount,hide:sensor.hide,
    paint(s){
      const p=s.paired;
      mark(p.visits,p.line);
      if(s.reset||p.at===null)sensor.clear();
      if(p.pixels)sensor.paint(p.pixels,camera[p.which]+' · '+(p.at*.002).toFixed(3)+' s');
      if(p.seed)start.title='#'+layout+' · '+group(layout)+' · '+t('Seed ','种子 ')+p.seed;
    }
  };
}
