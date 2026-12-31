import {xy,pct} from '../pixel/timeline.js';

const angle=([x,y])=>Math.atan2(y,x);
const mapped=([x,y],[u,v],[p,q])=>[x+u*p-v*q,y+u*q+v*p];
const offset=(c,u,s)=>[c[0]+u[0]*s,c[1]+u[1]*s];
const first=([x,y])=>[x,y];

export function historyFor(n){
  const log=[],vision=n===360,hold=n===283;
  let s;
  function accept(packet){
    if(packet.kind==='reset'){
      log.length=0;
      s={issued:0,seq:1,start:0,camera:0,trail:[],skill:'init',n,vision,hold,first:0};
    }
    for(const op of packet.events){
      const {key,data:[a,b,c,d,e,f]}=op;
      s={...s,op};
      if(op.invalid){
        s.skill=key==='clip'||key==='choose'?'invalid':'axisMissing';s.invalid=true;
        if(key==='clip')s.end=packet.end;
      }else if(key==='reset'||key==='step'){
        const {issued,pixels,state:physical,coverage,end,obs,first=0}=packet;
        Object.assign(s,{issued,physical,coverage,end,pixels,latest:obs,first,pose:null,
          trail:[...s.trail.slice(-29),physical.slice(0,2)]});
        if(key==='reset')Object.assign(s,{input:pixels,observation:obs});
        if(key==='step')s.skill=hold&&packet.terminated?'covered':hold&&first?'lost':s.skill;
      }else if(key==='read'){
        if(s.latest.length!==a.length||s.latest.some((v,i)=>v!==a[i]))throw Error('Observation mismatch');
        Object.assign(s,{seq:s.issued+1,start:s.issued?log.length:0,camera:s.issued,observation:a,input:s.pixels,
          evidence:null,pose:null,target:null,proposal:null,direction:null,raw:null,center:null,axis:null,relative:null,need:null,
          angles:null,gates:null,rows:[],selected:null,active:null,skill:vision?'observe':'state'});
      }else if(key==='mask'){
        const m=new Uint8Array(96*96);
        for(const i of a)m[i]=255;
        s.evidence=m;s.skill='mask';
      }else if(key==='center'){
        s.center=a;s.skill='center';
      }else if(key==='moment'){
        s.direction=a;s.raw=b;s.skill='moment';
      }else if(key==='axis'){
        // The direction is a stem axis. The crossbar offset is only for the
        // display, using the pixel-centroid calibration in the author's notes.
        s.axis=a;s.relative=b;
        s.pose=[...offset(s.center,a,-41.46),angle(a)-Math.PI/2];s.skill='axis';
      }else if(key==='need'){
        s.need=a;s.rows=b.map((p,i)=>({i,point:mapped(s.center,s.axis,p),score:a[i]}));s.skill='need';
      }else if(key==='angle'){
        s.angles=a;s.skill='angle';
      }else if(key==='rank'){
        s.gates=c;
        s.rows=s.rows.map((r,i)=>({...r,score:a[i],push:c[i]<14,gap:c[i]}));
        s.selected=b;s.skill='rank';
      }else if(key==='pose'){
        s.center=a;s.axis=b;s.pose=[s.observation[2],s.observation[3],angle(b)];
        s.skill='pose';
      }else if(key==='idle'){
        s.rows=[{i:-1,point:b,score:a,target:b,push:false}];s.skill='idle';
      }else if(key==='candidate'){
        const row={i:a,point:mapped(s.center,s.axis,b),score:c,gap:d,target:e,push:f};
        s.rows=[...s.rows,row];s.active=a;s.skill='score';
      }else if(key==='choose'){
        s.proposal=b;
        s.selected=a;s.active=null;
        s.skill=a<0?'stay':s.rows.find(r=>r.i===a).push?'push':'move';
      }else if(key==='clip'){
        s.target=a;
      }else throw Error('Unexpected control visit '+key);
      log.push(s);
    }
  }
  return {log,accept};
}

export function skill(key,t){
  return ({
    init:t('Ready','就绪'),observe:t('Read RGB','读图'),state:t('Read pose','读状态'),
    mask:t('Find T','分割 T 块'),center:t('Centroid','像素中心'),moment:t('Moments','图像矩'),
    axis:t('Stem axis','辨朝向'),need:t('Distances','计算距离'),angle:t('Turn','计算转角'),
    rank:t('Rank','选点'),pose:t('T frame','局部坐标'),idle:t('Stay option','原地候选'),
    score:t('Test point','评估候选'),stay:t('Stay','保持原位'),push:t('Push','推动'),move:t('Approach','绕近'),
    invalid:t('Invalid XY','指令无效'),axisMissing:t('No axis','朝向无效'),covered:t('Over 95%','已过线'),lost:t('Recover','重新调整')
  })[key]||key;
}

const deg=x=>(x*180/Math.PI).toFixed(2)+'°';
export function describe(op,t,s){
  const {key:k,data:[a,b,c,d,e,f]}=op;
  if(op.invalid){
    const count=s.evidence?.reduce((n,v)=>n+Number(!!v),0);
    const reason={
      center:t('The mask is empty. The program cannot compute a centroid.','掩码为空，程序无法确定质心。'),
      moment:t('There is no usable direction. A zero weighted moment makes the complex power undefined.',
        '没有可辨识的朝向。加权矩为零，复数幂的底数无法计算。'),
      axis:t('Normalizing the undefined direction still gives NaN. No outline can be drawn.',
        '方向无效，归一化后仍为 NaN，无法画出估计轮廓。'),
      need:t('All six projected distances are undefined.','六项投影距离都无效。'),
      angle:t('The relative angles are undefined as well.','相对夹角也无法确定。'),
      rank:t('argmax returned index '+b+' for non-finite scores. It supplies no valid position.',
        'argmax 对非有限分值返回索引 '+b+'，但没有有效的位置。'),
      choose:t('The original play returned a non-finite target.','原版 play 返回了非有限的坐标。'),
      clip:t('Clipping cannot repair this target. Stop before physics. Only '+s.issued+' valid commands were sent.',
        '裁剪后坐标仍无效，在物理推进前停止。实际只下发了 '+s.issued+' 条有效指令。')
    };
    const output=k==='clip'?a.join(' · '):k==='choose'?b.join(' · '):'NaN';
    return [(count==null?'':count+' px · ')+output,reason[k]];
  }
  switch(k){
    case 'reset':return ['#'+a+' · '+(s.vision?'RGB + XY':'5 × f64'),s.vision?t(
      'The policy sees this 96 × 96 frame and the blue disc’s XY. The large board and overlap are for inspection.',
      '策略只读这幅 96 × 96 图像和蓝盘坐标。大图和覆盖率仅供查看。'):s.hold?t(
      'Read the disc and block pose. Run all 300 commands. Only the last overlap decides this test.',
      '读取蓝盘和 T 块位姿。完整执行 300 条指令，最后一次覆盖率决定结果。'):t(
      'Read the blue disc’s XY and the T’s XY and angle. The first overlap above 95% ends the test.',
      '读取蓝盘位置、T 块位置及角度。覆盖率首次严格超过 95% 时结束。')];
    case 'read':return ['#'+s.camera+' · '+xy(first(a)),s.vision?t(
      'play receives fresh pixels with measured disc XY. It gets no T pose. The inset stays on this input until the next call.',
      '调用 play，传入新图像和实测盘坐标，未提供 T 块姿态。小图保留本次输入，直到下次调用。'):t(
      'The inset shows all five numbers passed to play. The angle wraps into [0, 2π). No image enters this policy.',
      '侧栏列出传给 play 的全部五个数值。角度归入 [0, 2π)，策略不读图像。')];
    case 'mask':return [a.length+' px',t(
      'Keep pixels whose largest RGB channel is below 185. Switch to Mask or point at a pixel to inspect it.',
      '保留三个颜色通道最大值低于 185 的像素。可切换到掩码，或点选小图查像素。')];
    case 'center':return [xy(a),t(
      'Scale pixel centres by 16/3 and average them. The orange dot is the resulting centroid in board units.',
      '将像素中心坐标乘以 16/3 后求平均，橙点表示换算到场地上的质心。')];
    case 'moment':return [deg(angle(b)),t(
      'The weighted first moment gives a rough direction. The third moment refines it using the program’s .33 exponent.',
      '先用径向加权矩确定粗方向，再用三阶复数矩和程序中的 .33 次幂细化朝向。')];
    case 'axis':return [deg(angle(a))+' · V '+xy(b),t(
      'Normalize the stem direction. The dashed T uses the author’s 41.46-unit offset for display. V locates the disc in the stem frame.',
      '将竖柄方向归一化。虚线 T 用作者测得的 41.46 单位偏移绘制，V 是盘在局部坐标系的位置。')];
    case 'need':return ['N · '+Math.max(...a).toFixed(2),t(
      'N measures the inward distance each approach point needs. The six entries include a duplicate at the stem, giving five locations.',
      'N 是各候选点需要向内推进的距离。竖柄端点重复一次，六项对应五个位置。')];
    case 'angle':return ['D · '+deg(a.reduce((v,x)=>Math.abs(x)<Math.abs(v)?x:v)),t(
      'Measure the signed angle D from the disc to every approach point about the estimated centre.',
      '以估计质心为中心，求圆盘到每个候选点的带符号夹角 D。')];
    case 'rank':return ['Q'+b+' · '+a[b].toFixed(2)+' · '+t('gap ','间距 ')+c[b].toFixed(2),t(
      'argmax chooses the greatest N/(D²+2). A longer turn reduces the score. Gold marks the selected point.',
      'argmax 选出 N/(D²+2) 最大项，转角越大折扣越大。金圈标出选中的位置。')];
    case 'pose':return [xy(a)+' · '+deg(angle(b)),t(
      'The program approximates the angle with 1j**(0.64t) and shifts 45 units along the stem. The dashed outline shows this approximation.',
      '用 1j**(0.64t) 近似旋转，再沿竖柄平移 45 个单位。虚线轮廓显示这一近似。')];
    case 'idle':return ['−1 · '+xy(b),t(
      'Hold also offers the current disc XY with a score of −1. The tuple with the smallest score wins.',
      '保持版先把当前蓝盘位置作为候选，分值为 −1。最后按元组最小值选择指令。')];
    case 'candidate':return ['Q'+a+' · c '+d.toFixed(3)+' · '+c.toFixed(2)+' · '+xy(e),s.hold?t(
      f?'This contact has c < .06. The program doubles its score and applies the inward term. Two entries test the same stem point.':
        'This contact has c ≥ .06. Keep the base score and aim around the block. Two entries test the same stem point.',
      f?'此项 c < .06，分值加倍，目标加上向内推进项。竖柄端点重复一次。':
        '此项 c ≥ .06，保留原分值，沿块外侧绕行。竖柄端点重复一次。'):t(
      f?'The generator yields a score and XY. This contact has c < .07 so the target includes the inward push term.':
        'The generator yields a score and XY. This contact has c ≥ .07 so the disc approaches around the T.',
      f?'生成器交出一项分值和坐标。此项 c < .07，目标加上向内推进项。':
        '生成器交出一项分值和坐标。此项 c ≥ .07，沿 T 块外围接近。')];
    case 'choose':return [(a<0?t('Stay','原位'):'Q'+a)+' · '+xy(b),s.vision?t(
      'Return the selected XY. Only a disc inside the 14-unit approach gate triggers the inward push. Blue-to-orange shows the intended move.',
      '返回选中的坐标。盘进入半径 14 的接近区才向内推。蓝盘到橙色标记是本次意图。'):a<0?t(
      'The stay tuple won. The target is the measured disc position. Momentum and contacts can still change the scene.',
      '原地候选胜出，目标就是实测盘位置。惯性和碰撞仍可能改变场景。'):t(
      'Python’s tuple minimum chooses the lowest score, breaking ties by target X then Y. The selected point is gold.',
      'Python 按元组选最小分值，平分时再比目标横坐标和纵坐标。金圈标出选中的位置。')];
    case 'clip':return [xy(a),t(
      'Cast both coordinates to float32 and clip to [0, 512]. The orange cross is this command. Physics has not advanced yet.',
      '转为 float32，并将坐标限制在 [0, 512]。橙色十字是本次真实指令，此时物理还没推进。')];
    case 'step':return [pct(b)+' · '+s.issued+'/300 · '+s.physical[10]+t(' contacts',' 接触点'),s.hold?
      s.end?t((s.first?'First above 95% at step '+s.first+'. ':'No step exceeded 95%. ')+
        'Final overlap '+pct(b)+(s.end.success?' passes the last-step test.':' falls short of the last-step rule.'),
        (s.first?'第 '+s.first+' 步首次超过 95%。':'全程未超过 95%。')+
        '第 300 步覆盖率 '+pct(b)+(s.end.success?'，通过保持测试。':'，未通过保持测试。')):t(
        'Ten Chipmunk contact steps advance 0.1 s. Keep acting through step 300, even after crossing 95%.',
        '十次接触求解推进 0.1 秒。即使覆盖率超过 95%，也继续控制到第 300 步。'):
      t('Ten contact steps advance 0.1 s. Coverage strictly above 95% within 300 commands ends the task.',
        '十个接触步推进 0.1 秒。300 条指令内严格超过 95% 即终止。')];
    default:throw Error(k);
  }
}
