import {tag} from '../program-view/view.js?v=exo1';
import {number,describe,verdict} from './guide.js';
import {context} from './phase.js';

const key=(el,text)=>{el.textContent=text;return el};
const button=(el,cls,text,action)=>{
  const b=tag(el,'button',cls,text);b.type='button';b.onclick=action;return b;
};
const index=i=>String.fromCharCode(97+i);

// A row is not populated until its own Python stop has been reached. Moving
// back in the timeline hides later results even if they are in the history.
export function ledger(api){
  const {$,t}=api,pane=$('.exo-ledger'),list=$('.exo-values');
  let layout='',model,rows=[],tab='feature',ev,history;
  const sections=$('.exo-sections');
  function build(){
    const key=model.size+tab;
    if(key===layout)return;
    rows=[];layout=key;list.replaceChildren();
    const small=model.size===141,features=!small&&tab==='feature';
    sections.hidden=small;
    for(const b of sections.children)b.setAttribute('aria-pressed',String(b.dataset.kind===tab));
    const title=features?[t('Feature','特征'),'X',t('Center','中心'),t('Gain','增益'),'tanh']:
      [t('Expression','表达式'),small?t('Operand','因子'):t('Signed term','有符号项'),t('Running','当前值')];
    const header=tag(list,'div','exo-columns');
    list.dataset.layout=features?'features':'terms';
    for(const h of title)tag(header,'span','',h);
    for(const site of model.steps){
      if(site.kind!==(small?'factor':tab))continue;
      const go=()=>{const match=e=>e.pos===site.pos;if(!api.findVisit(match))api.forwardTo(match)};
      const row=button(list,'exo-line','',go);
      const name=features?index(site.i)+' · '+describe(t,site)[0].split(' · ')[1]:
        (site.symbol||'')+site.part.replaceAll(' ','');
      const label=tag(row,'span','',name);
      if(features){
        const narrow=['a · ΔL/ΔG','b · σ(Δy)','c · σ(y)','d · O ± E','e · Δ(O ± E)','f · w · q','g · max |z|',
          'h · y ↔ y','i · w⁴','j · v[n+1]','k · f[1:5]','l · σ(G)','m · σ(L)','n · min L'];
        const full=tag(label,'span','exo-long',name);
        label.replaceChildren(full);
        tag(label,'span','exo-short',narrow[site.i]);
      }
      row.title=t('Run or revisit ','运行或回看 ')+name;
      row.setAttribute('aria-label',row.title);
      for(let j=1;j<title.length;j++)tag(row,'output');
      rows.push({row,site});
    }
    list.scrollTop=0;
  }
  function draw(){
    if(!model||pane.hidden)return;
    build();
    const seen=history.filter(e=>e&&ev&&e.pos<=ev.pos);
    const col=kind=>seen.find(s=>s.kind===kind)?.numbers;
    const active=col('active'),gain=col('gains'),center=col('centers');
    for(const {row,site} of rows){
      const {i,pos}=site,now=history[pos],ran=ev&&pos<=ev.pos;
      const values=site.kind==='feature'?
        [ran?now?.numbers[0]:null,center?.[i],gain?.[i],active?.[i]]:
        ran?[now.numbers[1]*(site.symbol==='−'?-1:1),now.numbers[0]]:[];
      for(let j=1;j<row.children.length;j++){
        const cell=row.children[j],x=values[j-1];
        let shown=number(x,4);
        if(shown.length>8&&Number.isFinite(x))shown=x.toExponential(2).replace('e-','e−');
        key(cell,shown);cell.title=x==null?'':String(x);
      }
      row.dataset.visited=String(!!ran);
      const current=ev?.pos===pos;
      row.classList.toggle('here',current);
      if(current){
        const box=row.getBoundingClientRect(),frame=list.getBoundingClientRect();
        if(box.bottom>frame.bottom||box.top<frame.top+25)
          list.scrollTop+=box.top-frame.top-frame.height*.4;
      }
    }
  }
  for(const b of sections.children)b.onclick=()=>{tab=b.dataset.kind;draw()};
  return function(m,e,h){
    if(m!==model){model=m;tab='feature'}
    if(e!==ev&&e){
      if(e.kind==='term')tab='term';
      if(['feature','active','setup'].includes(e.kind))tab='feature';
    }
    ev=e;history=h;draw();
  };
}

export function inspection(api){
  const {$,signal,t}=api,box=$('.exo-probe'),graph=$('.exo-array'),bar=$('.exo-at'),
    value=$('.exo-readout'),name=$('.exo-operation');
  let e,at=0;
  function show(){
    const vector=e&&e.numbers.length>2;
    graph.hidden=bar.hidden=!vector;
    box.classList.toggle('array',!!vector);
    if(!e){
      name.textContent=t('Waiting for a calculation','等待开始计算');
      value.textContent=t('Only G, L, O and E enter the program.','只有 G、L、O、E 输入程序。');value.title='';
      return;
    }
    name.textContent='L'+e.pos+' · '+describe(t,e)[0];
    const a=e.numbers;
    if(!vector){
      let line=e.value;
      if(e.last){
        line=number(a[1],7)+' > '+e.threshold+' → '+e.pred;
        if(!Number.isFinite(a[1]))line+=' · AUC '+number(e.rank);
        else line+=t(' · original ✓',' · 原作 ✓');
      }else if(e.kind==='term'||e.kind==='factor'){
        line=e.i===0?e.name+' = '+number(a[0],8):
          number(e.previous,6)+' '+e.symbol+' '+(a[1]<0?'('+number(a[1],6)+')':number(a[1],6))+' = '+number(a[0],7);
      }
      value.textContent=line;value.title=[line,...a].join(' · ');return;
    }
    const size=a.length;
    bar.max=size-1;bar.value=at;
    const label=(e.kind==='active'?index(at):e.name+'['+at+']')+' = ';
    value.textContent=label+number(a[at],8);
    value.title=label+a[at]+' · '+e.dtype;
    bar.setAttribute('aria-valuetext',value.title);
    const frame=context(graph);if(!frame)return;
    const {w,h,c}=frame;
    const lo=Math.min(...a),hi=Math.max(...a),fx=i=>2+(w-4)*i/(size-1);
    const fy=v=>hi>lo?3+(h-6)*(hi-v)/(hi-lo):h/2;
    c.fillStyle='#294147';c.fillRect(0,h/2-.5,w,1);
    c.beginPath();c.strokeStyle='#8cdac6';c.lineWidth=1.2;
    for(let i=0;i<size;i++){if(i)c.lineTo(fx(i),fy(a[i]));else c.moveTo(fx(i),fy(a[i]))}
    c.stroke();c.fillStyle='#ffae7b';c.fillRect(fx(at)-.5,0,1,h);
    c.beginPath();c.arc(fx(at),fy(a[at]),2.7,0,Math.PI*2);c.fill();
  }
  bar.oninput=()=>{api.pause();at=+bar.value;show()};
  graph.onpointerdown=event=>{
    api.pause();
    const r=graph.getBoundingClientRect();
    at=Math.max(0,Math.min(e.numbers.length-1,Math.round((event.clientX-r.x)/r.width*(e.numbers.length-1))));show();
  };
  const resize=new ResizeObserver(show);resize.observe(graph);signal.addEventListener('abort',()=>resize.disconnect(),{once:true});
  return event=>{if(e!==event)at=event?Math.floor(event.numbers.length/2):0;e=event;show()};
}

export function comparison(api,choose){
  const {$,t}=api,table=$('.exo-results'),desc=$('.exo-result-note');
  let request=0,candidate;
  function run(star){
    api.pause();candidate=star;
    table.replaceChildren();
    desc.textContent=t('Running four original NumPy files…','正在运行四份 NumPy 原作…');
    api.check({request:++request,light:star.light});
  }
  function receive(r){
    if(!candidate||r.request!==request)return;
    table.replaceChildren();
    const head=tag(table,'div','exo-columns');
    for(const title of [t('Program','程序'),t('Score','分数'),t('Cut','阈值'),t('Output','结果')])tag(head,'span','',title);
    let finite=true,hits=0;
    for(const result of r.results){
      const {size,score,pred,threshold}=result;
      const ok=pred===candidate.label;
      if(ok)hits++;
      const v=typeof score==='number'?number(score,7):score==='nan'?'NaN':score==='inf'?'+∞':'−∞';
      if(typeof score==='string')finite=false;
      const row=button(table,'exo-model-row','',()=>choose(size));
      row.dataset.pred=String(pred);row.dataset.size=String(size);
      row.dataset.correct=String(ok);
      tag(row,'span','',size+' B ↗');tag(row,'output','',v).title=String(score);
      tag(row,'span','','> '+threshold);
      tag(row,'span','',(ok?'✓ ':'× ')+verdict(t,pred));
      row.title=t('Trace this program','逐步运行该程序')+' · '+score;
    }
    desc.textContent=hits+t(' of 4 match the catalog. ',' 组与目录标签相同，共 4 组。')+
      (finite?t('Each score has its own scale. Select a row to step through the calculation.',
        '每个程序的分数量纲不同。点按一行查看该程序的逐步计算。'):
        t('A NaN fails the strict comparison. Only AUC ranking replaces it with 0.',
        'NaN 不满足严格大于。仅在 AUC 排序时替换为 0。'));
  }
  return {run,receive,clear(){candidate=null;request++;table.replaceChildren()}};
}
