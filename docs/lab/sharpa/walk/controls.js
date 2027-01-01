import {policies,fresh} from './policies.js';

const grid=['E2','F3','F6','F7'];
function settings(gait){
  const base=[100,80,90,110,120];
  if(grid.includes(gait))for(let i=81;i<120;i++)if(i%10)base.push(i);
  return base.sort((a,b)=>a-b);
}

export function walkOptions(search){
  const requested=search.get('gait');
  const gait=Object.hasOwn(policies,requested)?requested:'F3';
  const pick=search.get('walkMu');
  const draw=/^new-(?:[1-9]|1\d|20)$/.test(pick)?+pick.slice(4):0;
  const freshTrial=gait==='F3'&&draw>0;
  const setting=settings(gait).includes(+pick)?+pick:100;
  const mu=freshTrial?fresh[draw-1]:setting/100;
  return {gait,graspScene:'walk',mu,draw:freshTrial?draw:0,setting:freshTrial?pick:String(setting)};
}

export function sourceSize({gait}){
  return policies[gait][1].toLocaleString('en-US')+' B';
}

export function walkControls(options,t){
  const names={
    A:t('First trials','首次试走'),B:t('Open loop','开环筛选'),C:t('Steering','纠偏反馈'),
    D:t('Slip penalty','滑移惩罚'),E:t('Friction pair','双摩擦'),F:t('Second harmonic','二次谐波')
  };
  const versions=Object.keys(names).map(group=>{
    const rows=Object.keys(policies).filter(n=>n[0]===group).map(n=>
      '<option value="'+n+'"'+(n===options.gait?' selected':'')+'>'+n+(n==='F3'?' ★':'')+'</option>').join('');
    return '<optgroup label="'+group+' · '+names[group]+'">'+rows+'</optgroup>';
  });
  const choice=(v,label)=>'<option value="'+v+'"'+(String(v)===options.setting?' selected':'')+'>μ '+label+'</option>';
  const floor=settings(options.gait).map(n=>choice(n,(n/100).toFixed(2))).join('');
  const extra=options.gait==='F3'?'<optgroup label="'+t('New draws','另抽的摩擦值')+'">'+
    fresh.map((n,i)=>choice('new-'+(i+1),n.toFixed(3)+' #'+(i+1))).join('')+'</optgroup>':'';
  return '<select class="sw-gait sport-picker" aria-label="'+t('Gait version','步态版本')+'">'+versions.join('')+'</select>'+
    '<select class="sw-floor sport-picker" aria-label="'+t('Ground friction','地面摩擦')+'"><optgroup label="'+
    t('Development grid','开发组')+'">'+floor+'</optgroup>'+extra+'</select>';
}

export function walkPick(url,gait,setting){
  const s=url.searchParams;
  s.set('gait',gait);
  s.set('walkMu',setting);
  const selected=walkOptions(s);
  if(selected.gait==='F3')s.delete('gait');
  if(selected.setting==='100')s.delete('walkMu');
}
