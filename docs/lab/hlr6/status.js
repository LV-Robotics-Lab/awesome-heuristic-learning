const mm=x=>x.toFixed(1);
const secs=k=>(k*.002).toFixed(3)+' s';
const stage={
  approach:['Approach','接近'],recover:['Regrasp','重抓'],move:['Move','移动'],
  turn:['Turn','转动'],done:['Settle','静置']
};
const item=(task,i,t)=>task==='marker'?t('Marker '+(i+1),'第 '+(i+1)+' 支笔'):
  task==='cube'?t('Cube','方块'):task==='pods'?t('Earbud','耳机'):'JEPA'[i];
const camera=(v,t)=>t(...[
  ['Overhead','全景俯拍'],['Left marker','左笔特写'],['Right marker','右笔特写'],
  ['Earbud','耳机特写'],['Charging case','盒子特写'],['Cube','方块特写']
][v]);
function pose([x,y,a]){
  return mm(x)+', '+mm(y)+' mm · '+(a*180/Math.PI).toFixed(1)+'°';
}

export function status(p,d,t){
  const {line:n,task,mode}=p,[a,b,c]=p.active||[];
  const batch=t('Batch ','指令包 ')+(p.packet+1);
  if(d.score){
    const r=d.score;
    return [t('This run · ','本局 · ')+p.verdict,
      (r.push_mm!=null?t('Push ','推移 ')+r.push_mm+' mm · ':'')+
      (r.max_error_mm!=null?t('Error ','偏差 ')+r.max_error_mm+' mm · ':'')+r.seconds.toFixed(3)+' s'];
  }
  if(mode==='ready')return [t('Waiting for frame 1','等待第 1 张图'),t('Original seed ','原始种子 ')+p.seed];
  if(p.impulse?.age<=180){
    const {i,placed,age,force}=p.impulse;
    return [t(placed?'Push after placement':'Push during approach',placed?'推开已放字母':'接近时推移')+' · '+'JEPA'[i],
      d.push?force.map(x=>x.toFixed(3)).join(', ')+' N · '+age+' / 55':
      t('Measuring displacement ','测量位移 ')+age+' / 180'];
  }
  if(mode==='vision'){
    if(n===238||n===239||n===240||n===245||n===246){
      const name=p.sceneClass===0?t('Letters','字母'):p.sceneClass===2?t('Markers','笔'):
        p.sceneClass===3?t('Earbud','耳机'):t('Cube','方块');
      return [t('Class ','类别 ')+p.sceneClass+' · '+name,
        t('Tests evaluated ','实际判据 ')+p.features.map(x=>Number(x.toFixed(2))).join(' · ')];
    }
    if(n===170)return [t('Ask for view ','请求视图 ')+a,camera(a,t)];
    if(n===157&&a>=6)return [t('Receive batch ','接收指令包 ')+(p.packet+1),a+t(' rows',' 行')+' · '+secs(a)];
    if(n===159||n===236||n===237||n===210)return [
      (p.stale?t('Held','旧帧'):t('Received','已收到'))+' · '+camera(p.view,t),
      'RGB '+p.origin+' · 384² · '+secs(p.views[p.origin-1].tick)
    ];
    if(n===183||n===184||n===185||n===186)return [t('Find colour regions','提取彩色区域'),
      p.regions+t(' components · ΔRGB > 22',' 个区域 · 通道差 > 22')];
    if(n>=188&&n<=197)return [t('Outline ','轮廓 ')+(p.component+1)+' / 4 · '+p.area+' px',
      n===196?t('Fit ','匹配 ')+'JEPA'[b]+' · '+t('cost ','代价 ')+mm(c):
        t('Test each letter template','逐一匹配字母模板')];
    if(n===199)return [t('Region ','区域 ')+(a+1)+' → '+'JEPA'[b],t('Cost ','代价 ')+mm(c)];
    if(n===200)return [t('Refine ','精拟合 ')+'JEPA'[a],pose(b)];
    if(n===201)return [t('Four letters located','已定位四个字母'),t('View the fitted centres','查看拟合中心')];
    if(n===266||n===267){
      const x=p.comparison;
      return [(n===267?t('Correct model','修正预演'):t('Check centre','核对中心'))+' · '+'JEPA'[x.id],
        x.mm.toFixed(2)+(x.correct?' > ':' ≤ ')+p.threshold+' mm · '+(x.correct?t('correct','修正'):t('keep','保留'))];
    }
    if(n>=216&&n<=224)return [camera(p.view,t),p.area+' px · '+t('green mask','绿通道分割')];
    if(n>=226&&n<=234){
      const sigma=n===234?null:p.blur;
      return [t('Align ','对齐 ')+camera(p.view,t)+(sigma?' · σ '+sigma:''),
        n===231?'Δ '+pose(a):pose(p.estimates[0])];
    }
    if(n>=247&&n<=255)return [t('Set predicted poses','写入预演位姿'),batch+' · '+(p.letters?'J E P A':camera(p.view,t))];
    return [t('Fit the view','拟合视图'),(p.view==null?'':camera(p.view,t)+' · ')+'RGB '+p.views.length];
  }
  if(mode==='model'){
    if(n===93&&p.adjustments&&a)return [t('Outer slot · E','外侧槽位 · E'),t('Move grip −32 mm in y','抓点沿 y 偏移 −32 毫米')];
    if(n===111&&p.active?.[3]>0)return [t('Final regrasp · ','末尾重抓 · ')+item(task,p.subject,t),
      p.threshold===12?t('R6b · approach for a photo','R6b · 先靠近拍照'):t('R6 · recover directly','R6 · 直接恢复')];
    if(n===113&&p.retry)return [(p.retry.repeat?t('Replan · ','重新接近 · '):t('Continue · ','继续 · '))+item(task,p.retry.i,t),
      mm(p.retry.error)+(p.retry.repeat?' > ':' ≤ ')+'8 mm'];
    if(n===263||n===269)return [t('Send batch ','发送指令包 ')+(p.packet+1),a+t(' rows',' 行')+' · '+secs(a)];
    if(n>=45&&n<=51&&p.solution)return [t('Solve wrist pose','求解腕部位姿'),
      t('Cost ','代价 ')+p.solution.cost.toExponential(2)+' · '+p.solution.nfev+t(' evaluations',' 次求值')];
    const m=p.plan;
    return [t('Predict · ','预演 · ')+item(task,p.subject??p.item,t),
      (m?t(...stage[m.phase])+' · ':'')+batch+' · '+Math.max(0,p.model-p.arena)+t(' steps ahead',' 拍超前')];
  }
  if(task==='cube'&&p.phase==='turn')return [t('Two-hand turn','双臂转动'),t('Contact bits ','接触位 ')+p.maskBits.join(' · ')];
  if(p.phase==='done')return [t('Check release and rest','检查松爪及静置'),p.stable+' / 175 · '+secs(p.stable)];
  const motion=t(...stage[p.phase])+' · '+item(task,p.item,t);
  const queue=p.queued+t(' queued',' 拍待执行');
  const correction=p.correction;
  if(correction&&p.arena-correction.tick<760)return [motion,
    t('Model Δ ','模型偏差 ')+'JEPA'[correction.i]+' '+mm(correction.mm)+' mm · '+queue];
  return [motion,queue+' · '+p.picked[p.item]+t(' grip steps',' 拍双指夹持')];
}
