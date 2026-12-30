import {generate,revision,lines} from './engine.js';
import {sheet,signals} from './draw.js';
import {nested} from '../calls.js';
import {verified} from '../upstream.js';

function help(t){
  return {
    title:t('Write a digit from 21 numbers','用 21 个数写出数字'),
    summary:t('Choose a digit and a noise sample. Blue dots are the stored shape. The orange preview shows where the points would land at the current noise level. A solid line appears once the program has sampled the curve.',
      '选一个数字和一组噪声。青色点是原始字形，橙色虚线预览当前噪声下的控制点。程序真正对曲线采样后才出现实线。'),
    notes:[
      t('c is the digit to draw. The evaluator supplies 21 independent Gaussian values, with standard deviation 8. The input contains no image.',
        'c 指定要写的数字。评测器提供 21 个标准差为 8 的独立高斯随机数，输入中没有图片。'),
      t('This literal contains the entire set of ten templates. Each character stores one point. The nine consecutive bytes for the selected digit appear beside the drawing.',
        '这串字符存储了十个完整模板，每个字符对应一个点。左侧列出当前数字用到的连续九个字节。'),
      t('Read nine character codes and subtract 36. Remainders and quotients will become coordinates on a grid with nine columns.',
        '读出九个字符编码，各减去 36。稍后将编码转为九列网格上的坐标，余数定横坐标，商定纵坐标。'),
      t('Run six times. Each step divides s by four. The heatmap shows the initial input followed by one new row per update.',
        '循环六次，s 每次缩小为原来的四分之一。热图首行是输入，每次更新后增加一行。'),
      t('Each value moves towards a bounded target. Early updates damp large offsets most. Orange and blue mark positive and negative values on a fixed scale.',
        '每个数向有界目标靠近，前几步对大偏移的衰减最明显。橙色和青色分别表示正负，颜色刻度固定。'),
      t('The final three numbers change slant, horizontal scale and stroke width. The first eighteen are reserved for the nine pairs of point offsets.',
        '最后三个数控制倾斜、横向缩放和笔画粗细，前十八个数保留给九对控制点偏移。'),
      t('Make a coordinate for each of the 784 pixels. V1 uses a center of 13.5 and the other revisions use 14.',
        '为 784 个像素建立坐标。初版以 13.5 为中心，后续版本以 14 为中心。'),
      t('One complex number stores a point. Its real part measures x and its imaginary part measures y. Multiply by two for the spacing in pixels.',
        '一个复数表示一个点，实部是横坐标，虚部是纵坐标。乘以 2 得到以像素为单位的间距。'),
      t('Move every point. Compare V3 and V4 on the same development draw to see the effect of larger offsets and a different template for digit 6.',
        '用噪声移动九个点。对比同一开发样本的 V3 和 V4，可以看到偏移增大的效果，数字 6 还改了模板。'),
      t('Cubic interpolation turns nine control points into 54 positions along the stroke. The preview connects these samples in their original order.',
        '三次插值把九个控制点变成沿笔画排列的 54 个采样点，画面按原顺序连线。'),
      t('The program transforms the pixel grid. For inspection, the preview applies the inverse transformation to the curve so it sits on the original grid.',
        '程序对像素网格做变换。为了便于观察，左图对曲线做对应的逆变换，把它画在原网格上。'),
      t('For each pixel, keep its shortest distance to any of the 54 samples. Brighter orange means closer to a sample.',
        '每个像素到 54 个采样点各有一个距离，保留最短值。橙色越亮，距离越短。'),
      t('Subtract the distance from the stroke radius, then clip to a grayscale intensity. The reward compares 100 generated and 500 real examples per class using a distribution distance. It never grades this single image.',
        '用笔画半径减去距离，把结果限制在 0 到 1，得到灰度图。奖励衡量每类 100 张生成图与 500 张真图的分布差异，不对这张图单独打分。')
    ]
  };
}

export async function load({view,zh,signal,restart}){
  const t=(a,b)=>zh?b:a;
  const local=async name=>{
    const res=await fetch(new URL(name,import.meta.url),{signal});
    if(!res.ok)throw Error(name);
    return res;
  };
  const data=await (await local('programs.json')).json();
  const programs=data.programs.map(revision);
  const [dev,test]=await Promise.all(['dev','test'].map(async key=>{
    const bytes=new Uint8Array(await (await local(key+'.bin')).arrayBuffer());
    await verified(bytes,data.inputs[key]);
    const buf=new DataView(bytes.buffer);
    return Float64Array.from({length:21000},(_,i)=>buf.getFloat64(8*i,true));
  }));
  signal.throwIfAborted();
  const params=new URL(location.href).searchParams;
  const pick=(key,max,fallback)=>{
    const s=params.get(key);
    return s&&/^\d{1,3}$/.test(s)&&Number(s)<=max?Number(s):fallback;
  };
  let c=pick('digit',9,6), draw=pick('draw',99,0);
  const version=params.get('ink');
  let index=['1','2','3','4','test'].includes(version)?(version==='test'?4:Number(version)-1):3;
  const model=()=>programs[Math.min(index,3)];
  const root=document.createElement('div');
  root.className='ink396';
  root.innerHTML='<div class="ink-classes" role="group"></div><div class="ink-trace">'+
    '<canvas class="ink-sheet" role="img"></canvas><div class="ink-inspect">'+
    '<section><div class="ink-label"><span></span><span></span></div><div class="ink-bytes"></div></section>'+
    '<canvas class="ink-noise" role="img"></canvas>'+
    '<select class="ink-model"></select></div></div>'+
    '<div class="ink-more"><button class="ink-prev">‹</button><input type="range" min="0" max="99" step="1"><button class="ink-next">›</button><output></output></div>';
  view.replaceChildren(root);
  const q=s=>root.querySelector(s);
  const select=q('.ink-model'),slider=q('input'),glyph=q('.ink-sheet'),levels=q('.ink-noise');
  const classes=q('.ink-classes'),bytes=q('.ink-bytes');
  classes.ariaLabel=t('Which digit to write','要生成的数字');
  q('.ink-label').firstElementChild.textContent=t('Stroke bytes','字形字节');
  for(let i=0;i<9;i++)bytes.append(document.createElement('code'));
  const buttons=Array.from({length:10},(_,i)=>{
    const b=document.createElement('button');classes.append(b);b.textContent=i;
    b.onclick=()=>{c=i;change()};
    return b;
  });
  select.ariaLabel=t('Revision and noise split','版本与噪声集合');
  programs.forEach((_,i)=>select.add(new Option('V'+(i+1)+' · '+t('Development','开发集'),String(i))));
  select.add(new Option('V4 · '+t('Test','测试集'),'4'));
  select.onchange=()=>{index=Number(select.value);change()};
  slider.ariaLabel=t('Noise sample','噪声样本');
  slider.oninput=()=>{draw=+slider.value;change()};
  for(const [name,dir] of [['.ink-prev',-1],['.ink-next',1]]){
    q(name).ariaLabel=dir===1?t('Next sample','下一个样本'):t('Previous sample','上一个样本');
    q(name).onclick=()=>{draw=(draw+dir+100)%100;change()};
  }
  let s={},trail=[],dirty=true;
  function reset(){
    s={};trail=[];dirty=true;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===c)));
    select.value=String(index);
    slider.value=String(draw);
    q('.ink-more output').textContent=(draw+1)+' / 100';
    slider.setAttribute('aria-valuetext',q('.ink-more output').textContent);
  }
  function change(){
    const url=new URL(location.href),p=url.searchParams;
    p.delete('line');
    p.set('digit',c);p.set('draw',draw);p.set('ink',index===4?'test':index+1);
    history.replaceState(null,'',url);
    reset();
    restart();
  }
  function* tick(){
    const offset=21*(c*100+draw);
    const v=(index===4?test:dev).subarray(offset,offset+21);
    for(const event of nested('generate',generate(s,model(),c,v))){
      if(event.line===0||event.line===4)trail.push(s.x);
      dirty=true;
      yield event;
    }
    return true;
  }
  function paint(){
    if(!dirty)return;
    dirty=false;
    root.dataset.step=s.output?'image':s.d?'distance':s.z?'grid':s.q?'curve':s.knots?'knots':s.base?'base':s.x?'noise':'start';
    q('.ink-label').lastElementChild.textContent=s.p?'['+9*c+'…'+(9*c+8)+']':'';
    [...bytes.children].forEach((b,i)=>{
      b.textContent=s.p?s.key[9*c+i]:'·';
      b.title=s.p?'key['+(9*c+i)+'] = '+(s.p[i]+36):'';
    });
    sheet(glyph,s,c,model(),t);
    signals(levels,s,trail,t);
  }
  const ro=new ResizeObserver(()=>{dirty=true;paint()});ro.observe(glyph);ro.observe(levels);
  reset();paint();
  return {
    language:'NumPy + SciPy',guide:help(t),get lines(){return lines(model())},
    get raw(){return model().raw},
    get key(){return model().key},get digit(){return c},
    get source(){return 'https://github.com/zirui/evocode/blob/'+data.commit+'/'+model().path},
    tick,reset,draw:paint,dt:1.75,
    time:()=>t('Digit ','数字 ')+c+' · 28 × 28',
    readout:()=>[[t('Noise steps','降噪'),(s.steps||0)+' / 6'],
      [index===4?t('Test reward','测试奖励'):t('Dev reward','开发奖励'),(index===4?data.test:model().reward).toFixed(5)]],
    destroy(){ro.disconnect();root.remove()}
  };
}
