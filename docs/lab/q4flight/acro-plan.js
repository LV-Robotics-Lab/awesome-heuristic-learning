import {tag} from '../program-view/view.js?v=survey4';

// The values come from the author's preflight probes in the worker. A row
// contains the measured miss plus the updated parameters for the next try.
export function showPlan(parent,plan,t,readSource){
  if(!plan)return;
  const speed=t('Speed','速度')+' m/s',height=t('Lift','抬升'),
    speedY=t('Rise','升降')+' m/s',cross=t('Miss','偏差')+' mm';
  const turn=[['Δy mm',speedY,height,t('Catch','制动')],[1000,1,1,1]];
  const labels={
    turn:[t('Turn entry','正立翻转'),'controller',160,...turn],
    exit:[t('Inverted recovery','倒置翻回'),'controller',160,...turn],
    gate:[t('Approach speed','进门速度'),'gate',46,[cross,speed],[1000,1]],
    slot:[t('Vertical slot','竖缝进近'),'slot',44,['z mm',speedY,speed,height,'vx m/s','x m','↑ m'],[1000,1,1,1,1,1,1]],
    slit:[t('Horizontal slit','横缝进近'),'slit',43,['z mm',speedY,speed,height,'↑ m'],[1000,1,1,1,1]]
  };
  const trials=Object.entries(plan);
  if(!trials.length)return;
  const block=tag(parent,'details','q4-plan');
  const count=trials.reduce((sum,[,rows])=>sum+rows.length,0);
  tag(block,'summary','',t('Preflight trials','起飞前试算')+' · '+count);
  tag(block,'p','',t('Each row is a test flight in the program’s own aircraft model. The left columns show the miss. The remaining columns show the updated settings. The actual flight uses MuJoCo.',
    '每行都是程序用自带飞行模型做的一次试算。左侧是实测偏差，后面是据此修正的参数。正式飞行由 MuJoCo 推进。'));
  for(const [key,rows] of trials){
    const [name,file,n,columns,units]=labels[key];
    const jump=tag(block,'button','q4-read',name+' · '+file+'.ts L'+n+' ↗');
    jump.onclick=()=>readSource('src/sim/'+file+'.ts',n);
    const scroll=tag(block,'div','q4-plan-scroll');
    scroll.tabIndex=0;
    const table=tag(scroll,'table');
    table.setAttribute('aria-label',name);
    const header=tag(tag(table,'thead'),'tr');
    for(const col of ['#',...columns])tag(header,'th','',col).scope='col';
    const body=tag(table,'tbody');
    rows.forEach((values,i)=>{
      const row=tag(body,'tr');
      tag(row,'th','',String(i+1)).scope='row';
      values.forEach((v,j)=>{
        const x=v*units[j];
        const text=Math.abs(x)>0&&Math.abs(x)<.00005?x.toExponential(1):x.toFixed(4);
        tag(row,'td',j<(key==='gate'?1:2)?'q4-miss':'',text).title=String(x);
      });
    });
  }
  if(plan.slit||plan.slot)tag(block,'p','',t('The launch plan is cached. ↑ is the climb in meters. The flight starts fresh on every reset.',
    '进近方案只需试算一次。↑ 表示爬升量，单位为米。重置后飞行重新开始。'));
}
