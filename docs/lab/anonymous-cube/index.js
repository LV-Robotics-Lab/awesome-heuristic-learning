import {view,tag} from '../program-view/view.js';
import {repo} from './engine.js';
import {scene,palette,colorIndex} from './scene.js';

function program(t){
  const lines=[];
  function line(n,en,zh,more,detail){
    lines.push([n,t(en,zh),t(more,detail),n>40?'demo.py':'small.py']);
  }
  line(63,'Read the scramble','读取打乱的颜色',
    'The simulator scrambles the cube. The program gets a solved reading, the current reading and a button callback. The 3D view is for you alone.',
    '模拟器打乱魔方。程序只得到复原时的读数、当前读数和按按钮的接口。三维视图只供人观看。');
  line(11,'Compare histories','比较颜色历史',
    'For each button, h compares sensor histories before and after a press. A unique inverse supplies extra evidence. The bars show how many of 54 source positions can be distinguished.',
    '对每个按钮，h 比较按动前后每个传感器的颜色历史。能唯一确定反向按钮时，还会合用两组证据。进度条表示 54 个来源位置中能区分多少个。');
  line(13,'Choose a probe','选择探测按钮',
    'Q estimates how many ties the current reading could break. Untested buttons receive 60 extra points. Ties use the previous button number.',
    'Q 估计当前读数能拆开多少组相同的历史，没按过的按钮多得 60 分。同分时按上次的按钮编号确定顺序。');
  line(14,'Press and observe','按下并观察',
    'The callback turns one physical layer. One turn moves 20 stickers, but fewer readings can change when adjacent stickers share a color. A white outline marks a changed reading.',
    '回调让一个实体层转动。每次有 20 个色块换位，同色替换时读数不会变。白边标出变化的读数。');
  line(15,'Group stickers','按零件分组',
    'Stickers on the same corner or edge move under the same buttons. The six fixed centers share an empty pattern.',
    '同一角块或棱块上的色块总由相同的一组按钮移动。六个固定中心的移动模式都为空。');
  line(18,'Index the goal','建立目标索引',
    'Each sensor gets a key made from its own target color and the sorted target colors on its piece. This distinguishes same-color stickers.',
    '每个传感器的键由自己的目标颜色和所在零件的有序目标颜色组成，因此能区分颜色相同的贴片。');
  line(27,'Start a table','建立操作表',
    'S tries each learned permutation. It keeps short button sequences that move a sticker to a new position while preserving earlier ones.',
    'S 尝试每个已识别的置换。它保留能移动当前贴片并保护前面位置的短按钮序列。');
  line(31,'Combine sequences','组合操作',
    'Each round composes pairs from a snapshot of the table. The table grows to 238 entries. Calls shows how many times S actually ran in this round.',
    '每轮取当前操作表的快照，两两组合，直到表中有 238 项。在调用面板中可以看到这一轮真正调用 S 的次数。');
  line(73,'Plan from here','从当前状态规划',
    'The solver builds a sequence from the last probe reading. The cube has already moved during probing and stays in that position.',
    '求解器根据最后一次探测的读数规划动作。探测已经改变了魔方，程序接着求解，中途没有重置。');
  line(75,'Turn one layer','转动一层',
    'The simulator sends the next button in the plan. The program uses the learned permutations and does not read back the state to replan.',
    '模拟器依次执行规划好的按钮序列。程序依据学到的置换求解，执行时不重新观测或规划。');
  line(83,'Verify all mappings','核对全部映射',
    'After solving, the evaluator independently derives all twelve 54-position permutations and compares them with the learned ones. The color strips agree even when they look disordered.',
    '复原后，评测器用几何独立推导 12 组、每组 54 个位置的置换，与学到的结果核对。两条读数看起来仍然杂乱，却会完全相同。');
  return {size:'997 B',file:'small.py',lines};
}
function stage(t){
  return '<div class="ac-space"><canvas aria-label="'+t('Drag to rotate the view','拖动旋转视角')+'"></canvas>'+
    '<button class="ac-home">'+t('Recenter','回正')+'</button><output class="ac-tag"></output></div>'+
    '<div class="ac-port">'+
    '<div class="ac-k"><span>'+t('Reading','当前读数')+'</span><output class="ac-change"></output></div><div class="ac-now"></div>'+
    '<div class="ac-k"><span>'+t('Goal','目标读数')+'</span><output class="ac-match"></output></div><div class="ac-goal"></div>'+
    '<div class="ac-k"><span>'+t('Buttons','按钮')+'</span><output class="ac-known"></output></div><div class="ac-buttons"></div></div>';
}
const distinct=e=>e.counts.filter(v=>v===54).length;
const paintText=(x,s)=>{if(x.textContent!==s)x.textContent=s};
function speed(e){
  if(e.pos===63)return 700;
  if(e.pos===13)return 130;
  if(e.pos===14)return 300;
  if(e.pos===11)return 100;
  if(e.pos===75)return 175;
  if(e.pos===73)return 890;
  return 355;
}
function bind({$,t,start,signal,seekTo,bench,playing}){
  const cube=scene($('.ac-space canvas'),signal);
  $('.ac-home').onclick=cube.home;
  const wiring=$('.ac-select'),jump=$('.ac-plan'),rate=$('.speed select');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const current=$('.ac-tag'),phase=$('.ac-phase'),known=$('.ac-known'),change=$('.ac-change'),match=$('.ac-match');
  const buttons=Array.from({length:12},(_,j)=>{
    const el=tag($('.ac-buttons'),'div',null,j);tag(el,'i');return el;
  });
  function strip(cls){
    const parent=$(cls);
    return Array.from({length:54},()=>tag(parent,'i'));
  }
  const lights=strip('.ac-now'),target=strip('.ac-goal');
  const definitions=program(t);
  wiring.add(new Option(t('Example','原例'),'-1'));
  for(let i=0;i<10;i++)wiring.add(new Option(t('Wiring ','接线 ')+i,String(i)));
  const url=new URL(location.href),w=url.searchParams.get('wiring');
  wiring.value=/^\d$/.test(w)?w:'-1';
  wiring.disabled=jump.disabled=true;
  const options=()=>({wiring:Number(wiring.value)});
  wiring.onchange=()=>{
    const u=new URL(location.href);
    if(wiring.value==='-1')u.searchParams.delete('wiring');else u.searchParams.set('wiring',wiring.value);
    history.replaceState(null,'',u);
    start(options());
  };
  jump.onclick=()=>seekTo(e=>e.pos===73);
  let source,last;
  function paint(e){
    if(e===last)return;
    last=e;
    const ms=playing()&&!reduced&&e?.motion?Math.min(460,speed(e)*.89/Number(rate.value)):0;
    cube.update(e,ms);
    bench.dataset.probes=e?.probe||0;bench.dataset.turns=e?.turn||0;
    bench.dataset.solved=String(!!e?.last);
    const build=e&&[15,18,27,31].includes(e.pos);
    paintText(phase,!e?'':e.last?t('Solved','已复原'):build?t('Table ','操作表 ')+e.entries+' / 238':
      e.total?t('Turn ','还原 ')+e.turn+' / '+e.total:t('Probe ','探测 ')+e.probe);
    paintText(current,!e?'':e.last?t('648 mappings verified','648 个映射均正确'):build?
      t('Table entries ','操作数 ')+e.entries:e.pos===73?t('Plan ready','规划完成'):
      e.chosen!=null?t('Button ','按钮 ')+e.chosen+(e.motion?'   →   '+e.motion:''):t('Unresolved ','待识别 ')+(12-distinct(e)));
    paintText(change,e?.motion?e.changed+t(' changed',' 处变化'):'');
    paintText(match,e?[...e.goal].filter((v,j)=>v===e.lights[j]).length+' / 54':'');
    paintText(known,e?distinct(e)+'/12 '+t('known','已识别'):'');
    for(let j=0;j<54;j++){
      lights[j].style.background=e?palette[colorIndex(e.lights[j])]:'';
      target[j].style.background=e?palette[colorIndex(e.goal[j])]:'';
      lights[j].classList.toggle('ac-changed',!!e?.motion&&e.previous[j]!==e.lights[j]);
    }
    buttons.forEach((el,i)=>{
      const count=e?.counts[i]||0;
      el.title=count+'/54 '+t('distinct positions','可区分位置');
      el.classList.toggle('ac-current',!!e&&!e.last&&!build&&e.chosen===i);
      el.classList.toggle('ac-done',count===54);
      el.lastElementChild.style.width=(100*count/54)+'%';
    });
  }
  return {
    files:info=>Object.fromEntries(['small','demo','cube'].map(k=>[k+'.py',{text:info[k],link:repo+k+'.py'}])),
    sourceLine:(pos,path)=>path==='demo.py'?pos-40:pos,
    statement:(pos,path)=>source[path.split('.')[0]].split('\n')[pos-(path==='demo.py'?41:1)].trim(),
    program:()=>definitions,byLine:()=>true,
    ready(info){source=info;wiring.disabled=jump.disabled=false;return options()},
    paint,
    value(e){
      e.delay=speed(e);
      if(e.pos===63)return e.lights.slice(0,12)+'…';
      if(e.pos===11)return distinct(e)+' / 12';
      if(e.pos===13)return 'k = '+e.chosen+' · Q = '+e.priorities[e.chosen];
      if(e.pos===14)return e.changed+t(' changes',' 处变化');
      if(e.pos===15)return e.groups+t(' groups',' 组');
      if(e.pos===18)return '54 '+t('keys','个键');
      if(e.pos===27||e.pos===31)return e.entries+'/238';
      if(e.pos===73)return e.total+t(' turns',' 次转动');
      if(e.pos===75)return 'button = '+e.chosen+' · '+e.turn+'/'+e.total;
      return '648/648';
    }
  };
}
export function mount(context){
  const t=context.tr;
  view(context,{id:'anonymous-cube',style:new URL('style.css',import.meta.url),worker:new URL('worker.js',import.meta.url),
    link:repo+'small.py',cycles:true,showInitial:true,seekChunk:16,chunk:120,
    loading:t('Loading the Python controller…','载入 Python 控制器…'),
    top:'<select class="ac-select" aria-label="'+t('Sensor wiring','传感器接线')+'"></select>'+
      '<button class="ac-plan">'+t('To plan','跳至规划')+' ↗</button><output class="ac-phase"></output>',
    html:stage(t),note:t('Only the 54 lights and the target pattern reach the program. Each probe turns the cube. Drag to inspect another face.',
      '程序只能读到 54 盏灯和目标图样。每次探测都会改变魔方状态。拖动魔方查看其他面。'),
    traceNote:t('Each row marks a statement that ran. Paths show calls to named Python functions, with adjacent calls grouped. Select a row to inspect its state.',
      '每行对应实际执行的语句。路径记录 Python 函数调用，连续同类调用会合并。点击可检查对应状态。'),bind});
}
