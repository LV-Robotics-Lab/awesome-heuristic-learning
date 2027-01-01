import {lab,vmRoot} from './options.js';
import {inputs} from './inputs.js';
import {vm} from './vm.js';
import {set,num,pose,sec,url,fileLink} from './reader.js';
import {validationHash} from '../inputs.js?v=dex';
import {wideModel} from '../thick.js';

const each=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const vector=(a,n=5)=>a?a.map(x=>num(x,n)).join('  '):'—';
const on=b=>b==null?'—':b?'✓':'×';
const wrap=i=>(i%48+48)%48;
const mark=f=>Math.max(1,Math.min(99,50-26*f))+'%';
const header=(t,alt)=>`<div class="pp-legend">${each(8,i=>'<span data-p="'+i+'">'+pose(i)+'</span>')}</div>
  <div class="pp-clock"><span>${alt?'365 B':t('8 poses','八姿')}</span><div>${each(48,()=>'<i></i>')}</div></div>
  <div class="pp-clock"><span>${alt?'Noesis':t('Active','当前')}</span><div>${each(48,()=>'<i></i>')}</div></div>
  <div class="pp-scrub"><button type="button" aria-pressed="true">${t('Live','跟随')}</button>
    <input type="range" aria-label="${t('Inspect loop tick','查看循环中的一拍')}" min="0" max="47" value="0" disabled>
    <output></output></div>
  <samp class="pp-pick">—</samp>`;

function decision(task,block,cfg,t){
  const get=s=>block.querySelector(s);
  const slider=get('.pp-scrub input'),live=get('.pp-scrub button');
  const rows=[...block.querySelectorAll('.pp-clock')].map(line=>[...line.querySelectorAll('i')]);
  let pair,now,user=false,last=-1;
  function update(){
    const r=now;
    if(!r)return;
    const display=cfg.seven?r.loop:r.vm?.rows,base=cfg.seven?r.baseline:r.refLoop;
    slider.disabled=!r.ready;
    const future=cfg.seven&&!user&&(!r.actual||r.actual.tick<r.split);
    if(!user)slider.value=!future&&r.actual?wrap(r.actual.tick-r.split):0;
    const i=Number(slider.value);
    const key=i+'/'+future;
    if(now.ready&&last===key)return;
    last=now.ready?key:-1;
    const seen=r.ready?[base[i],display[i]]:[];
    const caption=r.ready?(future?t('Next','预览'):i+'/47'):'—';
    set(get('.pp-scrub output'),caption);
    for(const [j,children] of rows.entries()){
      const a=j===0?base:display;
      for(const [n,el] of children.entries()){
        if(a){
          if(el.dataset.p!==String(a[n]))el.dataset.p=a[n];
          el.title=n+' · '+pose(a[n]);
        }else{
          delete el.dataset.p;el.removeAttribute('title');
        }
        el.classList.toggle('pp-current',n===i&&r.ready&&!future);
        el.classList.toggle('pp-other',!!base&&!!display&&base[n]!==display[n]);
      }
    }
    if(!r.ready){set(get('.pp-pick'),'—');return}
    let j=0,max=-1;
    const value=(p,m)=>task.weights[m*8+p]*.014;
    for(let m=0;m<22;m++){
      const delta=Math.abs(value(seen[1],m)-value(seen[0],m));
      if(delta>max){j=m;max=delta}
    }
    const label=seen[0]===seen[1]?pose(seen[0])+' = '+pose(seen[1]):seen.map(pose).join(' → ');
    set(get('.pp-pick'),(future?t('After the prefix · ','前段完成后 · '):'')+label+'  ·  '+(max?t('largest Δ','最大差')+' q['+j+']  '+
      num(value(seen[0],j),3)+' → '+num(value(seen[1],j),3)+' rad':t('22 equal angles','22 个角度相同')));
  }
  slider.oninput=()=>{user=true;live.setAttribute('aria-pressed','false');update()};
  live.onclick=()=>{user=false;live.setAttribute('aria-pressed','true');update()};
  return (r,eye)=>{
    if(pair!==r.seed||!r.ready){last=-1;pair=r.seed}
    if(r.mode==='release'){user=false;live.setAttribute('aria-pressed','true')}
    now=r;
    const start=cfg.seven||cfg.base?r.ref:r.predicted;
    const active=cfg.seven?'':cfg.base?'365 B · ':'Noesis · ';
    set(get('.pp-start'),t('Sensor reads ','实测次数 ')+r.readings+' · '+active+t('start ','起拍 ')+(start??'—')+' / 48');
    const hashes=get('.pp-hashes');
    const targets=r.digests;
    set(hashes,!targets?'—':[
      '365 B · 48 × 22\n'+targets.original,
      cfg.seven?t('Prefix + loop','前段 + 循环')+' · '+(48+r.split)+' × 22\n'+targets.applied:'Noesis · 48 × 22\n'+targets.vm,
      r.check?t('Pen through switch','切换点前笔姿记录')+' · '+(r.cut*4+1)+' × 7\n'+r.check.sha:''
    ].filter(Boolean).join('\n\n'));
    set(get('.pp-xyz'),'x y z   '+vector(eye?.slice(0,3))+'\nu v w   '+vector(eye?.slice(3)));
    if(cfg.seven){
      const edit=cfg.base?t('All eight poses retained','八姿全部保留'):
        (cfg.mode==='replace2_late'?'P3 → P2':'P8 → P7')+' · 6 × 20 ms';
      const shift=r.planned==null?'—':r.planned+' × 20 ms = '+sec(r.planned*4);
      set(get('.pp-compare'),edit+'\n'+t('Prefix ','前段 ')+shift+'\n'+
        t('Split cycle · changed rows ','后段循环 · 改动行 ')+(r.ready?r.changed.length+'/48':'—'));
      const ready=r.check;
      const summary=r.mode==='release'?'—':(cfg.base||cfg.mode==='replace7_late')?
        (ready?ready.floor?t('Floor before switch','切换前已触地'):t('Catch check ','接笔检查 ')+on(ready.ready)+
          '  ·  '+num(ready.first5)+' / '+num(ready.last5):
          t('Catch check at ','接笔检查时刻 ')+(r.cut==null?'—':sec(4*r.cut))):
        t('Separate schedule. No common P8 catch check.','此时序单独计算，不套用 P8 公共前段检查。');
      set(get('.pp-check'),summary+(ready?'\n'+t('Pen samples to P8 · ','到 P8 为止的笔姿 · ')+ready.sha.slice(0,16)+'…':''));
    }else{
      const vm=r.vm;
      set(get('.pp-compare'),'365 B   '+num(r.offset,10)+' → '+(r.ref??'—')+'\nNoesis  '+num(vm?.phase,10)+
        ' → '+(r.predicted??'—')+'\n'+t('Different rows ','不同的拍 ')+(vm?.diff?.length?vm.diff.join(' '):r.ready?'0 / 48':'—'));
      set(get('.pp-check'),vm?.fuel==null?'—':t('VM fuel ','虚拟机指令消耗 ')+vm.fuel+' / '+vm.bound+
        t(' · hits ',' · 各行命中 ')+vm.hits.join(' '));
      if(eye){
        const u=eye[3],v=eye[4];
        set(get('.pp-polar'),'r = '+num(Math.hypot(u,v),8)+'   θ = '+num(Math.atan2(v,u),8)+' rad');
      }else set(get('.pp-polar'),'—');
      const gauge=get('.pp-gate');
      gauge.hidden=vm?.phase==null;
      if(!gauge.hidden){
        const line=Math.round(.5*(vm.phase+r.offset));
        const a=r.offset-line,b=vm.phase-line,z=Math.max(Math.abs(a),Math.abs(b),1e-12);
        gauge.style.setProperty('--py',(50+41*a/z)+'%');
        gauge.style.setProperty('--vm',(50+41*b/z)+'%');
        set(get('.pp-gate output'),t('Offset from ','距整数 ')+line+'  ·  365 B '+a.toPrecision(4)+'  /  VM '+b.toPrecision(4)+'\n|Δ| = '+Math.abs(a-b).toExponential(4)+t(' ticks',' 拍'));
      }
      set(get('.pp-size'),'ASCII 324 B   ·   '+t('canonical ','规范化 ')+(vm?.canonical??'—')+' B   ·   '+
        (vm?.bytes??'—')+' B .noeb\n'+t('Topology ','结构 ')+(vm?.topology??'—')+
        '\n'+t('Behavior ','行为 ')+(vm?.behavior??'—'));
    }
    update();
  };
}

function motion(block,cfg,t){
  const q=s=>block.querySelector(s);
  const xy=([x,y])=>[48+42*x,48-42*y].map(v=>num(v,3));
  return r=>{
    const [x,y]=xy(r.axis);
    const line=q('.pp-arm');
    for(const [attr,v] of Object.entries({x1:96-x,y1:96-y,x2:x,y2:y}))line.setAttribute(attr,v);
    const cap=q('.pp-tip');cap.setAttribute('cx',x);cap.setAttribute('cy',y);
    q('.pp-path').setAttribute('points',r.trail.map(p=>xy(p).join(',')).join(' '));
    set(q('.pp-measured'),t('Measured ','已测 ')+sec(r.measured)+'\n'+t('Contact ','接触 ')+(r.touch?sec(r.touch):'—')+
      '\n'+t('Floor ','触地 ')+(r.floor?sec(r.floor):'—')+'\n'+t('Signed turns ','净圈 ')+num(r.signed,4));
    const minute=r.minuteResult;
    const result=t('Formal ','原判 ')+on(r.score?.passed)+'  ·  '+num(r.turns,4)+'  /  10';
    const more=cfg.seven?'\n'+t('Last 10 s at 60 s ','首分钟末十秒 ')+(minute?
      on(minute.maintained)+'  '+num(minute.last10):'—'):'';
    const hour=cfg.hour?'\n'+t('After cut ','切换后 ')+r.window.n+'/360   min |net| '+num(r.window.min)+
      '\n'+t('Active hour ','持续一小时 ')+on(r.score?.active)+'  ·  '+t('Active at 3,600 s ','第 3,600 秒活跃 ')+
      on(r.full?.active)+(r.window.bad?'\n'+t('First slow interval ','首个过慢区间 ')+r.window.bad:''):'';
    set(q('.pp-formal'),result+more+hour);
    set(q('.pp-latest'),(r.steps===r.measured?t('Measured','已测'):t('Next measurement pending','等待下一次计量'))+
      ' · '+t('lowest point ','最低点 ')+(r.low==null?'—':num(r.low*1000,2)+' mm'));
  };
}

function joints(task,block,cfg,t){
  const q=s=>block.querySelector(s);
  const buttons=[...block.querySelectorAll('.ws-joints button')];
  const rows=[...block.querySelectorAll('.pp-values tbody tr')];
  const sel=q('.pp-joint select');
  let j=0,last,stamp;
  function update(){
    const r=last;if(!r)return;
    const target=r.actual?.pose??null,vm=r.vm;
    const value=r.joint?.[j];
    for(const [i,b] of buttons.entries()){
      b.setAttribute('aria-pressed',String(i===j));b.classList.toggle('empty',!r.joint);
      b.style.setProperty('--ws-goal',mark(r.joint?.[i]??0));
      b.style.setProperty('--ws-now',mark(r.q[i]));
      b.title='q['+i+']  '+num(r.joint?.[i],4)+'  /  '+num(r.q[i],4)+' rad';
    }
    set(q('.pp-joint output'),pose(target)+' · '+num(value,4)+' / '+num(r.q[j],4)+' rad');
    const key=j+'/'+target+'/'+(vm?.changes??vm?.params??'');
    if(key===stamp)return;
    stamp=key;
    for(const [p,row] of rows.entries()){
      const n=8*j+p,c=task.packed.codePointAt(n),b=task.weights[n],k=22*p+j;
      const cell=vm?.raw[k],other=vm?.alternate?.[k];
      const data=[pose(p),'U+'+c.toString(16).toUpperCase().padStart(4,'0'),String(b),num(b*.014,3)];
      if(!cfg.seven)data.push(cell??'—',other??'—');
      [...row.children].forEach((el,i)=>set(el,String(data[i])));
      row.classList.toggle('selected',p===target);
      row.classList.toggle('pp-delta',other!=null&&cell!==other);
    }
    if(!cfg.seven)set(q('.pp-bytes'),(vm?.changes??'—')+'/176 · '+
      t('weight bytes change with width. The Rust patch test runs on a copy.','个权重字节因笔径改变。Rust 替换检查仅操作副本。'));
  }
  buttons.forEach((button,i)=>button.onclick=()=>{j=i;sel.value=String(j);update()});
  sel.onchange=()=>{j=Number(sel.value);update()};
  return r=>{last=r;update()};
}

function references(task,root,cfg,t){
  const area=root.querySelector('.ws-refs');
  const item=(name,href,sha)=>{
    const p=document.createElement('p');p.append(url(href,name));
    if(sha){const k=document.createElement('samp');k.textContent=sha;p.append(k)}
    area.append(p);
  };
  for(const f of Object.keys(task.guide.originals))
    item(f,fileLink(cfg,f),inputs.weng[f]||inputs.rust[f]||inputs.conan[f]);
  item('eval.py',cfg.weng+'eval.py',inputs.evaluator);
  item('scene.npz',cfg.weng+'scene.npz',inputs.scene);
  item(cfg.seven?'hour78.csv':'pen_spin_parity.rs',cfg.seven?lab+'evidence/hour78.csv':vmRoot+'tests/pen_spin_parity.rs');
  if(!cfg.seven){item('vm.rs',vmRoot+'src/vm.rs');item('ir.rs',vmRoot+'src/ir.rs')}
  const host=name=>new URL('./'+name,import.meta.url).href;
  item('bridge.py',host('bridge.py.txt'),inputs.adapter);
  item('draws.bin',host('draws.bin'),inputs.draws);
  if(!cfg.seven){
    item('releases.bin',host('../releases.bin'),validationHash);
    item(vm.version+' · Wasm',host('vm.bin'),vm.sha256);
  }
  const note=document.createElement('samp');
  note.textContent='MJB · '+(cfg.wide?wideModel:'c8e7f83c2552225a2f46370e9b04e6d736e67bd8f725d709502a6dcf58fbcc7b');
  area.append(note);
}

export function inspect(task,intro,annotate,cfg,t){
  const root=document.createElement('div');root.className='ws-guide pp-guide';
  const labels=[t('Start','起拍'),t('Motion','运动'),t('176 values','176 个值'),'SHA-256'];
  root.innerHTML=`<div class="ws-sections">${labels.map(v=>'<button type="button">'+v+'</button>').join('')}</div>
    <section class="ws-section">
      <h4 class="pp-start"></h4>
      <p>${t('Measured once in the palm frame. Height z and the horizontal components u and v set the start.','只在手掌坐标系实测一次。高度读数 z 和水平方向分量 u、v 决定起拍。')}</p>
      <samp class="pp-xyz"></samp>
      <samp class="pp-compare"></samp>
      ${cfg.seven?'':'<div class="pp-gate" hidden><div><b>365 B</b><i></i></div><div><b>VM</b><i></i></div><output></output></div>'}
      <p>${cfg.seven?t('P1–P8 correspond to indices 0–7. The strips compare the post-prefix loop with the original at the same time. An orange underline marks changed ticks.','P1 至 P8 对应下标 0 至 7。两条色带在相同时刻比较前段结束后的循环与八姿原版。橙色下划线标出不同的拍。'):
        t('The center line marks the nearest integer. A marker on each side means different starts. Orange underlines mark the affected ticks. Changing diameter also selects the matching grip.','中线为最近的整数。两个标记分居两侧时，起拍不同。橙色下划线标出受影响的拍。更换笔径也会换成配套的抓握参数。')}</p>
      ${header(t,!cfg.seven)}
      <p>${t('Drag to inspect returned rows. Live follows the current tick. The slider never changes the controller.','拖动查看输出行。「跟随」会回到当前拍。滑块仅用于查看。')}</p>
      <samp class="pp-check"></samp>
      ${cfg.seven?'<p>'+t('At the P8 boundary, the original catch check requires no floor hit and two effective turns in each of the first and last five seconds before it.','P8 起点处的原作接笔检查要求尚未触地，且此前的首五秒和末五秒各至少转两圈。')+'</p>':
        '<samp class="pp-size"></samp><p>'+t('Sizes exclude the VM. The published Rust tests cover generated sensor inputs and replacing one weight matrix. This page separately tests physics.','程序大小不含解释器。原作 Rust 测试检查生成的输入及矩阵替换，网页另做物理试验。')+'</p>'+
        '<details class="pp-angles"><summary>'+t('Why can a start change?','为什么起拍会改变？')+'</summary>'+
        '<samp class="pp-polar"></samp><p>'+t('The measured horizontal vector (u, v) has length r and angle θ. Noesis uses θ directly. Python raises the complex vector to ε = 10⁻⁶ and uses its imaginary part. Both programs add the same height term.',
          '观测到的水平向量 (u, v) 长度为 r，方向角为 θ。Noesis 直接用 θ。Python 取复数的 ε 次幂，再取虚部，ε = 10⁻⁶。两者加上相同的高度项。')+'</p>'+
        '<samp>365 B   −15278875 × r^ε × sin(εθ)\nNoesis  −15.278875 × θ</samp><p>'+t('The two expressions are close. If an integer lies between the final values, the pose changes one tick earlier in one program. The readout above uses this release only for explanation.',
          '两式很接近。如果最终结果跨过了同一个整数，其中一个程序会提前一拍换姿。上面的 r、θ 仅用本局观测做解释。')+'</p></details>'}
    </section>
    <section class="ws-section">
      <h4>${t('What the evaluator measures','评测器如何计分')}</h4>
      <div class="pp-projection"><svg viewBox="0 0 96 96" role="img" aria-label="${t('Horizontal projection of the measured pen direction','所测笔轴的水平投影')}">
        <circle cx="48" cy="48" r="42" fill="none" stroke="#616e65"/>
        <path d="M5 48H91 M48 5V91" stroke="#3e4943"/>
        <polyline class="pp-path" fill="none" stroke="#65cba9" stroke-width="2"/>
        <line class="pp-arm" stroke="#98a5ad" stroke-width="4" stroke-linecap="round"/>
        <circle class="pp-tip" r="4.2" fill="#fff7e2"/>
      </svg><samp class="pp-measured"></samp></div>
      <p>${t('Top view of the unit shaft vector. Its tip leaves a one-second trail sampled every 20 ms. Tilting shortens the projection. The evaluator uses every 5 ms sample for the score.','俯视单位笔轴。端点留下最近一秒的轨迹，每 20 毫秒画一个样点。笔杆倾斜时投影缩短。计分会用到每个 5 毫秒样点。')}</p>
      <p class="pp-latest"></p><samp class="pp-formal"></samp>
      <p>${cfg.hour?t('After the switch the extra test requires at least one effective turn per ten seconds, in all 360 intervals.','追加判定要求切换后连续 360 个十秒窗口，每段都至少转一圈。'):
          t('Touch the hand, avoid the floor and score ten effective net turns in a minute. Reverse motion subtracts.','要求接触手、不触地，一分钟内净转量至少十圈。反转会抵消正转。')}</p>
    </section>
    <section class="ws-section">
      <h4>${t('22 joints × 8 poses','22 个关节 × 8 个手势')}</h4>
      <p><span class="ws-amber">${t('Command','目标')}</span> / <span class="ws-blue">${t('Measured','实测')}</span> · ${t('choose a joint to see all eight values.','选择关节，查看它的八个数值。')}</p>
      <div class="ws-joints">${each(22,i=>'<button type="button"><i></i>'+i+'</button>')}</div>
      <label class="pp-joint"><select aria-label="${t('Joint','关节')}">${each(22,i=>'<option value="'+i+'">q['+i+']</option>')}</select><output></output></label>
      <div class="ws-overflow pp-values"><table><thead><tr><th>P</th><th>Python</th><th>u</th><th>rad</th>${cfg.seven?'':'<th>VM</th><th>'+ (cfg.wide?'16':'17.6')+'</th>'}</tr></thead>
      <tbody>${each(8,()=>'<tr><th></th>'+each(cfg.seven?3:5,()=>'<td></td>')+'</tr>')}</tbody></table></div>
      <p>${t('U+ shows the Unicode value for the packed character. u = (ord + 26) % 226 − 127. Multiply by 0.014 for radians.',
        'U+ 为压缩字符的 Unicode 码位。u = (ord + 26) % 226 − 127。乘 0.014 得弧度。')}</p>
      ${cfg.seven?'':'<p>'+t('VM stores u + 127. The last column shows the other pen diameter. Underlined bytes differ.','虚拟机存 u + 127。末列显示另一笔径的值，下划线标出差异。')+'</p><p class="pp-bytes"></p>'}
    </section>
    <details class="ws-refs"><summary>${t('Sources and SHA-256','原件与 SHA-256')}</summary>
      <p>${t('This run · little-endian float64 arrays. A pen sample contains its center and quaternion.','本局实测 · 小端双精度数组。每条笔姿包含中心位置和四元数。')}</p>
      <samp class="pp-hashes">—</samp>
      <p>${cfg.seven?t('Call counts include readouts inserted after assignments, such as locating the six selected ticks. The Python bridge lists each readout.',
        '调用统计包括赋值后插入的读数操作，例如找出选中的六拍。Python 适配代码列出了每处读数。'):t('The interpreter pauses once after setting the phase register and once after producing the commands. The weight replacement check uses a separate copy.',
        '解释器在相位寄存器写入后、目标输出后各停一次。矩阵替换检查使用另一份副本。')}</p>
      <p>Pyodide ${task.guide.pyodide} · Python ${task.guide.version} · NumPy ${task.guide.numpy} · MuJoCo 3.15.0</p></details>`;
  intro.append(root);
  const nav=root.querySelector('.ws-sections');
  const sections=root.querySelectorAll('.ws-section,.ws-refs');
  [...nav.children].forEach((b,i)=>b.onclick=()=>{
    const item=sections[i],box=root.closest('.scrollcode');
    if(item.tagName==='DETAILS')item.open=true;
    box.scrollTop+=item.getBoundingClientRect().top-box.getBoundingClientRect().top-nav.offsetHeight-12;
  });
  references(task,root,cfg,t);
  const select=decision(task,root,cfg,t),meter=motion(root,cfg,t),targets=joints(task,root,cfg,t);
  return (state,all,...args)=>{
    annotate(state,all,...args);
    if(!state.paired||!all)return;
    select(state.paired,state.observation);
    meter(state.paired);
    targets(state.paired);
  };
}
