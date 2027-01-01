export const jumpOptions=[
  ['start','Start','起点'],['vision','First match','初次定位'],['push','First push','首次推移'],
  ['retry','Retry','重新抓取'],['basket','Move basket','移筐'],['follow','Retarget basket','修正篮位'],
  ['release','Release','松开'],['end','Result','判定']
];
export function top(t,demo){
  return '<span class="l67-title">LIBERO</span>'+
    '<select class="l67-mode" disabled aria-label="'+t('Input condition','输入条件')+'">'+
    '<option value="live">'+t('Live RGB','实时 RGB')+'</option>'+
    '<option value="frozen">'+t('Frame 0','冻结首帧')+'</option>'+
    '<option value="demo">'+t('Recorded inputs','记录输入')+'</option></select>'+
    (demo?'':'<select class="l67-j" disabled aria-label="'+t('Start index','初始编号')+'"></select>');
}

export function layout(t,demo){
  return '<div class="l67-stage">'+
    '<div class="l67-options">'+
    (demo?'<span class="l67-badge">'+t('217 controls · no physics','217 个动作 · 无物理仿真')+'</span>':
      '<select class="l67-push" disabled aria-label="'+t('Disturbance','外力')+'">'+
       '<option value="both">'+t('Move both','移动两者')+'</option>'+
       '<option value="item">'+t('Move cheese','推奶酪')+'</option>'+
       '<option value="basket">'+t('Move basket','拖篮子')+'</option>'+
       '<option value="none">'+t('No push','不施力')+'</option></select>')+
    '<select class="l67-jump" disabled aria-label="'+t('Run to event','运行至事件')+'"></select>'+
    '<button class="l67-fine" aria-pressed="false">'+t('By line','逐行')+'</button></div>'+
    '<div class="l67-body">'+
      '<div class="l67-cam">'+
        '<canvas width="256" height="256" class="l67-front" aria-label="'+t('Front camera','正面相机')+'"></canvas>'+
        '<span class="l67-hud"></span>'+
        (demo?'':'<button class="l67-input" aria-pressed="false">'+t('Input','输入')+'</button><button class="l67-eye" aria-pressed="false">'+t('Orbit','环绕')+'</button>')+
      '</div>'+
      '<div class="l67-side">'+
        '<div class="l67-wview"><canvas width="256" height="256" class="l67-wrist" aria-label="'+t('Wrist camera','腕部相机')+'"></canvas><span></span></div>'+
        '<div class="l67-status"><strong>—</strong><span></span><small></small></div>'+
      '</div>'+
    '</div>'+
    '<div class="l67-strip">'+
      '<div class="l67-tabs">'+
      '<button data-info="vision">'+t('Vision','识别')+'</button>'+
      '<button data-info="command">'+t('Action','动作')+'</button>'+
      (demo?'<button data-info="digest">'+t('Verify','核验')+'</button>':
      '<button data-info="score">'+t('Score','判定')+'</button>'+
      '<button data-info="pair">'+t('Compare','对照')+'</button>')+
      '<button data-info="source">'+t('Source','来源')+'</button>'+
      '</div>'+
      '<div class="l67-data" aria-live="off"></div>'+
    '</div></div>';
}

export function cover(el,t,demo,status){
  el.replaceChildren();
  const p=document.createElement('div');
  p.className='l67-load';
  p.textContent=status;
  el.append(p);
  const link=document.createElement('a');
  const url=new URL(location.href);
  if(demo)url.searchParams.delete('sight');
  else url.searchParams.set('sight','demo');
  url.searchParams.delete('cue');
  link.href=url.href;
  link.textContent=demo?t('Live simulation','切换至实跑'):t('Use the author’s 217 recorded inputs instead','切换到作者记录的 217 步输入');
  el.append(link);
  return p;
}
