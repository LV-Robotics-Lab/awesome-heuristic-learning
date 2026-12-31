import {view} from '../program-view/view.js?v=survey4';
import {base,ref,source,program,programs,titles,phases,conditions} from './guide.js';
import {board} from './board.js';

function layout(t){
  const title=t('Compare programs on the same seed','同一开局切换四版程序');
  return {
    id:'word-switch',link:source,style:new URL('style.css',import.meta.url),
    bind,chunk:56,followFiles:true,
    loading:t('Checking the seven original files and starting MuJoCo…','正在核验七个原始文件并启动 MuJoCo…'),
    note:t('Angrycain · Switch programs below the board to try the same setup. Drag to orbit. RGB shows the last picture passed to the policy. The four-letter task uses a separate gantry simulation.',
      'Angrycain · 点桌面下方的版本，用同一开局重试。拖动可旋转视角，RGB 显示程序收到的最近一张图。本实验用独立的龙门夹爪仿真，只测四字母拼词。'),
    top:'<strong class="ws-title">Angrycain</strong>'+
      '<select class="ws-mode" aria-label="'+t('Condition','实验条件')+'"></select>'+
      '<select class="ws-preset" aria-label="'+t('Example or seed','示例与种子')+'"></select>',
    html:'<div class="ws-live">'+
      '<div class="ws-strip"><div class="ws-word"><small>'+t('Target','目标')+'</small><b></b></div>'+
      '<div class="ws-row"><small>'+t('Graded','合格')+'</small><b></b></div>'+
      '<div class="ws-camera"><button aria-pressed="true">3D</button><button aria-pressed="false">RGB</button></div></div>'+
      '<div class="ws-space"><canvas tabindex="0" aria-label="'+t('Gantry and tiles. Arrow keys rotate, Home resets.','龙门夹爪与字牌。方向键旋转，Home 键复位。')+'"></canvas>'+
      '<button class="ws-home" title="'+t('Reset view','恢复视角')+'" aria-label="'+t('Reset view','恢复视角')+'">↺</button>'+
      '<span class="ws-empty"></span></div>'+
      '<div class="ws-summary"><span class="ws-moves"></span><output></output><span class="ws-time"></span></div>'+
      '<div class="ws-options" role="group" aria-label="'+title+'">'+titles(t).map((s,i)=>
        '<button data-policy="'+programs[i]+'"><span>'+s+'</span><b></b></button>').join('')+'</div></div>'+
      '<form class="ws-form" hidden><header><strong>'+t('Choose your setup','自由设定开局')+'</strong>'+
        '<button type="button" aria-label="'+t('Close','关闭')+'">×</button></header>'+
        '<label>'+t('Seed','种子')+'<input required type="number" name="seed" min="0" max="4294967295" step="1"></label>'+
        '<label>'+t('Word list','词表')+'<select name="split"><option value="pair">'+t('My words','自定义')+
          '</option><option value="dev">'+t('Development','开发词表')+'</option><option value="test">'+t('Held out','留出词表')+'</option></select></label>'+
        '<div class="ws-pair"><label>'+t('First card','起始词')+'<input name="a" pattern="[a-zA-Z]{4}" minlength="4" maxlength="4" autocomplete="off"></label>'+
        '<label>'+t('Second card','第二词')+'<input name="b" pattern="[a-zA-Z]{4}" minlength="4" maxlength="4" autocomplete="off"></label></div>'+
        '<p>'+t('Choose two different four-letter words. Both contribute tiles. Only New word and Combined show the second card. Custom trials are outside the published score.',
          '请填两个不同的四字母英文词，字母可以重复。两词都参与配牌，仅改词和组合压力条件会展示第二词。自选试验不计入原作成绩。')+'</p>'+
        '<button type="submit">'+t('Start a new trial','运行新开局')+' →</button></form>'
  };
}

const known=[
  {seed:7,split:'dev',pair:['JEPA','CODE'],mode:'switch'},
  {seed:31,split:'dev',pair:['OPEN','NOPE'],mode:'switch'},
  {seed:799949694,split:'test',mode:'remove'},
  {seed:799949695,split:'test',mode:'tilt'},
  {seed:799949705,split:'test',mode:'combo'}
];
const key=c=>[c.seed,c.split,...c.pair||[]].join('/');
function preset(c,t){
  if(c.pair)return c.pair.join(' → ')+' · '+c.seed;
  const official=c.split==='test'&&c.seed>=799949694&&c.seed<799950094;
  return official?String(c.seed):c.seed+' · '+(c.split==='test'?t('Test','留出'):t('Dev','开发'));
}
function settings(t){
  const q=new URLSearchParams(location.search),s=q.get('seed'),layout=q.get('layout');
  const seed=/^\d+$/.test(s)&&+s<=4294967295?+s:7;
  const defaults=known.find(x=>x.seed===seed);
  const pair=/^[A-Z]{4}-[A-Z]{4}$/.test(layout)?layout.split('-'):!layout?defaults?.pair:null;
  const split=pair?'dev':['test','dev'].includes(layout)?layout:defaults?.split||(seed>=799949694?'test':'dev');
  const policy=programs.includes(q.get('revision'))?q.get('revision'):'policy';
  const mode=Object.hasOwn(conditions(t),q.get('task'))?q.get('task'):defaults?.mode||'switch';
  return {seed,mode,split,pair,policy};
}
function remember(c){
  const u=new URL(location.href);
  for(const [k,v] of Object.entries({task:c.mode,revision:c.policy,seed:c.seed,layout:c.pair?.join('-')||c.split}))
    u.searchParams.set(k,v);
  history.replaceState(history.state,'',u);
}
const format=xy=>'('+xy.join(', ')+')';
const result=(e,t)=>e.result.ok?t('Pass','通过'):t('Miss','未通过');
function reason(e,t){
  const i=e.report?.findIndex(r=>!r[5])??-1;
  if(i>=0){
    const [,dist,z,yaw,lift]=e.report[i],slot='#'+(i+1)+' · ';
    if(dist>5)return slot+t('offset ','偏差 ')+dist.toFixed(1)+' mm';
    if(Math.abs(z-9)>1)return slot+t('height ','高度 ')+z.toFixed(1)+' mm';
    if(Math.abs(yaw)>.18)return slot+'|'+t('yaw','偏航')+'| '+Math.abs(yaw).toFixed(3)+' > 0.18';
    if(!lift)return slot+t('not lifted','抬升不足');
  }
  if(e.last){
    if(!e.result.event)return t('event missing','干扰未触发');
    if(!e.result.stable)return t('unstable','未稳定');
    if(e.row!==e.goal)return e.row+' ≠ '+e.goal;
  }
  return '';
}
function watch(e,t){
  const gap=((e.q[3]+e.q[4])*1000).toFixed(1),height=(e.q[2]*1000).toFixed(1);
  switch(e.kind){
    case 'reset':return e.letters.length+t(' tiles · 40 ticks',' 块字牌 · 40 拍');
    case 'rgb':return '#'+e.obs+' · 520×400 · '+e.digest.slice(0,8);
    case 'detect':return e.slots.length+t(' cards · ',' 张图卡 · ')+e.blocks.length+t(' tiles',' 块字牌')+
      (e.wide.length?' · '+e.wide.filter(Boolean).length+t(' wide',' 块宽牌'):'');
    case 'rotate':return e.rotated+' × 4 × 900';
    case 'loss':return e.losses.length?'min MSE · '+e.losses.map(r=>Math.min(...r).toFixed(3)).join(' '):t('Incomplete input','匹配输入不足');
    case 'assign':return t('Indices ','索引 ')+e.match.join(' · ');
    case 'queue':return e.queue.length+'/4 · '+e.queue.at(-1).map(format).join(' → ');
    case 'skip':return '#'+(e.slot+1)+' · '+t('occupied','已占用');
    case 'act':return e.action.map(format).join(' → ')+' mm';
    case 'stop':return 'None';
    case 'motion':return 'z '+height+' · '+t('gap ','开口 ')+gap+' mm';
    case 'grade':return e.row+' · '+(reason(e,t)||t('all placed','四格有效'));
    case 'switch':return e.first+' → '+e.goal;
    case 'remove':return e.letters[e.moved]+' → '+format(e.q.slice(5+e.moved*7,7+e.moved*7).map(x=>Math.round(x*1000)))+' mm';
    case 'settle':return t('Physics tick ','物理拍 ')+e.tick;
    case 'result':return result(e,t)+' · '+e.row+' · '+e.result.moves+'/12';
  }
}
function caption(e,t){
  const reasonText=reason(e,t);
  switch(e.kind){
    case 'reset':return t('Deck ready','已配好字牌');
    case 'rgb':return t('Capture','取图')+' · RGB '+e.obs;
    case 'detect':return t('Segment bright patches','定位亮区');
    case 'rotate':return t('Rotate references','多角度比对');
    case 'loss':return t('Compare glyphs','字形误差');
    case 'assign':return t('Assign four tiles','分配四块字牌');
    case 'queue':return t('Plan','规划')+' · '+e.queue.length+'/4';
    case 'skip':return t('Keep slot ','保留第 ')+(e.slot+1)+t('',' 格');
    case 'act':return ({61:t('Pinch again','原位重夹'),57:t('Make space','腾出空位'),56:t('Make space','腾出空位'),
      34:t('Next in queue','按原计划执行')})[e.pos]||t('Choose a transfer','选定取放点');
    case 'stop':return t('Stop','结束取放');
    case 'motion':return phases(t)[e.pos-98]+' · '+t('gap ','开口 ')+((e.q[3]+e.q[4])*1000).toFixed(1)+' mm';
    case 'grade':return reasonText||t('All slots valid','四格有效');
    case 'switch':return e.first+' → '+e.goal;
    case 'remove':return t('Relocated ','移走 ')+e.letters[e.moved];
    case 'settle':return t('Checking stability','检查稳定性');
    case 'result':return result(e,t)+' · '+(reasonText||e.row+' = '+e.goal);
  }
}
function bind(ui){
  const {$,all,t,signal,bench}=ui;
  const condition=$('.ws-mode'),presetBox=$('.ws-preset'),form=$('.ws-form'),fields=form.elements;
  const versions=all('.ws-options button'),angles=all('.ws-camera button');
  const home=$('.ws-home'),empty=$('.ws-empty'),summary=$('.ws-summary output');
  const readout=$('.ws-moves'),elapsed=$('.ws-time'),target=$('.ws-word b'),graded=$('.ws-row b');
  const stage=board($('.ws-space canvas'),signal),images=new Map(),results=new Map();
  const labels=conditions(t),buttons=[condition,presetBox,...versions,...angles,home];
  let current=settings(t),shown,raw=false;
  for(const el of buttons)el.disabled=true;
  for(const [mode,name] of Object.entries(labels))condition.add(new Option(name,mode));
  function options(c){
    condition.value=c.mode;
    presetBox.replaceChildren();
    for(const item of known)presetBox.add(new Option(preset(item,t),key(item)));
    if(!known.some(x=>key(x)===key(c)))presetBox.add(new Option(preset(c,t),key(c)));
    presetBox.add(new Option(t('Custom setup…','自定义开局…'),'custom'));
    presetBox.value=key(c);presetBox.title=preset(c,t);
  }
  options(current);
  function start(data){
    form.hidden=true;
    const c={...current,...data};
    if(c.mode!==current.mode||key(current)!==key(c))results.clear();
    remember(c);ui.start(c);
  }
  function switchForm(){
    const pair=fields.split.value==='pair';
    $('.ws-pair').hidden=!pair;
    for(const el of [fields.a,fields.b])el.required=pair;
    fields.b.setCustomValidity(pair&&fields.a.value.toUpperCase()===fields.b.value.toUpperCase()?
      t('Choose a different second word.','第二个词须与第一个不同。'):'');
  }
  function close(){
    form.hidden=true;presetBox.focus({preventScroll:true});
  }
  form.oninput=switchForm;
  form.onsubmit=event=>{
    event.preventDefault();switchForm();if(!form.reportValidity())return;
    const pair=fields.split.value==='pair'?[fields.a.value.toUpperCase(),fields.b.value.toUpperCase()]:null;
    start({pair,split:pair?'dev':fields.split.value,seed:Number(fields.seed.value)});
  };
  form.querySelector('button').onclick=close;
  form.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};
  condition.onchange=()=>start({mode:condition.value});
  presetBox.onchange=()=>{
    if(presetBox.value==='custom'){
      presetBox.value=key(current);ui.pause();
      fields.seed.value=current.seed;
      fields.split.value=current.pair?'pair':current.split;
      [fields.a.value,fields.b.value]=current.pair||['JEPA','CODE'];
      switchForm();form.hidden=false;fields.seed.focus({preventScroll:true});return;
    }
    const next=known.find(x=>key(x)===presetBox.value);
    if(next)start({pair:null,...next});
  };
  function show(){
    home.hidden=raw;
    angles.forEach((b,i)=>b.setAttribute('aria-pressed',String(!!i===raw)));
    const rgb=images.get(shown?.obs);
    empty.hidden=!!shown&&(!raw||!!rgb);
    empty.textContent=shown?t('Waiting for first image','等待第一次取图'):t('Press Play or Step to begin.','点运行或单步开始。');
    stage.show(shown,rgb,raw);
    elapsed.textContent=!shown?'—':raw?'RGB '+(shown.obs||'—'):(shown.tick/400).toFixed(4)+' s';
    summary.textContent=shown?(raw?'520×400 · '+(shown.digest||'—'):caption(shown,t)):t('Ready','就绪');
    summary.title=summary.textContent;
  }
  home.onclick=stage.reset;
  angles.forEach((b,i)=>b.onclick=()=>{raw=!!i;show()});
  versions.forEach(b=>b.onclick=()=>start({policy:b.dataset.policy}));
  return {
    files(info){
      return Object.fromEntries(Object.entries(info.src).map(([file,text])=>[file,{text,link:base+'/blob/'+ref+'/'+file}]));
    },
    ready(info){
      for(const b of buttons)b.disabled=false;
      if(!info.jspi)ui.note(t('This browser recomputes the prefix of the trial at every stop. A browser with WebAssembly JSPI can pause inside Python and run much faster.',
        '当前浏览器每次暂停都从开局重算到指定位置。支持 WebAssembly JSPI 的浏览器可以在 Python 内直接暂停，运行更快。'));
      return current;
    },
    program(c){
      current=c;images.clear();shown=null;
      options(c);
      bench.dataset.policy=c.policy;bench.dataset.task=c.mode;bench.dataset.seed=c.seed;
      const out=program(t,c);
      out.lines.forEach(row=>{row[1]=row[1]+' · '+row[3]});
      return out;
    },
    value(e){return watch(e,t)},
    received(e){
      if(e.rgb)images.set(e.obs,e.rgb);
      const found=$('.rv-row[data-pos="'+e.pos+'"]');
      if(!found||found.dataset.source!==e.file)throw Error('Missing source position '+e.file+' L'+e.pos);
    },
    paint(e,c){
      if(!c)return;
      shown=e;show();
      bench.dataset.phase=e?.kind||'';
      bench.dataset.tick=e?.tick||0;
      bench.dataset.outcome=e?.last?e.result.ok?'pass':'miss':'';
      target.textContent=e?.goal||'····';graded.textContent=e?.row||'····';
      readout.textContent=t('Move ','取放 ')+(e?.steps||0)+'/12';
      if(e?.last)results.set(c.policy,e.result);
      for(const b of versions){
        const p=b.dataset.policy,selected=p===c.policy;
        b.setAttribute('aria-pressed',String(selected));
        const old=selected?e?.result:results.get(p);
        b.dataset.verdict=old?old.ok?'pass':'miss':'';
        b.querySelector('b').textContent=old?old.final+' · '+old.moves:selected?(e?.row||'····'):'—';
        b.title=p+'.py · '+t('Run this version on the same seed','用相同开局运行这个版本');
      }
    }
  };
}

export function mount(options){return view(options,layout(options.tr))}
