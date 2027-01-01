import {tag} from '../program-view/view.js';
import {format as f,foot,laneName} from './ui.js';

export function cards(host,t){
  const close=()=>{host.hidden=true};
  const title=s=>{
    host.hidden=false;host.replaceChildren();
    const bar=tag(host,'header');
    tag(bar,'strong','',s);
    const exit=tag(bar,'button','',t('Close','关闭')+' ×');
    exit.onclick=close;exit.focus({preventScroll:true});
    host.scrollTop=0;
  };
  const note=text=>tag(host,'p','',text);
  function grid(labels,values){
    const table=tag(host,'table');
    const head=tag(table,'thead'),line=tag(head,'tr');
    for(const label of labels)tag(line,'th','',label);
    const body=tag(table,'tbody');
    for(const value of values){
      const tr=tag(body,'tr');
      for(const x of value)tag(tr,'td','',x);
    }
  }
  const vector=(a,n)=>a.map(x=>f(x,n)).join(' / ');
  const names=[0,1].map(i=>laneName(t,i));
  return {
    close,
    start(info,index){
      title(t('Paired initial state','对照初始条件'));
      note(index?t('NumPy seed 294731 generates three held-out starts. Both controllers get this pose and velocity.',
        '使用 NumPy 种子 294731 生成三组留出条件。两台机器人使用完全相同的姿态与速度。'):
        t('This neutral state also appeared in the search. Select one of the three held-out starts for a different attitude and velocity.',
          '标准初态也用于参数搜索。可选另三组留出初态，改变初始姿态和速度。'));
      if(info){
        const s=info.starts[index];
        grid([s.name,'X / Y / Z'],[
          [t('Pelvis · m','骨盆 · m'),vector(info.origin,3)],
          [t('Euler · °','欧拉角 · °'),vector(s.rpy_deg,4)],
          [t('Velocity · m/s','线速度 · m/s'),vector(s.velocity.slice(0,3),5)],
          [t('Angular · rad/s','角速度 · rad/s'),vector(s.velocity.slice(3),5)]]);
      }else note(t('Load both controllers to generate the initial state.','加载两版控制器后生成初始状态。'));
      note(t('The 29 joints start in the same neutral pose. Both receive a 0.52 m/s command at 1.2 s. Contact feedback is enabled only in the tuned controller.',
        '29 个关节从相同中立位出发。两版都在 1.2 秒收到 0.52 米每秒的指令，只有调参版让脚底载荷参与步态控制。'));
    },
    score(pair,timeline,tick,side){
      title(t('Walking test','行走判定'));
      const m=pair.map(x=>x.report?JSON.parse(x.report):null);
      const policies=pair.map((x,i)=>m[i]?.metrics);
      const row=(test,key,scale,unit,n)=>[test,...policies.map(x=>x?f(x[key]*scale,n)+unit:'–')];
      grid([f(pair[side].time,3)+' s',...names],[
        [t('Verdict','结论'),...m.map(z=>z?z.passed?t('Pass','通过'):t('Fail','未通过'):t('Pending','未结束'))],
        [t('Forward ≥ 1 m','前进 ≥ 1 m'),...pair.map(x=>f(x.dx,3)+' m')],
        [t('Landings','合格落脚'),...pair.map(x=>x.count)],
        [t('Switches ≥ 6','换步 ≥ 6'),...pair.map(x=>x.swaps)],
        [t('Mean slip ≤ 7.5 cm/s','平均滑速 ≤ 7.5 cm/s'),...policies.map(x=>x?f(100*x.slip_speed_mps,2):'–')],
        row(t('Stance ≤ 7.5 cm','单次滑移 ≤ 7.5 cm'),'max_stance_slip_m',100,'',2),
        [t('Slip / travel ≤ 45%','滑移 / 进距 ≤ 45%'),...pair.map(x=>x.dx>0?f(100*x.slipTotal/x.dx,1)+'%':'–')],
        row(t('Peak tilt','最大倾角'),'peak_tilt_deg',1,'°',2)
      ]);
      note(t('Both must stay upright for 10 s. The judge checks for a pelvis below 48 cm, a tilt over 60° or forbidden contact. The first accepted landing sets the side. A switch requires a later accepted landing on the opposite foot.',
        '需保持站立 10 秒。骨盆低于 48 厘米、倾斜超过 60 度或发生禁止的接触，均视为跌倒。首次合格落脚确定起始侧，下一次由另一脚合格落地才算换步。'));
      let k=tick;
      while(k>0&&!timeline[k][side].feet.some(x=>x[5]||x[6]||x[7]))k--;
      if(k>0){
        const leg=timeline[k][side].feet.findIndex(x=>x[5]||x[6]||x[7]);
        this.contact(timeline[k][side],side,leg,false);
      }
    },
    contact(state,side,i,open=true){
      const [loaded,lift,air,advance,hold,past,pending]=state.feet[i];
      const words=past?t('Counted','合格'):pending?t('Waiting for support','等待稳定承重'):t('Rejected','不合格');
      const label=names[side]+' · '+foot(t,i)+' · '+words;
      if(open)title(label);else tag(host,'strong','',label);
      const compare=(x,min,unit,n)=>[f(x,n)+unit,(x>=min?'✓ ':'')+'≥ '+min+unit];
      grid([f(state.time-.002,3)+' s',t('Measured','实测'),t('Required','要求')],[
        [t('Sole load','脚底载荷'),...compare(state.force[i],15,' N',1)],
        [t('Time in air','腾空时间'),...compare(air*1000,70,' ms',0)],
        [t('Ankle lift','抬脚高度'),...compare(lift*1000,25,' mm',1)],
        [t('Forward swing','前摆距离'),...compare(advance*1000,35,' mm',1)],
        [t('Confirmed support','持续承重'),...compare(hold*1000,35,' ms',0)]
      ]);
      note(t('The foot needs previous support. A touchdown that misses any swing criterion never starts the hold timer. The 35 ms hold is first testable at 36 ms with 2 ms steps.',
        '这只脚须先有过支撑。任一摆动条件不合格就不会启动承重计时。仿真每拍 2 毫秒，35 毫秒的阈值最早在 36 毫秒确认。'));
    }
  };
}
