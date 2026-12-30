import {menu as keypointMenu} from '../dex-keypoints/menu.js';
import {menu as cubeMenu} from '../dexcuber/menu.js';
import {isWuji,startPicker,validSeed} from './menu.js';

export function handControls(id,query,t,svg){
  const cube=id==='dexcuber';
  const retarget=id==='dex-keypoints';
  if(!cube&&!retarget&&id!=='ball'&&id!=='wuji')return;
  const name=isWuji(query.get('wuji'))?query.get('wuji'):'pinky';
  const single=id==='ball', balls=name==='pinky'||name==='clock';
  const seed=validSeed(name,query.get('wujiSeed'));
  const options=single?null:{wuji:name,seed};
  const selected=retarget?id:cube?'dexcuber':single?'ball':balls?'pinky':'paced';
  const family=[['ball',t('One ball','单球')],['pinky',t('Two balls','双球')],['paced',t('Flip die','骰子')],['dexcuber',t('Cube','魔方')],['dex-keypoints',t('Retarget','重定向')]];
  const tabs=family.map(([value,label])=>'<button type="button" data-hand="'+value+'" aria-pressed="'+(selected===value)+'">'+label+'</button>');
  const head='<div class="hand-modes" role="group" aria-label="'+t('Hand task','掌内操作')+'">'+tabs.join('')+'</div>';
  if(retarget)return keypointMenu(head,query,t);
  if(cube)return cubeMenu(head,query,t,svg);
  if(single)return {head,overlay:''};
  const list=balls?[['pinky',t('Pinky · Feedback','Pinky · 小指反馈')],['clock',t('Clock · Timed','Clock · 定时')]]:
    [['paced',t('Paced · Nine holds','Paced · 九次停顿')],['lite',t('Lite · Continuous','Lite · 连续翻转')]];
  const overlay='<label class="pen-grip wuji-variant"><select aria-label="'+t('Controller','控制器')+'">'+list.map(([v,label])=>'<option value="'+v+'"'+(name===v?' selected':'')+'>'+label+'</option>').join('')+'</select>'+svg('down')+'</label>'+startPicker(name,seed,t,svg);
  const note={
    pinky:t('Pinky checks two little-finger angles each cycle. Switch to Clock to try the same release without feedback.','Pinky 每个周期检查小指的两个关节角。切到 Clock，看看同一次起动去掉反馈会怎样。'),
    clock:t('Clock cycles through four poses without sensor feedback. Switch to Pinky to compare the same start.','Clock 定时循环四种手势。切到 Pinky，用同一个起点比较小指反馈的作用。'),
    lite:t('Lite repeats six poses. It only reads the clock. The evaluator tracks the upper face and how the die turns.','Lite 按时间循环六种手势。评测器跟踪骰子的顶面和翻转。'),
    paced:t('Paced times nine stops and must finish with 3 facing up. The hand never reads the die.','Paced 需要按顺序停九次，最后 3 点向上。控制器看不到骰子的朝向。')
  }[name];
  const size={clock:144,pinky:208,paced:218,lite:171}[name]+' B';
  return {head,overlay,options,size,note};
}
