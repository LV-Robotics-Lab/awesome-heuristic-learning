import {view} from '../program-view/view.js?v=survey4';
import {board,word} from './board.js';
import {guide,describe} from './guide.js';
import {source} from './references.js';
import {scores} from './scores.js';

function layout(t){
  return {
    id:'penlogic',link:source,style:new URL('style.css',import.meta.url),bind,chunk:42,delay:375,
    loading:t('Checking the original solver and vocabulary…','正在核验原版程序和词表…'),
    note:t('PenLogic · Switch the names in the same puzzle, then try the follow-up parser. The 1,080-question comparison uses the frozen solver.',
           'PenLogic · 给同一道题换两个名字，再试试作者后续写的解析器。1,080 题对照只用冻结版。'),
    top:'<strong>PenLogic</strong><select class="pl-task" aria-label="'+t('Reasoning task','推理任务')+'"></select>'+
      '<button class="pl-data">'+t('All scores','完整成绩')+' ↗</button>',
    html:'<div class="pl-live">'+
      '<div class="pl-config"><div class="pl-variants"><button></button><button></button></div>'+
      '<select aria-label="'+t('Program version','程序版本')+'"></select></div>'+
      '<div class="pl-question"><strong></strong><button class="pl-input">'+t('Input','原题')+' ↗</button></div>'+
      '<div class="pl-help"></div><div class="pl-plan" hidden></div><div class="pl-board"></div>'+
      '<div class="pl-readout"><div><small></small><output></output></div><div><small>'+t('Answer','答案')+'</small><output></output></div></div></div>'+
      '<div class="pl-sheet" role="dialog" aria-modal="false" hidden><header><strong></strong><button>'+t('Close','关闭')+' ×</button></header>'+
      '<div class="pl-body" tabindex="0"></div></div>'
  };
}
const labels=['(A)','(B)','(C)'];
function bind(ui){
  const {t,$,all,bench,signal}=ui;
  const task=$('.pl-task'),mode=$('.pl-config select'),variants=all('.pl-variants button');
  const input=$('.pl-input'),summary=$('.pl-data'),sheet=$('.pl-sheet'),body=$('.pl-body'),exit=$('.pl-sheet button');
  const [action,output]=all('.pl-readout output');
  const current=$('.pl-readout small'),boardEl=$('.pl-board');
  const args=new URLSearchParams(location.search);
  const titles=t(
    {swap:'Swap toys',rank:'Order badges',walk:'Trace a route',stack:'Close brackets',words:'Order adjectives'},
    {swap:'交换玩具',rank:'排列徽章',walk:'追踪路线',stack:'补齐括号',words:'形容词排序'});
  const choices=t({
    swap:['Alice · Bob','Zora · Niko'],rank:['Bird left of fox','Bird right of cat'],walk:['Last leg · 3','Last leg · 4'],
    stack:['Start with {','Start with <'],words:['teal','red']
  },{
    swap:['Alice · Bob','Zora · Niko'],rank:['鸟在狐左侧','鸟在猫右侧'],walk:['末段走 3 步','末段走 4 步'],
    stack:['首个符号为 {','首个符号为 <'],words:['青色 teal','红色 red']
  });
  for(const [key,name] of Object.entries(titles))task.add(new Option(name,key));
  const controls=[task,mode,...variants,input,summary];
  let info,edit=0,person=1,active,render,positions,opener,dispose,track=[],previous=0;
  for(const el of controls)el.disabled=true;
  function closeSheet(focus=false){
    sheet.hidden=true;dispose?.();dispose=null;
    if(focus)opener?.focus({preventScroll:true});
  }
  function openSheet(source,title){
    ui.pause();closeSheet();opener=source;
    $('.pl-sheet header strong').textContent=title;
    sheet.hidden=false;body.replaceChildren();body.scrollTop=0;
    exit.focus({preventScroll:true});
  }
  exit.onclick=()=>closeSheet(true);
  sheet.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeSheet(true)}};
  signal.addEventListener('abort',()=>closeSheet(),{once:true});
  summary.onclick=()=>{
    openSheet(summary,t('BIG-Bench Hard · 27 files','BIG-Bench Hard · 27 个文件'));
    dispose=scores(body,t);
  };
  input.onclick=()=>{
    openSheet(input,t('Exact English input','实际送入的英文原题'));
    const p=document.createElement('p'),pre=document.createElement('pre');
    p.textContent=active.task==='swap'?
      (active.edit===0&&active.person===1?t('The author’s puzzle.txt','作者的 puzzle.txt'):
        t('A controlled edit of puzzle.txt. Only names or the person being asked about have changed.','改写作者的 puzzle.txt，只改人名或提问对象。')):
      t('A new example written for this page. It is outside the scored split.','本站另写的小例子，不计入评测。');
    pre.textContent=active.text;body.append(p,pre);
  };
  function configure(preferred='frozen'){
    mode.replaceChildren();
    mode.add(new Option(task.value==='words'?t('Expanded','扩展词表'):t('Frozen','冻结版'),'frozen'));
    if(task.value==='swap')mode.add(new Option(t('Follow-up','后续版'),'transfer'));
    if(task.value==='words')mode.add(new Option(t('Manual','手工词表'),'manual'));
    mode.hidden=mode.options.length===1;
    mode.value=[...mode.options].some(o=>o.value===preferred)?preferred:'frozen';
    variants.forEach((b,i)=>{b.textContent=choices[task.value][i];b.setAttribute('aria-pressed',String(i===edit))});
  }
  function make(){
    const k=task.value;
    const key=k+'/'+edit+(k==='swap'?'/'+person:'');
    const text=info.inputs[key],items=[...text.matchAll(/^\([A-Z]\) (.+)$/gm)].map(m=>m[1]);
    const names=k==='swap'?text.split(' have toys:')[0].split(', ').map(s=>s.replace(/^and /,'')):[];
    return {key,mode:mode.value,task:k,edit,person,text,items,names};
  }
  function restart(c=make()){
    const url=new URL(location.href);
    for(const [key,value] of Object.entries({
      penTask:c.task==='swap'?'':c.task,penChange:c.edit||'',penAsk:c.task==='swap'&&c.person!==1?String(c.person):'',
      penVersion:c.mode==='frozen'?'':c.mode
    }))value?url.searchParams.set(key,value):url.searchParams.delete(key);
    if(url.href!==location.href)history.replaceState(null,'',url);
    ui.start(c);
  }
  task.onchange=()=>{edit=0;person=1;configure();restart()};
  mode.onchange=()=>restart();
  variants.forEach((b,n)=>b.onclick=()=>{edit=n;configure(mode.value);restart()});
  function sentences(c){
    const who=c.names[c.person];
    return {
      swap:[t('What does '+who+' have?',who+' 最后拿到了什么？'),
        c.mode==='transfer'?t('The new parser reads names from the assignments.','后续解析器从分配语句中读取人名。'):
        t('Pick a name to ask about that person.','点击人名，换一个提问对象。')],
      rank:[t('Which badge comes first?','最左边是哪枚徽章？'),
        t('Fox is left of cat. ','狐狸在猫左边。')+choices.rank[c.edit]+t('.','。')],
      walk:[t('Back at the starting point?','是否回到出发点？'),
        t('Start facing right. Turn left after each of the first three legs.','初始朝右，前三段结束时各左转一次。')],
      stack:[t('Which closing symbols are missing?','末尾还缺哪些右括号？'),
        t('Each opener adds a symbol. Each closer removes one.','左括号压栈，右括号弹栈。')],
      words:[t('Which word order fits?','哪个词序更自然？'),
        t('Compare size and color. The lower score wins.','比较大小和颜色的先后，逆序少的胜出。')]
    }[c.task];
  }
  function caption(e,c){
    if(!e)return t('Ready','等待运行');
    if(e.last){
      if(!e.result)return c.task==='swap'?
        t('No swap ran. Initial state shown.','没执行交换，保留初始状态。'):t('Both scores are equal.','两组分数相等。');
      if(c.task==='swap')return c.names[c.person]+' → '+word(t,c.items[labels.indexOf(e.result)]);
      if(c.task==='rank')return t('First · ','第一枚 · ')+word(t,['fox','cat','bird'][labels.indexOf(e.result)]);
      if(c.task==='walk')return t('Endpoint ','终点 ')+'('+e.path.at(-1).join(', ')+')';
      if(c.task==='words')return c.items[labels.indexOf(e.result)];
      return t('Read the stack backwards.','从右向左读栈。');
    }
    if(e.kind==='swap'||e.kind==='pair')return e.pair.join(' ↔ ')+
      (e.kind==='swap'?t(' · traded',' · 已交换'):'');
    if(e.kind==='option')return e.option+' '+word(t,c.items[labels.indexOf(e.option)])+' → '+e.match;
    if(e.kind==='rule')return e.rule;
    if(e.kind==='test'&&!e.passed)return t('Opening names do not match.','开头的人名不匹配。');
    if(e.kind==='try'||e.kind==='testorder')return t('Order ','排列 ')+e.attempt+' · '+
      (e.valid==null?t('testing','检验中'):e.valid?t('accepted','满足约束'):t('rejected','不满足约束'));
    return e.value;
  }
  function paint(e,c){
    const progress=e?.swaps||0;
    track.forEach((node,j)=>{
      const state=j<progress?'done':j===progress&&e?.kind==='pair'?'reading':e?.passed===false?'skipped':'';
      node.dataset.state=state;
      node.firstChild.textContent=state==='done'?'✓':state==='skipped'?'×':String(j+1);
    });
    const speed=Number($('.speed select').value);
    const duration=e&&e.step===previous+1?Math.min(290,285/speed):0;
    boardEl.style.setProperty('--pl-time',duration+'ms');
    previous=e?.step||0;
    render?.(e);
    current.textContent=e?positions.get(e.pos):titles[c.task];
    action.textContent=action.title=caption(e,c);
    output.textContent=e?.last?(e.result||t('Unknown','弃答')):'—';
    output.dataset.state=e?.last?(e.result?'answer':'abstain'):'';
    bench.dataset.answer=e?.last?e.result||'Unknown':'';
    bench.dataset.event=e?.kind||'';bench.dataset.line=e?.pos||'';
  }
  return {
    files(data){
      return Object.fromEntries(Object.entries(data.src).map(([file,text])=>[
        file,{text,link:source.replace('/tree/','/blob/')+'/'+file}
      ]));
    },
    ready(data){
      info=data;
      for(const el of controls)el.disabled=false;
      bench.dataset.python=info.python;bench.dataset.stepping=data.jspi?'suspended':'prefix';
      task.value=Object.hasOwn(titles,args.get('penTask'))?args.get('penTask'):'swap';
      edit=Number(args.get('penChange')==='1');
      person=['0','1','2'].includes(args.get('penAsk'))?Number(args.get('penAsk')):1;
      configure(args.get('penVersion'));
      return make();
    },
    program(c){
      closeSheet();active=c;
      const file=c.mode==='transfer'?'transfer.py':'solve.py';
      const lines=guide(t,c);
      positions=new Map(lines.map(([pos,k])=>[pos,k]));
      const [heading,hint]=sentences(c);
      $('.pl-question strong').textContent=heading;
      $('.pl-help').textContent=hint;
      const plan=$('.pl-plan');plan.replaceChildren();plan.hidden=c.task!=='swap';
      track=[];
      if(c.task==='swap'){
        // Show the clauses from the prompt. Only the Python frame marks a
        // trade as started, executed or skipped.
        for(const m of c.text.matchAll(/(\w+) and (\w+) swap toys/g)){
          const item=document.createElement('span');
          item.append(document.createElement('i'),document.createTextNode(m[1]+' ↔ '+m[2]));
          plan.append(item);track.push(item);
        }
      }
      render=board(boardEl,t,c,n=>{person=n;restart()});
      bench.dataset.task=c.task;bench.dataset.version=c.mode;
      const short=c.task==='words'?c.mode==='manual'?info.manual:info.words:file;
      return {file,lines,size:typeof short==='number'?short+t(' labels',' 词'):short};
    },
    resume:()=>closeSheet(),paint,value:e=>describe(e,t)
  };
}
export function mount(options){view(options,layout(options.tr))}
