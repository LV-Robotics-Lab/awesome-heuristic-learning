import {pins} from './pins.js';
import {courseGroups} from './courses.js';
import {fixed,near,topIndex} from './guide.js';

export const author='https://hangtianxia.github.io/O1-Heuristic-Learning/';
const source='https://github.com/'+pins.source+'/tree/'+pins.revision;
const link=(label,url,cls='')=>'<a class="upstream '+cls+'" target="_blank" rel="noopener noreferrer" href="'+url+'">'+label+' ↗</a>';
const option=(key,title)=>'<option value="'+key+'">'+title+'</option>';
export function template(t,svg){
  const select=(key,title,options)=>'<select class="o1-'+key+'" aria-label="'+title+'" title="'+title+'" disabled>'+options+'</select>';
  const group=courseGroups.map(([a,b,maps])=>'<optgroup label="'+t(a,b)+'">'+maps.map(([k,en,zh])=>option(k,t(en,zh))).join('')+'</optgroup>').join('');
  const plans=option('test',t('Test window','测试时窗'))+option('edge',t('Course edge','场地边界'))+option('reverse',t('Reverse test','反向测试'))+option('change',t('Speed change','变速测试'));
  const camera=option('track',t('Follow','跟随'))+option('side',t('Side','侧面'))+option('rear',t('Behind','后方'));
  const style=t('1.41 MiB table','1.41 MiB 系数表');
  const ariaCam=t('Drag to orbit O1 and zoom with the wheel','拖动旋转 O1 视角，滚轮缩放');
  const versions=[['trace',t('Live trace','逐行执行')],['guide',t('Explain','讲解')],['raw',t('Original','原始代码')]];
  const motions=[['angle',t('Joint','关节'),'rad'],['goal',t('Target','目标'),'rad'],['force',t('Torque','力矩'),'N·m']];
  return '<div class="bench o1 rv-bench" data-ready="false" data-mode="trace" data-done="false">'+
    '<div class="stage"><div class="stage-head"><strong class="o1-title">O1</strong>'+
      select('course',t('Terrain','地形'),group)+select('plan',t('Stopping rule or comparison','停止条件或实测对比'),plans)+'</div>'+
    '<div class="rv-main"><div class="o1-view"><canvas class="o1-world" aria-label="'+ariaCam+'"></canvas>'+
      '<div class="o1-hud"><output class="o1-time"></output><output class="o1-outcome"></output><output class="o1-used" title="'+t('Speed command used by the policy','策略实际使用的速度指令')+'"></output></div>'+
      '<div class="o1-telemetry"><output></output><output></output><output></output></div>'+
      '<button disabled class="o1-eye" aria-pressed="false" title="'+t('Enlarge depth and joint feedback','放大深度和关节反馈')+'">'+
        '<span></span><canvas width="56" height="28" aria-label="'+t('Depth from the torso','躯干深度图')+'"></canvas>'+
        '<div><small>0</small><i></i><small>2.5 m</small></div></button>'+
      '<div class="o1-camera">'+select('angle',t('Camera','相机'),camera)+
        '<button class="o1-home" aria-label="'+t('Reset camera','重置相机')+'" disabled>⌖</button>'+
        '<button class="o1-rails" aria-pressed="false" disabled>'+t('Rails','侧栏')+'</button></div>'+
      '<div class="o1-diagnose" hidden><div class="o1-detail"></div><canvas width="500" height="104" aria-label="'+t('Current and target angles for all 29 joints','全部 29 关节的当前角和目标角')+'"></canvas></div>'+
      '<div class="o1-end" hidden></div>'+
    '</div>'+
    '<div class="o1-feed">'+
      '<button class="o1-mix" title="'+t('Inspect the strongest active block in the packed table','查看最强中心对应的原始系数块')+'" disabled>'+
        '<span>'+t('Gait centers','步态中心')+' · 108</span><canvas width="198" height="54"></canvas><output>—</output></button>'+
      '<div class="o1-joints">'+select('joint',t('Inspect a joint','选择关节'),'')+
        '<div>'+motions.map(([cls,name,unit])=>'<span class="o1-'+cls+'-read"><small>'+name+' · '+unit+'</small><output>—</output></span>').join('')+'</div></div>'+
      '<button class="o1-coeff" disabled title="'+t('Read the packed feedback coefficients','读取反馈系数原始字节')+'">'+
        '<strong>'+t('Weights','原始系数')+' ↗</strong><small>1.41 MiB</small><output></output></button>'+
    '</div><div class="rv-wait" role="status">'+t('Checking the original O1 files…','正在校验 O1 原始文件…')+'</div></div>'+
    '<div class="measure"><button class="o1-dir" disabled></button><label class="o1-speed">'+
      '<input type="range" min="20" max="40" value="40" aria-label="'+t('Commanded speed','指令速度')+'" disabled><output>0.40 m/s</output></label>'+
      '<label class="o1-friction">μ '+select('mu',t('Friction · resets the simulation','摩擦系数 · 调整后复位'),Array.from({length:11},(_,i)=>option(40+5*i,((40+5*i)/100).toFixed(2))).join(''))+'</label>'+
      '<button class="rv-end" disabled>'+t('Run to end','运行到结束')+svg('right')+'</button></div></div>'+
    '<div class="editor"><div class="editor-head">'+svg('code')+'<strong>'+t('Program','程序')+'</strong>'+
    '<span class="program-size">'+style+'</span><div class="version">'+versions.map(([k,n])=>'<button data-version="'+k+'" disabled>'+n+'</button>').join('')+'</div></div>'+
    '<div class="scrollcode"><div class="listing"></div><div class="rv-guide" hidden></div><div class="rv-raw" hidden>'+
    '<div class="rv-rawbar"><select aria-label="'+t('Original source or table','原始程序或系数表')+'"></select><a>'+t('Open source','打开源码')+' ↗</a></div><pre></pre><div class="o1-matrix" hidden></div></div></div>'+
    '<div class="watch"><span></span><output></output><button class="rv-location" disabled></button></div></div>'+
    '<div class="tools"><button class="toggle" disabled>'+svg('play')+'<span>'+t('Play','运行')+'</span></button>'+
    '<button class="step" disabled>'+svg('step')+'<span>'+t('Step','单步')+'</span></button>'+
    '<button class="reset" disabled>'+svg('reset')+'<span>'+t('Reset','重置')+'</span></button>'+
    '<label class="speed"><select aria-label="'+t('Playback speed or one call at a time','运行速度或逐步调用')+'">'+
      option('trace',t('By call','逐调用'))+[.25,.5,1,2,4].map(x=>option(x,x+'×')).join('')+'</select>'+svg('down')+'</label>'+
    '<div class="o1-review"><button class="o1-prev" disabled>'+svg('left')+'</button><output>—</output>'+
      '<input type="range" aria-label="'+t('Inspect calls in this tick','回看本拍的调用')+'" min="0" max="0" value="0" disabled></div>'+
    '<span class="runstate"></span><button class="enlarge">'+svg('expand')+'</button></div></div>'+
    '<div class="lab-note"><div class="lab-caption"><span class="blurb">'+
      t('Press W or S to walk. Watch the depth map change which leg lifts. The released rules were fitted to demonstrations that are unavailable here.',
      '按住 W 或 S 前后走，观察深度图怎样影响屈膝。控制器由动作示范拟合而来，仓库仅提供拟合结果和训练代码。')+
    '</span></div><span class="references"><button class="notes">'+t('Project details','项目详情')+'</button>'+
      '<button class="upstream check-toggle">'+t('Verification','复现核对')+'</button>'+
      link(t('Author demo','作者演示'),author,'o1-author')+link(t('Source','源码'),source,'original-link')+'</span></div>';
}

export function jointName(j,i,t){
  const code=j.name.replace('_joint',''),words={left:'左',right:'右',waist:'腰',hip:'髋',ankle:'踝',knee:'膝',wrist:'腕',
    elbow:'肘',shoulder:'肩',pitch:'俯仰',roll:'横滚',yaw:'偏航'};
  return String(i).padStart(2,'0')+' · '+t(code.replaceAll('_',' '),code.split('_').map(s=>words[s]).join(''));
}

function drawAll(canvas,frame,data,j,t){
  const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  g.clearRect(0,0,w,h);
  g.fillStyle='#829995';g.fillRect(0,41,w,1);
  for(const [i,m] of data.robot.joints.entries()){
    const x=(i+.5)*w/29;
    const y=v=>Math.max(3,Math.min(80,41-18*v));
    const qr=y(frame.body.q[m.qpos]);
    if(i===j){
      g.fillStyle='#ffffff1f';g.fillRect(x-8,1,16,84);
    }
    g.fillStyle='#7ce2c9';g.fillRect(x-4,41,5,qr-41);
    if(frame.target){
      g.fillStyle='#ff975f';g.fillRect(x-5,y(frame.target[i])-1.5,11,3);
    }
  }
  g.font='14px system-ui';g.fillStyle='#7ce2c9';g.fillText(t('29 joint angles','29 个关节角'),2,h-5);
  g.fillStyle='#ffad76';g.fillText(t('Targets (rad)','目标 (rad)'),140,h-5);
}
export function instruments($,t,data){
  const grid=$('.o1-mix canvas'),g=grid.getContext('2d'),eye=$('.o1-eye canvas');
  const visual=eye.getContext('2d'),picture=visual.createImageData(56,28),hud=[...$('.o1-telemetry').children];
  const palette=['#ffab59','#fff0bc','#6dcbb8','#356687','#172f46'].map(hex=>
    [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
  function depth(obs){
    for(let i=0;i<1568;i++){
      const v=Math.min(4,Math.max(0,obs[768+i]*4)),a=Math.min(3,Math.floor(v)),f=v-a;
      for(let j=0;j<3;j++)picture.data[i*4+j]=palette[a][j]*(1-f)+palette[a+1][j]*f;
      picture.data[i*4+3]=255;
    }
    visual.putImageData(picture,0,0);
  }
  return (frame,index)=>{
    const sensor=frame.next||frame.obs,body=frame.body,record=data.robot.joints[index];
    const transfer=frame.tag==='sense';
    $('.o1-time').textContent=fixed(body.time,3)+' s';
    $('.o1-used').textContent=t('Cmd ','指令 ')+fixed(frame.used??frame.obs[69],2);
    hud[0].textContent='Δx '+fixed(body.q[0]-.2,2)+' m';
    hud[1].textContent='vx '+fixed(body.v[0],2)+' m/s';
    hud[2].textContent='z '+fixed(body.q[2],2)+' m';
    $('.o1-eye span').textContent=transfer?t('Next depth','下拍深度'):t('Depth','深度')+' 56×28';
    depth(sensor);
    const sample=frame.gates||frame.logits;
    const peak=sample?topIndex(sample):null;
    const max=peak==null?1:sample[peak];
    g.clearRect(0,0,198,54);
    for(let k=0;k<108;k++){
      const v=frame.gates?Math.sqrt(frame.gates[k]/max):0;
      const x=k%18*11,y=Math.floor(k/18)*9;
      g.fillStyle=k===peak?'#ff9864':v>0?'rgb('+Math.round(46+89*v)+' '+Math.round(60+166*v)+' '+Math.round(55+138*v)+')':'#354039';
      g.fillRect(x,y,9,7);
    }
    $('.o1-mix output').textContent=peak==null?t('Awaiting policy','等待策略执行'):'#'+peak+
      (frame.gates?' · '+fixed(max*100,1)+'%':t(' · top score',' · 最高分'));
    $('.o1-angle-read output').textContent=fixed(body.q[record.qpos]);
    $('.o1-goal-read output').textContent=fixed(frame.target?.[index]);
    $('.o1-force-read output').textContent=fixed((frame.ctrl||frame.raw)?.[record.actuator],2);
    $('.o1-force-read small').textContent=(frame.tag==='pd'?t('Before PLA','限幅前'):t('Torque','力矩'))+' · N·m';
    $('.o1-coeff output').textContent=t('Contacts ','接触 ')+body.contacts;
    $('.o1-mix').disabled=!frame.gates;
    if(frame.gates)$('.o1-mix').setAttribute('aria-label',t('Inspect center ','查看中心 ')+peak+t(' in the packed table',' 的原始系数'));
    if(!$('.o1-diagnose').hidden){
      $('.o1-detail').textContent=t('Depth patch ','深度区均值 ')+fixed(near(sensor)*2.5)+' m · '+
        t('command ','指令 ')+fixed(sensor[69],2)+' m/s · '+t('assist ','抬膝辅助 ')+
        (frame.latched==null?'—':frame.latched?t('latched off','已锁定关闭'):t('eligible','可触发'));
      drawAll($('.o1-diagnose canvas'),frame,data,index,t);
    }
  };
}
