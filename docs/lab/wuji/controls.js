import {menu as myoMenu} from '../myo-hand/menu.js?v=armm2';
import {menu as pairMenu} from '../baoding/menu.js';
import {menu as cyberMenu} from '../cyberdex/menu.js';
import {diceSource} from './dice-source.js';
import {menu as keypointMenu} from '../dex-keypoints/menu.js';
import {menu as cubeMenu} from '../dexcuber/menu.js';
import {isWuji,startPicker,validSeed,isPaired,firstPair} from './menu.js';

export const handTarget=name=>name==='card'?'ball':name==='paced'||name==='pinky'||name==='lite'||name==='clock'?'wuji':name;
export function handControls(id,query,t,svg){
  const headOnly=id==='code2control'||id==='acerola-cube';
  const cube=id==='dexcuber';
  const retarget=id==='dex-keypoints';
  const cyber=id==='cyberdex';
  const baoding=id==='dex5s-pair';
  const myo=id==='myo-reach';
  if(!headOnly&&!myo&&!baoding&&!cyber&&!cube&&!retarget&&id!=='ball'&&id!=='wuji')return;
  const name=isWuji(query.get('wuji'))?query.get('wuji'):'pinky';
  const single=id==='ball', balls=name==='pinky'||name==='clock';
  // Stress belongs to the paired dice split only. Never silently double a
  // centered start, a seed from Lite's first test or a two-ball release.
  const stress=!balls&&query.get('wujiWide')==='1';
  const seed=validSeed(name,query.get('wujiSeed')??(stress?firstPair:null));
  const wide=stress&&isPaired(seed);
  const options=single?null:{wuji:name,seed,wide,task:balls?'balls':'dice'};
  const selected=single&&query.get('ballPolicy')==='card'?'card':headOnly||myo?id:baoding?'pinky':retarget||cyber?id:cube?'dexcuber':single?'ball':balls?'pinky':'paced';
  const family=[['ball',t('One ball','单球')],['pinky',t('Two balls','双球')],['code2control','Code2Control'],['card','CARD'],['paced',t('Flip die','骰子')],['cyberdex','CyberDex'],['dexcuber',t('Cube','魔方')],['acerola-cube',t('Dual turn','双手转面')],['dex-keypoints',t('Retarget','重定向')],['myo-reach',t('MyoSuite','肌肉控制')]];
  const tabs=family.map(([value,label])=>'<button type="button" data-hand="'+value+'" aria-pressed="'+(selected===value)+'">'+label+'</button>');
  const arrow=(side,label)=>'<button class="hand-scroll" type="button" aria-label="'+label+'">'+svg(side)+'</button>';
  const head='<div class="hand-rail">'+arrow('left',t('Previous hand tasks','前面的掌内操作'))+
    '<div class="hand-modes" role="group" aria-label="'+t('Hand task','掌内操作')+'">'+tabs.join('')+'</div>'+
    arrow('right',t('More hand tasks','更多掌内操作'))+'</div>';
  if(headOnly)return {head};
  if(myo)return myoMenu(head,query,t);
  if(baoding)return pairMenu(head,query,t,svg);
  if(cyber)return cyberMenu(head,query,t);
  if(retarget)return keypointMenu(head,query,t);
  if(cube)return cubeMenu(head,query,t,svg);
  if(single)return {head,overlay:''};
  const list=balls?[['pinky',t('Pinky · Feedback','Pinky · 小指反馈')],['clock',t('Clock · Timed','Clock · 定时')],['dex5s-pair',t('Dex5-S · Two balls','Dex5-S · 双球')]]:
    [['paced',t('Paced · Nine holds','Paced · 九次停顿')],['lite',t('Lite · Continuous','Lite · 连续翻转')]];
  let overlay='<label class="pen-grip wuji-variant"><select aria-label="'+t('Controller','控制器')+'">'+list.map(([v,label])=>'<option value="'+v+'"'+(name===v?' selected':'')+'>'+label+'</option>').join('')+'</select>'+svg('down')+'</label>'+startPicker(name,seed,t,svg,wide);
  if(!balls){
    const paired=isPaired(seed);
    const opposite=wide?t('1× offset','偏移 1×'):t('2× offset','偏移 2×');
    const button=paired?opposite:t('Paired 1 · 2×','配对 1 · 2×');
    overlay+='<button type="button" class="wuji-double" data-seed="'+(paired?seed:firstPair)+'">'+button+'</button>'+
      '<span class="wuji-drop"></span>';
  }
  const note={
    pinky:t('Pinky checks two little-finger angles each cycle. Switch to Clock to try the same release without feedback.','Pinky 每个周期检查小指的两个关节角。切到 Clock，看看同一次起动去掉反馈会怎样。'),
    clock:t('Clock cycles through four poses without sensor feedback. Switch to Pinky to compare the same start.','Clock 定时循环四种手势。切到 Pinky，用同一个起点比较小指反馈的作用。'),
    lite:t('Lite repeats six poses on a timer. Try a paired release at 1× and 2×. Only the die’s position and yaw offsets double. The program sees neither.',
      'Lite 定时循环六个手势。选择同一配对起点，对比 1× 和 2×。只有骰子的初始位置和偏航角偏移翻倍，程序看不到这些量。'),
    paced:t('Paced reads only the clock. The strict test adds nine ordered holds and a final 3 to the rolling test. Compare a paired release at 1× and 2× position and yaw offsets.',
      'Paced 只看时间。严格评分在连续翻转的基础上，还要求依序停稳九次、最终 3 点朝上。选择同一配对起点，对比位置与偏航角偏移加倍后的结果。')
  }[name];
  const size={clock:144,pinky:208,paced:218,lite:171}[name]+' B';
  function bind(bench,switchHand){
    const button=bench.querySelector('.wuji-double'),hint=bench.querySelector('.wuji-drop');
    button.onclick=()=>switchHand(name,button.dataset.seed,{wide:!wide});
    const source=diceSource(bench,name,t);
    let painted;
    return frame=>{
      source(frame);
      if(!frame.drop||painted===frame.wujiSeed)return;
      painted=frame.wujiSeed;
      const {mm,yaw}=frame.drop;
      hint.textContent='Δxyz '+mm.map(x=>x.toFixed(2)).join('  ')+' mm · '+t('yaw ','偏航 ')+yaw.toFixed(2)+'°';
    };
  }
  return {head,overlay,options,size,note,liveSource:!balls&&!!globalThis.CSS?.highlights,bind:balls?undefined:bind};
}

// The elapsed time can change width as the simulation advances.
export function bindHandRail(panel,signal){
  const bar=panel.querySelector('.hand-rail');
  if(!bar)return;
  const strip=bar.querySelector('.hand-modes');
  const [prev,next]=bar.querySelectorAll('.hand-scroll');
  const chosen=strip.querySelector('[aria-pressed="true"]');
  const reflect=()=>{
    prev.disabled=strip.scrollLeft<1;
    next.disabled=strip.scrollWidth-strip.clientWidth-strip.scrollLeft<1;
  };
  const fit=()=>{
    const extra=strip.scrollWidth>bar.clientWidth+1;
    prev.hidden=next.hidden=!extra;
    if(chosen&&extra){
      const a=chosen.getBoundingClientRect(),b=strip.getBoundingClientRect();
      if(a.left<b.left||a.right>b.right)strip.scrollLeft+=(a.left+a.right-b.left-b.right)/2;
    }
    reflect();
  };
  for(const [button,direction] of [[prev,-1],[next,1]])button.onclick=()=>{
    strip.scrollBy({left:direction*Math.max(65,strip.clientWidth-64),
      behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  };
  strip.addEventListener('scroll',reflect,{passive:true,signal});
  const observer=new ResizeObserver(fit);
  observer.observe(bar);
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  fit();
  document.fonts.ready.then(()=>{if(!signal.aborted)fit()});
}
