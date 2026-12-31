import {upstream,commit} from './inspect.js';

function append(p,tag,txt,cls=''){
  const a=document.createElement(tag);a.className=cls;
  a.textContent=txt;p.appendChild(a);return a;
}

export function results(box,t,run,label){
  const data=fetch(new URL('./checks.json',import.meta.url),{credentials:'omit'})
    .then(r=>r.ok?r.json():null).catch(()=>null);
  const body=box.querySelector('article');
  box.setAttribute('aria-label',t('Paired trials','配对复测'));
  return async function(d,cup){
    box.hidden=false;
    box.querySelector('header strong').textContent=cup?
      t('Cup · release and impact','放杯 · 松手与冲击'):t('Carton · support at 600 Hz','搬箱 · 600 Hz 支撑检查');
    body.replaceChildren();body.scrollTop=0;
    const n=cup?3:0;
    const fixed=x=>Number(x).toFixed(n);
    const tick=t('Tick ','第 ')+d.frame+t('',' 拍');
    if(cup){
      append(body,'p',tick+' · '+t('Cup base ','杯底 ')+d.height.toFixed(2)+' mm · '+t('Tilt ','倾角 ')+
        d.angle.toFixed(2)+'° · '+t('Spilled ','洒出 ')+d.spills+'/28');
      append(body,'p',t('Last contact height ','末次接触杯底高度 ')+(d.edgeMM==null?'—':fixed(d.edgeMM)+' mm')+
        ' · '+t('Hand + table load ','手与台共同承力 ')+d.overlap+t(' samples',' 拍'));
    }else{
      append(body,'p',tick+' · '+t('Added squeeze ','新增夹力 ')+d.delta.toFixed(2)+' N · '+
        t('Raised ','升高 ')+d.height.toFixed(1)+' mm · '+t('Opposed lift ','双侧抬起 ')+d.opposed+t(' ticks',' 拍'));
      append(body,'p',t('Filtered vertical load ','滤波垂直载荷 ')+
        d.load.map(x=>x.toFixed(2)).join(' / ')+' N · '+t('Filtered pressure ','滤波压力 ')+d.press.map(x=>x.toFixed(2)).join(' / ')+' N')
    }
    append(body,'p',t('Support gaps so far ','已观测缺支撑拍号 ')+(d.gapIndices.join(', ')||'—'));
    const x=d.final;
    const cell=a=>(a[0]?'✓ ':'× ')+fixed(a[1]);
    append(body,'b',x?t('This run ','本次 ')+cell([x.verified,cup?x.peak:x.gaps])+(cup?' N':t(' ticks',' 拍')):
      t('This run is unfinished. The rows below are separate tests.','本局尚未结束。下方各行来自独立复测。'));
    const rows=await data;
    if(!rows){append(body,'p',t('Comparison table unavailable.','对照表暂时不可用。'));return}
    const starts=cup?[...Array(12)].map((_,i)=>i+1):
      [...Array(26)].map((_,i)=>i<6?220+i:294+i);
    const variants=cup?['original','seated','gentle']:['tactile','load_grip'];
    const current=rows[d.mode+'-'+d.seed];
    if(x&&current){
      append(body,'p',t('Saved browser test ','留档浏览器复测 ')+cell(current[2])+' · '+
        (current[2][0]===+x.verified&&current[2][1]===(cup?x.peak:x.gaps)?
         t('same verdict and metric','判定和指标相同'):t('different verdict or metric','判定或指标有差异')))
    }
    append(body,'h4',cup?t('Peak sampled force on the table · N','目标台采样峰值 · N'):
      t('Ticks without required support','缺少支撑的拍数'));
    append(body,'p',t('✓ verified   × failed   ·   Choose a row to run the experiment.','✓ 通过   × 未通过   ·   点开局行可运行对应实验。'));
    const summary=cup?
      t('Development 0/8 → 8/8 → 8/8. Median peaks 7.68 → 14.80 → 8.26 N. On four held-out starts, 0/4 → 4/4. Only the selected 10 mm correction ran on those starts.',
        '开发组 0/8 → 8/8 → 8/8，采样峰值中位数为 7.68 → 14.80 → 8.26 N。四个新位置为 0/4 → 4/4，仅复测选中的 10 毫米修正。'):
      t('Pilot 4/6 → 5/6. On twenty further starts, 11/20 → 16/20. The revised rule still failed on 303, 314, 318 and 319.',
        '六组试验 4/6 → 5/6。追加二十组 11/20 → 16/20。改版在 303、314、318 和 319 仍失败。');
    append(body,'p',t('Published · ','作者报告 · ')+summary);
    append(body,'p',cup?t('Chrome peaks differ on starts 6, 7 and 8. All 32 verdicts agree.',
      '6、7、8 号开局的 Chrome 采样峰值有差异，32 局判定都一致。'):
      t('The three sets of verdicts and support counts agree on all 52 runs.',
        '52 局的三组通过判定和缺支撑拍数均一致。'));
    const table=append(body,'table',''),head=append(table,'thead',''),h=append(head,'tr','');
    const cols=[t('Start','开局'),t('Author','作者'),t('Native','原生'),t('Chrome','Chrome')];
    for(const name of cols)append(h,'th',name);
    const tbody=append(table,'tbody','');
    let previous='';
    for(const seed of [d.seed,...starts.filter(i=>i!==d.seed)]){
      const group=seed===d.seed?'current':seed<(cup?9:300)?'first':'second';
      if(group!==previous){
        previous=group;
        const title=seed===d.seed?t('Selected start','当前开局')+' · '+(cup?(seed<9?t('development','开发'):t('held out','冻结测试')):(seed<300?t('pilot','试验'):t('repeat','追加'))):cup?
          (seed<9?t('Development','开发组'):t('Held out','冻结测试')):(seed<300?t('Pilot','试验组'):t('Repeat','追加组'));
        append(append(tbody,'tr',''),'th',title,'gw-group').colSpan=4;
      }
      for(const mode of variants){
        const key=mode+'-'+seed;
        if(!rows[key])continue;
        const row=append(tbody,'tr','',d.mode===mode&&d.seed===seed?'selected':'');
        const go=append(append(row,'td',''),'button',seed+' · '+label(mode,t));
        go.onclick=()=>run(mode,seed);
        for(const value of rows[key])append(row,'td',cell(value),value[0]?'ok':'bad');
      }
    }
    append(body,'p',t('Same-tick comparisons use a fresh integration. The saved tests compare verdicts and measured values. Different builds can yield different state bytes.',
      '切换同一拍会重新积分。这里对比判定和实测值，跨平台的状态字节可能不同。'));
    const a=append(body,'a',t('Author’s protocol','作者原始方案')+' ↗');
    a.href=upstream+'blob/'+commit+'/'+(cup?'heuristic-results':'results/warehouse_discovery')+'/README.md';
    a.target='_blank';a.rel='noopener noreferrer'
  }
}
