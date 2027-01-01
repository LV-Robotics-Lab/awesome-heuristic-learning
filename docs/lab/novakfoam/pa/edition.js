export {asset,sources} from './assets.js';
export {guide,describe,labels} from './guide.js';
export {statements,order,sourceLine} from './source-map.js';
import {tag} from '../../program-view/view.js?v=novak1';
import {verdict,f} from '../guide.js';
export const letters=['P','A'];

export function scorecard(el,s,line,t){
  const r=s.test;
  if(!r){
    tag(el,'p','',t('P belongs on the left. The camera and simulator each check five poses over 1.6 seconds. Both letters must remain flat and apart.',
      'P 应在左边。相机和仿真器会在 1.6 秒内各检查五组位姿。两个字母都应保持平放且互不重叠。'));
    for(const l of letters)line(l,'x '+s.start.goals[l][0],'y '+s.start.goals[l][1]);
    tag(el,'small','',t('Limits 25 mm / 18°. Drift 4 mm / 4°.','容差 25 毫米 / 18°，漂移 4 毫米 / 4°。'));
    return;
  }
  const err=d=>d?f(d[0])+' / '+f(d[1])+'°':'—';
  const mark=(row,ok,i)=>{row.children[i].className=ok?'nf-ok':'nf-no'};
  line(t('Letter','字母'),t('Vision','视觉'),t('Physics','真值'));
  for(const l of letters){
    const v=r.vision.errors_mm_deg?.[l],p=r.physical.errors_mm_deg?.[l];
    const row=line(l,err(v),err(p));
    for(const [i,j] of [[1,v],[2,p]])mark(row,j&&j[0]<=25&&j[1]<=18,i);
  }
  line(t('Drift','漂移'),err(r.vision.drift_mm_deg),err(r.physical.drift_mm_deg));
  const row=line(t('All poses','全程'),verdict(r.vision.pass,t),verdict(r.physical.pass,t));
  mark(row,r.vision.pass,1);mark(row,r.physical.pass,2);
  tag(el,'small','',t('Limits 25 mm / 18°. Drift 4 mm / 4°. Flat ','容差 25 毫米 / 18°，漂移 4 毫米 / 4°。平放 ')+verdict(r.upright,t));
}
