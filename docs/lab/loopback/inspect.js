import {labels,upstream} from './guide.js';
import {release} from './release.js';
import {reading} from './engine.js';

function element(host,tag,style,content){
  const el=document.createElement(tag);
  if(style)el.className=style;
  if(content!==undefined)el.textContent=content;
  host.append(el);return el;
}
function link(host,url,title){
  const a=element(host,'a','',title);
  a.target='_blank';a.rel='noopener noreferrer';a.href=url;
  return a;
}
const fixed=n=>n.toFixed(4);

function showAudit(intro,task,api,t){
  // Independent evaluations of these fixed programs. They use fresh RNGs
  // inside the original auditor and never advance either visible episode.
  const {bench,controller,stress}=task.options;
  const a=api.audit(bench,controller),b=api.audit(bench,task.against);
  const names=labels(t);
  const host=element(intro,'section','lb-report');
  const weights=task.weights.map((w,j)=>w+' × Δ'+(j+1));
  element(host,'code','lb-equation',['h₀',...weights].join(' + '));
  const rejected=controller==='candidate';
  const status=controller==='anchor'?t('Starting program','起始程序'):rejected?t('Rejected after review','评测后未采用'):
    controller==='first'?t('Accepted in round 1','第一轮采用'):t('Retained after round 2','第二轮后保留');
  element(host,'b',rejected?'lb-warning':'',status);
  const decision=bench==='lander'?
    t('The builder supplied the same correction twice. Both updates passed.',
      '生成器把同一条修正提交了两次。两次更新均获通过。'):
    t('The first correction passed. The second proposal failed. Choose Rejected trial to run it against the retained controller.',
      '第一次修正通过，第二个候选被拒。选择“被拒候选”可以与保留的控制器同场对照。');
  element(host,'p','',decision);
  if(controller==='dynamic')element(host,'p','',
    t('The equation gives the starting weights. See dyn_w for the live values. These programs have a single correction or two identical ones, so routing leaves their actions unchanged to rounding precision.',
      '公式显示初始权重，dyn_w 行给出实时数值。这里只有一条修正或两条相同修正，动态分配对动作的影响处于舍入误差范围。'));
  element(host,'h4','',t('24-run audit','24 局扰动审核'));
  const table=element(host,'table','');
  const header=element(element(table,'thead'),'tr');
  for(const title of [t('Setting','条件'),names.controller[controller],names.controller[task.against]])
    element(header,'th','',title);
  const body=element(table,'tbody');
  const row=(label,va,vb,active=false)=>{
    const r=element(body,'tr',active?'lb-condition':'');
    element(r,'th','',label);element(r,'td','',fixed(va));element(r,'td','',fixed(vb));
  };
  row(names.stress.clean,a.clean_score,b.clean_score,stress==='clean');
  for(const [code,key] of Object.entries({
    round:'rounding_quantization',noise:'observation_noise',sticky:'sticky_dropped_actions',
    shift:'seed_shift',ood:'ood_starts',
  }))row(names.stress[code],a.class_scores[key],b.class_scores[key],stress===code);
  row(t('Robustness','稳健性'),a.robustness_score,b.robustness_score);
  element(host,'p','',t('Each row averages four starts. Robustness averages the mean and worst of the five perturbed rows. The scene shows a single live episode.',
    '每种条件取四局平均。稳健性是五类扰动的均分和最低分的平均值。左侧只显示当前一局。'));
  if(a.training_delta!=null){
    element(host,'p','',t('Training change ','训练分变化 ')+(a.training_delta>=0?'+':'')+fixed(a.training_delta)+
      t(' · Clean minus perturbed mean ',' · 常规分与扰动均分之差 ')+fixed(a.brittleness_gap)+
      t(' · Previous robustness ',' · 上一版稳健性 ')+fixed(a.baseline_robustness));
    element(host,'p','',t('An update must gain at least 10⁻⁹ on training, keep the gap at or below 0.20 and lose at most 10⁻⁶ in robustness.',
      '更新要求训练分至少提高 10⁻⁹，常规分与扰动均分之差不超过 0.20，稳健性最多下降 10⁻⁶。'));
  }
  link(host,upstream+'loopback_hl/audit.py#L217-L298',t('Audit rules ↗','审核规则 ↗'));
  link(host,upstream+'loopback_hl/harness.py#L749-L865',t('Selection ↗','筛选流程 ↗'));
}

function sourceView(raw,scroll,task,text,t){
  raw.replaceChildren();
  raw.classList.add('lb-source');
  const toolbar=element(raw,'span','lb-files');
  const select=element(toolbar,'select');
  select.ariaLabel=t('Read source','阅读原文');
  const env=task.options.bench==='lander'?'complex_tasks.py':'tasks.py';
  const files=[
    ['',t('Follow code','跟随执行')],[task.file,t('Controller','控制器')],[env,t('Simulator','仿真器')],
    ['core.py',t('Action contract','动作约束')],['audit.py',t('Audit','扰动审核')],
  ];
  for(const [name,label] of files)select.add(new Option(label,name));
  const location=element(toolbar,'span');
  const go=link(toolbar,'',t('Open ↗','原文 ↗'));
  const copy=element(toolbar,'button','',t('Copy','复制'));
  const body=element(raw,'code','lb-source-lines');
  const watch=raw.closest('.lb-bench').querySelector('.watch');
  const label=watch.querySelector('span'),value=watch.querySelector('output');
  const lookup=new Map();
  const envStart=task.rows.find(r=>r.key==='obs');
  let current='',marks=[],last;
  const url=name=>name===task.file?
    new URL('./programs/'+name,import.meta.url).href:upstream+'loopback_hl/'+name;
  function page(name){
    if(!lookup.has(name)){
      const file=document.createElement('span');
      for(const [i,row] of text[name].split('\n').entries()){
        const line=element(file,'span','lb-source-row',row||'\u200b');
        line.dataset.line=i+1;
      }
      lookup.set(name,file);
    }
    return lookup.get(name);
  }
  function show(force=false){
    if(raw.hidden)return;
    const row=task.rows[task.event.line];
    const name=select.value||row?.file||task.file;
    const active=row?.file===name;
    // The gallery normally uses this bar for the file type in source mode.
    // Report live values only when the visible file owns the actual frame.
    label.textContent=active?'Python · L'+row.line:t('Source','原文');
    value.textContent=active?reading(task.event):'Python';
    if(!force&&row===last&&current)return;
    last=row;
    const changed=name!==current;
    if(changed){
      current=name;
      body.replaceChildren(page(name));
      copy.textContent=t('Copy','复制');
    }
    for(const ln of marks)ln.classList.remove('lb-now');
    marks=[];
    const top=active?row.line:name===task.file?task.rows.find(p=>p.fn==='anchor_h0').line:
      name===env?envStart.line:name==='core.py'?282:217;
    location.textContent=name+(active?' · '+top:'');
    go.href=url(name)+(name===task.file?'':'#L'+top);
    if(active){
      for(let i=top;i<=row.end;i++){
        const ln=body.firstChild.children[i-1];
        ln.classList.add('lb-now');marks.push(ln);
      }
    }
    if(!active&&!changed&&!force)return;
    const v=scroll.getBoundingClientRect();
    const a=body.firstChild.children[top-1].getBoundingClientRect();
    const end=marks.at(-1)?.getBoundingClientRect().bottom??a.bottom;
    if(changed||force||a.top<toolbar.getBoundingClientRect().bottom||end>v.bottom)
      scroll.scrollTop+=a.top-v.top-Math.max(46,v.height*.35);
  }
  select.onchange=()=>show(true);
  copy.onclick=async()=>{
    const file=current;
    try{
      await navigator.clipboard.writeText(text[file]);
      if(current===file)copy.textContent=t('Copied','已复制');
    }catch{
      const area=element(raw,'textarea');
      area.value=text[file];area.select();
      const ok=document.execCommand('copy');area.remove();
      copy.textContent=ok?t('Copied','已复制'):t('Open file','打开文件');
    }
  };
  return show;
}

export function inspector(task,api,t){
  let render=()=>{};
  return {
    mount(raw,scroll){
      const source=sourceView(raw,scroll,task,api.text,t);
      const intro=scroll.querySelector('.guide-text');
      render=()=>{
        if(!intro.hidden&&!intro.querySelector('.lb-report'))showAudit(intro,task,api,t);
        source();
      };
    },
    paint(){render()},
  };
}
