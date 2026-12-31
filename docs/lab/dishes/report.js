const fmt=(v,k=2)=>Number.isFinite(v)?v.toFixed(k):'—';
const pair=r=>[r?.grip??'–',r?.release??'–'].join(' / ');
function add(root,type,text){
  const element=document.createElement(type);
  if(text!==undefined)element.textContent=text;
  root.append(element);return element;
}
export function report(box,info,native,t){
  const csv=info.sources['results/release.csv'].trim().split(/\r?\n/);
  const keys=csv.shift().split(',');
  const rows=csv.map(line=>{
    const a=line.split(','),read=k=>Number(a[keys.indexOf(k)]);
    return {grip:read('first_grip'),release:read('separated_step'),later:read('num_later_contacts'),
            visible:read('visible_at_release'),removal:read('removed_before_rinse_pct')};
  });
  const interventions=JSON.parse(info.sources['results/controls.json']);
  const result=JSON.parse(info.sources['results/audit.json']);
  const authored=JSON.parse(info.sources['results/independent.json']);
  const head=box.querySelector('strong'),body=box.querySelector('article');
  function table(cols){
    const wrap=add(body,'div'),tbl=add(wrap,'table'),th=add(add(tbl,'thead'),'tr');
    cols.forEach(c=>add(th,'th',c));
    const data=add(tbl,'tbody');
    return (cells,hot)=>{
      const tr=add(data,'tr');if(hot)tr.className='marked';
      cells.forEach(c=>add(tr,'td',c));
    };
  }
  const labels=[t('Metric','指标'),t('Author','作者'),t('Native','本机原生'),t('This run','当前运行')];
  return frame=>{
    const {data:f}=frame;
    body.replaceChildren();
    if(f.mode==='both'){
      head.textContent=t('Release and landing checks','离手与落槽核对');
      const end=f.done,live=f.ledger;
      const total=(a,key)=>a.filter(r=>r[key]!=null).length;
      const has=(a,key)=>a.filter(r=>r[key]>0).length;
      const stats=table(labels);
      stats([t('Steps','积分步数'),authored.steps,native.steps,f.n]);
      stats([t('Released','已离手'),total(rows,'release'),total(native.rows,'release'),total(live,'release')]);
      stats([t('Touched again','再接触盘数'),has(rows,'later'),has(native.rows,'later'),has(live,'later')]);
      stats([t('Visible stain','可见残留盘数'),has(rows,'visible'),has(native.rows,'visible'),has(live,'visible')]);
      stats([t('Final rear bin','最终在后槽'),result.landed,native.rear,end?live.filter(a=>a.rear).length:'…']);
      add(body,'p',t('The author reports all 19 in the rear bin. Pairs show the first unsupported pinch and the start of ten contact-free ticks, indexed from 0. Orange rows differ from the published timing or outcome.',
        '作者报告 19 只都在后槽。每组数字分别是首次无支撑夹持、连续十拍无接触的起拍，步号从 0 开始。橙行表示实测时刻或结果与发表值不同。'));
      const log=table(['#',...labels.slice(1),t('Later','再触'),t('Visible','残留'),t('Rear','后槽')]);
      for(const [i,r] of live.entries()){
        const a=rows[i],base=native.rows[i];
        const mismatch=r.release!=null&&(r.release!==a.release||r.grip!==a.grip||r.later||r.visible);
        log([i+1,pair(a),pair(base),pair(r),r.later??'–',r.visible??'–',end?(r.rear?'✓':'×'):'…'],
            mismatch||(end&&(!r.rear||r.release==null)));
      }
      add(body,'p',t('Last columns are live. Later counts steps with geometric contact after release, including zero load. Visible counts cells with a residual of ≥0.5 on a 0–255 scale at release. A dash means no qualifying event yet. The final plate centre determines the bin.',
        '后三列只看当前运行。再触统计离手后有几何接触的步数，含零载荷。残留数为离手时 0–255 灰度上不小于 0.5 的网格数。短横线表示未测到相应事件。后槽以终点盘心判定。'));
    }else{
      head.textContent=t('First dish · intervention','首盘干预对照');
      const key='park_'+f.mode,b=interventions[key],n=native.controls[key];
      const stats=table(labels);
      stats([t('Steps','积分步数'),1201,1201,f.n]);
      for(const [k,title,d] of [
        ['peak_mm',t('Rise · mm','升高 · mm'),2],['rear_mm',t('Peak y · mm','最大 y · mm'),2],
        ['sliding_contacts',t('Sliding hits','滑动接触数'),0],['max_hand_N',t('Hand peak · N','手部峰值 · N'),2],
        ['opposed_ms',t('Pinch · ms','双向夹持 · ms'),2]
      ])stats([title,fmt(b[k],d),fmt(n[k],d),fmt(f.control[k],d)]);
      add(body,'p',t('The comparison lasts 1,201 ticks including the lead-in. Parking an arm fixes its joint targets. The motors remain on. Raising the sponge changes the right-arm reference during the lead-in. This short test stops before the landing verdict.',
        '首盘对照含准备阶段，共 1,201 拍。停放手臂只固定关节目标，电机仍然工作。抬起海绵会在准备阶段改变右臂目标。这项短测在末态落槽判定前结束。'));
    }
    add(body,'p',t('Both runtimes use MuJoCo 3.3.1. Differences in inverse kinematics and contact numerics can accumulate. The author’s zero-error test repeats their own build.',
      '两次复测均为 MuJoCo 3.3.1。逆解与接触计算的细小差异可能累积。作者的零误差结果来自同一构建内部的复测。'));
    add(body,'code','Python · '+native.environment.python+' / '+info.versions.python+'   NumPy · '+native.environment.numpy+' / '+info.versions.numpy+'   SciPy · '+native.environment.scipy+' / '+info.versions.scipy);
    if(f.done)add(body,'code','SHA-256 · τ · '+f.sha256.torques);
    body.scrollTop=0;
  };
}
