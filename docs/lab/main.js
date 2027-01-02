import {danceView} from './r1/controls.js';
import {graspOptions,graspPicker,graspInspect,graspNote} from './agendex/controls.js?v=ten1';
import {settings as generalOptions,controls as generalControls} from './sharpa-general/controls.js';
import {driveMenu,clearDrive} from './drive/menu.js?v=adaptive1';
import {walkOptions,walkControls,walkPick,sourceSize as gaitSize} from './sharpa/walk/controls.js';
import {sensorOptions,sensorControls} from './cheng/controls.js';
import {ballSettings,ballMenu,bindTrials,bindOriginal91} from './ball/trials.js';
import {mount as mountKeypoints} from './dex-keypoints/inspect.js';
import {setTrial as setCyberTrial} from './cyberdex/menu.js';
import {setStudy as setKeypoints} from './dex-keypoints/menu.js';
import {settings as c2Options,controls as c2Controls} from './code2control/controls.js?v=c2v2';
import {attachChecks} from './checks.js?v=wide8';
import {elf3} from './elf3/menu.js';
import {keyboardUI,bindKeyboard} from './g1walk/keys.js?v=wasd';
import {tables,visibleTables,tableParams} from './tables.js?v=wide7';
import {original} from './upstream.js';
import {Runner} from './runner.js?v=traffic1';
import {tracePanel} from './trace-panel.js?v=step6';
import {annotations} from './inspect.js?v=drag1';
import {jointDrag,dragMenu,dragNote} from './pen/drag.js';
import {settings as loadSettings,gripMenu,controls as loadControls,destination as penURL} from './pen/load/controls.js?v=wide7';
const sweep=window.penSweep;
const host=document.getElementById('lab');
// One rail entry per task. Source and comparison links keep their own routes.
const cases={...window.labCases,ant:['Ant gait','四足步态','MuJoCo Ant','Rhythmic gait','physics'],go:['19×19 Go','围棋','19×19 Go','6.2 starter','go']};
cases['go-check']=cases.go63;
const goModes=['go','go63','go-check'];
const goVariants=['63-selected','63-start','62-selected','62-start'];
function boardOptions(player){
  return '<optgroup label="'+tr('19×19 Go','19×19 围棋')+'">'+goVariants.map(key=>
    '<option value="'+key+'"'+(player===key?' selected':'')+'>'+tr('Go ','围棋 ')+key[0]+'.'+key[1]+' '+(key.endsWith('start')?tr('Starter','初版'):tr('Final','终版'))+'</option>'
  ).join('')+'</optgroup><option value="omok-hl"'+(player==='omok-hl'?' selected':'')+'>'+tr('Gomoku','五子棋')+'</option>';
}
function penSeeds(){
  return [[845230,128,tr('Selection','筛选集')],[1845230,1024,tr('Validation','验证集')]]
    .map(([first,length,label])=>'<optgroup label="'+label+'">'+
      Array.from({length},(_,i)=>'<option value="'+(first+i)+'">'+(first+i)+'</option>').join('')+'</optgroup>').join('');
}
const roundKeys=['goRound','goCompare','goPly','goSide','goSpot','goFocus'];
function goControls(id,signal){
  const current=new URL(location.href);
  const requested=current.searchParams.get('player');
  const rounds=id==='go63'&&current.searchParams.has('goRound');
  const player=goVariants.includes(requested)?requested:(id==='go'?'62-start':'63-selected');
  const name=key=>key[0]+'.'+key[1]+' '+(key.endsWith('start')?tr('Starter','初版'):tr('Final','终版'));
  function link(mode){
    const u=new URL(location.href);
    for(const k of ['move','line','goSeed','view',...roundKeys])u.searchParams.delete(k);
    if(mode!=='go-check')for(const k of ['rival','game'])u.searchParams.delete(k);
    u.searchParams.set('player',player);
    if(mode==='rounds'){
      const major=player.slice(0,2);
      u.searchParams.set('goRound',major==='62'?'149':'9');
      u.searchParams.set('goCompare',major==='62'?'148':'8');
      u.searchParams.set('goPly',8);
      mode='go63';
    }
    u.hash=mode;
    return u.search+u.hash;
  }
  const modes=(rounds?'':'<select class="g-player" aria-label="'+tr('Board and player','棋种与版本')+'">'+boardOptions(player)+
    '</select>')+'<div class="go-modes" role="group" aria-label="'+tr('Go mode','对局方式')+'">'+
    [['go63',tr('Play','对弈')],['go',tr('Self-play','自弈')],['go-check',tr('Verify','核对棋谱')],['rounds',tr('Rounds','迭代')]].map(([key,label])=>
      '<a href="'+link(key).replaceAll('&','&amp;').replaceAll('"','&quot;')+'"'+((rounds?'rounds':id)===key?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</div>';
  panel.addEventListener('change',event=>{
    if(!event.target.matches('.g-player'))return;
    if(event.target.value==='omok-hl'){location.hash='omok-hl';return}
    const url=new URL(link(id),location.href);
    url.searchParams.set('player',event.target.value);
    if(event.target.value!=='63-selected'&&url.searchParams.get('rival')==='rerun')url.searchParams.set('rival','pachi');
    history.replaceState(null,'',url);active='';choose(id);
    panel.querySelector('.g-player')?.focus({preventScroll:true});
  },{signal});
  panel.addEventListener('click',event=>{
    const a=event.target.closest('.go-modes a');
    if(!a||event.button||event.metaKey||event.altKey||event.ctrlKey||event.shiftKey)return;
    event.preventDefault();
    if(a.getAttribute('aria-current'))return;
    history.pushState(null,'',a.href);
    if(rounds||a.search.includes('goRound='))active='';
    choose(a.hash.slice(1));
  },{signal});
  return {player,modes,rounds,label:name(player),watch:id!=='go63',verify:id==='go-check'};
}
const q=s=>host.querySelector(s);
const tr=(en,cn)=>document.documentElement.lang==='zh-CN'?cn:en;
// A controls module may import every fixture in its experiment. Load only the
// selected menu. The directory key comes from tables.js, never the URL.
const tableMenus={
  hl3550:()=>import('./hl3550/controls.js'),
  jepa3d:()=>import('./jepa3d/controls.js'),
  gaofive:()=>import('./gaofive/controls.js'),
  adroit:()=>import('./adroit/controls.js'),
  transport:()=>import('./transport/controls.js'),
  nerogolf:()=>import('./nerogolf/controls.js'),
  nerone:()=>import('./nerone/controls.js'),
  nero:()=>import('./nero/controls.js'),
  jepa4plus1:()=>import('./jepa4plus1/controls.js'),
  giuliano:()=>import('./giuliano/controls.js'),
  'tiny-hl':()=>import('./tiny-hl/controls.js'),
  five3887:()=>import('./five3887/controls.js'),
  five4564:()=>import('./five4564/controls.js'),
  camera4999:()=>import('./camera4999/controls.js'),
  piper3658:()=>import('./piper3658/controls.js'),
  moyi:()=>import('./moyi/controls.js'),
  'fetch/golf':()=>import('./fetch/golf/controls.js?v=panda1'),
  fetch:()=>import('./fetch/controls.js'),
  pods499:()=>import('./pods499/controls.js'),
  gain:()=>import('./gain/controls.js'),
  kori:()=>import('./kori/controls.js'),
  throw:()=>import('./throw/controls.js'),
  missfive:()=>import('./missfive/controls.js'),
  letters:()=>import('./letters/controls.js'),
  demoparty:()=>import('./demoparty/controls.js'),
  twintable:()=>import('./twintable/controls.js'),
  myjepa:()=>import('./myjepa/controls.js'),
  hl15:()=>import('./hl15/controls.js'),
  hl15mw:()=>import('./hl15mw/controls.js'),
  fivedemos:()=>import('./fivedemos/controls.js?v=layouts'),
  evojepa:()=>import('./evojepa/controls.js'),
  jepa4948:()=>import('./jepa4948/controls.js'),
  code2jepa:()=>import('./code2jepa/menu.js'),
  copula:()=>import('./copula/menu.js?v=stack1'),
  jepalive:()=>import('./jepalive/controls.js?v=handoff1'),
  motion:()=>import('./motion/controls.js'),
  jepa2265:()=>import('./jepa2265/controls.js'),
  'green-j':()=>import('./green-j/controls.js'),
  'pochen-jepa':()=>import('./pochen-jepa/controls.js'),
  hlr6:()=>import('./hlr6/controls.js'),
  gerald:()=>import('./gerald/controls.js?v=look1'),
};
const sports=['tiny-return','g1-tennis','billiards','air-hockey'];
function sportPicker(id){
  const select=document.createElement('select');
  select.className='sport-picker';
  select.setAttribute('aria-label',tr('Robot sport','机器人球类项目'));
  const labels={'tiny-return':tr('Table tennis','乒乓球'),'g1-tennis':tr('G1 tennis','G1 网球'),billiards:tr('Billiards','台球'),'air-hockey':tr('Air hockey','气垫球')};
  for(const key of sports)select.add(new Option(labels[key],key));
  select.value=id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
const keys=Object.keys(window.labCases).filter(id=>(!tables[id]||id==='fivedemos')&&(!sports.includes(id)||id===sports[0])&&!['kori-shop','kori-blocks','kori-puzzle15','kori-falkenauer','kori-graphs','kori-sets','kori-racing','kori-language','backer-go2','kori-cache','kori-bandit','rust-hl-chess','acerola-cube','latex-ocr','hl-lab-parking','tts993','omok-hl','muse-rover','monobow','eight-arms','chess-sense','yang-rod','g1flip','zero-nn-g1','codetrack','g1-996','g1-cem-walk','dyno-g1','g1-snowboard','g1-dishes','g1world','ding-g1','simon-wbt','olympics','code-general-tracking','boneseed','g1nav','pace17','g1-wbc','g1bike','g1trail','o1','zllm-gait','s10piper','go2-lidar','microduck-kaiwen','microduck-zero','microduck-hl','microduck-repair','microduck-boogie','walk977','kori-load','wuji','dex5s-pair','code2control','myo-reach','cyberdex','dexcuber','dex-keypoints','kws','wake-score','algodig','tiny-vad-hl','hog979','pure-hl-mnist','kori-digits','tiny-shift-mnist','mnist-shrink160','strokesum','ftlc','inkmatch','hl-lab-handwriting','emnist','ink396','nlp-rules','lambda-star','offline-browser','penlogic','ethanol-window','hlimage','cifar100','bottle-line-counter','photo-gate','nano-sign','swiftbox','four-cv','fmnist-hl-reg','omni','backflip','kori-locomotion','cbwbt','skydio','q4flight','drone-race-lab','flight-lab','frontier-program','reflex-forge','lsy-safe4','promptpo','sharpa-walk','sharpa-lift','sharpa-general'].includes(id));
function walkingPicker(id){
  const select=document.createElement('select');
  select.className='walking-picker';
  select.setAttribute('aria-label',tr('Walking program','行走程序'));
  select.add(new Option(tr('Go2 · Targets','Go2 · 到点'),'go2'));
  select.add(new Option(tr('Go2 · Uneven ground','Go2 · 不平地面'),'backer-go2'));
  select.add(new Option(tr('Go2 · LiDAR','Go2 · 激光雷达'),'go2-lidar'));
  select.add(new Option(tr('Go2 · Two pushes','Go2 · 两次侧推'),'rulf'));
  select.add(new Option(tr('Go2 · Three hits','Go2 · 三次侧撞'),'hits'));
  select.add(new Option(tr('Go2 · Rise & walk','Go2 · 起身行走'),'zou4'));
  select.add(new Option('MicroDuck · Kaiwen','microduck-kaiwen'));
  select.add(new Option('Microduck Zero','microduck-zero'));
  select.add(new Option('Microduck HL','microduck-hl'));
  if(id==='microduck-hl')select.classList.add('mhl-title');
  select.add(new Option(tr('Microduck · Repair','Microduck · 修复'),'microduck-repair'));
  select.add(new Option(tr('Microduck · Dance','Microduck · 跳舞'),'microduck-boogie'));
  select.add(new Option('S10 + PiPER','s10piper'));
  select.add(new Option(tr('O1 · Terrain','O1 · 地形'),'o1'));
  select.add(new Option('zLLM · Berkeley','zllm-gait'));
  select.add(new Option(tr('G1 · Pace terrain','G1 · Pace 地形行走'),'pace17'));
  select.add(new Option(tr('G1 · Code as WBC','G1 · 全身控制'),'g1-wbc'));
  select.add(new Option(tr('G1 · Navigation','G1 · 自主导航'),'g1nav'));
  select.add(new Option(tr('G1 · Skills','G1 · 技能'),'g1walk'));
  select.add(new Option(tr('977 B · Transfer','977 B · 跨机型'),'walk977'));
  const walk=id==='go2'&&new URLSearchParams(location.search).get('walk');
  select.value=walk==='rulf'?'rulf':walk==='hits'?'hits':walk==='gerald'?'zou4':id;
  select.onchange=()=>{
    if(!['go2','zou4','hits','rulf'].includes(select.value)){location.hash=select.value;return}
    const url=new URL(location.href);
    for(const k of ['test','sensor','version','seed','walk','rulfTrial','rulfMode','rulfRow','rulfCut'])url.searchParams.delete(k);
    if(select.value==='hits'||select.value==='rulf')url.searchParams.set('walk',select.value);
    if(select.value==='zou4')url.searchParams.set('walk','gerald');
    history.replaceState(null,'',url);
    if(id!=='go2'){location.hash='go2';return}
    const expanded=!!panel.querySelector('.bench.expanded');
    active='';choose('go2',false,{expanded,focus:true});
  };
  return select;
}
function planningPicker(id){
  const select=document.createElement('select');
  select.className='arm-planning-picker';
  select.setAttribute('aria-label',tr('Robot arm project','机械臂项目'));
  select.add(new Option('Baxter','baxter'));
  select.add(new Option(tr('Eight Arms','八臂协作'),'eight-arms'));
  select.add(new Option(tr('MonoBow · A4','单弦运弓 · A4'),'monobow'));
  select.value=id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
function tablePicker(id){
  const select=document.createElement('select');
  select.className='table-source';
  select.setAttribute('aria-label',tr('Tabletop project','桌面项目'));
  for(const key of visibleTables)select.add(new Option(tr(...tables[key].label),key));
  select.value=tables[id].alias||id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
function languagePicker(id){
  const select=document.createElement('select');
  select.className='image-picker language-picker';
  select.setAttribute('aria-label',tr('Language experiment','语言实验'));
  select.add(new Option(tr('Language ID','语种识别'),'langid'));
  select.add(new Option(tr('Early stop','按需识别'),'kori-language'));
  select.add(new Option(tr('English → 中文','英译中'),'nlp-rules'));
  select.value=id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
function logisticsPicker(id){
  const select=document.createElement('select');
  select.className='logistics-picker';
  select.ariaLabel=tr('Planning task','规划任务');
  select.add(new Option(tr('Routing','配送路线'),'kori-routes'));
  select.add(new Option(tr('Job shop','车间调度'),'kori-shop'));
  select.add(new Option(tr('Build a tower','搭积木'),'kori-blocks'));
  select.add(new Option(tr('15 puzzle','十五数码'),'kori-puzzle15'));
  select.add(new Option(tr('Bin packing','装箱'),'kori-falkenauer'));
  select.add(new Option(tr('Graph search','图搜索'),'kori-graphs'));
  select.add(new Option(tr('Set cover & Max-Cut','集合覆盖与最大割'),'kori-sets'));
  select.value=id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
function onlinePicker(id){
  const select=document.createElement('select');
  select.className='online-picker';
  select.ariaLabel=tr('Online decisions','在线决策');
  select.add(new Option(tr('Recommendations','在线推荐'),'kori-recommend'));
  select.add(new Option(tr('Bandits','多臂老虎机'),'kori-bandit'));
  select.add(new Option(tr('Cache replacement','缓存替换'),'kori-cache'));
  select.value=id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
function digitPicker(id){
  const select=document.createElement('select');
  select.className='digit-picker';
  select.ariaLabel=tr('Handwriting experiment','手写实验');
  select.add(new Option(tr('Recognize','识别'),'mnist'));
  select.add(new Option('HOG · 979 B','hog979'));
  select.add(new Option('Pure HL · 3 '+tr('sizes','种大小'),'pure-hl-mnist'));
  select.add(new Option(tr('Two-pixel shifts','两像素平移'),'kori-digits'));
  select.add(new Option(tr('81 shifts · Phase','81 种平移 · 相位'),'tiny-shift-mnist'));
  select.add(new Option('Shrink 160 · 5,576 B','mnist-shrink160'));
  select.add(new Option('StrokeSum · 13 B','strokesum'));
  select.add(new Option('FTLC','ftlc'));
  select.add(new Option('InkMatch','inkmatch'));
  select.add(new Option('EMNIST','emnist'));
  select.add(new Option(tr('Generate','生成'),'ink396'));
  select.add(new Option('Panda + Allegro','hl-lab-handwriting'));
  select.value=id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
function speechPicker(id){
  const select=document.createElement('select');
  select.className='image-picker speech-picker';
  select.setAttribute('aria-label',tr('Speech recognizer','语音识别程序'));
  select.add(new Option('LotusDecoder · 562 B','commands'));
  select.add(new Option(tr('Voice activity','语音活动检测'),'tiny-vad-hl'));
  select.add(new Option('swagshaw · KWS','kws'));
  select.add(new Option(tr('Micro · Wake words','Micro · 唤醒词'),'wake-score'));
  select.add(new Option(tr('AlgoDig · Chinese words','AlgoDig · 中文词识别'),'algodig'));
  select.value=id;
  select.onchange=()=>{
    const clip=select.closest('.stage').querySelector('[data-speech-word]')?.dataset;
    const url=new URL(location.href);
    for(const [key,value] of [['word',clip?.speechWord],['set',clip?.speechSet]]){
      if(value)url.searchParams.set(key,value);
      else url.searchParams.delete(key);
    }
    history.replaceState(null,'',url);
    location.hash=select.value;
  };
  return select;
}
function measurePicker(id){
  const select=document.createElement('select');
  select.className='measure-picker';
  select.ariaLabel=tr('Measurement experiment','测量实验');
  select.add(new Option(tr('Battery','电池健康'),'battery53'));
  select.add(new Option(tr('Al rod','铝杆传热'),'yang-rod'));
  select.value=id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
function imagePicker(id){
  const select=document.createElement('select');
  select.className='image-picker';
  select.setAttribute('aria-label',tr('Computer vision experiment','计算机视觉实验'));
  for(const key of ['imagenet','cifar100','hlimage','bottle-line-counter','photo-gate','nano-sign','swiftbox','four-cv','fmnist-hl-reg','omni'])select.add(new Option(key==='bottle-line-counter'?tr('Bottle counting','瓶子计数'):cases[key][2],key));
  select.value=id;
  select.onchange=()=>{location.hash=select.value};
  return select;
}
const icons={
  baxter:'M4 20h16M8 20l1-8h6l1 8M10 3h4v4h-4zM10 7v2L6 10l-3 5m11-8v2l4 1 3 5M1 15l2 2 2-2m14 0 2 2 2-2',
  walk977:'M15 3a1.6 1.6 0 1 1 0 3.2A1.6 1.6 0 0 1 15 3ZM13 8l-3 7 5 2 1 5M10 15l-2 5H3M5 13l3-5h5l3 4h5',
  mmpga:'M4 14v-3a8 8 0 1 1 16 0v3M4 13H2v6a2 2 0 0 0 2 2h3v-8ZM20 13h2v6a2 2 0 0 1-2 2h-3v-8Z',
  go2:'M3 5h14l4 2v4H3ZM5 11l-3 4 3 5M9 11l-2 4 3 5M15 11l-2 4 3 5M20 11l-2 4 3 5M18 8h.1',
  play:'M7 4v16l13-8Z',pause:'M8 5v14M16 5v14',step:'M5 5v14l10-7ZM19 5v14',
  reset:'M4 11a8 8 0 1 1 2 6M4 4v7h7',code:'m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  expand:'M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5',down:'m6 9 6 6 6-6',
  orbit:'M18.8 9.5C20 17 9 20 6 14.8S7 3 14 6c7 3 0 11-8 12-11 1 0-9 12-11 8-1 6 4 1 7',
  target:'M12 2v5m10 5h-5M12 22v-5M2 12h5M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0',
  pixel:'M9 3h13v5h-4v12h-5V8H9ZM2 14a3 3 0 1 0 6 0 3 3 0 1 0-6 0ZM8 14h3',
  agendex:'M4 7h12v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3ZM16 9h2a3 3 0 0 1 0 6h-2M7 2v2m5-2v2',
  fivedemos:'M4 3h16M12 3v6M7 9h10l3 5-3 3M7 9l-3 5 3 3M9 15h6v6H9Z',
  pen:'m4 16 12-12 4 4-12 12-5 1ZM13 7l4 4M3 9c0-4 4-6 8-6M21 15c0 4-4 6-8 6',
  rps:'M9 14 21 4M9 10l12 10M9 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  r1:'M12 5a1.8 1.8 0 1 0 0-3.6A1.8 1.8 0 0 0 12 5M3 5l4 4 5-1 4 2 5-4M12 8l-2 6 5 1 1 6M10 14l-4 1-4-3',
  elf3:'M9 3h6l1 4-4 1-4-1zM9 10h6l-1 5h-4zM7 11l-2 6M17 11l2 6M10 17l-2 5M14 17l2 5',
  g1walk:'M13 3a1.7 1.7 0 1 1-3.4 0 1.7 1.7 0 0 1 3.4 0M5 13l3-5 5-1 2 4 4 2M13 7l-2 7 5 3 1 5M11 14l-3 5-5 1',
  ball:'M3 12a9 9 0 1 1 18 0 9 9 0 0 1-18 0M3 12h18M12 3c-6 5-6 13 0 18 6-5 6-13 0-18',
  langid:'M2 5h12M8 2v3M5 8q3 6 8 7M12 5Q11 13 3 17M12 21l5-12 5 12M14 17h6',
  tinytts:'M3 9v6h4l5 4V5L7 9H3M16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  'sentiment-zh':'M4 4h16a1 1 0 0 1 1 1v11H10l-6 5v-5H3V5a1 1 0 0 1 1-1ZM7 8h10M7 12h6',
  commands:'M3 10v4M7 6v12M12 2v20M17 5v14M21 9v6',
  emg:'M2 13h4l2-6 3 11 3-8 2 3h5M8 3h8M8 21h8',
  pybot:'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM7 8h10M7 12h6',
  drive:'M3 14l2-7h14l2 7v5h-3v-2H6v2H3z M4 12h16 M6 14h2m8 0h2',
  'tiny-return':'M22 8a6 6 0 0 1-2 4l-4 4a4 4 0 0 1-6 0L5 11a4 4 0 0 1 0-6l2-2a6 6 0 0 1 9 0l4 4M6 12l-4 5q-1 1 2 4l5-5m11 2a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  mnist:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  'table-grid':'M3 4h18v16H3zM3 9h18M3 14h18M10 4v16M16 9v11',
  ocr:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M7 16l4-9h2l4 9m-8-3h6',
  maskless:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M6 13c0-4 2-6 5-6 4 0 7 3 7 5s-2 5-5 5c-4 0-7-1-7-4Z',
  codefield:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v10M16.5 4.5l-9 5v10',
  imagenet:'M3 3h18v18H3ZM3 17l6-7 4 4 3-3 5 6M16 7a1 1 0 0 0 1 1 1 1 0 0 0-1-1',
  classic:'M2 19 9 7l4 7 3-5 6 10ZM16 9V2m0 0h5l-2 2 2 2h-5',
  'kori-routes':'M3 5h11v12H9m-5 0H2V5h2M14 9h5l3 5v3h-2m-4 0h-2M7 15a2.5 2.5 0 1 0 .01 0M18 15a2.5 2.5 0 1 0 .01 0',
  'kori-recommend':'M3 4h18v14H3zM5 14l4-4 4 2 5-5M9 21h6M12 18v3',
  'kori-grid':'M3 3h18v18H3zM9 3v6h6v6M3 15h6v6M15 6h3M6 12h.1M17 17h1',
  'kori-mapf':'M3 4h4v4H3zM17 16h4v4h-4zM5 8v10h8m-3-3 3 3-3 3M19 12V6H11m3-3-3 3 3 3',
  domino:'M3 4h8v16H3zM3 12h8M7 8v.15M5.8 15v.15m2.4 1.9v.15M14 5l6-1.5L23 19l-6 1.5ZM16 13l5-1M18 8v.15m1.2 7.7v.15',
  loopback:'M12 2C9 5 8 8 8 14h8c0-6-1-9-4-12ZM8 9l-4 4v5l4-3m8-6 4 4v5l-4-3m-6 2 2 5 2-5M12 8v1',
  'sketch-4kb':'M4 16 16.5 3.5a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M12 21h9',
  swiftvo:'M3 7h12v11H3ZM15 10l6-4v13l-6-4ZM7 12h4m-2-2v4',
  'pulse-filter':'M2 12h5l3-8 4 16 3-8h5',
  'pywake-steering':'M12 10l1-7q1-2 2 0l-1 7m-3 2-8-1q-2-.7 0-2l8 1m2 3 5 5q2 1 2-1l-5-6M12 13l-1 8m4 0-1-8M8 21h10M15 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  flow:'M3 6q2-4 6 0t6 0 6 0M3 12q2-4 6 0t6 0 6 0M3 18q2-4 6 0t6 0 6 0',
  battery53:'M4 6h15v12H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM22 10v4M7 10v4m4-4v4m4-4v4',
  morue:'M5 18c0-4 6-4 7-9l-4 2-4-1V8l5-5V1l4 2c6 1 7 9 6 15M4 22v-4h16v4ZM10 6h.01',
  'anonymous-cube':'M12 2 22 7.5v10L12 23 2 17.5v-10L12 2ZM2 7.5 12 13l10-5.5M12 13v10M7 5 17 10.3v10M17 5 7 10.3v10M2 12.5 12 18l10-5.5',
  'star-ferry':'M12 2l2.9 6.3 6.9.8-5.1 4.8 1.3 7-6-3.5L6 21l1.3-7L2 9.1l6.9-.8L12 2z',
  'patch-antenna':'M3 15l9 5 9-5v3l-9 5-9-5zM12 15V8M9 5a4 4 0 0 0 0 6m6-6a4 4 0 0 1 0 6M6 2a8 8 0 0 0 0 12M18 2a8 8 0 0 1 0 12',
  hedo:'M3 3l2 15q7 5 14 0l2-15Q12 12 3 3Zm6 4 1 13m5-13-1 13M4 10q8 7 16 0',
  tanks:'M2 5h8v10H2Zm0 4h8m4 1h8v10h-8zm0 5h8M6 5V2m4 10h2v-5h6v3',
  ant:'M8 10h8v4H8ZM8 10 5 5 2 8m14 2 3-5 3 3M8 14l-3 5-3-3m14-2 3 5 3-3',
  envpool:'M2 21h20M8 21v-4h8v4m-4-4 4-7-7-6M6 4a2 2 0 1 1 4 0 2 2 0 1 1-4 0Zm8 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0Z',
  go:'M3 3h18v18H3ZM9 3v3m0 6v9m6-18v9m0 6v3M3 9h3m6 0h9M3 15h9m6 0h3M6 9a3 3 0 1 1 6 0 3 3 0 1 1-6 0Zm6 6a3 3 0 1 1 6 0 3 3 0 1 1-6 0Z',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7'
};
icons.exoplanet='M18.8 9a7.5 7.5 0 1 0 .3 5 M16.5 8a7 7 0 0 0-5-3.4 M2 16C6 17 20 10 22 5 M18.9 7a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2Z';
icons['evolved-nir']='M3 4v16h18M4 13h3l2-6 2 9 3-13 3 11 2-5h2';
icons.algodig=icons.commands;
icons.go63=icons.go;icons['jepa-jiufeng']=icons.fivedemos;
const svg=name=>'<svg class="i-'+name+'" aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>';
const text=(el,s)=>{if(el.textContent!==String(s))el.textContent=String(s)};
function pretty(line){
  const parts=line.split(/((?:b?["'][^"']*["'])|\b(?:for|range|return|in|if|else|while|from|import|True|False|and|or|def)\b|(?:\b\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|\b[a-zA-Z_]\w*(?=\()|#[^\n]*)/g);
  const f=document.createDocumentFragment();
  for(let i=0;i<parts.length;i++){
    if(i%2===0){f.append(parts[i]);continue}
    const t=document.createElement('span'),v=parts[i];
    t.className=/^#/.test(v)?'com':/^b?["']/.test(v)?'str':/^[.0-9]/.test(v)?'num':parts[i+1]?.startsWith('(')?'fn':'kw';
    t.textContent=v;f.append(t);
  }
  return f;
}
// One permanent rail. Replacing the simulation leaves focus and scroll intact.
const rail=document.createElement('div'),panel=document.createElement('div');
rail.className='demo-nav';
rail.setAttribute('role','navigation');
rail.innerHTML='<button class="prev">'+svg('left')+'</button><div class="lab-tabs">'+
  keys.map(k=>'<a href="#'+k+'">'+svg(k)+'<span></span></a>').join('')+
  '</div><button class="next">'+svg('right')+'</button>';
host.append(rail,panel);
const strip=q('.lab-tabs'),tabs=[...strip.querySelectorAll('a')],prev=q('.prev'),next=q('.next');
function scrollHints(){
  prev.disabled=strip.scrollLeft<1;
  next.disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-1;
  strip.classList.toggle('more-left',!prev.disabled);
  strip.classList.toggle('more-right',!next.disabled);
}
function revealTab(a){
  if(!a)return;
  const box=strip.getBoundingClientRect(),link=a.getBoundingClientRect();
  if(link.left<box.left+19)strip.scrollLeft+=link.left-box.left-19;
  else if(link.right>box.right-19)strip.scrollLeft+=link.right-box.right+19;
  scrollHints();
}
function markTab(id){
  rail.ariaLabel=tr('Experiments','实验列表');
  prev.ariaLabel=tr('Scroll to earlier demos','向左滚动');
  next.ariaLabel=tr('Scroll to later demos','向右滚动');
  for(const [i,a] of tabs.entries()){
    const key=keys[i];
    text(a.lastChild,tr(cases[key][0],cases[key][1]));
    if(id===key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  revealTab(tabs[keys.indexOf(id)]);
}
function shiftTabs(by){
  strip.scrollBy({left:by*strip.clientWidth*.75,
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
prev.onclick=()=>shiftTabs(-1);next.onclick=()=>shiftTabs(1);
strip.addEventListener('scroll',scrollHints,{passive:true});
strip.addEventListener('focusin',e=>revealTab(e.target.closest('a')));
strip.addEventListener('keydown',e=>{
  const i=tabs.indexOf(e.target);
  if(i<0||e.ctrlKey||e.metaKey||e.altKey)return;
  const j={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:tabs.length-1}[e.key];
  if(j===undefined)return;
  e.preventDefault();
  tabs[Math.min(tabs.length-1,Math.max(0,j))].focus({preventScroll:true});
});
const fitRail=()=>revealTab(strip.querySelector('[aria-current]'));
new ResizeObserver(fitRail).observe(strip);
document.fonts.ready.then(fitRail);
let active,close=()=>{},session=0,refreshPlayer=()=>{};
const recognized=id=>Object.hasOwn(cases,id);
const fragment=()=>location.hash.slice(1);
const firstDemo=fragment()||'pen';
async function choose(id,scroll=false,restore=null){
  if(!recognized(id))return;
  if(scroll)document.querySelector('#showcase').scrollIntoView({block:'start'});
  if(active===id)return;
  if(active&&id!==active){
    const url=new URL(location.href);
    url.searchParams.delete('line');
    url.searchParams.delete('sample');
    url.searchParams.delete('move');
    if(active==='cyberdex')for(const k of ['dexMove','dexTrial'])url.searchParams.delete(k);
    if(active==='dex-keypoints')for(const k of ['dexHand','dexMove','dexPolicy'])url.searchParams.delete(k);
    if(active==='dexcuber')for(const k of ['scramble','planner'])url.searchParams.delete(k);
    if(active==='myo-reach')for(const k of ['myoSeed','myoGoal','myoTask','myoPolicy','myoPath','myoSample','myoNoise'])url.searchParams.delete(k);
    if(active==='code2control')for(const k of ['c2Skill','c2Seed','c2Policy','c2World'])url.searchParams.delete(k);
    if(active==='dex5s-pair')for(const k of ['orbit','slip'])url.searchParams.delete(k);
    if(active==='wuji')for(const k of ['wuji','wujiSeed','wujiWide'])url.searchParams.delete(k);
    if(active==='backer-go2')url.searchParams.delete('backerSeed');
    if(active==='go2-lidar')for(const k of ['lidarCourse','lidarSeed'])url.searchParams.delete(k);
    if(active==='five3887'||active==='five4564')for(const k of ['condition','seed'])url.searchParams.delete(k);
    if(active==='r1')url.searchParams.delete('dance');
    if(active==='sharpa-walk')for(const p of ['gait','walkMu'])url.searchParams.delete(p);
    if(active==='sharpa-general')for(const k of ['sgSlot','sgPose'])url.searchParams.delete(k);
    if(active==='sharpa-lift')url.searchParams.delete('wave');
    if(active==='agendex')for(const p of ['seed','graspScene'])url.searchParams.delete(p);
    if(active==='g1-tennis')for(const key of ['gtPlay','gtSeed','gtAt','gtOp','gtCam','gtPolicy'])url.searchParams.delete(key);
    if(active==='tiny-return')for(const p of ['match','shot'])url.searchParams.delete(p);
    if(active==='drive'||active==='kori-racing'||active==='hl-lab-parking')clearDrive(url);
    if(active==='air-hockey')for(const p of ['hockey','hockeySeed'])url.searchParams.delete(p);
    if(active==='billiards')for(const p of ['group','seed'])url.searchParams.delete(p);
    if(active==='ball')for(const k of ['duration','thumb','ballPolicy','ballTrial','cardItem'])url.searchParams.delete(k);
    if(active==='kori-load')for(const p of ['seed','mass','motion'])url.searchParams.delete(p);
    if(active==='elf3')url.searchParams.delete('elf');
    if(active==='zero-nn-g1')for(const k of ['mode','trial','dv'])url.searchParams.delete(k);
    if(active==='microduck-boogie')for(const p of ['beatSeed','beatMode','beatAt'])url.searchParams.delete(p);
    if(active==='microduck-repair')for(const p of ['drCase','drAt','drSide'])url.searchParams.delete(p);
    if(active==='microduck-hl')for(const p of ['mhCase','mhTick'])url.searchParams.delete(p);
    if(active==='microduck-zero')for(const p of ['duck','duckTick','duckOp','duckDual'])url.searchParams.delete(p);
    if(active==='microduck-kaiwen')for(const p of ['kwFloor','kwPose','kwFit','kwSeed','kwPair','kwReset'])url.searchParams.delete(p);
    if(active==='s10piper')for(const p of ['lesson','version','drive','s10At'])url.searchParams.delete(p);
    if(active==='zllm-gait')for(const p of ['zGait','zCam','zHz','zPlant','zSlot','zTick'])url.searchParams.delete(p);
    if(active==='o1')for(const p of ['course','o1Plan','o1Mu','o1Speed'])url.searchParams.delete(p);
    if(active==='walk977')for(const p of ['walker','shove','seconds'])url.searchParams.delete(p);
    if(active==='muse-rover')for(const key of ['museSeed','museRev','museTask','museTick','museLine','museTest'])url.searchParams.delete(key);
    if(active==='mmpga')url.searchParams.delete('way');
    if(active==='go2')for(const p of ['test','sensor','version','seed','walk','rulfTrial','rulfMode','rulfRow','rulfCut'])url.searchParams.delete(p);
    if(active==='eight-arms')for(const k of ['eaPlan','eaCell','eaTarget','eaArm','eaAt','eaMesh','eaView'])url.searchParams.delete(k);
    if(active==='baxter')for(const k of ['rack','rackMM','bxAt'])url.searchParams.delete(k);
    if(active==='yang-rod')for(const k of ['rodRun','rodRef','rodHz','rodTC','rodAt','rodPlot','rodTune','rodModel','rodSpeed'])url.searchParams.delete(k);
    if(active==='patch-antenna')for(const k of ['patch','patchModel','patchAt'])url.searchParams.delete(k);
    if(active==='battery53')for(const k of ['sampleSet','reading','cell'])url.searchParams.delete(k);
    if(active==='hedo')for(const k of ['cloth'])url.searchParams.delete(k);
    if(active==='pulse-filter')for(const k of ['signal','sampleSet','sensor','signalFile'])url.searchParams.delete(k);
    if(active==='pywake-steering')for(const k of ['windSeed','windView'])url.searchParams.delete(k);
    if(active==='kori-recommend')for(const k of ['recSeed','recWorld','recPolicy','recCold','recCue','recFlip','recStep'])url.searchParams.delete(k);
    if(active==='kori-grid')for(const k of ['gridTask','gridSeed','gridV','gridCue','gridView'])url.searchParams.delete(k);
    if(active==='kori-mapf')for(const k of ['fleet','priority'])url.searchParams.delete(k);
    if(active==='g1trail')for(const k of ['trail','trailAt','trailCam'])url.searchParams.delete(k);
    if(active==='g1bike')for(const k of ['bike','ride','rider','bikeAt','bikeCam'])url.searchParams.delete(k);
    if(active==='g1-wbc')for(const k of ['wbcTick','wbcLine','wbcAxis','wbcClip'])url.searchParams.delete(k);
    if(active==='pace17')for(const k of ['pacePolicy','paceLane','paceMode','paceSeed','paceTick','paceOp','paceSub','pacePair','paceCam','paceCell','paceMotor'])url.searchParams.delete(k);
    if(active==='g1nav')for(const k of ['course','navSeed','navAt','navPace','navSense','navView','navTick'])url.searchParams.delete(k);
    if(active==='boneseed')for(const p of ['boneTick','boneJoint'])url.searchParams.delete(p);
    if(active==='offline-browser')for(const p of ['hcuSeed','hcuPolicy'])url.searchParams.delete(p);
    if(active==='g1world')for(const k of ['cup','cupMode','carton','cartonMode'])url.searchParams.delete(k);
    if(active==='g1-dishes')url.searchParams.delete('wash');
    if(active==='g1-snowboard')for(const p of ['trick','slope','calibration','velocity','snowGrip','surface'])url.searchParams.delete(p);
    if(active==='g1-cem-walk')for(const k of ['cemCase','cemAt','cemSide'])url.searchParams.delete(k);
    if(active==='dyno-g1')for(const k of ['race','raceSeed'])url.searchParams.delete(k);
    if(active==='g1-996')for(const k of ['newtons','angle','slot'])url.searchParams.delete(k);
    if(active==='codetrack')for(const k of ['condition','trial'])url.searchParams.delete(k);
    if(active==='g1flip')for(const k of ['ground','turns','hold'])url.searchParams.delete(k);
    if(active==='pen')for(const p of ['grip','seed','phase','jointDrag'])url.searchParams.delete(p);
    if(active==='flight-lab')for(const k of ['flight','course','airSeed','airStress','airGust','airSide','flyAt','flyOp','flyCam','airTask','navMap','navAt','navOp','navCam','navPreset','navHint','navCue','navSpeed','navCount','navPatrol'])url.searchParams.delete(k);
    if(active==='frontier-program')for(const k of ['frontierPair','frontierVersion','frontierMap','frontierStep','frontierCompare','frontierView'])url.searchParams.delete(k);
    if(active==='reflex-forge')for(const k of ['rfPolicy','rfSeed','rfAt','rfOp','rfWind','rfWall','rfLayout','rfRays','rfCompare'])url.searchParams.delete(k);
    if((active==='morue'||active==='chess-sense')&&id!=='morue'&&id!=='chess-sense'||active==='rust-hl-chess'&&id!==active)
      for(const k of ['chess','chessSide','chessV','chessAt','chessDepth','chessN','chessMoves','chessLine'])url.searchParams.delete(k);
    if(active==='anonymous-cube')url.searchParams.delete('wiring');
    if(active==='star-ferry')for(const k of ['sfRoute','sfTurn','sfOp'])url.searchParams.delete(k);
    if(active==='omni')url.searchParams.delete('glyph');
    if(active==='pure-hl-mnist')for(const k of ['pureBytes','pureCase','pureIndex'])url.searchParams.delete(k);
    if(active==='strokesum')url.searchParams.delete('strokeIndex');
    if(active==='swiftbox')for(const k of ['boxSample'])url.searchParams.delete(k);
    if(active==='mnist-shrink160')for(const k of ['shrinkIndex'])url.searchParams.delete(k);
    if(active==='simon-wbt')for(const k of ['simonTick','simonJoint'])url.searchParams.delete(k);
    if(active==='lsy-safe4')for(const k of ['lsySeed','lsyPlan','lsyTick','lsyCue'])url.searchParams.delete(k);
    if(active==='latex-ocr')for(const k of ['formula'])url.searchParams.delete(k);
    if(active==='acerola-cube')for(const k of ['turnSeed','turnCase'])url.searchParams.delete(k);
    if(active==='photo-gate')for(const k of ['pet','light'])url.searchParams.delete(k);
    if(active==='monobow')for(const k of ['mbCase','mbTake','mbTick','mbCue'])url.searchParams.delete(k);
    if(active==='ding-g1')for(const k of ['dingClip','dingCase'])url.searchParams.delete(k);
    if(active==='push-alphabet')for(const k of ['paWord','paSeed','paBudget','paCue'])url.searchParams.delete(k);
    if(active==='tiny-vad-hl')url.searchParams.delete('vadClip');
    if(active==='tiny-shift-mnist')for(const k of ['tsImage','tsBytes','tsX','tsY'])url.searchParams.delete(k);
    if(active==='kori-metaworld')for(const k of ['kmTask','kmSeed','kmVersion','kmCue','kmStep'])url.searchParams.delete(k);
    if(active==='nativepilot-so101')for(const k of ['npSeed','npStep','npCue'])url.searchParams.delete(k);
    if(active==='nano-sign')for(const k of ['signIndex'])url.searchParams.delete(k);
    if(active==='kori-digits')for(const k of ['shiftIndex','shiftDir'])url.searchParams.delete(k);
    if(active==='kori-routes')for(const k of ['routeTask','routeCase','routeMode','routeSeed'])url.searchParams.delete(k);
    if(active==='kori-blocks')for(const k of ['towerCase','towerMethod'])url.searchParams.delete(k);
    if(active==='kori-falkenauer')for(const k of ['binCase','binMethod'])url.searchParams.delete(k);
    if(active==='kori-sets')for(const k of ['setTask','setMode','setCase','setSeed'])url.searchParams.delete(k);
    if(active==='kori-graphs')for(const k of ['kgTask','kgGraph','kgMode','kgSeed','kgCue'])url.searchParams.delete(k);
    if(active==='code-general-tracking')for(const k of ['cgtTest','cgtFrame','cgtJoint'])url.searchParams.delete(k);
    if(active==='kori-puzzle15')for(const k of ['p15Set','p15Case','p15Mode','p15Cue'])url.searchParams.delete(k);
    if(active==='kilobyte-libero')for(const k of ['kbLayout','kbPolicy','kbSet'])url.searchParams.delete(k);
    if(active==='kori-shop')for(const k of ['ksCase','ksMode','ksSeed','ksCue'])url.searchParams.delete(k);
    if(active==='kori-bandit')for(const k of ['banditProblem','banditSeed','banditPolicy'])url.searchParams.delete(k);
    if(active==='kori-cache')for(const k of ['cacheSlots','cacheRule'])url.searchParams.delete(k);
    if(active==='four-cv')url.searchParams.delete('fashion');
    if(active==='fmnist-hl-reg')for(const k of ['fashionIndex','fashionRound','fashionOffset'])url.searchParams.delete(k);
    if(active==='drone-race-lab')for(const k of ['fishTrack','fishSpeed','fishMode','fishView','fishMs','fishOp'])url.searchParams.delete(k);
    if(active==='q4flight')for(const k of ['q4Mode','q4Seed','q4At','q4Cam'])url.searchParams.delete(k);
    if(active==='skydio')url.searchParams.delete('height');
    if(active==='promptpo')for(const p of ['control','round','seed','trig'])url.searchParams.delete(p);
    if(active==='cbwbt')for(const p of ['clip','condition','budget','level','tracker','seed','trackFrame'])url.searchParams.delete(p);
    if(active==='envpool'||active==='ant'||active==='backflip'||active==='kori-locomotion')for(const p of ['control','seed','episode','policy','condition','walkerCue','chairCfg'])url.searchParams.delete(p);
    if(active==='domino')url.searchParams.delete('domino');
    if(active==='loopback')for(const k of ['bench','controller','stress','seed'])url.searchParams.delete(k);
    if(active==='classic')for(const p of ['env','policy','start','threshold','power','golfPy','gauge','edit'])url.searchParams.delete(p);
    if(active==='omok-hl')for(const k of ['omokSide','omokBudget'])url.searchParams.delete(k);
    if(active==='go')url.searchParams.delete('goSeed');
    if(active==='go-check')for(const k of ['rival','game'])url.searchParams.delete(k);
    if(goModes.includes(active)&&!goModes.includes(id))url.searchParams.delete('player');
    if(id!=='go63')for(const k of roundKeys)url.searchParams.delete(k);
    url.searchParams.delete('frame');
    if(active==='emnist')for(const key of ['letterIndex','letterAxes'])url.searchParams.delete(key);
    if(active==='hog979')url.searchParams.delete('hogIndex');
    if(active==='inkmatch')for(const key of ['split','episode','item','metric','pow'])url.searchParams.delete(key);
    if(active==='ftlc')for(const key of ['ftlc','ftIndex','ftTurn','ftPivot'])url.searchParams.delete(key);
    if(active==='mnist')for(const key of ['model','kernel','sample'])url.searchParams.delete(key);
    if(active==='hl-lab-handwriting')for(const k of ['inkSeed','inkAt','inkVersion'])url.searchParams.delete(k);
    if(active==='ink396')for(const p of ['digit','draw','ink'])url.searchParams.delete(p);
    if(active==='swiftvo')url.searchParams.delete('voFrame');
    if(active==='so101')for(const key of ['gap','drift'])url.searchParams.delete(key);
    if(active==='ruhl')for(const key of ['belt','travel'])url.searchParams.delete(key);
    if(active==='flow')for(const k of ['compare','fluid','inlet','jet','jetRef'])url.searchParams.delete(k);
    if(active==='imagenet')for(const key of ['photo','gallery'])url.searchParams.delete(key);
    if(active==='pixel')for(const key of ['pushSeed','pushPolicy'])url.searchParams.delete(key);
    if(active==='hlimage')url.searchParams.delete('pair');
    if(active==='algodig')for(const key of ['digClip','digReverse'])url.searchParams.delete(key);
    if(active==='wake-score')for(const key of ['wake','wakeClip','wakeAmp'])url.searchParams.delete(key);
    if(['commands','kws','wake-score','algodig','tiny-vad-hl'].includes(active)&&!['commands','kws','wake-score','algodig','tiny-vad-hl'].includes(id))
      for(const key of ['word','set'])url.searchParams.delete(key);
    if(active==='bottle-line-counter')for(const key of ['bottleFrame','bottleOp','bottleMode','bottleSamples'])url.searchParams.delete(key);
    if(active==='cifar100')for(const key of ['model','example','rule','row','class'])url.searchParams.delete(key);
    if(active==='codefield')url.searchParams.delete('budget');
    if(active==='sketch-4kb')for(const p of ['sketchGroup','sketchIndex','sketchCut','sketchTest'])url.searchParams.delete(p);
    if(active==='penlogic')for(const p of ['penTask','penVersion','penAsk','penChange'])url.searchParams.delete(p);
    if(active==='lambda-star')for(const p of ['lambdaStep','lambdaPolicy'])url.searchParams.delete(p);
    if(active==='kori-language')url.searchParams.delete('langSample');
    if(active==='nlp-rules')for(const p of ['pairing','grammar','side'])url.searchParams.delete(p);
    if(active==='exoplanet')for(const p of ['star','model'])url.searchParams.delete(p);
    if(active==='evolved-nir')for(const p of ['nir','nirTarget','nirTest','nirChannel'])url.searchParams.delete(p);
    if(active==='table-grid')for(const p of ['grid','gridModel'])url.searchParams.delete(p);
    if(active==='maskless')for(const p of ['maskClip','maskMode'])url.searchParams.delete(p);
    if(tables[active])for(const key of tableParams)url.searchParams.delete(key);
    if(url.href!==location.href)history.replaceState(null,'',url);
  }
  const reopen=active===''&&!!panel.querySelector('.bench.expanded');
  close();active=id;
  const ticket=++session;
  const zh=tr(false,true), cfg=cases[id], moduleName=cfg[4], physics=moduleName==='physics';
  const ctrl=new AbortController(), signal=ctrl.signal;
  const tab=['kori-shop','kori-blocks','kori-puzzle15','kori-falkenauer','kori-graphs','kori-sets'].includes(id)?'kori-routes':['kori-cache','kori-bandit'].includes(id)?'kori-recommend':id==='acerola-cube'?'ball':id==='latex-ocr'?'ocr':id==='hl-lab-parking'||id==='kori-racing'?'drive':id==='tts993'?'tinytts':id==='muse-rover'?'mmpga':id==='eight-arms'||id==='monobow'?'baxter':['chess-sense','rust-hl-chess'].includes(id)?'morue':id==='ethanol-window'?'evolved-nir':id==='yang-rod'?'battery53':id==='sharpa-walk'||id==='sharpa-lift'||id==='sharpa-general'?'agendex':id==='backer-go2'||id==='go2-lidar'||id==='walk977'||id==='o1'||id==='zllm-gait'||id==='s10piper'||id==='microduck-kaiwen'||id==='microduck-zero'||id==='microduck-hl'||id==='microduck-repair'||id==='microduck-boogie'?'go2':id==='nlp-rules'||id==='kori-language'?'langid':id==='g1flip'||id==='zero-nn-g1'||id==='codetrack'||id==='g1-996'||id==='g1-cem-walk'||id==='dyno-g1'||id==='g1-snowboard'||id==='g1-dishes'||id==='g1world'||id==='ding-g1'||id==='simon-wbt'||id==='boneseed'||id==='code-general-tracking'||id==='olympics'||id==='g1bike'||id==='g1trail'||id==='pace17'||id==='g1-wbc'||id==='g1nav'?'g1walk':['ink396','hog979','pure-hl-mnist','kori-digits','tiny-shift-mnist','mnist-shrink160','strokesum','ftlc','inkmatch','hl-lab-handwriting','emnist'].includes(id)?'mnist':sports.includes(id)?sports[0]:['kws','wake-score','algodig','tiny-vad-hl'].includes(id)?'commands':id==='kori-load'?'pen':id==='code2control'||id==='myo-reach'||id==='dex5s-pair'||id==='wuji'||id==='dexcuber'||id==='dex-keypoints'||id==='cyberdex'?'ball':goModes.includes(id)||id==='omok-hl'?'go63':id==='ant'||id==='backflip'||id==='kori-locomotion'||id==='cbwbt'||id==='promptpo'||['skydio','q4flight','drone-race-lab','flight-lab','frontier-program','reflex-forge','lsy-safe4'].includes(id)?'envpool':!!tables[id]?'fivedemos':['hlimage','cifar100','bottle-line-counter','photo-gate','nano-sign','swiftbox','four-cv','fmnist-hl-reg','omni'].includes(id)?'imagenet':id;
  markTab(tab);
  // Keep the other simulations and their seed tables off this route.
  const gripChoice=id==='pen'&&new URLSearchParams(location.search).get('grip');
  const group=tab==='ball'?()=>import('./wuji/controls.js?v=turn1')
    :tab==='g1walk'?()=>import('./g1flip/controls.js?v=wide8')
    :tab==='envpool'?()=>import('./envpool/controls.js?v=fly2')
    :gripChoice&&!['standard','wide','adjusted','drag'].includes(gripChoice)?()=>import('./pen/variants.js?v=pearl1')
    :tableMenus[tables[id]?.dir];
  let controls;
  if(group){
    panel.textContent=tr('Loading experiment…','正在加载实验…');
    refreshPlayer=()=>{};
    close=()=>{ctrl.abort();panel.replaceChildren();document.body.classList.remove('big-lab')};
    try{
      controls=await group();
      if(signal.aborted||ticket!==session)return;
    }catch(error){
      if(signal.aborted||ticket!==session)return;
      panel.textContent=tr('Could not load the controls. Reload to try again.','无法载入操作面板，请刷新重试。');
      console.error(error);
      return;
    }
  }
  const {sceneMenu,g1Family,handControls,handTarget,bindHandRail,variant}=controls||{};
  if(moduleName==='chess'){
    panel.textContent=tr('Opening the board…','正在载入棋盘…');
    refreshPlayer=()=>{};
    close=()=>{ctrl.abort();panel.replaceChildren();document.body.classList.remove('big-lab')};
    import(id==='rust-hl-chess'?'./rust-hl-chess/index.js?v=wide7':'./morue/index.js?v=wide7').then(({mount})=>{
      if(signal.aborted)return;
      mount({panel,zh,signal,svg,tr,id});
      attachChecks(panel,{id,t:tr});
    }).catch(error=>{
      if(!signal.aborted){
        panel.textContent=tr('Could not load the board. Reload to retry.','棋盘载入失败，请刷新重试。');
        console.error(error);
      }
    });
    return;
  }
  const classicGolf=id==='classic'&&new URL(location.href).searchParams.get('policy')==='golf';
  const luoject=id==='classic'&&['luoject','luoject-initial'].includes(new URL(location.href).searchParams.get('policy'));
  const gauges=id==='classic'&&new URL(location.href).searchParams.get('policy')==='gauges';
  if(id==='drive'&&new URLSearchParams(location.search).get('traffic')==='line'){
    panel.textContent=tr('Loading experiment…','正在加载实验…');
    refreshPlayer=()=>{};
    close=()=>{ctrl.abort();panel.replaceChildren();document.body.classList.remove('big-lab')};
    import('./playground/index.js?v=adaptive1').then(({mount})=>{
      if(signal.aborted)return;
      mount({panel,signal,svg,tr,pretty});
      attachChecks(panel,{id:'hl-playground',t:tr});
    }).catch(error=>{
      if(!signal.aborted){
        panel.textContent=tr('Could not load this experiment. Reload to retry.','无法加载实验，请刷新重试。');
        console.error(error);
      }
    });
    return;
  }
  const switchClassic=(env,policy,start)=>{
    if(signal.aborted||id!=='classic')return;
    const url=new URL(location.href);
    for(const key of ['line','frame','env','policy','start','threshold','power','golfPy','gauge','edit'])url.searchParams.delete(key);
    url.searchParams.set('env',env);
    if(policy)url.searchParams.set('policy',policy);
    if(start!=null)url.searchParams.set('start',start);
    const expanded=!!panel.querySelector('.bench.expanded');
    history.replaceState(null,'',url);
    const custom=policy==='golf'||policy==='gauges'||policy==='luoject'||policy==='luoject-initial';
    active='';choose(id,false,custom?{expanded,focus:true}:null);
  };
  // Interactive tasks that run in response to user input own their controls.
  const chairs=id==='envpool'&&new URLSearchParams(location.search).get('control')==='chairs';
  const cardHand=id==='ball'&&new URLSearchParams(location.search).get('ballPolicy')==='card';
  if(cardHand||chairs||luoject||gauges||classicGolf||['kori-language','backer-go2','kori-racing','push-alphabet','kori-metaworld','acerola-cube','muse-rover','hl-lab-parking','hedo','sentiment-zh','pulse-filter','kori-routes','kori-shop','kori-blocks','kori-puzzle15','kori-falkenauer','kori-graphs','kori-sets','kori-cache','kori-bandit','cruzr-assembly','pywake-steering','kori-recommend','kori-grid','kori-mapf','tinytts','tts993','patch-antenna','omok-hl','anonymous-cube','star-ferry','yang-rod','battery53','domino','skydio','q4flight','drone-race-lab','flight-lab','frontier-program','reflex-forge','lsy-safe4','promptpo','g1-cem-walk','g1bike','g1trail','g1-tennis','baxter','monobow','eight-arms','walk977','go2','o1','zllm-gait','s10piper','go2-lidar','microduck-kaiwen','microduck-zero','microduck-hl','microduck-repair','microduck-boogie','mmpga','swiftvo','sketch-4kb','offline-browser','penlogic','evolved-nir','ethanol-window','exoplanet','lambda-star','nlp-rules','table-grid','kws','wake-score','algodig','tiny-vad-hl','hog979','pure-hl-mnist','kori-digits','tiny-shift-mnist','mnist-shrink160','strokesum','ftlc','inkmatch','hl-lab-handwriting','emnist','pybot','pixel','hlimage','imagenet','bottle-line-counter','photo-gate','nano-sign','swiftbox','four-cv','fmnist-hl-reg','omni','flow','ocr','latex-ocr','maskless','codefield','rps','billiards','so101','nativepilot-so101','bimanual-hl','kilobyte-libero','libero-67kb','novak-jepa','novak101','ruhl','word-switch','pushjepa','hl879','retry','g1-snowboard','g1-dishes','g1world','ding-g1','simon-wbt','olympics','code-general-tracking','boneseed','pace17','g1-wbc','g1nav'].includes(id)){
    panel.textContent=tr('Loading experiment…','正在加载实验…');
    refreshPlayer=()=>{};
    close=()=>{ctrl.abort();panel.replaceChildren();document.body.classList.remove('big-lab')};
    const walk=id==='go2'&&new URLSearchParams(location.search).get('walk');
    const airNav=id==='flight-lab'&&new URLSearchParams(location.search).has('airTask');
    const zou4=walk==='gerald',hits=walk==='hits',rulf=walk==='rulf';
    import('./'+(id==='muse-rover'?'rover':id==='pace17'?'pace':cardHand?'card-inhand':chairs?'rocket':airNav?'flight-nav':luoject?'classic/luoject':gauges?'classic/gauges':classicGolf?'classic-golf':rulf?'rulf-go2':hits?'go2/hits':zou4?'go2/gerald':id==='microduck-kaiwen'?'kwduck':id==='g1-dishes'?'dishes':id==='libero-67kb'?'libero67':id==='novak-jepa'?'novakfoam':id==='hl-lab-handwriting'?'inkpanda':id)+'/index.js?v='+(id==='omok-hl'||id==='hl-lab-parking'?'plain1':id==='emnist'?'hosted1':['bimanual-hl','kilobyte-libero','libero-67kb','s10piper','ethanol-window','hl879','novak-jepa','hl-lab-handwriting'].includes(id)?'line2':['novak101','pace17','g1-tennis'].includes(id)?'notes1':id==='patch-antenna'?'antenna2':id==='microduck-boogie'?'dance1':id==='microduck-repair'?'tilt2':id==='evolved-nir'?'liquid1':id==='battery53'?'rod1':classicGolf?'rgbg1':id==='classic'&&!gauges?'bound1':id==='baxter'?'bx1':id==='g1nav'?'nav1':id==='boneseed'?'bones1':id==='imagenet'?'mirror':id==='four-cv'?'mobile1':id==='pixel'?'golf1':id==='q4flight'?'motor1':id==='reflex-forge'?'swing2':id==='flight-lab'&&!airNav?'wind2':'views')).then(async ({mount})=>{
      if(signal.aborted)return;
      const switchFluid=name=>{
        if(signal.aborted||id!=='flow')return;
        const url=new URL(location.href);
        for(const k of ['compare','inlet','jet','jetRef'])url.searchParams.delete(k);
        if(name==='mixing')url.searchParams.delete('fluid');
        else url.searchParams.set('fluid',name);
        history.replaceState(null,'',url);
        const expanded=!!panel.querySelector('.bench.expanded');
        active='';
        choose(id,false,{expanded,focus:true});
      };
      const switchPush=name=>{
        if(signal.aborted||id!=='pixel')return;
        const url=new URL(location.href);
        const seed=Number(url.searchParams.get('pushSeed'));
        if(['2032','360','257','283'].includes(name)){
          // A variant change keeps the displayed Policy Golf start, including default seeds.
          if(panel.querySelector('.pcp.pg')&&['360','257','283'].includes(name))
            url.searchParams.set('pushSeed',panel.querySelector('.pcp .seed select').value);
          url.searchParams.set('pushPolicy',name);
        }
        else{
          url.searchParams.delete('pushPolicy');
          if(!(seed>=1000&&seed<1500||seed>=100000&&seed<100050))url.searchParams.delete('pushSeed');
        }
        url.searchParams.delete('frame');
        history.replaceState(null,'',url);
        const expanded=!!panel.querySelector('.bench.expanded');
        active='';
        choose(id,false,{expanded,focus:true});
      };
      await mount({panel,signal,svg,tr,pretty,imagePicker,speechPicker,digitPicker,logisticsPicker,onlinePicker,languagePicker,tablePicker,walkingPicker,
        drivePicker(){return driveMenu(document.createElement('select'),tr,'adaptive')},switchFluid,switchPush,switchClassic,
        onFrame(){
          if(signal.aborted)return;
          if(id==='go2-lidar')panel.querySelector('.lidar-title')?.replaceWith(walkingPicker(id));
          if(id==='battery53'||id==='yang-rod')
            panel.querySelector('.battery53 .stage-head>b,.yr-label')?.replaceWith(measurePicker(id));
          panel.querySelector('.l67-title,.bh-title')?.replaceWith(tablePicker(id));
          attachChecks(panel,{id:chairs?'card-rocket-chairs':id,t:tr});
        },
        raceChecks(revision){
          if(!signal.aborted&&id==='flight-lab'&&!airNav)attachChecks(panel,{id,t:tr,revision});
        },
        handHead:cardHand||id==='acerola-cube'?handControls(id,new URLSearchParams(location.search),tr,svg).head:null,
        pool:chairs||['skydio','q4flight','drone-race-lab','flight-lab','frontier-program','reflex-forge','lsy-safe4'].includes(id)?sceneMenu(id,new URLSearchParams(location.search),tr,svg):null,restore});
      if(!signal.aborted){
        if(id==='ocr'||id==='latex-ocr'){
          const picker=document.createElement('select');
          picker.className='ocr-task';
          picker.setAttribute('aria-label',tr('OCR task','识别类型'));
          picker.add(new Option(tr('Text','文字'),'ocr'));
          picker.add(new Option(tr('LaTeX','公式'),'latex-ocr'));
          picker.value=id;
          picker.onchange=()=>{location.hash=picker.value};
          panel.querySelector(id==='ocr'?'.stage-head strong':'.stage-head .formula-title')?.replaceWith(picker);
        }
        if(id==='hl-lab-parking'){
          const menu=driveMenu(document.createElement('select'),tr,'parking');
          menu.className='parking-title';
          panel.querySelector('.stage-head .parking-title')?.replaceWith(menu);
        }
        if(id==='omok-hl'){
          const board=document.createElement('select');
          board.setAttribute('aria-label',tr('Board and player','棋种与版本'));
          board.className='omok-title';
          board.innerHTML=boardOptions(id);
          panel.querySelector('.stage-head .omok-title').replaceWith(board);
          board.onchange=()=>{
            const u=new URL(location.href);
            u.searchParams.set('player',board.value);
            u.hash='go63';
            history.pushState(null,'',u);
            choose('go63');
          };
        }
        if(id==='monobow')panel.querySelector('.stage-head .mb-title')?.replaceWith(planningPicker(id));
        if(id==='baxter'||id==='eight-arms')
          panel.querySelector('.stage-head>strong')?.replaceWith(planningPicker(id));
        if(cardHand||id==='acerola-cube'){
          bindHandRail(panel,signal);
          if(restore?.expanded)panel.querySelector('.enlarge').click();
          for(const b of panel.querySelectorAll('[data-hand]'))b.onclick=()=>{
            if(b.dataset.hand===(cardHand?'card':id))return;
            const next=handTarget(b.dataset.hand),url=new URL(location.href);
            for(const k of ['line','ballPolicy','cardItem','turnSeed','turnCase'])url.searchParams.delete(k);
            if(b.dataset.hand==='card')url.searchParams.set('ballPolicy','card');
            if(next==='wuji'&&b.dataset.hand!=='pinky')url.searchParams.set('wuji',b.dataset.hand);
            url.hash=next;history.replaceState(null,'',url);
            active='';choose(next,false);
          };
        }
        if(chairs||['skydio','q4flight','drone-race-lab','flight-lab','frontier-program','reflex-forge','lsy-safe4'].includes(id)){
          if(id==='lsy-safe4'){
            const head=panel.querySelector('.stage-head .lsy-title');
            if(head)head.outerHTML=sceneMenu(id,new URLSearchParams(location.search),tr,svg).selector;
          }
          const picker=panel.querySelector('.pool-scene select');
          if(restore?.expanded)panel.querySelector('.enlarge').click();
          if(restore?.focus)picker.focus({preventScroll:true});
          picker.onchange=()=>{
            const control=picker.value;
            const next=control==='flight-nav'?'flight-lab':['q4flight','drone-race-lab','skydio','flight-lab','frontier-program','reflex-forge','lsy-safe4'].includes(control)?control:control==='x2'?'cbwbt':['drone','kori-quad'].includes(control)?'kori-locomotion':
              ['backflip','ant'].includes(control)?control:'envpool';
            const url=new URL(location.href);url.hash=next;
            for(const k of ['lsySeed','lsyPlan','lsyTick','lsyCue','rfPolicy','rfSeed','rfAt','rfOp','rfWind','rfWall','rfLayout','rfRays','rfCompare','frontierPair','frontierVersion','frontierMap','frontierStep','frontierCompare','frontierView','chairCfg','height','fishTrack','fishSpeed','fishMode','fishView','fishMs','fishOp','q4Mode','q4Seed','q4At','q4Cam','flight','course','airSeed','airStress','airGust','airSide','flyAt','flyOp','flyCam','airTask','navMap','navAt','navOp','navCam','navPreset','navHint','navCue','navSpeed','navCount','navPatrol','policy','seed','line','control','view','calls'])url.searchParams.delete(k);
            if(control==='flight-nav')url.searchParams.set('airTask','dynamic_lidar');
            else if(!['q4flight','drone-race-lab','skydio','flight-lab','frontier-program','reflex-forge','lsy-safe4','ant','backflip','double','x2'].includes(control))url.searchParams.set('control',control);
            history.replaceState(null,'',url);
            active='';choose(next,false,{playing:true,mode:'trace',selected:-1,
              speed:control==='reach'?'0.25':'1',focus:'.pool-scene select'});
          };
        }
        if(id==='g1-cem-walk'||id==='g1-snowboard'||id==='g1-dishes'||id==='g1world'||id==='ding-g1'||id==='simon-wbt'||id==='boneseed'||id==='code-general-tracking'||id==='olympics'||id==='g1bike'||id==='g1trail'||id==='pace17'||id==='g1-wbc'||id==='g1nav'){
          const family=g1Family(id,new URL(location.href).searchParams,tr);
          panel.querySelector('.cem-title, .snow-title, .ding-title, .simon-title, .olym-title, .cgt-title, .bone-title, .gb-title, .gt-title, .nav-title, .pc-title, .wbc-title, .dish-title, .gw-title').outerHTML=family.head;
          family.bind(panel,(url,focus)=>{
            history.replaceState(null,'',url);
            active='';
            choose(url.hash.slice(1),false,{playing:true,mode:'trace',selected:-1,
              speed:url.hash==='#g1flip'?'0.5':'1',focus});
          });
          if(restore?.focus)panel.querySelector('.g1-skill').focus({preventScroll:true});
        }
        if(id==='go2'||id==='backer-go2'||id==='go2-lidar'||id==='walk977'||id==='o1'||id==='zllm-gait'||id==='s10piper'||id==='microduck-kaiwen'||id==='microduck-zero'||id==='microduck-hl'||id==='microduck-repair'||id==='microduck-boogie'){
          panel.querySelector('.go2-title,.lidar-title,.walk977-title,.o1-title,.zg-title,.s10-title,.kw-title,.dz-title,.mhl-title')?.replaceWith(walkingPicker(id));
          if((id==='o1'||id==='go2')&&restore){
            if(restore.expanded)panel.querySelector('.enlarge')?.click();
            if(restore.focus)panel.querySelector('.walking-picker')?.focus({preventScroll:true});
          }
        }
        if(id==='nativepilot-so101')panel.querySelector('.np101-title')?.replaceWith(tablePicker(id));
        if(id==='so101')panel.querySelector('.so-title')?.replaceWith(tablePicker(id));
        if(id==='novak-jepa'||id==='novak101')panel.querySelector('.nv-title')?.replaceWith(tablePicker(id));
        if(id==='novak-jepa'){
          const task=panel.querySelector('.nf-foam');
          task.onchange=()=>{
            const url=new URL(location.href);
            for(const k of ['foam','cue','attempt'])url.searchParams.delete(k);
            if(task.value==='pa')url.searchParams.set('foam','pa');
            history.replaceState(null,'',url);
            const expanded=!!panel.querySelector('.bench.expanded');
            active='';
            choose(id,false,{expanded,focus:true});
          };
          if(restore?.expanded)panel.querySelector('.enlarge')?.click();
          if(restore?.focus)task.focus({preventScroll:true});
        }
        if(id==='ruhl')panel.querySelector('.rh-title')?.replaceWith(tablePicker(id));
        if(id==='hl879')panel.querySelector('.anu-title')?.replaceWith(tablePicker(id));
        if(id==='retry')panel.querySelector('.rp-title')?.replaceWith(tablePicker(id));
        if(id==='pushjepa')panel.querySelector('.pj-title')?.replaceWith(tablePicker(id));
        if(id==='word-switch')panel.querySelector('.ws-title')?.replaceWith(tablePicker(id));
        if(id==='g1-tennis')panel.querySelector('.gt-title')?.replaceWith(sportPicker(id));
        if(id==='billiards')panel.querySelector('.bill-title')?.replaceWith(sportPicker(id));
        if(id==='mmpga'||id==='muse-rover'){
          const pick=document.createElement('select');
          pick.setAttribute('aria-label',tr('Home robot','家用机器人'));
          pick.className=id==='mmpga'?'mmpga-title':'ms-title';
          pick.add(new Option(tr('Headphones','耳机抓放'),'mmpga'));
          pick.add(new Option('Muse Rover','muse-rover'));
          pick.value=id;
          pick.onchange=()=>{location.hash=pick.value};
          panel.querySelector('.mmpga-title,.ms-title')?.replaceWith(pick);
        }
        const pushId=id==='pixel'&&panel.querySelector('[data-push-policy]')?.dataset.pushPolicy;
        const checks=cardHand?'card-inhand':chairs?'card-rocket-chairs':luoject?'luoject-lander':gauges?'rgb-gauges':classicGolf?'classic-golf':rulf?'rulf-go2':hits?'go2-hits':zou4?'zou4':pushId?'pusht'+pushId:id;
        attachChecks(panel,{id:checks,t:tr,fluid:panel.querySelector('[data-fluid]')?.dataset.fluid});
        if((luoject||gauges||classicGolf)&&restore){
          if(restore.expanded)panel.querySelector('.enlarge').click();
          if(restore.focus)panel.querySelector('.cg-task').focus({preventScroll:true});
        }
        if(id==='pixel'&&restore){
          if(restore.expanded)panel.querySelector('.enlarge').click();
          if(restore.focus)panel.querySelector('.pt-method').focus({preventScroll:true});
        }
        if(id==='flow'&&restore){
          if(restore.expanded)panel.querySelector('.enlarge').click();
          if(restore.focus)panel.querySelector('.mx-kind').focus({preventScroll:true});
        }
      }
    }).catch(error=>{
      if(!signal.aborted){
        panel.textContent=tr('Could not load this experiment. Reload to retry.','无法加载实验，请刷新重试。');
        console.error(error);
      }
    });
    return;
  }
  const go=goModes.includes(id)?goControls(id,signal):null;
  if(go&&(id!=='go'||go.player!=='62-start')){
    panel.textContent=tr('Preparing board…','正在准备棋盘…');
    refreshPlayer=()=>{};
    close=()=>{ctrl.abort();panel.replaceChildren();document.body.classList.remove('big-lab')};
    import(go.rounds?'./go63/rounds/index.js?v=rounds1':'./go63/index.js?v=traffic1').then(({mount})=>{
      if(signal.aborted)return;
      mount({panel,zh,signal,svg,tr,...go});
      attachChecks(panel,{id:go.rounds?'go-rounds':id,t:tr,player:go.player});
    }).catch(error=>{
      if(!signal.aborted){
        panel.textContent=tr('Could not open the board. Reload to retry.','棋盘载入失败，请刷新重试。');
        console.error(error);
      }
    });
    return;
  }
  const search=new URL(location.href).searchParams;
  const pool=id==='cbwbt'||id==='kori-locomotion'||id==='envpool'||id==='ant'||id==='backflip'?sceneMenu(id,search,tr,svg):null;
  const hand=handControls?.(id,search,tr,svg);
  const tabletop=tables[id];
  const sensor=id==='jepa999'&&search.get('fixture')==='probe';
  const general=id==='sharpa-general';
  const menu=general?[generalOptions,generalControls]:id==='code2control'?[c2Options,c2Controls]
    :sensor?[sensorOptions,sensorControls]
    :tabletop&&controls?[controls.settings??controls.tableOptions??controls.codeOptions??controls.copulaOptions,controls.controls]
    :null;
  const loadStudy=id==='kori-load';
  const family=id==='elf3'?elf3(search,tr,signal):id==='r1'?danceView(search,tr):g1Family?.(id,search,tr);
  const wave=id==='sharpa-lift',fingers=id==='sharpa-walk';
  const options=fingers?walkOptions(search):wave?{wave:search.get('wave')==='201'?'201':'479',graspScene:'wave'}:id==='r1'?family.options:id==='agendex'?graspOptions(search):family?.flip||family?.recover||family?.track||family?.pulse||family?.race||family?.elf?family.options:loadStudy?loadSettings(search):id==='myo-reach'||id==='dex5s-pair'||id==='wuji'||id==='dexcuber'||id==='dex-keypoints'||id==='cyberdex'?hand.options:menu?menu[0](search,id):id==='ball'?ballSettings(search):undefined;
  const posePolicy=id==='kori-five'&&options?.policy==='gerald';
  const entry=posePolicy?'jepa1827':id==='ball'&&search.get('ballPolicy')==='91'?'revo91':id;
  const reach=variant?.(search,tr,svg,signal);
  const loadUI=loadStudy?loadControls(options,tr,svg):reach;
  const drag=id==='pen'&&!reach?jointDrag(search):undefined;
  const grip=reach?.grip??(drag?'drag':id==='pen'&&['wide','adjusted'].includes(search.get('grip'))?search.get('grip'):'standard');
  const listingId=pool?.card?'card-humanoid':pool?.walkerCPG?'walker2d-cpg':pool?.mass?'walker2d-mass':reach?(reach.id??(grip.startsWith('rehearse')?'pen-rehearsal':grip.startsWith('rulf')?'rulf':'pen-reach')):id==='hl15mw'?'hl15':id==='golf-robot'?'policy-golf':entry;
  const source=window.catalog.entries.find(e=>e.id===listingId)??window.catalog.related.find(e=>e.id===listingId);
  const walker=id==='g1walk'?keyboardUI(tr):null;
  const rawKind=pool?.scene==='gait'?tr('Parameters','参数'):id==='envpool'&&pool.scene==='cheetah'?tr('Excerpt','原文节选'):tr('Original','原始代码');
  const mediaName=source.media||source.films? id==='tanks'?tr('Original plot','原图'):tr('Original video','原视频'):tr('Project details','项目资料');
  panel.innerHTML=
    '<div class="bench"><div class="stage"><div class="stage-head">'+(go?'':pool?.head||'<strong>'+(id==='wuji'?tr('Wuji Hand','舞肌灵巧手'):cfg[2])+'</strong>')+
    (loadUI?.head||'')+
    (general?graspPicker(options,tr):'')+
    (fingers?graspPicker(options,tr)+walkControls(options,tr):'')+
    (wave?graspPicker(options,tr)+'<select class="sw-version sport-picker" aria-label="'+tr('Policy version','控制版本')+'"><option value="479">V479</option><option value="201">V201</option></select>':'')+
    (id==='agendex'?graspPicker(options,tr)+'<label class="seed"><span>'+tr('Mug','杯子')+'</span> <select aria-label="'+tr('Mug placement','杯子位置')+'"><option>20000</option><option>20001</option></select>'+svg('down')+'</label>':'')+
    (id==='pen'&&!reach?'<label class="seed"><span>'+tr('Seed','种子')+'</span> <select aria-label="'+tr('Seed','种子')+'">'+penSeeds()+'</select>'+svg('down')+'</label>'+
      '<div class="start-method" role="group" aria-label="'+tr('Choose the starting tick','选择起始拍')+'">'+
      '<button class="measured" aria-pressed="true">'+tr('Read pen once','观测一次')+'</button>'+
      '<button class="fixed" aria-pressed="false">'+tr('Fixed tick','固定起点')+'</button>'+
      '<label class="phase" hidden><select aria-label="'+tr('Fixed starting tick, 0 to 47','固定起始拍，0 到 47')+'">'+
      sweep.counts.map((x,i)=>'<option value="'+i+'">'+i+(i===sweep.tick&&grip==='standard'?' ★':'')+'</option>').join('')+'</select>'+svg('down')+'</label></div>':'')+
    (id==='tanks'?'<span class="signal-path">'+tr('Pump voltage → lower tank level','水泵电压 → 下水箱水位')+'</span>':'')+
    (go?go.modes:'')+(family?.head||'')+(walker?.head||'')+(hand?.head||'')+
    '<span class="elapsed"></span></div><div class="viewport"></div>'+
    (loadStudy||id==='pen'?gripMenu(loadStudy?options.mass:reach?.menu??grip,tr,svg):'')+dragMenu(drag,tr)+(loadUI?.jump||'')+
    (id==='ball'?ballMenu(tr,svg):'')+
    (hand?.overlay||'')+
    (general||fingers||wave||id==='r1'||id==='agendex'||family?.flip||family?.recover||family?.track||family?.pulse||family?.race||family?.elf&&options.number||tabletop?.finish||sensor||loadStudy||id==='pen'||hand||pool&&pool.scene!=='ant'&&!pool.staged?'<button class="pool-finish">'+tr('Run to end','运行到结束')+'</button>':'')+
    ((pool?.booster||pool?.tracker)&&['hardware','push'].includes(pool.trial)?'<button class="grasp-jump x2-jump">'+tr('Jump to push','跳到推扰')+'</button>':'')+
    (pool?.overlay||'')+
    (pool?.scene==='drone'?'<button class="grasp-jump">'+tr('Gate 2','查看 2 号门')+'</button>':'')+
    (pool?.scene==='kori-quad'?'<button class="grasp-jump">'+tr('Go to fault','跳到干扰')+'</button>':'')+
    (fingers?'<div class="sw-sample"><button data-action="checkpoint">'+(options.gait==='F3'&&options.setting==='81'?tr('Find dip','查低支撑'):tr('To 5 s','至 5 秒'))+'</button><button class="sw-ms" data-action="sample">+10 ms</button></div>':'')+
    (wave?'<div class="sw-sample"><button data-action="checkpoint">'+(options.wave==='201'?tr('Gap · 685 ms','脱手 · 685 ms'):tr('Lift · 624 ms','离桌 · 624 ms'))+'</button><button class="sw-ms" data-action="sample">+1 ms</button></div>':'')+
    (id==='agendex'?'<button class="grasp-jump">'+graspInspect(options.graspScene,tr)+'</button>':'')+
    (walker?.pad||'')+(family?.extra||'')+
    (physics?'<button class="home" title="'+tr('Reset camera','恢复视角')+'" aria-label="'+tr('Reset camera','恢复视角')+'">'+svg('target')+'</button>':'')+
    '<div class="measure"></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+tr('Program','程序')+'</strong><span class="program-size">'+(fingers?gaitSize(options):wave&&options.wave==='201'?'1,286 B':pool?.extra?'EnvPool 1.4':id==='ant'?(pool.scene==='gait'?tr('Gait ','步态 ')+pool.trial:tr('96 plans','96 个方案')):pool?.scene==='cheetah'?(pool.staged?'Tree MPC':pool.cpg?'PD–CPG':'EnvPool 1.4'):pool?.bytes||hand?.size||(id==='agendex'&&options.graspScene!=='static'&&'candidate4')||(id==='ball'&&options.size)||cfg[3])+'</span>'+
    '<div class="version"><button aria-pressed="true" data-version="trace">'+tr('Live trace','逐行执行')+'</button><button aria-pressed="false" data-version="guide">'+tr('Explain','讲解')+'</button><button aria-pressed="false" data-version="raw">'+rawKind+'</button></div></div>'+
    '<div class="scrollcode"><div class="guide-text" hidden></div><div class="listing"></div><pre class="compact" hidden></pre></div>'+
    '<div class="watch"><span></span><output></output><button class="hint">'+tr('Select a line to explain','点击代码查看注释')+'</button></div></div>'+
    '<div class="tools"><button class="toggle"></button>'+
    '<button class="step">'+svg('step')+'<span>'+tr('Step line','逐行')+'</span></button>'+
    '<button class="reset">'+svg('reset')+'<span>'+tr('Reset','重置')+'</span></button>'+
    '<label class="speed"><select aria-label="'+tr('Playback speed','运行速度')+'"><option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="trace">'+tr('Line by line','逐行慢放')+'</option></select>'+svg('down')+'</label>'+
    '<span class="runstate"></span><button class="enlarge" aria-label="'+tr('Expand demo','放大实验')+'" title="'+tr('Expand demo','放大实验')+'">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb"></span></div><span class="references">'+(id==='pen'?'<a class="upstream phase-link" href="./essay/#phase-sweep">'+tr('Compare 48 starts','比较 48 个起点')+'</a>':'')+'<button class="notes">'+(source.media||source.films?svg(id==='tanks'?'expand':'play'):'')+mediaName+'</button><button type="button" class="upstream check-toggle">'+tr('Verification','复现核对')+'</button><a class="upstream original-link" target="_blank" rel="noopener noreferrer">'+tr('Source','原始出处')+'</a></span></div>';
  // The evidence button can be opened before the control module loads.
  const specialWalker=id==='classic'&&search.get('env')==='walker'&&
    ['feedback','nofoot','gym'].includes(search.get('policy'));
  const revision=id==='classic'&&search.get('env')==='walker'&&search.get('policy')==='simple-shinka'?'simple-shinka':specialWalker?'koriwalker':id==='classic'&&['lunar','acro'].includes(search.get('env'))?search.get('policy'):options?.revision;
  const traffic=id==='drive'?search.get('traffic'):null;
  attachChecks(panel,{id:posePolicy?id:entry,t:tr,pool,grip,sensor,player:go?.player,revision,layout:options?.layout,traffic,force:options?.force,task:id==='agendex'?options.graspScene:options?.task});
  const bench=q('.bench'), view=q('.viewport'),code=q('.listing'),raw=q('.compact'),slider=q('.speed select'), buf=q('.measure');
  const notes={
    'zero-nn-g1':options?.mode==='push'?tr('Change the trial to change the starting state and push direction. The two velocity increments occur at 2.5 and 5 seconds.','切换局号会同时改变初态和受推方向。第 2.5 秒和第 5 秒各施加一次速度增量。'):options?.mode==='omni'?tr('Observe turning, sidesteps, stopping and reversing. The controller estimates height from its legs.','观察转弯、横移、停步和后退。控制器利用腿部姿态估算高度。'):options?.mode==='walk'?tr('Watch the left and right support weights. Orange dots mark actual contacts.','观察左右支撑权重。橙点标记实际接触。'):tr('Chest orientation chooses whether G1 must roll first. Jump to the handover to inspect both torque commands.','胸口朝向决定是否先翻身。点「起步交接」查看两组力矩如何衔接。'),
    codetrack:family?.note,
    'g1-996':family?.note,
    'dyno-g1':family?.note,
    g1flip:family?.options?.turns===1?tr(
      'Choose Landing plan to pause as the controller tries different opening times in a copy of the simulation. The live robot waits for the result.',
      '点「展体预测」，在控制器试算多种伸腿时机时暂停。预测用的是仿真副本，当前机器人等它算完再动。'):tr(
      'Watch the eight foot contacts go dark at liftoff. Both the pelvis and torso must complete every turn before a foot touches down.',
      '腾空时足底八个接触点会全部熄灭。骨盆和躯干都要在脚再次触地前转够圈数。'),
    'sharpa-walk':fingers?('AB'.includes(options.gait[0])?
      tr('A and B read a target table by time. Each stripe is 5 cm from the starting centre line. Compare B0 with C0 for steering.','A、B 组只按时钟查目标角。两条虚线各距起始中线 5 厘米，可对比 B0 和 C0 的转向。'):
      tr('The hand steers from its orientation and sideways error. Dots mark ground contacts. The dashed lines are 5 cm either side of the starting centre line.','手掌根据朝向和横移纠偏。圆点标出地面接触，虚线在起始中线两侧各 5 厘米。')):'',
    'sharpa-general':tr('One hand measures each shape and adjusts its grip as the fingers meet resistance. Watch the contact points as the object rises 20 cm.','同一只手先量出物体形状，再根据各指遇到的阻力调节握力。观察物体抬升 20 厘米时的接触点。'),
    'sharpa-lift':tr('Both programs read only the clock. Watch for the green dots where the fingers touch the cube.','两版程序都只读时间。绿色圆点表示手指和方块的实际接触点。'),
    agendex:graspNote(options?.graspScene,tr),
    'kori-load':options?.mode==='sensor'
      ?tr('A second hand plays the same 48 commands empty. The first hand compares its joint angles against this reference using fresh simulated noise.',
        '另一只手空转相同的 48 拍。持笔手比较两者的关节角，使用本站生成的传感器噪声。')
      :options?.mode==='record'
      ?tr('After 0.96 s the program reads the recorded finger deviation. Below 2.50 mrad it blends adjacent commands. Switch pen mass to compare the same drop.',
        '0.96 秒后读取原实验记录的指关节偏差。低于 2.50 毫弧度时混合相邻两拍的指令。切换笔重可对比同一次释放。')
      :tr('Force a motion after the first 48 commands. Try both motions at 17.5 g and 70 g on release 23660003.',
        '前 48 拍后强制切换到指定动作。用开局 23660003 对比 17.5 克和 70 克两种笔重。'),
    pen:tr('One reading of the pen’s height and direction sets the start. The same eight poses then repeat.','只在松笔时读取一次高度和方向，选好起点后循环执行八个手势。'),
    wuji:hand?.note,
    'dex5s-pair':hand?.note,
    'myo-reach':hand?.note,
    cyberdex:hand?.note,
    dexcuber:hand?.note,
    'dex-keypoints':hand?.note,
    r1:tr('Blue is the reference dance. The silver robot balances in MuJoCo with feedback from its joints and IMU. Orange rings mark foot contacts. Choose Inspect plan to pause after a solve.', '蓝色为参考舞步，银色机器人根据关节和惯性反馈在 MuJoCo 中维持平衡。橙圈标记足底接触。点“查看规划”可在一次求解后停下。'),
    elf3:family?.note,
    g1walk:tr('W/S move forward and back. A/D turn. Hold Shift + W to sprint once steady. Arrow keys also work.', 'W/S 前进和后退，A/D 左右转。按住 Shift + W，走稳后加速。也可用方向键控制。'),
    ball:tr('A clock drives all 21 joints. The hand gets no feedback from the sphere.','只用时钟控制 21 个关节，不读取小球的状态。'),
    cifar100:tr('Try forest #1 and mountain #0. Green marks the test label. Parameters shows how any five-bit choice changes a class score.','试试第 1 张森林和第 0 张山景。绿色表示测试标签。打开“参数”可检查任意五位选择怎样改变类分数。'),
    langid:tr('Edit the text to test another sentence. Select a language to see which substrings earned points.','输入自己的句子，点选一种语言查看哪些片段得分。'),
    commands:tr('Play a recording and compare the predicted word with its label. Try a mistake or open a 16 kHz mono PCM16 WAV. The file stays on this device.','播放录音，对比预测口令和真实标签。可以试试识别错误的样本，也可选择本地 16 kHz 单声道 PCM16 WAV，文件仅在本机处理。'),
    emg:tr('Start with a synthetic pulse or open a local EMG recording. The decoder needs a known starting pose. Tap a joint to inspect its four weights on the illustrative hand.',
      '从合成方波自检开始，或导入本地肌电记录。解码器需要已知的起始姿势。点击示意手模型上的关节，查看对应的四个权重。'),
    loopback:tr('Compare the anchor with the compiled controller on the same start. The pale outline runs the other policy. Scores are continuous.',
      '保持相同起点，对比基础策略和编译后的控制器。浅色轮廓是另一套策略的实时结果。原版采用连续评分。'),
    classic:tr('Keep a seed fixed to compare controllers. Each one reads live sensors as the simulation runs.','固定种子切换控制器，观察它们如何根据实时传感器读数做决定。'),
    drive:traffic==='highway'||traffic==='roundabout'?tr('Watch how the yellow car chooses its next move from the nearest four vehicles.','看看黄色车怎样根据最近四辆车的状态做决定。'):tr('Try Split lanes on track 2. Cyan follows the connected road. Orange shows where averaging across separate strips would aim.','在 2 号赛道上选择“双路面”。青色标出连通路面，橙色示意对两段路面一起取均值时的偏差。'),
    'air-hockey':tr('Seed 10 has two contacts. Choose First contact to see a bump. Choose Launch to see how the simulator directs a powerful strike toward goal center.',
      '10 号开局有两次接触。点「首次接触」看普通碰撞，点「首次发射」看仿真器怎样把强力出击改向球门中心。'),
    'tiny-return':tr('The arm plans when its opponent strikes and corrects the swing once at the bounce. Orange shows a trial, mint follows the ball. The 1,547-byte program compresses to 864 bytes.',
      '对手击球时规划挥拍，球落台时再修正一次。橙色表示候选方案，薄荷绿色表示球路。精简后的程序为 1,547 字节，经 Brotli 压缩后为 864 字节。'),
    ink396:tr('Choose a digit and watch nine points turn into handwriting. Compare versions on the same noise sample. The reward measures similarity across a batch of digits.',
      '选择一个数字，看九个点变成手写体。不同版本可以使用同一份噪声。奖励比较的是两组数字图像的分布。'),
    mnist:tr('Each program reads one 28 × 28 image. Test them on 10,000 digits, then step through a mistake. The bytes in key come from the selected program.','输入是 28 × 28 的灰度图，key 是程序自带的字节串。可在 1 万张测试图上运行所有程序，再挑一张错例逐行查看。'),
    tanks:tr('Only the lower tank has a recorded water level. The white line shows the reading. The orange ring predicts it from the pump history.','只有下水箱有水位记录。白线是传感器实测值，橙环是模型根据初始读数和水泵输入预测的水位。'),
    cbwbt:pool?.note,
    'kori-locomotion':pool?.note,
    ant:pool?.note,
    envpool:pool?.note,
    backflip:pool?.note,
    go:tr('The 6.2 starter plays both sides until two passes. Squares mark empty points awarded at the end. White gets 7.5 points of komi.','6.2 首版轮流执黑白，连续两次停着后数子。终局小方块标明空点归属，白方加 7.5 目。'),
  };
  text(q('.blurb'),notes[id]||source.summary[+zh]);
  const intro=q('.guide-text'),scroller=q('.scrollcode'),hint=q('.hint');
  const historyView=tracePanel(scroller,tr,line=>{
    if(playing){playing=false;drive?.clear();buttons()}
    selected=-1;lineFocus(line);
  },{signal,activeCall:!!pool?.card||!!pool?.walkerCPG||!!pool?.mass||fingers||id==='myo-reach'||id==='code2control'||wave||general||!!reach||id==='r1'||!!tabletop||!!family?.flip||!!family?.recover||!!family?.pulse||!!family?.race||!!family?.track||!!family?.elf});
  let fixedTick=null,selected=-1,explainCode;
  let task,runner,worker,stage,ready=false,clock=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,
      busy=false,finishing=false,mode='trace',last,raf,rows=[],alive=true,visible=true,hasError=false;
  q('.original-link').href=source.links.Code||source.links.Notebook||source.links.Paper||Object.values(source.links)[0];
  const toggle=q('.toggle'),step=q('.step'),reset=q('.reset'),status=q('.runstate');
  const table=menu?.[1]({panel,options,t:tr,
    reload(){
      const url=new URL(location.href);
      const key=tabletop?.dir==='jepa2265'?(url.searchParams.get('revision')==='release'?'jepa1593':'jepa2265'):id;
      if(key!==id){url.hash=key;history.replaceState(null,'',url)}
      active='';choose(key);
    },
    send(action){
      if(!ready||finishing)return;
      if(action==='checkpoint'||(action==='finish'&&table?.local)){finishing=true;en()}
      playing=false;clock=0;buttons();run(action);
    }
  })||null;
  if(table&&tabletop)q('.stage-head').prepend(tablePicker(id));
  const drive=walker&&bindKeyboard({panel,t:tr,signal,ready:()=>ready&&!finishing,
    resume(fromStart){
      if(fromStart||last?.done)run('reset');
      if(slider.value==='trace')slider.value='1';
      if(!playing||fromStart){playing=true;clock=0;buttons()}
    }
  });
  function changePen(variant,motion,seed){
    const url=penURL(variant,motion,seed);
    history.replaceState(null,'',url);
    active='';choose(url.hash.slice(1),false,{playing:last?.done?true:playing,mode,selected:-1,speed:slider.value});
  }
  const paintLoad=loadUI?.mount(q,changePen,()=>{
    if(!ready||finishing)return;
    playing=false;finishing=true;en();buttons();clock=0;run('checkpoint');
  });
  if(family?.flip||id==='golf-robot')slider.value='0.5';
  if(wave)slider.value='0.25';
  if(general)slider.value='0.5';
  family?.bind(panel,(url,focus)=>{
    history.replaceState(null,'',url);
    const key=url.hash.slice(1),same=key===id;
    active='';choose(key,false,{playing:last?.done?true:playing,mode:same?mode:'trace',
      selected:-1,speed:same?slider.value:key==='g1flip'?'0.5':'1',focus});
  },()=>{
    if(!ready||finishing)return;
    playing=false;finishing=true;en();buttons();clock=0;run('checkpoint');
  });
  let paintHand;
  const actions=[toggle,step,reset,slider,...host.querySelectorAll('.myo-options select,.myo-options button,.version button,.stage-head button,.stage-head select,.pen-grip select,.drag-factor select,.wuji-double,.orbit-select select,.orbit-data,.load-decision,.dex-options select,.dk-controls select,.cy-controls select,.cy-controls button,.cy-joint,.dk-joint,.dk-visibility,.dex-close,.pool-finish,.grasp-jump,.sw-sample button,.card-buttons button,.mass-choice button,.mass-actions button,.mass-run button,.cpg-plan,.cpg-actions button,.home,.g1-key,.g1-inspect,.g1-pulse select,.elf-key')];
  const en=()=>{for(const el of actions)el.disabled=!ready||finishing};
  en();
  function buttons(){
    const done=last?.done;
    toggle.innerHTML=(playing&&!done?svg('pause'):svg('play'))+'<span>'+(done?tr('Replay','再来一次'):playing?tr('Pause','暂停'):tr('Run','运行'))+'</span>';
    step.disabled=!!done||!ready||finishing;
    if(wave||fingers)q('.sw-ms').disabled=!!done||!ready||finishing;
    const finish=q('.pool-finish');
    if(finish){
      finish.hidden=!!done;
      text(finish,finishing?tr('Computing…','计算中…'):tr('Run to end','运行到结束'));
    }
    step.title=step.ariaLabel=tr('Advance one line','执行下一行');
    reset.title=reset.ariaLabel=tr('Reset experiment','重置实验');
    status.textContent=finishing?tr('Computing…','计算中…'):done?tr('Finished','已结束'):!playing?tr('Paused','已暂停'):slider.value==='trace'?tr('Line by line','逐行慢放'):tr('Running','运行中');
    bench.classList.toggle('playing',!!(playing&&!done));
  }
  buttons();
  const loading=document.createElement('div');loading.className='lab-loading';
  loading.textContent=id==='g1-996'?tr('Loading Python and the G1 scene…','正在加载 Python 和 G1 场景…'):id==='r1'?tr('Loading the MPC controller and reference poses…','正在载入 MPC 控制器与参考姿态…'):id==='codetrack'?tr('Fetching the motion and preparing G1…','正在获取动作并准备 G1…'):pool?.scene==='drone'?tr('Loading Python and flight dynamics…','载入 Python 和飞行动力学…'):sensor||id==='jepa4868'?tr('Loading probe…','载入跟随测试…'):pool?.walkerCPG||pool?.mass||fingers||id==='agendex'||id==='cbwbt'||id==='kori-locomotion'||tabletop?.runtime==='python'?tr('Loading Python and MuJoCo…','载入 Python 和 MuJoCo…'):physics?tr('Loading MuJoCo…','载入 MuJoCo…'):tr('Loading data…','载入数据…');
  view.append(loading);text(q('.watch span'),tr('Initializing','初始化'));
  function error(e){
    if(!alive||hasError)return;
    hasError=true;finishing=playing=ready=false;en();buttons();console.warn(id,e);
    const box=document.createElement('div');box.className='failure';
    box.textContent=tr('Could not load this experiment. Check the network and retry.','实验未能载入，请检查网络后重试。');
    if(/WebGL/i.test(String(e)))box.textContent=tr('This 3D view requires WebGL 2.','此三维视图需要浏览器开启 WebGL 2。');
    const retry=document.createElement('button');retry.textContent=tr('Retry','重试');retry.onclick=()=>{active='';choose(id)};
    box.append(retry);view.replaceChildren(box);text(status,tr('Unavailable','不可用'));
    text(q('.watch span'),tr('See project details','可查看项目资料'));
  }
  function originals(){
    raw.textContent=task.raw||tr('Original text unavailable. Open the linked source.','原文暂时不可用，可打开来源。');
    if(task.source){
      q('.original-link').href=task.source;
      const link=document.createElement('a');
      link.href=task.source;link.target='_blank';link.rel='noopener noreferrer';
      link.textContent=tr('View upstream','查看原文');raw.append(document.createElement('br'),link);
      if(task.raw){
        const copy=document.createElement('button');copy.textContent=tr('Copy','复制');
        copy.onclick=async()=>{
          try{await navigator.clipboard.writeText(task.raw);copy.textContent=tr('Copied','已复制')}
          catch{const range=document.createRange();range.selectNodeContents(raw.firstChild);getSelection().removeAllRanges();getSelection().addRange(range)}
        };
        raw.append(copy);
      }
    }
    table?.originals?.(raw,scroller,task,originals,signal);
    family?.originals?.(raw,scroller,task,originals,signal);
    pool?.originals?.(raw,scroller,task);
    reach?.originals(raw,scroller,task);
    if(task?.liveSource)task.originals?.(raw,scroller);
    if(id==='mnist'&&task.raw)text(q('.program-size'),task.raw.length+' B');
  }
  function followLive(){
    if(selected<0)return;
    selected=-1;
    if(historyView.expanded)historyView.close();
    markSelection();
  }
  function lineFocus(i){
    if(playing&&selected!==i){playing=false;drive?.clear();clock=0;buttons()}
    selected=selected===i?-1:i;
    if(mode==='guide')show('trace',true);
    markSelection();
    if(last)paint(last);
    else explainCode({values:[]},false,selected);
    if(selected!==-1){
      const box=rows[i].getBoundingClientRect(),frame=scroller.getBoundingClientRect();
      if(box.top<frame.top||box.bottom>frame.bottom)scroller.scrollTop+=box.top-frame.top-8;
    }
  }
  function markSelection(){
    for(const [i,r] of rows.entries()){
      const open=mode==='guide'||i===selected;
      r.firstChild.setAttribute('aria-expanded',String(open));
      r.classList.toggle('picked',mode==='trace'&&i===selected);
    }
    const jump=mode==='raw'&&id==='go'&&task.raw?.includes('int search(');
    hint.hidden=mode!=='trace'&&!jump;
    text(hint,jump?tr('Jump to search()','查看选点函数 search()'):
      selected<0?tr('Select a line to explain','点击代码查看注释'):tr('Close note ×','收起注释 ×'));
  }
  hint.onclick=()=>{
    if(mode==='raw'&&id==='go'){
      const range=document.createRange(), start=task.raw.indexOf('int search(');
      range.setStart(raw.firstChild,start);range.setEnd(raw.firstChild,start+10);
      scroller.scrollTop+=range.getBoundingClientRect().top-scroller.getBoundingClientRect().top-12;
    }else if(selected<0)show('guide');
    else lineFocus(selected);
  };
  function listing(){
    selected=-1;
    code.replaceChildren();
    const traceId=(pool?.walkerCPG||pool?.mass||pool?.card)?listingId:reach?.traceId??(reach?listingId:id);
    rows=task.lines.map((line,i)=>{
      const r=document.createElement('div'),button=document.createElement('button');
      button.className='statement';
      button.setAttribute('aria-controls','note-'+traceId+'-'+i);
      button.onclick=()=>lineFocus(i);
      const num=document.createElement('b'),statement=document.createElement('code');
      num.textContent=i+1;statement.append(pretty(line));
      button.append(num,statement);r.append(button);code.append(r);return r;
    });
    explainCode=annotations(traceId,task,tr,intro,rows);
    if(reach)explainCode=reach.inspect(task,intro,explainCode);
    markSelection();originals();
    explainCode({values:[]},mode==='guide',selected);
    scroller.scrollTop=0;
  }
  function paint(state){
    if(!alive)return;
    if(state.done&&!last?.done)playing=false;
    if(state.programStart&&state.programStart!==task.lines[0]){
      task.lines[0]=state.programStart;
      const target=rows[0].querySelector('.statement code');target.replaceChildren(pretty(state.programStart));
    }
    const visit=historyView.paint(state,mode==='trace',rows,selected);
    if(state.checkpoint||!last||last.line!==state.line||!rows[state.line]?.classList.contains('on')){
      for(let i=0;i<rows.length;i++)rows[i].classList.toggle('on',i===state.line);
      const line=rows[state.line];
      if(line&&mode==='trace'&&!historyView.expanded&&selected<0&&scroller.scrollHeight>scroller.clientHeight){
        const r=line.getBoundingClientRect(),s=scroller.getBoundingClientRect();
        if(r.bottom>s.bottom||r.top<s.top)scroller.scrollTop+=r.top-s.top-scroller.clientHeight*.4;
      }
    }
    if(state.line<0&&last?.line>=0&&mode==='trace'&&selected<0)scroller.scrollTop=0;
    if(mode!=='raw')explainCode(state,mode==='guide',selected,visit);
    text(q('.elapsed'),state.time);
    drive?.paint(state);
    family?.paint?.(state);
    pool?.paint?.(state);
    const inspecting=mode==='trace'&&selected>=0&&(selected!==state.line||(visit&&visit!==state.trace.ops.at(-1)));
    const lineLabel=inspecting?tr('Scene at line ','画面停在第 '):tr('Line ','第 ');
    text(q('.watch span'),mode==='raw'?rawKind:state.line<0?tr('Ready','就绪'):lineLabel+(state.line+1)+tr('',' 行'));
    text(q('.watch output'),mode==='raw'?(task.raw?(task.language?task.language:id==='mnist'&&task.raw.length<=130?'Jelly':id==='mnist'?'Python + NumPy':id==='tanks'?'Notebook · Python':id==='go'?'C++':id==='pen'||id==='ball'||id==='g1walk'||!!tables[id]||id==='envpool'||id==='backflip'||id==='ant'?'Python':''):''):state.values[state.line]||'');
    if(entry==='revo91')task.paint91(state);
    if(id==='dex-keypoints')task.paintKeypoints(state);
    const readout=id==='pen'&&!reach?[[tr('Start tick','起始拍'),state.phaseTick??'—'],...state.readout]:state.readout;
    if(buf.children.length!==readout.length)buf.innerHTML=readout.map(()=>'<span><small></small><b></b></span>').join('');
    readout.forEach(([k,v],i)=>{const el=buf.children[i];text(el.firstChild,k);text(el.lastChild,v)});
    const change=last?.done!==state.done;last=state;
    if(change)buttons();
    if(physics){stage.pose(state);paintLoad?.(state);paintHand?.(state);table?.paint(state)}else task.draw();
  }
  function show(which,keep=false,repaint=true){
    if(which==='raw'){
      originals();
      if(task.sourceSpec&&!task.raw&&!task.loadingSource){
        task.loadingSource=true;
        raw.prepend(tr('Checking the published source…','正在核对原始代码…')+'\n');
        (table?.original||original)({...task.sourceSpec,signal}).then(bytes=>{
          if(alive){
            const sourceText=new TextDecoder().decode(bytes);
            task.raw=task.sourceSpec.excerpt?
              task.sourceSpec.excerpt.map(([a,b])=>sourceText.split('\n').slice(a-1,b).join('\n')).join('\n\n'):sourceText;
          }
        }).catch(()=>{}).finally(()=>{if(alive){task.loadingSource=false;originals()}});
      }
    }
    if(!keep)selected=-1;
    if(which!=='trace')historyView.close();
    mode=which;raw.hidden=which!=='raw';code.hidden=which==='raw';intro.hidden=which!=='guide';
    bench.classList.toggle('explaining',which==='guide');
    markSelection();
    const url=new URL(location.href);
    url.searchParams.delete('line');
    if(which==='guide')url.searchParams.set('view','guide');
    else url.searchParams.delete('view');
    if(url.href!==location.href)history.replaceState(null,'',url);
    if(id==='pen'&&!reach)text(q('.program-size'),which==='raw'||fixedTick===null?cfg[3]:tr('Fixed','固定实验'));

    for(const el of host.querySelectorAll('.version button'))el.setAttribute('aria-pressed',String(el.dataset.version===which));
    q('.scrollcode').scrollTop=0;
    if(last&&repaint)paint(last);
  }
  function run(action,seconds=0){
    if(!ready)return;
    followLive();
    if(table?.local)return stage.run(action,seconds,slider.value);
    if(physics){
      busy=true;worker.postMessage({action,seconds,keys:drive?.keys()??family?.keys?.(action),duration:options?.duration,thumb:options?.thumb,mode:slider.value,seed:Number(q('.seed select')?.value)||(pool?.card?0:undefined),fixed:fixedTick});
    }else{
      if(action==='reset')runner.reset();
      if(action==='step')runner.step();
      if(action==='advance')runner.advance(seconds,slider.value);
      paint(runner.state());
    }
  }
  function schedule(now){
    if(!alive||hasError)return;
    if(!ready||!playing||!visible||document.hidden||document.querySelector('dialog[open]'))clock=0;
    else if(!busy){
      try{
        if(clock)run('advance',Math.min(.1,(now-clock)/1000));
        clock=now;
      }catch(e){error(e)}
    }
    raf=requestAnimationFrame(schedule);
  }
  function restart({preservePause=false}={}){
    if(!alive||!runner)return;
    if(!preservePause||last?.done&&!matchMedia('(prefers-reduced-motion: reduce)').matches)playing=true;
    followLive();runner.dt=task.dt;runner.clear();listing();clock=0;paint(runner.state());buttons();
  }
  function refresh(){if(alive&&runner)paint(runner.state())}
  function seekTo(reached,continueCurrent=false){
    if(!alive||!runner)return;
    followLive();
    if(!continueCurrent)runner.clear();
    playing=false;clock=0;
    while(!runner.done&&!reached())runner.step();
    paint(runner.state());buttons();
  }
  refreshPlayer=()=>{clock=0};
  function loaded(){
    loading.remove();ready=true;en();listing();
    const params=new URL(location.href).searchParams;
    if(pool?.trackFrame!=null)playing=false;
    if(id==='tanks'&&params.has('sample'))task.seek(Number(params.get('sample')));
    if(id==='cifar100'&&params.has('rule'))task.seek(Number(params.get('rule')));
    if(id==='go'&&params.has('move'))task.seek(params.get('move')==='end'?'end':Number(params.get('move')));
    if(restore){
      show(restore.mode);playing=restore.playing;slider.value=restore.speed;
      if(restore.selected>=0&&rows[restore.selected])lineFocus(restore.selected);
      q(restore.focus||'.pen-grip select,.pool-scene select')?.focus({preventScroll:true});
    }else if(params.get('view')==='guide')show('guide');
    else if(id===firstDemo&&ticket===1){
      const i=Number(params.get('line'))-1;
      if(rows[i])lineFocus(i);
    }
    buttons();raf=requestAnimationFrame(schedule);
  }
  async function init(){
    if(table?.local){
      // WebGL readback and the spectator share a single calibrated scene.
      const mod=await table.local();
      if(!alive)return;
      table.mount();
      const local=await mod.load({view,options,t:tr,signal,fail:error,mount:table,render(state){
        if(!alive)return;
        if(state.finished||state.checkpoint){finishing=false;en()}
        if(state.checkpoint){historyView.close();show('trace',false,false);selected=-1;markSelection()}
        paint(state);
        if(state.finished||state.checkpoint)buttons();
      }});
      if(!alive){local.destroy();return}
      stage=local;task=stage.task;loaded();paint(stage.state());return;
    }
    if(physics){
      if(family?.elf){options.files=await family.request(loading);if(!alive)return}
      if(id==='green-j'){options.input=await table.request(loading,signal);if(!alive)return}
      const studio=id==='twintable'?import('./twintable/stage.js'):id==='myo-reach'?import('./myo-hand/studio.js?v=armm2'):fingers?import('./sharpa/walk/stage.js'):wave||general?import('./sharpa/stage.js?v=ten1'):id==='elf3'?import('./elf3/stage.js'):id==='r1'?import('./r1/stage.js'):id==='zero-nn-g1'||id==='codetrack'?import('./g1recover/stage.js?v=step6'):id==='g1flip'?import('./g1flip/stage.js'):id==='make-it-miss'?import('./missfive/studio.js'):id==='one-miss'?import('./throw/studio.js'):id==='cbwbt'?import('./x2/studio.js?v=x291'):id==='dexcuber'?import('./dexcuber/studio.js'):pool?.scene==='drone'?import('./drone/studio.js'):id==='kori-locomotion'?import('./korimove/studio.js'):sensor?import('./cheng/stage.js'):id==='agendex'?import('./agendex/studio.js'):import('./studio.js?v=wide7');
      worker=new Worker(new URL('./worker.js?v=wide7',import.meta.url),{type:'module'});
      worker.onerror=e=>error(e.message);
      worker.onmessage=async({data:s})=>{
        if(!alive)return;
        try{
          if(s.error)return error(s.error);
          if(s.comparison){
            busy=false;
            if(pool?.mass){finishing=false;en();buttons();pool.comparison(s.comparison)}
            else table.comparison(s.comparison);
            return;
          }
          if(s.start){
            const {studio:build}=await studio;
            if(!alive)return;
            stage=build(view,loadStudy?'pen':id==='backflip'?'envpool':id,s);
            // Some arms load visual meshes asynchronously. Keep the worker at
            // its initial pose until the stage can paint the first operation.
            if(stage.ready){
              loading.textContent=id==='g1-996'?tr('Loading Python and the G1 scene…','正在加载 Python 和 G1 场景…'):id==='r1'?tr('Loading the MPC controller and reference poses…','正在载入 MPC 控制器与参考姿态…'):pool?.scene==='drone'?tr('Loading aircraft…','载入无人机…'):tr('Loading robot meshes…','载入机械臂模型…');
              view.append(loading);
              try{await stage.ready}finally{loading.remove()}
              if(!alive)return;
            }
            task=s;
            if(entry==='revo91')bindOriginal91(task,panel,tr,signal);
            if(id==='dex-keypoints')mountKeypoints(task,panel,tr,signal);
            table?.mount();loaded();
          }
          if(s.resetLines&&s.resetLines.some((line,i)=>task.lines[i]!==line)){
            task.lines=s.resetLines;listing();
          }
          if(s.checkpoint){
            finishing=false;en();historyView.close();show('trace',false,false);
            selected=-1;
            if(id==='agendex')lineFocus(s.line);else markSelection();
          }
          if(s.finished){finishing=false;en()}
          busy=false;paint(s);
          if(s.finished||s.checkpoint)buttons();
        }catch(e){error(e)}
      };
      worker.postMessage({action:'start',id:id==='backflip'?'envpool':id,zh,options:id==='pen'?{grip,jointDrag:drag}:pool?{scene:pool.scene,rule:pool.rule,cpg:pool.cpg,staged:pool.staged,trial:pool.trial,round:pool.round,level:pool.level,trackFrame:pool.trackFrame}:options,seed:Number(q('.seed select')?.value)||(pool?.card?0:undefined),fixed:fixedTick});
    }else{
      const mod=await import('./'+moduleName+'/index.js?v='+(id==='classic'?'longwalk1':id==='mnist'?'fold1':id==='drive'?'adaptive1':'traffic1'));
      if(ticket!==session)return;
      if(sports.includes(id))panel.querySelector('.stage-head strong').replaceWith(sportPicker(id));
      if(id==='mnist'||id==='ink396'){
        panel.querySelector('.stage-head strong').append(digitPicker(id));
      }
      if(id==='langid')panel.querySelector('.stage-head strong').replaceWith(languagePicker(id));
      if(id==='commands')panel.querySelector('.stage-head strong').replaceWith(speechPicker(id));
      if(id==='cifar100')panel.querySelector('.stage-head strong').replaceWith(imagePicker(id));
      task=await mod.load({id,zh,view,signal,restart,refresh,seekTo,switchClassic,
        verify(revision){if(alive&&id==='classic')attachChecks(panel,{id,t:tr,revision})},
        sourceChanged(){if(alive&&ready){originals();refresh()}}});
      if(!alive){task.destroy?.();return}
      runner=new Runner(task);loaded();refresh();
    }
  }
  toggle.onclick=()=>{
    table?.hide?.();
    if(!playing)followLive();
    if(last?.done){drive?.reset();run('reset');playing=true}else playing=!playing;
    if(!playing)drive?.clear();
    clock=0;buttons();
  };
  step.onclick=()=>{table?.hide?.();playing=false;if(mode!=='trace'&&!(mode==='raw'&&(table?.liveSource||stage?.liveSource||hand?.liveSource||task?.liveSource||family?.track||reach)))show('trace');run('step');buttons()};
  reset.onclick=()=>{drive?.reset();run('reset');clock=0;buttons()};
  slider.onchange=()=>{if(slider.value==='trace')show('trace');clock=0;buttons()};
  if(hand){
    bindHandRail(bench,signal);
    function switchHand(name,seed,settings={}){
      const target=handTarget(name);
      const url=new URL(location.href);
      for(const key of ['c2Skill','c2World','c2Seed','c2Policy','line','thumb','duration','ballPolicy','ballTrial','cardItem','dexHand','dexMove','dexPolicy','dexTrial','wuji','wujiSeed','wujiWide','scramble','planner','orbit','slip','myoGoal','myoSeed','myoTask','myoPolicy','myoPath','myoSample','myoNoise'])url.searchParams.delete(key);
      if(name==='card')url.searchParams.set('ballPolicy','card');
      if(target==='myo-reach'){
        if(settings.myoTask==='arm'){
          url.searchParams.set('myoTask','arm');
          if(settings.path)url.searchParams.set('myoPath',settings.path);
          if(settings.index!=null)url.searchParams.set('myoSample',settings.index===-1?'demo':String(settings.index));
          if(settings.policy)url.searchParams.set('myoPolicy',settings.policy);
          if(settings.sigma)url.searchParams.set('myoNoise','1');
        }
        if(settings.myoTask==='body')url.searchParams.set('myoTask','body');
        if(settings.policy==='open')url.searchParams.set('myoPolicy','open');
        if(settings.mode==='fixed')url.searchParams.set('myoGoal','fixed');
        else if(settings.seed!=null)url.searchParams.set('myoSeed',String(settings.seed));
      }
      if(target==='dex5s-pair'){
        if(settings.orbit&&settings.orbit!=='feedback')url.searchParams.set('orbit',settings.orbit);
        if(settings.slip&&settings.slip!=='base')url.searchParams.set('slip',settings.slip);
      }
      if(target==='cyberdex')setCyberTrial(url,settings);
      if(target==='dex-keypoints')setKeypoints(url,settings);
      if(target==='wuji'&&name!=='pinky')url.searchParams.set('wuji',name);
      if(seed!=null)url.searchParams.set('wujiSeed',String(seed));
      if(target==='wuji'&&settings.wide)url.searchParams.set('wujiWide','1');
      if(settings.scramble&&settings.scramble!=='flick')url.searchParams.set('scramble',settings.scramble);
      if(settings.planner==='lookahead')url.searchParams.set('planner',settings.planner);
      url.hash=target;history.replaceState(null,'',url);
      const expanded=bench.classList.contains('expanded');
      active='';choose(target,false,{playing:last?.done?true:playing,mode,selected:-1,speed:slider.value,expanded:name==='card'&&expanded});
    }
    if(hand.bind){
      paintHand=hand.bind(bench,switchHand);
      if(q('.dex-check'))q('.dex-check').onclick=()=>{
        if(!ready||finishing)return;
        playing=false;finishing=true;en();buttons();clock=0;run('checkpoint');
      };
    }
    for(const b of bench.querySelectorAll('[data-hand]')){
      b.onclick=()=>{if(b.getAttribute('aria-pressed')!=='true')switchHand(b.dataset.hand)};
    }
    if(id==='wuji'){
      const policy=q('.wuji-variant select'),seed=q('.wuji-seed select');
      policy.onchange=seed.onchange=()=>{
        if(policy.value==='dex5s-pair')return switchHand(policy.value);
        const [release,multiplier]=seed.value.split(':');
        switchHand(policy.value,release,{wide:multiplier==='2'});
      };
    }
  }
  if(general||fingers||wave||id==='agendex'){
    function graspChange(key,version='479',focus='.ag-scene',setting='100'){
      const url=new URL(location.href),cube=key==='wave',walk=key==='walk',many=key==='general';
      for(const k of ['line','wave','graspScene','seed','gait','walkMu','sgSlot','sgPose'])url.searchParams.delete(k);
      if(cube&&version==='201')url.searchParams.set('wave','201');
      if(walk)walkPick(url,version,setting);
      if(!cube&&!walk&&!many&&key!=='static')url.searchParams.set('graspScene',key);
      if(!cube&&!walk&&!many&&id==='agendex'&&q('.seed select').value==='20001')url.searchParams.set('seed','20001');
      const target=many?'sharpa-general':walk?'sharpa-walk':cube?'sharpa-lift':'agendex';
      url.hash=target;history.replaceState(null,'',url);
      active='';choose(target,false,{playing:last?.done?!matchMedia('(prefers-reduced-motion: reduce)').matches:playing,
        mode,selected:-1,speed:target===id?slider.value:cube?'0.25':many?'0.5':'1',focus});
    }
    q('.ag-scene').onchange=event=>graspChange(event.currentTarget.value);
    if(wave){
      const select=q('.sw-version');
      select.value=options.wave;
      select.onchange=()=>graspChange('wave',select.value,'.sw-version');
    }
    if(fingers){
      q('.sw-gait').onchange=e=>graspChange('walk',e.currentTarget.value,'.sw-gait',options.setting);
      q('.sw-floor').onchange=e=>graspChange('walk',options.gait,'.sw-floor',e.currentTarget.value);
    }
    if(fingers||wave){
      for(const el of bench.querySelectorAll('.sw-sample button'))el.onclick=()=>{
        if(!ready||finishing)return;
        playing=false;finishing=true;clock=0;en();buttons();run(el.dataset.action);
      };
    }
  }
  if(id==='agendex'){
    const seed=q('.seed select');
    q('.grasp-jump').onclick=()=>{
      if(!ready||finishing)return;
      playing=false;finishing=true;en();buttons();clock=0;run('checkpoint');
    };
    if(search.get('seed')==='20001')seed.value='20001';
    seed.onchange=()=>{
      const url=new URL(location.href);
      url.searchParams.set('seed',seed.value);url.hash='agendex';
      history.replaceState(null,'',url);
      if(last?.done)playing=true;
      run('reset');clock=0;buttons();
    };
  }
  if(id==='ball')bindTrials({
    select:q('.duration select'),options,t:tr,note:q('.blurb'),description:notes.ball,
    reload(){
      active='';choose('ball',false,{playing:last?.done?true:playing,mode,selected:-1,speed:slider.value});
    },
    reset(){
      if(last?.done)playing=true;
      run('reset');clock=0;buttons();
    }
  });
  if(id==='pen'&&!reach){
    const options=q('.seed select'),param=new URL(location.href).searchParams.get('seed');
    if([...options.options].some(o=>o.value===param))options.value=param;
    const gripPicker=q('.pen-grip select');
    gripPicker.value=grip;
    const scale=q('.drag-factor select');
    if(scale)scale.onchange=()=>gripPicker.onchange();
    gripPicker.onchange=()=>{
      if(Number(gripPicker.value)||/^(pearl|eason|smooth|swivel|fingers|reach|rulf|rehearse|whole|seven|noesis|catch995|settle|look)/.test(gripPicker.value))return changePen(gripPicker.value);
      const url=new URL(location.href);
      if(gripPicker.value==='drag')url.searchParams.set('jointDrag',scale?.value??'0.6');
      else url.searchParams.delete('jointDrag');
      if(gripPicker.value==='standard')url.searchParams.delete('grip');
      else url.searchParams.set('grip',gripPicker.value);
      url.searchParams.set('seed',options.value);url.hash='pen';
      history.replaceState(null,'',url);
      active='';choose(id,false,{playing:last?.done?true:playing,mode,selected,speed:slider.value});
    };
    const phase=q('.phase select'),measured=q('.measured'),fixed=q('.fixed');
    const value=new URL(location.href).searchParams.get('phase');
    // Previous links used "fixed" for the first demonstration's tick.
    if(value==='fixed')fixedTick=36;
    else if([...phase.options].some(o=>o.value===value))fixedTick=Number(value);
    phase.value=String(fixedTick??sweep.tick);
    function describe(){
      const forced=fixedTick!==null;
      measured.setAttribute('aria-pressed',String(!forced));fixed.setAttribute('aria-pressed',String(forced));
      q('.phase').hidden=!forced;
      fixed.title=tr('Ignore the pen. Start every drop at tick '+phase.value+'.','不读取笔的位置和方向，每次从第 '+phase.value+' 拍开始。');
      measured.title=tr('Read height and direction once to choose the starting tick.','根据松笔时的高度和朝向选起始拍。');
      phase.title=drag?tr('Manual starting tick for this friction setting.','指定该摩擦倍率下的起始拍。'):grip!=='standard'?tr('Manual starting tick for the 17.6 mm pen.','手动指定粗笔的起始拍。'):tr('★ Tick '+sweep.tick+' worked best on the 128 selection drops.','★ 第 '+sweep.tick+' 拍在筛选集的 128 次落笔中表现最好。');
      const rate=sweep.counts[fixedTick];
      const validation=Number(options.value)>=1845230;
      options.title=validation?tr('Validation · 1,024 new drops','验证集 · 1,024 次新落笔'):tr('Selection · 128 drops','筛选集 · 128 次落笔');
      const verified=validation&&(fixedTick===sweep.tick||!forced);
      const test=sweep.validation;
      const result=verified?(forced?test.fixed:test.observed)+'/'+test.n:rate+'/128';
      const score=verified?tr('Validation','验证集'):tr('Selection','筛选集');
      const note=forced?tr(
        'Start at tick '+fixedTick+' without reading the pen. '+score+' · '+result+' passed.',
        '不读取笔的状态，固定从第 '+fixedTick+' 拍开始。'+score+'通过 '+result+'。'):
        notes.pen+(validation?tr(' Validation · '+result+' passed.','验证集通过 '+result+'。'):'');
      const thickNote=grip==='adjusted'
        ?tr('Same 17.6 mm pen. The adjusted program changes 62 of 176 joint targets. The timing rule stays the same.','同一支 17.6 毫米的笔。调整版改动了 176 个关节目标中的 62 个，起始拍公式不变。')
        :tr('The pen is 10% thicker. The program still uses all 176 original joint targets.','笔加粗了 10%，程序保留原来的 176 个关节目标。');
      text(q('.blurb'),drag?dragNote(drag,fixedTick,tr):grip==='standard'?note:thickNote+(forced?tr(' Manual start at tick '+fixedTick+'.','当前手动固定在第 '+fixedTick+' 拍。'):''));
      if(drag){
        q('.phase-link').href='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/tree/main/tools/pen/drag';
        text(q('.phase-link'),tr('Nine settings','九档摩擦对照'));
      }else if(grip!=='standard')text(q('.phase-link'),tr('16 mm · 48 starts','16 mm · 48 起点'));
      text(q('.program-size'),forced&&mode!=='raw'?tr('Fixed','固定实验'):cfg[3]);
    }
    describe();
    function setStart(tick){
      fixedTick=tick;
      const url=new URL(location.href);url.searchParams.set('seed',options.value);
      if(fixedTick!==null)url.searchParams.set('phase',String(fixedTick));
      else url.searchParams.delete('phase');
      history.replaceState(null,'',url);
      describe();
      if(mode==='raw')show('trace');
      playing=true;run('reset');clock=0;buttons();
    }
    options.onchange=()=>setStart(fixedTick);
    measured.onclick=()=>{if(fixedTick!==null)setStart(null)};
    fixed.onclick=()=>{if(fixedTick===null)setStart(Number(phase.value));else phase.focus()};
    phase.onchange=()=>setStart(Number(phase.value));
  }
  if(pool){
    const picker=q('.pool-scene select'),seeds=q('.seed select');
    pool.mount?.(panel,{
      pause(){playing=false;clock=0;buttons()},
      compute(action,target){
        if(!ready||finishing)return;
        playing=false;finishing=busy=true;en();buttons();clock=0;
        worker.postMessage({action,target,seed:Number(seeds.value)});
      }
    });
    if(pool.scene==='reach')slider.value='0.25';
    if(pool.scene==='kori-quad'||pool.scene==='drone'||q('.x2-jump'))q('.grasp-jump').onclick=()=>{
      if(!ready||finishing)return;
      playing=false;finishing=true;en();buttons();clock=0;run('checkpoint');
    };
    const policy=q('.pool-policy select');
    function changePool(control,method){
      if(['q4flight','drone-race-lab','skydio','flight-lab','frontier-program','reflex-forge','lsy-safe4','flight-nav'].includes(control)){
        const url=new URL(location.href);
        if(control==='flight-nav'){control='flight-lab';url.searchParams.set('airTask','dynamic_lidar')}
        url.hash=control;
        for(const k of ['seed','episode','policy','line','control','clip','condition','budget','level','tracker','view','calls'])url.searchParams.delete(k);
        history.replaceState(null,'',url);
        const expanded=bench.classList.contains('expanded');
        active='';choose(control,false,{expanded,focus:true});return;
      }
      if(method==='pp1'||method==='pp5'){
        const url=new URL(location.href);
        url.hash='promptpo';
        for(const k of ['line','policy','episode'])url.searchParams.delete(k);
        for(const [k,v] of Object.entries({control,round:method.slice(-1),seed:0}))url.searchParams.set(k,v);
        history.replaceState(null,'',url);
        active='';choose('promptpo',false);return;
      }
      const motion=control==='drone'||control==='kori-quad'||control==='swim'&&['steer','blind','pulse'].includes(method);
      const url=new URL(location.href),next=control==='x2'?'cbwbt':motion?'kori-locomotion':control==='backflip'?'backflip':['ant','gait'].includes(control)?'ant':'envpool';
      url.hash=next;
      if(id==='cbwbt'||next==='cbwbt'){
        url.searchParams.delete('trackFrame');
        for(const el of bench.querySelectorAll('select[data-x2]')){
          if(next==='cbwbt')url.searchParams.set(el.dataset.x2,el.value);
          else url.searchParams.delete(el.dataset.x2);
        }
        if(next!==id)url.searchParams.delete('seed');
        const x2=next==='cbwbt'&&['dance','squat_and_reach'].includes(url.searchParams.get('clip'));
        if(!x2)url.searchParams.delete('tracker');
        if(x2&&pool.tracker&&pool.tracker!==url.searchParams.get('tracker')){
          if(url.searchParams.get('condition')!=='hardware'&&!playing&&!last?.done&&Number.isInteger(last?.x2?.k))url.searchParams.set('trackFrame',last.x2.k);
          if(url.searchParams.get('condition')==='hardware')url.searchParams.set('condition','official_delay');
        }
        if(next==='cbwbt'&&url.searchParams.get('clip')==='booster'&&search.get('clip')!=='booster')url.searchParams.set('condition','hardware');
        if(next!=='cbwbt'||['dance','squat_and_reach','booster'].includes(url.searchParams.get('clip')))url.searchParams.delete('level');
      }
      if(control==='chairs')url.searchParams.delete('seed');
      if(control==='x2'||control==='ant'||control==='double'||control==='backflip')url.searchParams.delete('control');
      else url.searchParams.set('control',control);
      if(motion&&method)url.searchParams.set('policy',method);
      else if(control==='backflip'&&['r02','r01','r00'].includes(method))url.searchParams.set('policy',method);
      else if(control==='walker'&&(method?.startsWith('mass')||method?.startsWith('cpg-')))url.searchParams.set('policy',method);
      else if(control==='humanoid'&&method?.startsWith('card-'))url.searchParams.set('policy',method);
      else if(method==='envpool')url.searchParams.set('policy',method);
      else if(control==='gait'&&method?.startsWith('gait-'))url.searchParams.set('policy',method);
      else if(control==='cheetah'&&['cpg','staged'].includes(method))url.searchParams.set('policy',method);
      else url.searchParams.delete('policy');
      if((motion||id==='kori-locomotion')&&(next!==id||control!==(pool.scene==='kori-swim'?'swim':pool.scene)))url.searchParams.delete('seed');
      if((next==='backflip')!==(pool.scene==='backflip')||(next==='ant'&&method!=='envpool')||(control==='cheetah'&&method!=='envpool')!==(pool.scene==='cheetah'))url.searchParams.delete('seed');
      if(control==='walker'&&method?.startsWith('mass'))url.searchParams.set('seed',pool.mass?seeds.value:'6136582372');
      else if(control==='walker'&&method?.startsWith('cpg-'))url.searchParams.set('seed',pool.walkerCPG?seeds.value:'1000');
      else if(pool.walkerCPG||pool.mass)url.searchParams.delete('seed');
      if(control==='humanoid'&&method?.startsWith('card-'))url.searchParams.set('seed',pool.card?seeds.value:'74');
      else if(pool.card){url.searchParams.delete('seed');url.searchParams.delete('condition')}
      if(next!=='ant'||method==='envpool')url.searchParams.delete('episode');
      url.searchParams.delete('line');
      history.replaceState(null,'',url);
      const expanded=bench.classList.contains('expanded');
      const speed=picker.value==='reach'?'0.25':pool.scene==='reach'?'1':slider.value;
      active='';choose(next,false,{playing:last?.done?true:playing,mode,selected:-1,speed,expanded:control==='chairs'&&expanded});
    }
    if(id==='cbwbt')for(const el of bench.querySelectorAll('select[data-x2]'))el.onchange=()=>changePool('x2');
    picker.onchange=()=>changePool(picker.value);
    if(policy)policy.onchange=()=>changePool(id==='ant'?(policy.value.startsWith('gait')?'gait':'ant'):picker.value,policy.value);
    if(seeds)seeds.onchange=()=>{
      const url=new URL(location.href);url.searchParams.set(id==='ant'&&!pool.extra?'episode':'seed',seeds.value);
      history.replaceState(null,'',url);
      run('reset');playing=true;clock=0;buttons();
    };
    if(q('.push'))q('.push').onclick=()=>{if(last?.done)run('reset');run('kick');playing=true;buttons()};
  }
  if(q('.pool-finish'))q('.pool-finish').onclick=()=>{
    if(!ready||finishing||last?.done)return;
    playing=false;finishing=true;en();buttons();clock=0;run('finish');
  };
  if(physics)q('.home').onclick=()=>stage?.home();
  q('.notes').onclick=()=>{
    window.dispatchEvent(new CustomEvent('notes',{detail:listingId}));
    if(id==='mnist'){
      const btn=document.querySelector('[data-media="'+({154:'cranmer154',147:'solstice147',130:'solstice130',128:'film-0',96:'film-1',78:'film-2',80:'film-3'}[task?.raw?.length])+'"]');
      if(btn&&btn.getAttribute('aria-pressed')==='false')btn.click();
    }
  };
  for(const el of host.querySelectorAll('[data-version]'))el.onclick=()=>show(el.dataset.version);
  function expand(){
    const is=bench.classList.toggle('expanded');
    document.body.classList.toggle('big-lab',is);
    const btn=q('.enlarge');btn.title=is?tr('Collapse','收起'):tr('Expand demo','放大实验');
    btn.setAttribute('aria-label',btn.title);
  }
  q('.enlarge').onclick=expand;
  if(reopen)expand();
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&bench.classList.contains('expanded')){e.preventDefault();expand()}
  },{signal});
  const observer=new IntersectionObserver(([v])=>{visible=v.isIntersecting;if(!visible)drive?.clear();clock=0});
  observer.observe(bench);
  close=()=>{
    alive=false;ctrl.abort();observer.disconnect();cancelAnimationFrame(raf);worker?.terminate();
    task?.destroy?.();stage?.destroy();document.body.classList.remove('big-lab');
  };
  init().catch(error);
}
function route(scroll=false){
  const id=fragment();
  if(id.startsWith('notes-')&&recognized(id.slice(6)))choose(id.slice(6));
  else if(recognized(id))choose(id,scroll);
  else if(!active)choose('pen');
}
if(location.protocol!=='file:'){
  document.addEventListener('click',e=>{
    const a=e.target.closest('a.run-link');
    if(a&&a.hash===location.hash)choose(a.hash.slice(1),true);
  });
  window.addEventListener('hashchange',()=>route(!host.contains(document.activeElement)));
  window.addEventListener('popstate',()=>{
    if(active==='go63'&&fragment()==='go63'){
      active='';choose('go63');
    }
  });
  window.addEventListener('language',()=>{const id=active;active='';choose(id)});
  window.addEventListener('selectdemo',e=>{choose(e.detail,true)});
  document.addEventListener('visibilitychange',()=>refreshPlayer());
  route(recognized(fragment()));
}
