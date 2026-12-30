import {gao,peer} from './settings.js';
import {seeds} from './manifest.js';
import {original} from './source.js';
export {settings} from './settings.js';

function style(){
  if(document.getElementById('gaofive-style'))return;
  const el=document.createElement('link');
  el.rel='stylesheet';el.id='gaofive-style';
  el.href=new URL('./style.css',import.meta.url);
  document.head.append(el);
}
function showImage(canvas,rgb){
  const ctx=canvas.getContext('2d');
  const frame=ctx.createImageData(canvas.width,canvas.height);
  for(let i=0,j=0;i<rgb.length;i+=3,j+=4){
    frame.data[j]=rgb[i];frame.data[j+1]=rgb[i+1];frame.data[j+2]=rgb[i+2];frame.data[j+3]=255;
  }
  ctx.putImageData(frame,0,0);
}
function vectorPlot(canvas,delta,{motion,ok}){
  const ctx=canvas.getContext('2d');
  const scale=94/Math.max(12.5,Math.hypot(...motion)+1.5);
  ctx.save();
  ctx.fillStyle='#1b211f';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.translate(124,107);ctx.scale(scale,-scale);
  function line(x1,y1,x2,y2,color,width){
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineWidth=width/scale;ctx.strokeStyle=color;ctx.stroke();
  }
  function circle([x,y],r,fill,stroke){
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2/scale;ctx.stroke()}
  }
  line(-13,0,13,0,'#454f49',2);line(0,-13,0,13,'#454f49',2);
  circle(delta,2.5,'#64e8ad2b','#64e8ad');
  line(0,0,...delta,'#64e8ad',3);
  line(0,0,...motion,'#f8f7ee',2);
  circle([0,0],4/scale,'#a9b4ab');
  circle(delta,5/scale,'#64e8ad');circle(motion,6/scale,ok?'#fff':'#ffa283');
  ctx.restore();
}
export function controls({panel,options,t,reload}){
  style();
  const q=sel=>panel.querySelector(sel),{task,tang,index}=options;
  const header=q('.stage-head');
  q('.bench').classList.add('tabletop','gaofive');
  header.querySelector('strong')?.remove();
  function choose(key,label,choices,current){
    const select=document.createElement('select');
    select.className='table-'+key;select.title=label;select.setAttribute('aria-label',label);
    for(const [value,text] of choices)select.add(new Option(text,value));
    select.value=current;
    select.onchange=()=>{
      const url=new URL(location.href);
      url.searchParams.set(key,select.value);
      url.searchParams.delete('line');
      history.replaceState(null,'',url);reload();
    };
    header.insertBefore(select,q('.elapsed'));
  }
  const names={
    jepa:t('Letters','字母'),tracking:tang?t('Wrist loss','腕部丢失'):t('Restore J','复位 J'),
    cube:t('Cube','方块'),marker:t('Marker','笔'),airpods:tang?t('Case lid','盒盖'):t('Earbud','耳机')
  };
  choose('task',t('Task','任务'),Object.entries(names),task);
  choose('layout',tang?t('Input pair','配对输入'):t('Trial and seed','试次与种子'),
    seeds.map((seed,i)=>[i+1,(tang?t('Pair ','配对 '):'')+'#'+String(i+1).padStart(3,'0')+(tang?'':' · '+seed)]),index+1);
  const taskNote={
    jepa:t('Each letter is located from RGB before pickup.','每次夹取前，程序从图像中定位字母。'),
    tracking:t('Four pushes move J. The program looks again to restore it.','外力四次推走 J，程序重新观察后把它放回。'),
    cube:t('Two arms lift the cube and turn the top layer.','双臂抬起方块，旋转顶层。'),
    marker:t('The program finds two markers and seats both upright in the cup.','程序定位两支笔，将它们竖直放入杯中。'),
    airpods:t('The program seats one earbud and closes the case. Lid dynamics vary by platform.','程序把一只耳机放入盒内，再合上盖子。盖子的运动随计算平台而异。')
  };
  q('.blurb').textContent=tang?
    t('Synthetic RGB pair · Follow the measured arm as the target shifts 10 mm. The dot must land within 2.5 mm of the target shift. No grasp or contact test.',
      '合成图像对照 · 只显示受测手臂。目标平移 10 毫米，比较两次首次接近的位置。圆点与目标位移相差 2.5 毫米以内算跟上。此处不测试抓取或接触。'):
    taskNote[task]+t(' The inset shows the latest camera input.','小窗显示最近一次相机输入。');
  const link=document.createElement('a');
  link.className='upstream five-source';link.target='_blank';link.rel='noopener noreferrer';
  link.href=tang?peer+'probes.py':gao+'calibrate.py';
  link.textContent=tang?t('Probe','测试程序'):t('Calibration','校准程序');
  q('.references').append(link);
  const make=(tag,css)=>{
    const element=document.createElement(tag);element.className='five-'+css;return element;
  };
  function tile(cls,w,h,label){
    const button=make('button',cls),canvas=make('canvas','pixels'),caption=make('span','caption');
    button.type='button';button.hidden=true;
    button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-expanded','false');
    canvas.width=w;canvas.height=h;button.append(canvas,caption);
    button.onclick=()=>{const expand=button.getAttribute('aria-expanded')!=='true';hide();button.setAttribute('aria-expanded',String(expand))};
    button.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hide()}};
    return {button,caption,canvas};
  }
  const camera=tile('camera',tang?320:600,tang?240:400,t('Inspect camera input','查看相机输入'));
  const plot=tile('plot',248,214,t('Circle shows allowed shift. Dot shows actual tool motion.','圆圈内是允许的位移范围，圆点是末端实际移动量。'));
  const tag=make('span','event');tag.hidden=true;
  function hide(){for(const el of [camera,plot])el.button.setAttribute('aria-expanded','false')}
  function mount(){q('.viewport').append(camera.button,plot.button,tag)}
  function paint(state){
    const f=state.five;
    if(!f||!f.number||state.reset){
      hide();camera.button.hidden=plot.button.hidden=tag.hidden=true;return;
    }
    const wrist=tang&&f.wrist&&!f.rgb;
    if(f.rgb||f.wrist){
      showImage(camera.canvas,f.rgb||f.wrist);
      camera.button.hidden=false;
      camera.caption.textContent=tang?f.part+' · '+(wrist?t('Wrist','腕部'):t('Head','头部')):
        '#'+f.number+' · '+(f.at/50).toFixed(2)+' s';
      if(!tang)camera.caption.prepend(f.corrected?t('Corrected','已校正'):t('Raw RGB','原始 RGB'),document.createElement('br'));
    }
    if(tang&&f.score){
      vectorPlot(plot.canvas,f.delta,f.score);
      plot.caption.textContent=f.score.ok?t('In range','跟上'):t('Outside','偏离');
      plot.caption.classList.toggle('miss',!f.score.ok);
      plot.button.hidden=false;
    }
    tag.textContent=tang?f.cancelled&&!f.score?t('Wrist lost','腕部丢失目标'):'':f.pressure?t('Push ','推力 ')+f.pressure:'';
    tag.hidden=!tag.textContent;
  }
  return {mount,paint,hide,original};
}
