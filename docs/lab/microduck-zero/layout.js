import {project,terms,fileLink} from './assets.js';
import {sprint,push,reverse,profile,label,directions,dirLabel,makePush,windows,
  fmt,deg,txt,feet,verdict,stageLabel} from './trial.js';
import {draft} from './visits.js';

export const id='microduck-zero';
const link=(href,title)=>'<a target="_blank" rel="noopener noreferrer" href="'+href+'">'+title+' ↗</a>';
const menu=(id,label)=>'<select class="dz-'+id+'" aria-label="'+label+'"></select>';
const choose=(el,options)=>el.replaceChildren(...options.map(([value,text])=>new Option(text,value)));
const field=(id,label)=>'<label>'+label+menu(id,label)+'</label>';

export function layout(t){
  const top='<b class="dz-title">Microduck Zero</b>'+menu('trial',t('Experiment','实验'))+
    '<button class="dz-pair" aria-pressed="false">'+t('Compare','对照')+'</button>'+
    '<button class="dz-pick">'+t('Setup','设置')+'</button>';
  const tag='<div class="dz-tag"><b></b><output></output></div>';
  const lane='<button class="dz-lane"><b></b><span></span><span></span><span></span></button>';
  const html=`
    <div class="dz-play">
      <div class="dz-world" role="img" aria-label="${t('Microduck on a two metre track','两米跑道上的小鸭机器人')}">
        <div class="dz-tags">${tag}${tag}</div>
        <div class="dz-view">${menu('camera',t('Camera angle','相机视角'))}
          <button class="dz-home" title="${t('Recenter camera','相机复位')}">◎</button>
        </div>
        <button class="dz-jump"></button>
        <div class="dz-alert" hidden></div>
      </div>
      <div class="dz-meter">${lane}${lane}</div>
      <div class="dz-joints">
        ${menu('joint',t('Inspect joint','查看关节'))}
        <output title="${t('Measured angle','实测角度')}"></output>
        <output title="${t('Latest write in control()','control() 最新写入')}"></output>
        <output title="${t('Target applied by Python','Python 下发的目标')}"></output>
        <button class="dz-score">${t('Score','评分')} ↗</button>
      </div>
    </div>
    <form class="dz-setup" hidden>
      <h3>${t('Experiment','实验')}<button type="button" class="dz-close" aria-label="${t('Close','关闭')}">×</button></h3>
      <div class="dz-grid">
        ${field('suite',t('Trial family','实验组'))}
        ${field('case',t('Controller & task','控制器与任务'))}
      </div>
      <div class="dz-grid dz-timings">
        ${field('window',t('Timing window','起始时间窗'))}
        ${field('direction',t('Force on trunk','躯干受力方向'))}
        ${field('offset',t('Push begins at','施力时间'))}
      </div>
      <div class="dz-round" hidden><input type="range" min="0" max="253" value="251" aria-label="${t('Search round','搜索轮次')}"></div>
      <p class="dz-hint"></p>
      <label class="dz-other"><input type="checkbox"><span></span></label>
      <div class="dz-submit"><button type="button" class="dz-cancel">${t('Cancel','取消')}</button>
        <button type="submit">${t('Run trial','开始实验')}</button></div>
    </form>
    <section class="dz-summary" hidden>
      <h3>${t('Trial measurements','实验测量')}<button class="dz-close" aria-label="${t('Close','关闭')}">×</button></h3>
      <div></div>
    </section>`;
  return {id,top,html,link:project,style:new URL('./style.css',import.meta.url)};
}

// These selectors enumerate exactly the caselist built in tasks.py.
export function settings({panel,tr:t},actions){
  const $=k=>panel.querySelector('.dz-'+k),form=$('setup');
  const trial=$('trial'),family=$('suite'),task=$('case'),direction=$('direction'),window=$('window');
  const offset=$('offset'),slide=$('round').firstChild,other=$('other').firstChild;
  const presets=[[sprint,t('2 m sprint','2 米冲刺')],['zero-walk',t('2 m walk','2 米行走')],
    ['push-251-forward-6',t('Push +X · 3.72 s','前推 · 3.72 秒')],
    [push,t('Push −X · 3.72 s','后推 · 3.72 秒')],[reverse,t('Push −X · 3.26 s','后推 · 3.26 秒')],
    ['zero-squat',label(t,'zero-squat')],['zero-left',label(t,'zero-left')],
    ['zero-right',label(t,'zero-right')],['zero-stand',label(t,'zero-stand')],
    ['initial-walk',label(t,'initial-walk')],['round-178',t('Search · R178','搜索 · R178')],
    ['all',t('All experiments…','所有实验…')]];
  choose(trial,presets);
  choose(family,[['basic',t('Standard trials','标准任务')],['round',t('Gait history','步态搜索')],
    ['push',t('Push timing','推力时序')]]);
  choose(window,windows.map(start=>[start,(start/100).toFixed(2)+'–'+(start/100+.26).toFixed(2)+' s']));
  choose(direction,directions.map(d=>[d,dirLabel(t,d)]));
  choose($('camera'),[['follow',t('Follow','跟随')],['side',t('Side','侧面')],['feet',t('Feet','脚部')],
    ['over',t('Top','俯视')],['track',t('Track','全景')]]);
  let meta,rounds,name=sprint,pair=false;
  function ready(runtime,history){
    meta=runtime;rounds=history;
    choose($('joint'),meta.joints.map((x,i)=>[i,x]));$('joint').value='3';
  }
  function sync(active,dual){
    name=active;pair=dual;
    const p=profile(name);
    const custom=p.test?'R'+p.round+' · '+dirLabel(t,p.direction)+' · '+(p.pushTick/50).toFixed(2)+' s':
      p.history?t('Search · R','搜索 · R')+p.round:label(t,name);
    choose(trial,presets.some(([x])=>x===name)?presets:[[name,custom],...presets]);
    trial.value=name;
    $('pair').setAttribute('aria-pressed',String(dual));
    $('pair').disabled=!p.companion;
    $('pair').title=p.companion?t('Compare with ','对照 ')+label(t,p.companion):'';
    panel.querySelector('.dz-play').classList.toggle('dz-dual',dual);
  }
  function candidate(){
    if(family.value==='push')return makePush(window.value,task.value,direction.value,offset.value);
    if(family.value==='round')return 'round-'+task.value;
    return task.value;
  }
  function update(){
    const p=profile(candidate()),r=rounds[p.round];
    slide.value=p.history?p.round:251;
    const note=p.test?
      t('A horizontal 0.5 N force lasts 100 ms. Both lanes get the same push. These timing windows were used in development.',
        '水平推力 0.5 牛，持续 100 毫秒。两条赛道的推力相同。这些时间窗参与过开发调试。'):
      p.history?stageLabel(t,r)+' · '+fmt(r.values[meta.fields.indexOf('hz')],3)+' Hz · '+
        t('Open Explain to inspect all 38 constants.','打开讲解可查看 38 个步态常量。'):
      p.direction?t('A 0.5 N push at ','施力 0.5 牛，时间 ')+(p.pushTick/50).toFixed(2)+' s · 100 ms':
      t('The controller runs at 50 Hz. Drag to orbit, scroll to zoom.','控制器每秒执行 50 次。拖动环绕，滚轮缩放。');
    txt($('hint'),note);
    $('other').hidden=!p.companion;
    txt($('other').lastChild,p.companion?t('Compare with ','对照 ')+label(t,p.companion):'');
  }
  function timing(i=Number(offset.value)){
    choose(offset,Array.from({length:14},(_,k)=>[k,(Number(window.value)/100+k/50).toFixed(2)+' s']));
    offset.value=String(i);
  }
  function options(){
    const kind=family.value;
    $('timings').hidden=kind!=='push';$('round').hidden=kind!=='round';
    choose(task,kind==='push'?[['251','R251'],['203','R203']]:kind==='round'?
      rounds.map((r,i)=>[i,'R'+i+' · '+stageLabel(t,r)]):
      meta.cases.filter(x=>!profile(x).history&&!profile(x).test).map(x=>[x,label(t,x)]));
    if(kind==='round')task.value='251';
    if(kind==='push')timing(6);
    other.checked=kind==='push';update();
  }
  function hide(){
    form.hidden=true;$('summary').hidden=true;
    $('pick').setAttribute('aria-expanded','false');$('score').setAttribute('aria-expanded','false');
  }
  function open(){
    if(!form.hidden){hide();return}
    if(!meta)return;
    hide();actions.pause();
    const p=profile(name);
    family.value=p.test?'push':p.history?'round':'basic';
    options();
    task.value=p.test||p.history?String(p.round):name;
    if(p.test){
      direction.value=p.direction;window.value=String(p.start);
      timing(p.offset);
    }
    other.checked=pair;update();form.hidden=false;
    $('pick').setAttribute('aria-expanded','true');
    family.focus({preventScroll:true});
  }
  family.onchange=options;window.onchange=()=>{timing();update()};
  task.onchange=direction.onchange=offset.onchange=update;
  slide.oninput=()=>{task.value=slide.value;update()};
  trial.onchange=()=>{
    if(trial.value==='all'){trial.value=name;open();return}
    const selected=trial.value,p=profile(selected);
    hide();actions.choose(selected,p.test);
  };
  $('pair').onclick=()=>{hide();actions.choose(name,!pair)};
  $('pick').onclick=open;
  form.onsubmit=e=>{
    e.preventDefault();
    const c=candidate();if(!meta.cases.includes(c))throw Error('Unknown trial '+c);
    hide();actions.choose(c,!!profile(c).companion&&other.checked);
  };
  $('cancel').onclick=hide;
  for(const el of panel.querySelectorAll('.dz-close'))el.onclick=hide;
  function summary(data){
    const heading=$('summary');
    if(!heading.hidden){hide();return}
    hide();actions.pause();heading.hidden=false;
    $('score').setAttribute('aria-expanded','true');
    const body=heading.lastElementChild;
    body.replaceChildren();
    const add=(n,msg)=>{const a=document.createElement(n);a.textContent=msg;body.append(a);return a};
    const table=document.createElement('table');table.className='dz-table';body.append(table);
    const runs=[data.frame,data.other].filter(Boolean);
    const row=(key,fn)=>{
      const line=table.insertRow();
      for(const text of [key,...runs.map(fn)])line.insertCell().textContent=text;
    };
    row(t('Trial','试验'),f=>label(t,f.trial,true));
    row(t('Original score','原始评分'),f=>verdict(t,f.summary)||t('Pending','未完成'));
    row(t('Time','时间'),f=>f.time.toFixed(3)+' s');
    if(runs.some(f=>profile(f.trial).walk))row(t('First crossing','首次过线'),f=>f.arrival?(f.arrival/50).toFixed(2)+' s':'—');
    row(t('Trunk x','躯干 x'),f=>f.q[0].toFixed(4)+' m');
    row(t('Max |y|','最大横移'),f=>(f.drift*1000).toFixed(2)+' mm');
    row(t('Peak tilt','最大倾角'),f=>deg(f.peak).toFixed(2)+'°');
    row(t('Yaw','航向'),f=>deg(Math.atan2(f.matrix[3],f.matrix[0])).toFixed(2)+'°');
    if(runs.some(f=>profile(f.trial).walk||profile(f.trial).turn)){
      row(t('Support changes','支撑脚交替'),f=>f.summary?.switches??'—');
      row(t('Single support','单脚支撑'),f=>f.summary?.single==null?'—':(100*f.summary.single).toFixed(1)+'%');
      if(profile(name).walk)row(t('Airborne solves','腾空子步'),f=>f.off+' / '+Math.max(0,(f.arrival?f.arrival*4:f.samples)-320));
    }
    row(t('MuJoCo solves','物理步数'),f=>String(f.samples));
    const p=profile(name);
    add('p',p.walk?t('To pass, cross 2 m, remain upright and settle between 1.98 and 2.10 m. Lateral drift must stay below 10 cm. More than half the scored samples need single support with at least 12 changes.',
      '通过要求包括越过 2 米线后保持直立，停在 1.98 至 2.10 米，横移小于 10 厘米，单脚支撑样本过半并至少交替 12 次。'):
      p.turn?t('Finish within 15° of the target with less than 8 cm of displacement and at least four support changes.',
        '结束时距目标角度不足 15°，位移小于 8 厘米，且支撑脚至少交替 4 次。'):
      p.task==='stand'?t('Stay upright for 60 s and settle within 5 cm of the start.','直立保持 60 秒，稳定停在起点 5 厘米以内。'):
      t('Lower the trunk at least 1 cm, then recover its height within 4 mm.','躯干至少下沉 1 厘米，随后高度恢复到误差 4 毫米以内。'));
    if(p.walk)add('p',t('Airborne solves are a separate diagnostic after 1.6 s and before the first crossing. Original scoring uses 20 ms samples.',
      '腾空子步是额外测量，统计 1.6 秒后至首次过线前的状态。原始评分用 20 毫秒采样。'));
    add('p',t('Pollen Robotics · ','Pollen Robotics · ')).insertAdjacentHTML('beforeend',link(terms,t('Model terms','模型许可'))+' · '+link(fileLink,t('Meshes','网格')));
  }
  return {sync,ready,hide,summary,isOpen:()=>!form.hidden||!$('summary').hidden};
}

export function meter({panel,tr:t}){
  const $$=s=>[...panel.querySelectorAll(s)];
  const tags=$$('.dz-tag'),lanes=$$('.dz-lane'),outputs=$$('.dz-joints output');
  function draw({frame:f,other},meta,j){
    [f,other].forEach((state,i)=>{
      if(!state)return;
      const p=profile(state.trial),tag=tags[i],lane=lanes[i],result=verdict(t,state.summary);
      txt(tag.firstChild,(other?label(t,state.trial,true)+' · ':'')+state.time.toFixed(3)+' s');
      const pulse=Math.hypot(...state.force);
      txt(tag.lastChild,pulse?dirLabel(t,p.direction)+' · '+fmt(pulse,1)+' N':
        result||(!i&&state.sub?'mj_step '+state.sub+'/4':state.state[2]?t('Braking','刹车'):state.time<1?t('Hold','准备'):''));
      tag.dataset.tone=pulse?'push':result?state.summary.passed?'pass':'fail':'';
      lane.dataset.tone=result?state.summary.passed?'pass':'fail':'';
      txt(lane.children[0],result||feet(t,state.support));
      txt(lane.children[1],(p.turn?t('Yaw ','航向 ')+deg(Math.atan2(state.matrix[3],state.matrix[0])).toFixed(1)+'°':
        p.walk?'x '+state.q[0].toFixed(3)+' m':'z '+(state.q[2]*1000).toFixed(1)+' mm'));
      txt(lane.children[2],p.walk&&state.arrival?t('Crossed ','过线 ')+(state.arrival/50).toFixed(2)+' s':
        p.walk?'v '+state.v[0].toFixed(2)+' m/s':t('Tilt ','倾斜 ')+deg(Math.acos(Math.min(1,Math.max(-1,state.matrix[8])))).toFixed(2)+'°');
      txt(lane.children[3],t('L / R ','左 / 右 ')+state.markers[6].toFixed(1)+' / '+state.markers[14].toFixed(1)+' N');
      lane.title=label(t,state.trial)+' · '+(i?t('Move to primary lane','切到主赛道'):t('Inspect score','查看评分'));
    });
    const {target}=draft(f,meta);
    txt(outputs[0],'q '+f.q[j+7].toFixed(3));
    txt(outputs[1],t('Draft ','草稿 ')+(Number.isFinite(target[j])?target[j].toFixed(3):'—'));
    txt(outputs[2],'ctrl '+f.ctrl[j].toFixed(3));
  }
  return {draw};
}
