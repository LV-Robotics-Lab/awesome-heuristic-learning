// The same wrist points as the top view, projected into a vertical slice
// along the closing direction. The side view never enters the solver.
import {inspection as contactView} from '../nerone/inspection.js';
import {project} from '../nerone/projection.js';

function section(canvas,cloud,q,t){
  const {xy,regions}=project(cloud,q),g=canvas.getContext('2d');
  const left=q.ends[0],right=q.ends[1],mid=(left+right)/2;
  const h=1000*q.height,tip=1000*q.z;
  const k=Math.min(540/(q.gap*1000+18),140/(h+3)),y=z=>188-k*z,x=u=>345+k*(u-mid);
  g.fillStyle='#15201b';g.fillRect(0,0,690,220);
  g.fillStyle='#34443d';g.fillRect(0,188,690,2);
  for(let i=0;i<regions.length;i++){
    if(Math.abs(xy[2*i+1]-q.offset)>=10)continue;
    g.fillStyle=regions[i]&2?'#fda064':regions[i]&4?'#60dbcb':'#b7cac691';
    g.fillRect(x(xy[2*i])-2,y(cloud[3*i+2]*1000)-2,4,4);
  }
  for(const side of [-1,1]){
    const jaw=x(mid+side*q.gap*500);
    g.fillStyle=side<0?'#fda064':'#60dbcb';g.fillRect(jaw,0,side*12,y(tip));
  }
  g.fillStyle='#f3ebc4';g.fillRect(64,y(h),2,k*(h-tip));
  for(const z of [h,tip])g.fillRect(54,y(z)-1,22,2);
  g.font='23px system-ui';g.textAlign='center';
  g.fillText(t('Reach ','下探 ')+(h-tip).toFixed(1)+' mm',345,215);
}

export function inspection(bench,t,options,start,name){
  const golf=options.rule===20;
  const restart=(key,n,cue)=>start(key,n===2?(golf?13:20):n,cue);
  const view=contactView(bench,t,options,restart,false,name);
  const wrap=bench.nextElementSibling,chart=wrap.querySelector('.one-chart');
  const answer=wrap.querySelector('.one-answer');
  wrap.querySelector('.one-actions button').textContent=golf?t('Try 24 B','试用 24 B'):t('Try 20 B','试用 20 B');
  const side=document.createElement('canvas');
  side.width=690;side.height=220;side.hidden=true;
  side.style.cssText='display:block;width:100%;border-radius:8px;margin-top:6px';
  side.setAttribute('aria-label',t('Side view of the proposed open jaws and wrist points','夹爪预开口与腕部点云的侧视图'));
  const group=document.createElement('div');group.style.minWidth=0;
  chart.replaceWith(group);group.append(chart,side);
  wrap.querySelector('.one-data p').textContent=t(
    'The white ring marks the height-weighted center. Tap to zoom. The side view shows points within 10 mm of the closing line and the proposed opening.',
    '白圈标出按高度三次方加权的中心。点击放大。侧视图显示夹取线两侧 10 毫米内的点和拟定开口。');
  let cloud,token;
  return {paint(a,reset){
    view.paint(a,reset);
    if(reset){cloud=token=null;side.hidden=true}
    if(a.cloud)cloud=a.cloud;
    const q=a.offer;
    if(!q||!cloud){
      if(golf)answer.textContent=t('Minimize q / d on the shortlist','候选中选择 q / d 最小的一组');
      return;
    }
    const stamp=[q.scan,q.index,...q.xy,a.reviewing].join('/');
    if(stamp===token&&!a.cloud)return;
    token=stamp;side.hidden=false;
    section(side,cloud,q,t);
    if(golf)answer.textContent='q = '+q.base.toFixed(2)+' · d = '+(q.depth*1000).toFixed(2)+' mm · q / d = '+q.cost.toFixed(1)+t(' (d in m)','（d 换算为米）');
  }};
}
