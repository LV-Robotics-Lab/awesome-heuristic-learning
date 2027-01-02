// One selector for the ring and eight independent trials. Sharing ?q4Mode=...
// preserves the existing Q4 route and the phase, camera and seed controls.
import {acts,through} from './acro.js';

const mini={slit:'Slit',slot:'Slot',gate:'Gate',inverted:'Inverted',forwardRoll:'Fly + roll',roll:'Roll',front:'Front flip',back:'Backflip'};
const normal={slit:94,slot:94,gate:363},reduced={slit:93,slot:93,gate:361};
const landmarks={slit:2193,slot:1754,gate:1438,inverted:2930,forwardRoll:1825,roll:725,front:725,back:725};
const turn=new Set(['翻转','翻入','翻回','横滚','侧翻','穿门','前翻','续翻']);
const stageNames={
  '悬停':['Hover','Hover'],'抬升':['Lift','Lift'],'加速':['Accelerate','Go'],'减速':['Slow down','Ease'],
  '制动':['Brake','Brake'],'穿门':['Cross','Gate'],'回稳':['Settle','Settle'],'翻转':['Turn','Turn'],
  '前翻':['Pitch','Turn'],'侧翻':['Bank','Bank'],'续翻':['Recover','Exit'],'横滚':['Roll','Roll'],
  '翻入':['Invert','Flip'],'翻回':['Rotate back','Exit'],'倒悬':['Hold upside down','Hold'],'倒飞':['Fly inverted','Fly']
};
const title=(p,t,brief)=>t(stageNames[p.name]?.[brief?1:0]||p.name,p.name);
const fmt=(n,d=2)=>Number.isFinite(n)?n.toFixed(d).replace(/^-0(?=\.0+$|$)/,'0'):'—';

export function extraModes(t){
  const full={slit:t('Slit','横缝'),slot:t('Slot','竖缝'),gate:t('Gate','穿门'),inverted:t('Inverted flight','倒飞'),
    forwardRoll:t('Traveling roll','前进横滚'),roll:t('Roll in place','原地横滚'),front:t('Front flip','前空翻'),back:t('Backflip','后空翻')};
  const group=(label,list,tight=false)=>'<optgroup label="'+label+'">'+list.map(mode=>
    '<option value="'+mode+(tight?'-tight':'')+'">'+full[mode]+(through(mode)?' · '+(tight?reduced:normal)[mode]+' mm':'')+'</option>').join('')+'</optgroup>';
  return group(t('Single gate','单门穿越'),acts.filter(through))+
    group(t('Aerobatics','特技飞行'),acts.filter(m=>!through(m)))+
    group(t('Collision checks','缩窄门框对照'),acts.filter(through),true);
}

export function shortMode(value){
  const {mode,tight}=pick(value);
  return (mini[mode]||value)+(through(mode)?' '+(tight?reduced:normal)[mode]:'');
}

export function pick(value){
  const mode=value.replace(/-tight$/,'');
  return {mode,tight:through(mode)&&value!==mode,acro:acts.includes(mode)};
}
export const optionFor=s=>s.mode+(s.acro&&s.tight?'-tight':'');
export const landmark=mode=>landmarks[mode]||2687;
export const pitchMode=mode=>['slit','gate','front','back'].includes(mode);
export function slowPhase(shape,ms){
  const p=shape.phases.find(x=>ms>=x.start&&ms<x.end);
  return !!p&&turn.has(p.name);
}

export function controls(panel,t){
  const $=sel=>panel.querySelector(sel);
  const buttons=Array.from(panel.querySelectorAll('[data-gate]'));
  const camera=$('.q4-cam select'),fit=$('.q4-fit'),jump=$('.q4-min');
  const defaults=['.blurb','.q4-min','.q4-fit','.q4-slow'].map(k=>[$(k),$(k).textContent]);
  const titles=[jump.title,$('.q4-sky canvas').getAttribute('aria-label'),camera.options[1].text,camera.options[2].text];
  let phases=[],acro=false;
  function setUp(shape,s){
    acro=!!shape.acro;
    const mode=shape.mode,gate=through(mode);
    phases=shape.phases||[];
    $('.bench').dataset.exercise=acro?mode:'circuit';
    $('.rv-seek').max=acro?shape.duration:24000;
    $('.q4-gates').style.setProperty('--stages',String(acro?phases.length:16));
    $('.q4-gates').setAttribute('aria-label',acro?t('Flight phases','飞行阶段'):t('Course gates','环形赛道各门'));
    buttons.forEach((b,i)=>{
      const p=phases[i];b.hidden=acro&&!p;
      if(acro&&p){
        b.title=title(p,t,false)+' · '+p.start+'–'+p.end+' ms';
        b.setAttribute('aria-label',b.title);
        const short=document.createElement('span');short.textContent=title(p,t,true);
        const index=document.createElement('i');index.textContent=String(i+1);
        b.replaceChildren(short,index);
      }else b.textContent=String(i+1);
    });
    if(!acro){
      for(const [el,label] of defaults)el.textContent=label;
      [jump.title,,camera.options[1].text,camera.options[2].text]=titles;
      $('.q4-sky canvas').setAttribute('aria-label',titles[1]);fit.title='';
      return;
    }
    camera.options[1].text=gate?titles[2]:t('Axis','轴向');
    camera.options[2].text=t('Wide','全景');
    $('.q4-sky canvas').setAttribute('aria-label',$('.q4-mode').selectedOptions[0].text+' · '+t('Q4 flight simulation','Q4 四旋翼仿真'));
    jump.textContent=gate?t('Near gate','门前'):mode==='inverted'?t('Inverted','倒飞中'):t('Mid-turn','翻转中');
    jump.title=t('Jump to ','跳至 ')+landmark(mode)+' ms';
    if(gate){
      const dimension=s.tight?normal[mode]:reduced[mode];
      fit.textContent=t(s.tight?'Widen':'Narrow',s.tight?'放宽':'缩窄')+' · '+dimension+' mm';
      fit.title=t('Change only the opening. Compare this seed at the same time, up to first contact.',
        '只改变门框开口。同一种子下比较同一时刻，发生接触则停在首次接触。');
    }else{
      fit.textContent=t('Criteria','判据');fit.title=t('Read the original test','查看原始通过条件');
    }
    $('.q4-slow').textContent=t('Slow turns','翻转慢放');
    $('.blurb').textContent=gate?t('Jump near the gate and narrow the opening. The pilot still expects the original size. Select a phase to inspect the actual call, or open the gap to see the two closest surfaces.',
      '跳至门前，再缩小开口。飞控仍按原始门框通行。点选阶段可查看实际调用，点间距可查看最近的两个表面。'):
      mode==='inverted'?t('The motors reverse to hold the craft upside down. Watch the four thrusts change sign during the 2.5 s pass. Select a phase to inspect the controller.',
        '旋翼反转让四旋翼保持倒置。观察 2.5 秒倒飞前后四路推力的正负变化。点击阶段查看飞控调用。'):
      mode==='forwardRoll'?t('A roll must advance over 2 m while keeping forward speed above 3 m/s. The test measures distance during the roll itself. Select a phase to inspect the controller.',
        '横滚期间要求前进超过 2 米，前向速度始终大于 3 米/秒。只统计横滚过程中的距离。点击阶段查看飞控调用。'):
      t('One turn, then a return to hover. The nominal test allows less than 0.1 mm of final position error. Select a phase and compare the same instant from a perturbed start.',
        '翻转一圈后回到悬停。标称测试要求末端位置误差小于 0.1 毫米。点击阶段，再换扰动开局比较同一时刻。');
  }
  function draw(shape,s,ms,contact,verdict,valid,frame,record,showLens,phaseIndex){
    const mode=shape.mode,gate=through(mode);
    const n=phaseIndex??phases.findIndex(p=>ms<=p.end);
    const index=n<0?phases.length-1:n;
    buttons.forEach((b,i)=>{
      if(b.hidden)return;
      b.classList.toggle('q4-through',i<index||!!verdict&&i===index);
      b.classList.toggle('q4-next',i===index&&!verdict);
      b.classList.toggle('q4-strike',i===index&&!!contact);
    });
    const pitch=pitchMode(mode);
    const speed=Math.hypot(...frame.v);
    const verdictText=verdict?(verdict.pass?t('Pass','通过'):t('Fail','未通过'))+' · '+fmt(verdict.positionErrorMm,4)+' mm':'';
    const aperture=gate?fmt((mode==='slit'?shape.height:shape.width)*1000,0)+' mm':'';
    const status=gate?(valid.length?t('Across','已过门'):t('Opening','开口'))+' · '+aperture:
      t('Height ','高度 ')+fmt(frame.p[1],3)+' m';
    const info=gate?(record?t('Min ','最小 ')+fmt(record.mm,3)+' mm'+(record.segment?(showLens?' −':' +'):''):
      t('To gate ','距门 ')+fmt(Math.abs(frame.p[2]))+' m'):
      mode==='forwardRoll'&&verdict?.rollPass?t('Roll ','横滚 ')+fmt(verdict.rollPass.distanceM)+' m':
      mode==='inverted'&&verdict?t('Inverted ','倒飞 ')+fmt(verdict.travel)+' m':
      t('Vertical ','升降 ')+fmt(frame.v[1],2)+' m/s';
    return {door:(index+1)+' · '+title(phases[index],t,false),status:verdictText||status,info,
      rate:pitch?'ωx ':'ωz ',axis:pitch?0:2,angle:(frame.live?'':fmt(360*frame.turns,1)+'° · ')+fmt(speed)+' m/s'};
  }
  return {setUp,draw};
}
