export const xy=n=>[n%35,Math.floor(n/35)];
export const point=n=>'('+xy(n).join(', ')+')';
export const fmt=(v,n=3)=>Number.isInteger(v)?String(v):String(Number(v.toFixed(n)));
export const pct=v=>(v*100).toFixed(1)+'%';
export const mean=v=>v.toFixed(4);
export const vars=['route','distance','size','unknown','gain','turn','remaining','revisited','visible'];
export const width=35,height=25,budget=115;

export function why(error,t){
  if(error.kind==='Compare')return t(
    'The comparison appears inside a product. This grammar accepts a comparison only as the test in a conditional expression.',
    '这里把比较结果当作乘数。评测语法只允许在条件表达式的判断部分使用比较。');
  if(error.kind==='Constant')return t(
    'The parser checks every branch, including this fallback. The number 1,000,000 exceeds the literal limit of 10,000.',
    '解析器检查每个分支，备用分支也在内。这里写的常数 1,000,000 超过了 10,000 的上限。');
  if(error.kind==='AugAssign')return t(
    'The += operator updates a name already in use. Each assignment must create a new variable.',
    '这里使用 += 更新已有的变量。评测要求每次赋值都创建新变量。');
  return t(
    'This is an if statement. The evaluator accepts up to eight simple assignments followed by one return. A conditional expression such as a if test else b can go inside a return.',
    '这里用了独立的 if 语句。评测只允许最多八次简单赋值和最后一个 return。可以在 return 内使用 a if test else b 形式的条件表达式。');
}

// Project real Python operations onto visual stops. No scores, tie-breaking,
// search, scans or moves are recomputed in this layer.
export function build(run,t){
  const steps=[],groups=[];
  let move=0,seen=-1,group,option=-1,available=0,selected=false;
  const start=(name,d=-1)=>{
    if(group)group.hasNext=d>=0;
    group={name,d,first:steps.length,seq:groups.length+1,returns:[]};
    groups.push(group);
    option=-1;available=0;selected=false;
  };
  function push(kind,engine,owner,value,more={}){
    const step={index:steps.length,kind,engine,owner,value,move,seen,group,option,available,selected,
      sourceLine:engine,line:0,...more};
    steps.push(step);
    group.last=step.index;
  }
  if(run.error){
    start(t('Check','校验'));
    for(const [line,name] of run.checked){
      push('checked',name==='return'?109:107,'parse_score › expression',name+' · '+t('parsed','语法通过'),
        {line,sourceLine:line});
    }
    const {line,kind,frames}=run.error;
    push('error',frames.at(-1)[1],frames.map(([f])=>f).join(' › '),kind+' · '+t('rejected','未通过'),
      {line,sourceLine:line});
    return steps;
  }
  const {result,scans,decisions}=run;
  start(t('Start','起点'));
  push('map',168,'run › world',point(scans[0][0])+' · '+run.free.length+t(' reachable',' 格可达'),
    {calls:[{path:'run › world › bfs',n:run.regions.length}]});
  const scan=()=>{
    seen=move;
    const n=scans[seen][2],inc=n-(scans[seen-1]?.[2]||0);
    push('scan',move?182:170,'run › scan','+'+inc+' · '+n+' / '+result.reachable);
  };
  scan();
  for(let i=0;i<decisions.length;i++){
    const {at,search,options,paths,best}=decisions[i];
    if(at!==move)throw Error('Unexpected frontier trace');
    start(t('Choice ','决策 ')+(i+1),i);
    push('candidates',146,'run › choose › candidates › bfs',
      search[1]+t(' cells · ',' 格 · ')+paths.length+t(' paths',' 条路线'));
    for(let j=0;j<options.length;j++){
      option=j;
      const [input,,rows]=options[j],to=paths[j].at(-1);
      push('features',147,'run › choose › potential',point(to)+' · visible = '+input[8]);
      push('input',148,'run › choose › score','#'+(j+1)+' · '+point(to),
        {line:1,sourceLine:1});
      for(const [line,name,value,terms] of rows){
        if(name==='return'){
          available++;
          group.returns.push(steps.length);
        }
        push('expression',148,'run › choose › score',name+' = '+fmt(value,5),
          {line,sourceLine:line,terms,variable:name});
      }
    }
    if(best===null){
      push('empty',150,'run › choose',t('No paths left','没有可用路线'));
      break;
    }
    option=best;
    selected=true;
    push('best',151,'run › choose › max','#'+(option+1)+' · '+point(paths[best].at(-1))+
      ' · '+fmt(options[best][1],5));
    const end=decisions[i+1]?.at??result.moves;
    while(move<end){
      move++;
      push('move',180,'run',point(scans[move][0]));
      scan();
    }
  }
  start(t('Result','结果'));
  push('coverage',187,'run',scans[seen][2]+' / '+result.reachable+' · '+pct(result.coverage));
  push('auc',188,'run',pct(result.auc));
  push('reward',192,'run',t('Map reward ','本图奖励 ')+result.reward.toFixed(6));
  return steps;
}

export function timing(e,byLine){
  if(byLine)return 325;
  switch(e.kind){
    case 'map':return 190;
    case 'checked':return 185;
    case 'move':return 115;
    case 'scan':return e.move?44:265;
    case 'best':return 210;
    case 'coverage':case 'auc':return 440;
    case 'candidates':return 100;
    default:return e.group.d===0&&e.option===0?120:16;
  }
}
