import {panels} from './panels.js';

// A ten-digit seed and the added policy menu also fit the two-column tablet layout.
export function motionHead(selector){
  return '<style>'+
    '@container stage (max-width:530px){'+
    '.stage-head:has(.km-scene){gap:6px;padding-inline:9px}'+
    '.stage-head:has(.km-scene) .pool-scene select{width:104px}'+
    '.stage-head:has(.km-scene) .pool-policy{padding:5px 6px}'+
    '.stage-head:has(.km-scene) .seed select{box-sizing:border-box;width:101px}'+
    '.stage-head:has(.km-scene) .elapsed{position:absolute;right:9px;top:57px;background:#1b1f1cd9;padding:4px 6px;border-radius:4px}}'+
    '@container stage (max-width:370px){'+
    '.stage-head:has(.km-scene) .pool-policy{margin-left:auto}'+
    '.stage-head:has(.km-scene) .seed{position:absolute;left:9px;top:55px;z-index:2;background:#242927eb}}'+
    '</style>'+selector.replace('class="pool-scene"','class="pool-scene km-scene"');
}

export function swimPolicies(t){
  return [['steer',t('Kori · Steer','Kori · 转向')],['blind',t('No heading','屏蔽朝向')],
    ['pulse',t('Clock only','只用时钟')],['envpool','EnvPool · 256'],['pp1','PromptPO 1'],['pp5','PromptPO 5']];
}
export function motionMenu(scene,selector,search,t,svg){
  const dog=scene==='kori-quad';
  const choices=dog?[['ease',t('Ease','缓启')],['recover',t('Recover','恢复')],
    ['continue',t('Continue','继续')]]:swimPolicies(t);
  const rule=choices.filter(([v])=>!['envpool','pp1','pp5'].includes(v)).find(([v])=>v===search.get('policy'))?.[0]||choices[0][0];
  const policy='<label class="pool-policy"><select aria-label="'+t('Controller','控制器')+'">'+
    choices.map(([v,label])=>'<option value="'+v+'"'+(v===rule?' selected':'')+'>'+label+'</option>').join('')+
    '</select>'+svg('down')+'</label>';
  const seed=Number(search.get('seed'));
  const group=(name,values)=>'<optgroup label="'+name+'">'+
    values.map(v=>'<option'+(seed===v?' selected':'')+'>'+v+'</option>').join('')+'</optgroup>';
  const seeds='<label class="seed"><span>'+t('Seed','种子')+'</span> <select aria-label="'+t('Seed','种子')+'">'+
    (dog?group(t('Drop · 40','抛落 · 40'),panels.quad):
    group(t('Holdout · 40','留出集 · 40'),panels.holdout)+group(t('Replication · 40','复核集 · 40'),panels.replication))+
    '</select>'+svg('down')+'</label>';
  const note=dog?t(
    'At 10 s, a fault takes over all 12 motors for 0.8 s. Try a different restart with the same drop. Contacts can change the browser result from the native run.',
    '第 10 秒起，干扰会接管 12 个电机 0.8 秒。固定抛落姿态，比较三种恢复方式。接触轨迹变化会使浏览器结果与原生运行有所不同。'):t(
    'Three links swim through viscous fluid. Keep the same seed and remove heading feedback, then all six sensor inputs. Compare the drift after 40 s.',
    '三段连杆在黏性流体中游动。固定种子，先去掉朝向反馈，再去掉全部六个传感器输入。比较 40 秒后的漂移。');
  return {scene,head:motionHead(selector)+policy+seeds,rule,note,bytes:!dog&&rule==='steer'?'671 B':'25 Hz'};
}
