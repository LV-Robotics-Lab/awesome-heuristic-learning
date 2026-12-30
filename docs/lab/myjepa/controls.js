import {source,tasks} from './settings.js';
import {original} from './original.js';
export {settings} from './settings.js';

function styles(){
  if(document.getElementById('myjepa-style'))return;
  const el=document.createElement('link');el.rel='stylesheet';el.id='myjepa-style';
  el.href=new URL('./style.css',import.meta.url);document.head.append(el);
}
function draw(canvas,rgb,top){
  const w=top?2048:192,h=top?1152:144;
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d'),im=ctx.createImageData(w,h);
  for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
    im.data[j]=rgb[i];im.data[j+1]=rgb[i+1];im.data[j+2]=rgb[i+2];im.data[j+3]=255;
  }
  ctx.putImageData(im,0,0);
}
// A transparent companion layer leaves the captured sensor bytes intact.
function highlight(canvas,id){
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,192,144);
  for(let k=-8;k<=8;k++){
    const h=k/8*(id?11:26)-64;
    const y=Math.trunc(72-122*(-.888*h-46.46)/(89.688-.46*h));
    ctx.fillStyle='#141814';ctx.fillRect(89,y-1,4,3);ctx.fillRect(99,y-1,4,3);
    ctx.fillStyle='#fcf575';ctx.fillRect(90,y,3,1);ctx.fillRect(99,y,3,1);
  }
}
function reason(key,t){
  const text={
    'joint limit':'关节超限',reach:'超出工作空间',timeout:'超时','arm collision':'机械臂碰撞',
    'no lift':'未成功抬升','one hand':'缺少双臂搬运',orientation:'朝向偏差',position:'位置偏差',
    'not withdrawn':'手臂未撤离',moving:'物体未静止',hinge:'铰链偏差','no lid contact':'未触碰盒盖',
    'no bimanual turn':'未双臂共持转动','missed push':'推力测试未达标','lost grasp':'目标丢失'
  };
  return t(key,text[key]||(/^joint\d$/.test(key)?'关节 '+key.slice(-1)+' 越界':key));
}

export function controls({panel,options,t,reload}){
  styles();
  const {task,index}=options,q=selector=>panel.querySelector(selector),k=index+1;
  q('.bench').classList.add('tabletop','myjepa');
  const header=q('.stage-head');header.querySelector('strong')?.remove();
  function change(field,value){
    const url=new URL(location.href);url.searchParams.set(field,value);url.searchParams.delete('line');
    history.replaceState(null,'',url);reload();
  }
  function make(kind,cls,text){
    const el=document.createElement(kind);el.className=cls;
    if(text)el.textContent=text;
    return el;
  }
  const names={jepa:t('Letters','字母'),cube:t('Cube','方块'),marker:t('Marker','笔'),
    buds:t('Earbuds','耳机'),push:t('Two pushes','两次推移')};
  const explain={
    jepa:t('Check 68 wrist pixels before descending to each letter. At least 58 must agree.',
      '夹取前检查腕相机的 68 个采样点。至少 58 票符合字母颜色才继续下降。'),
    cube:t('Watch the left fork lift the base and the right arm turn the upper face.',
      '左侧叉爪托起方块，右臂夹住顶层旋转。'),
    marker:t('The two-colour cap gives the pen direction. The pink stripe marks its socket.',
      '双色端盖指示笔的方向，粉色标记给出插槽位置。'),
    buds:t('Two arms seat the earbuds. The right gripper then pushes the lid closed.',
      '双臂分别放入耳机，再由右爪合上盒盖。'),
    push:t('Two pushes displace J. A failed wrist check sends the arm back for a fresh overhead image.',
      '外力两次推走 J。腕部检查未通过时，手臂退回并重新读取俯视图。')
  };
  const menu=make('select','table-task');
  menu.setAttribute('aria-label',t('Task','任务'));
  tasks.forEach(id=>menu.add(new Option(names[id],id)));
  menu.value=task;menu.onchange=()=>change('task',menu.value);
  const field=make('div','mj-number'),input=make('input','table-layout');
  input.type='number';input.min='1';input.max='5000';input.step='1';input.inputMode='numeric';
  input.value=String(k);input.title=t('Trial number from 1 to 5,000','输入 1 至 5,000 的试次编号');
  input.setAttribute('aria-label',input.title);
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}};
  input.onchange=()=>{
    const v=input.valueAsNumber;
    if(v===k||!Number.isInteger(v)||v<1||v>5000)input.value=String(k);
    else change('layout',v);
  };
  function neighbor(d,label){
    const el=make('button','mj-neighbor',d<0?'‹':'›');el.type='button';
    el.title=label;el.setAttribute('aria-label',label);
    el.onclick=()=>change('layout',(index+d+5000)%5000+1);
    return el;
  }
  field.append(neighbor(-1,t('Previous trial','上一次')),input,make('span','mj-count','/ 5000'),neighbor(1,t('Next trial','下一次')));
  header.insertBefore(menu,q('.elapsed'));header.insertBefore(field,q('.elapsed'));
  q('.blurb').textContent=explain[task]+t(' Tap the camera inset to enlarge.','点击相机小窗放大。');
  const failure={jepa:351,push:9,marker:549,buds:2632}[task];
  if(failure){
    const number=k===failure?1:failure;
    const jump=make('button','upstream mj-jump',k===failure?t('Try #1','查看第 1 组'):t('Inspect failure #','查看失败样例 #')+number);
    jump.type='button';jump.onclick=()=>change('layout',number);q('.references').prepend(jump);
  }
  const vision=make('a','upstream mj-source',t('Vision','视觉代码'));
  vision.href=source+'vision.py';vision.target='_blank';vision.rel='noopener noreferrer';
  q('.references').append(vision);

  const tile=make('button','mj-photo'),picture=make('div','mj-picture'),canvas=make('canvas','mj-pixels'),
    samples=make('canvas','mj-samples'),label=make('span','mj-label'),badge=make('span','mj-votes'),
    flag=make('span','mj-event');
  tile.type='button';tile.hidden=flag.hidden=samples.hidden=badge.hidden=true;
  tile.title=t('Enlarge the current observation','放大当前观测');
  tile.setAttribute('aria-label',tile.title);
  samples.width=192;samples.height=144;
  picture.append(canvas,samples);tile.append(picture,label,badge);
  const expand=yes=>tile.setAttribute('aria-expanded',String(yes));
  const hide=()=>expand(false);
  hide();tile.onclick=()=>expand(tile.getAttribute('aria-expanded')!=='true');
  tile.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide()}};
  function mount(){q('.viewport').append(tile,flag)}
  let frame=null,lastVote=null;
  function paint(state){
    const s=state.myjepa;
    if(!s||state.reset){frame=lastVote=null;tile.hidden=flag.hidden=true;hide();return}
    if(s.frame){
      frame=s.frame;
      const top=frame.name==='top';
      draw(canvas,frame.rgb,top);tile.hidden=false;
      tile.classList.toggle('wrist',!top);
      const title=top?t('Top','俯视'):frame.name==='wrist0'?t('Left','左腕'):t('Right','右腕');
      label.textContent=title+' · '+frame.k;
      tile.title=t('Image ','第 ')+s.reads+t(' at motor step ',' 张图，电机步 ')+frame.k;
      tile.setAttribute('aria-label',tile.title);
    }
    const v=s.votes;
    const show=frame&&frame.name!=='top'&&v?.read===s.reads;
    if(show&&lastVote!==v.read){
      lastVote=v.read;highlight(samples,v.id);
      badge.textContent='JEPA'[v.id]+' · '+v.hits+'/68 '+(v.ok?'✓':'×');
      badge.classList.toggle('miss',!v.ok);
    }
    badge.hidden=samples.hidden=!show;
    const errors=s.errors.filter(x=>!x.includes(':')).map(x=>reason(x,t));
    flag.textContent=errors.length?errors[0]+(errors.length>1?' +'+(errors.length-1):''):
      s.remaining?t('Push ','推移 ')+(s.hits+1):s.retries&&!s.done?t('Rescans ','重新定位 ')+s.retries:'';
    flag.title=errors.join(' · ');flag.classList.toggle('miss',errors.length>0);flag.hidden=!flag.textContent;
  }
  return {mount,paint,hide,original};
}
