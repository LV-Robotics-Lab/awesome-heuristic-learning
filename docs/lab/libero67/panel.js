import {tag} from '../program-view/view.js?v=novak1';
import {fmt,vector,phase,request,result,object} from './guide.js';
import {home,source} from './assets.js';

export function update(last,e,c){
  const s={...last,e};
  if(e.t!=null)s.t=e.t;
  if(e.phase)s.phase=e.phase;
  if(e.kind==='init'||e.kind==='initDemo')s.preset=e.preset;
  if(e.view){
    s.frame=e.rgb;
    s.sensor=e.sensor;
    s.next=e.pose;
    if(e.warm===10)s.first=e.rgb;
  }
  if(e.kind==='read'||e.kind==='feed'){
    s.pose=e.pose;s.aim=null;s.delta=null;s.move=null;s.push=null;s.mask=null;
    if(e.settle)s.phase='settle';
  }
  if(e.kind==='ask'||e.kind==='feed'){
    const images=e.rec?e.rgb:c.freeze?s.first:s.frame;
    s.mask=e.mask;
    const stamp=c.freeze?0:e.t;
    if(e.mask&1){s.front=images.front;s.tf=stamp}
    if(e.mask&2){s.wrist=images.wrist;s.tw=stamp}
    s.fresh=!!e.mask;
  }
  if(e.kind==='targets'||e.kind==='cmd'||e.kind==='cmdDemo'){
    s.item=e.item;s.basket=e.basket;s.confidence=e.confidence;
    s.changes=e.changes;s.fallback=e.fallback;s.retries=e.retries;
  }
  if(e.kind==='match'||e.kind==='cross')s.match=e;
  if(e.kind==='gate')s.gate=e;
  if(e.kind==='retry')s.retries=e.number;
  if(e.kind==='servo'){s.aim=e.aim;s.delta=e.delta}
  if(e.move)s.move=e.move;
  if(e.kind==='open'){s.phase='settle';s.settle=e.settled}
  if(e.kind==='force')s.push=e.push;
  if(e.kind==='torque')s.force=e.load;
  if(e.ctrl)s.ctrl=e.ctrl;
  if(e.kind==='check'){s.facts=e.facts;s.ok=e.ok}
  if(e.kind==='after'){
    s.calm=e.calm;s.grabbed=e.grasped;s.lifted=e.lifted;
    s.touch=e.touch;s.events=e.events;
  }
  if(e.last){s.result=e.result;s.report=e.report}
  return s;
}

function paint(canvas,rgb){
  if(canvas.seen===rgb)return;
  canvas.seen=rgb;
  const ctx=canvas.getContext('2d');
  if(!rgb){ctx.clearRect(0,0,256,256);return}
  const image=ctx.createImageData(256,256),out=image.data;
  for(let j=0,i=0;j<out.length;j+=4){
    out[j]=rgb[i++];out[j+1]=rgb[i++];out[j+2]=rgb[i++];out[j+3]=255;
  }
  ctx.putImageData(image,0,0);
}
const gap=x=>x?fmt(1000*(x[7]-x[8]),1)+' mm':'—';
const stamp=t=>t==null?'':' · '+t;

export function panel(api,demo,onPair){
  const {$,all,t}=api,cam=$('.l67-cam'),front=$('.l67-front'),wrist=$('.l67-wrist');
  const eye=$('.l67-eye'),choose=$('.l67-input'),tabs=all('[data-info]'),data=$('.l67-data');
  const orbit={center:[0,0,.085],distance:1.12,yaw:0.48,pitch:.62};
  const history=new Map();
  let state=null,config=null,orbiting=false,policyEye=false,tab='vision',down=null,lastTab=false;
  let sending=false,lastWanted=0,queued=null,lastPose=null,env=null;
  function submit(){
    if(sending||!queued)return;
    sending=true;
    api.check(queued);queued=null;
  }
  function rotate(){
    if(!orbiting||!state?.frame)return;
    lastPose=state.frame.state;
    queued={key:++lastWanted,state:lastPose,orbit};
    submit();
  }
  function showCam(){
    const s=state||{};
    if(eye)eye.setAttribute('aria-pressed',String(orbiting));
    if(choose)choose.setAttribute('aria-pressed',String(policyEye));
    cam.dataset.orbit=String(orbiting);
    if(orbiting){
      if(lastPose!==s.frame?.state)rotate();
    }else{
      lastPose=null;
      paint(front,demo||policyEye?s.front:s.frame?.front);
    }
    paint(wrist,s.wrist);
    const present=demo||policyEye;
    const caption=present?
      t('Front input','正面输入')+stamp(s.tf):
      orbiting?t('Observer · drag','观察视角 · 拖动'):t('Live scene','实时现场')+(s.sensor?' · '+fmt(s.sensor,3)+' s':'');
    $('.l67-hud').textContent=caption;
    $('.l67-wview span').textContent=t('Wrist input','腕部输入')+stamp(s.tw);
    const strong=$('.l67-status strong');
    let now=s.phase==='settle'?(s.settle||0)+'/20':phase(s.phase,t);
    if(s.e?.kind==='home')now=t('Settle','就位');
    if(s.e?.kind==='retry')now=t('Retry','重抓');
    if(s.push)now=t('Move ','推移')+object(s.push.type,t);
    const ok=demo?!!s.result:s.result?.success;
    strong.className=s.result?(ok?'l67-good':'l67-no'):'';
    strong.textContent=s.result?(demo?t('Verified','核验通过'):result(ok,t))+' · '+s.result.steps:
      (s.t!=null?'t '+s.t+' · ':'')+now;
    const requested=s.mask==null?t('Readings','读数'):request(s.mask,t);
    $('.l67-status span').textContent=s.result?(demo?t('Recorded','记录输入'):config.push==='none'?t('Any hit','曾入篮'):t('Strict rule','严格条件')):
      config?.freeze&&s.mask?t('Frame 0','固定首帧'):requested;
    $('.l67-status small').textContent=t('Gap ','开度 ')+gap(s.next&&s.e?.view?s.next:s.pose||s.next);
  }
  function showData(){
    const s=state||{},c=config,e=s.e;
    for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.info===tab));
    const saved=data.scrollTop;
    data.replaceChildren();
    const dl=tag(data,'dl');
    function add(title,value,cls=''){tag(dl,'dt','',title);tag(dl,'dd',cls,value)}
    const text=x=>tag(data,'p','',x);
    const mark=x=>x==null?'—':x?'✓':'×';
    if(tab==='vision'){
      const point=(xy,q)=>vector(xy,100)+' cm · '+fmt(q,3);
      add(t('Cheese XY','奶酪 XY'),point(s.item,s.confidence?.[0]));
      add(t('Basket XY','篮子 XY'),point(s.basket,s.confidence?.[1]));
      if(e&&['match','cross'].includes(e.kind))add(t('Candidate','候选'),point(e.xy,e.score));
      else add(t('Retarget · retry','修正 · 重试'),(s.changes||[0,0]).join(' / ')+' · '+(s.retries||0));
      text(s.fallback?t('Visual fallback. Scores are internal.','已转入视觉备用分支。数值为内部得分。'):
        t('Estimates and scores. Images keep their last requested index.','策略估计和匹配分数。输入图标出最近一次请求时的编号。'));
    }else if(tab==='command'){
      add(t('Action','动作'),vector(s.move,1,2));
      add(t('Tool · cm','末端 · cm'),vector(s.pose?.slice(0,3),100,2));
      add(t('Target · cm','目标 · cm'),vector(s.aim));
      if(demo)add(t('Hand xyzw','手部 xyzw'),vector(s.pose?.slice(3,7),1,3));
      else add('τ · N m',vector(s.ctrl?.slice(0,7)));
      add(t('Gains','原参数'),vector(s.preset,1,2));
      if(!demo)add(t('Finger q · mm','指位 · mm'),vector(s.ctrl?.slice(7),1000));
    }else if(tab==='score'){
      const r=s.result,p=s.report;
      const entry=k=>s.events?.find(v=>v.type===k);
      const cm=k=>{const v=entry(k);return v?.distance==null?'—':fmt(100*v.distance)};
      if(c?.push==='none'){
        add(t('Inside now','当前篮内'),mark(s.ok));
        add(t('Any hit · last 5','曾入篮 · 最后五帧'),mark(r?.hit)+'  /  '+mark(r?.kept));
      }else{
        add(t('Moved · cm','位移 · cm'),t('Cheese ','奶酪 ')+cm('item')+' · '+t('Basket ','篮子 ')+cm('basket'));
        add(t('Push · lift · hit','有效推移 · 提起 · 入篮'),[r?.valid_push,s.lifted,r?.hit??s.ok].map(mark).join('   '));
        add(t('Calm · retreat','稳定 · 撤回'),mark(r?.released)+'   '+mark(r?.withdrew));
        add(t('Touch · gap','接触 · 开度'),(s.touch||['—','—']).join('/')+' · '+gap(s.pose));
        if(s.force)add(t('XY forces · N','水平力 · N'),s.force.map(v=>vector(v.slice(0,2),1,3)).join(' / '));
        if(p)add(t('Held · strict','放妥 · 严格'),mark(p.held)+'   '+mark(p.strict));
      }
      add(t('True cheese XYZ','真实奶酪 XYZ'),vector(s.facts?.[0],100)+' cm');
      add(t('True basket XYZ','真实篮子 XYZ'),vector(s.facts?.[1],100)+' cm');
      text(t('Only the evaluator sees this state.','只有计分器能读取这些物理状态。'));
    }else if(tab==='digest'){
      add(t('Phases · fingers','阶段 · 夹爪'),s.result?t('Exact','完全一致'):'—');
      add(t('Arm values','手臂指令'),s.result?(s.result.exact?t('Exact','完全一致'):t('Non-IPP · 3 decimals','非 IPP · 3 位小数')):'—');
      text(t('The author recorded the requested images and poses. All 217 actions are computed here.','作者记录了所请求的相机图像和位姿。全部 217 个动作在本地重算。'));
      if(s.result)add('SHA-256',s.result.sha256);
    }else if(tab==='pair'&&c){
      function line(frozen){
        const r=history.get([c.j,c.push,frozen].join(':'));
        const label=frozen?t('Frame 0','固定首帧'):t('Live RGB','实时 RGB');
        add(label,r?result(r.success,t)+' · '+r.steps+t(' controls',' 步'):t('No result yet','尚无结果'),
          r?(r.success?'l67-good':'l67-no'):'');
      }
      line(false);line(true);
      const b=tag(data,'button','l67-pair',c.freeze?t('Run live RGB','实跑实时 RGB'):t('Run frozen RGB','实跑冻结首帧'));
      b.disabled=!c;
      b.onclick=onPair;
      text(t('Completed runs in this tab for this layout and push. Both read the live arm.','这里只列本页面同一开局和推移条件下的实跑结果。两者均读实时机械臂。'));
    }else if(tab==='source'){
      function link(url,txt){
        const a=tag(data,'a','',txt);a.href=url;a.rel='noopener noreferrer';a.target='_blank';
        data.append('  ');
      }
      link(home,t('Author','原作'));
      link(source('policy','policy/agent.py'),'agent.py');
      link(source('policy','policy/perception.xz'),t('Visual bank','视觉模板'));
      if(!demo)link(source('libero','libero/libero/bddl_files/libero_object/pick_up_the_cream_cheese_and_place_it_in_the_basket.bddl'),'BDDL');
      text(t('Python 29,959 B + priors 3,019 B + visual templates 34,452 B.','Python 29,959 B + 先验 3,019 B + 视觉模板 34,452 B。'));
      if(env)text('Python '+env.versions[0]+' · NumPy '+env.versions[1]+' · OpenCV '+env.versions[2]);
      if(!demo)text('LIBERO 8f1084e · robosuite 1.4.1 · MuJoCo 3.3.1 · MSAA ×'+env.samples);
    }
    data.scrollTop=saved;
  }
  if(eye)eye.onclick=()=>{
    orbiting=!orbiting;policyEye=false;api.pause();showCam();
  };
  if(choose)choose.onclick=()=>{policyEye=!policyEye;orbiting=false;api.pause();showCam()};
  front.onpointerdown=e=>{
    if(!orbiting)return;
    api.pause();front.setPointerCapture(e.pointerId);down=[e.clientX,e.clientY,orbit.yaw,orbit.pitch];
  };
  front.onpointermove=e=>{
    if(!down||!orbiting)return;
    orbit.yaw=down[2]-(e.clientX-down[0])*.012;
    orbit.pitch=Math.max(.12,Math.min(1.52,down[3]+(e.clientY-down[1])*.011));
    rotate();
  };
  front.onlostpointercapture=()=>{down=null};
  front.onwheel=e=>{
    if(!orbiting)return;
    e.preventDefault();api.pause();
    orbit.distance=Math.max(.4,Math.min(2,orbit.distance*Math.exp(e.deltaY*.001)));
    rotate();
  };
  for(const b of tabs)b.onclick=()=>{
    tab=b.dataset.info;data.scrollTop=0;showData();
  };
  return {
    ready(info){env=info},
    boot(c){
      state=null;config=c;orbiting=policyEye=false;lastPose=null;lastTab=false;
      lastWanted++;queued=null;
      if(tab==='score'||tab==='digest')tab='vision';
    },
    show(s,c){
      state=s;config=c||config;
      if(s?.result&&!lastTab){
        if(!demo)history.set([config.j,config.push,config.freeze].join(':'),s.result);
        if(tab==='vision'){tab=demo?'digest':'score';data.scrollTop=0}
        lastTab=true;
      }
      showCam();showData();
    },
    report({pixels,key}){
      sending=false;
      if(orbiting&&key===lastWanted)paint(front,pixels);
      submit();
    }
  };
}
