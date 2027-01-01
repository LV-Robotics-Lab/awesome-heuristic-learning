import {tag} from '../program-view/view.js';

const math={mul:'×',add:'+',sub:'−'};
const fmt=x=>Number(x.toPrecision(8)).toString();
const names=['a','b','c','d','e','g','h','j','y'];
const term=(id,x)=>id===null?fmt(x):typeof id==='string'?id:names[id];
const compose=([op,,,l,r,x,y])=>term(l,x)+' '+math[op]+' '+term(r,y);
export const POST='https://x.com/lizaixi01/status/2138879382521602555';
export const ARCHIVE='https://zenodo.org/records/11046967';

export function program({panel,tr:t},select){
  const $=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
  const scroll=$('.scrollcode'),raw=$('.rv-raw'),guide=$('.rv-guide'),code=$('.listing');
  const header=tag($('.editor'),'div','bc-form');
  const line=tag(header,'code'),desc=tag(header,'div');
  const message=tag(desc,'span'),inspect=tag(desc,'button','',t('Calls','调用'));
  inspect.setAttribute('aria-pressed','false');
  scroll.before(header);
  const calls=tag(scroll,'div','bc-calls');calls.hidden=true;
  $('.program-size').textContent='53 B';
  $('.rv-raw select').add(new Option('f · Python','f'));
  $('.rv-raw a').href=POST;
  const guideItems=[
    [t('What does this estimate?','估算的是什么？'),
     t('The ratio of measured capacity to the 1.1 Ah rating is state of health (SOH). A value of 90% means the cell can deliver about 0.99 Ah on the test. A new cell may exceed its rating. SOH does not say how full the cell is now.',
       '电池健康度 SOH 等于实测容量除以额定容量 1.1 Ah。90% 表示本次测试能放出约 0.99 Ah。新电池的实测值可能超过标称容量。健康度与此刻剩余多少电量是两个概念。')],
    [t('Three numbers from a charge','从充电过程读取三个数'),
     t('t is the constant-current duration in seconds. q is the charge delivered in the constant-voltage phase, in ampere hours. s is the duration of that phase in seconds. They are features in Wang et al.’s archive. The post gives the expression. This assignment of its three inputs reproduces the reported errors.',
       't 是恒流充电时长（秒），q 是恒压阶段充入的电量（安时），s 是恒压阶段时长（秒）。三列都来自 Wang 等整理的特征表。作者公布了公式，这种输入对应关系能复得帖中误差。')],
    [t('Why a product?','为什么要相乘？'),
     t('The first two terms give a starting estimate using q. The other term adds a duration correction. Holding t fixed, more time in the constant-voltage phase increases the estimate. Its effect depends on t because the expression multiplies s by t.',
       '前两项用 q 给出初始估计，后半段按时间修正。固定 t 时，恒压时间越长，估计越高。由于式子里有 t 和 s 的乘积，s 的作用随 t 改变。')],
    [t('Which records count?','哪些记录参与了比较？'),
     t('The MIT test follows the paper’s split and outlier filter, including the label, and uses the first row of each adjacent pair. Its network score averages percentage errors over ten saved prediction sets. The 2018 and HUST selections use every feature row without filtering. Six MIT cells overlap. The author reports fitting on 2017 data without publishing a list of cells used for fitting.',
       'MIT 测试按论文划分并去异常，筛选涉及标签，再取每对相邻记录的首行。网络分数平均归档十次预测的绝对百分比误差。另两组用未经筛选的全部特征行，2018 批次与第一组重叠 6 块。作者自述在 2017 年数据上拟合，未列出拟合所用电池。')],
    [t('Read the trace','如何看执行记录'),
     t('The original Python lambda runs on three tracked numbers. Each highlighted span comes from Python’s executed arithmetic instruction. Names a through y are local display labels. Measurement and error appear after f returns. The full-speed pass then evaluates successive records. Pause and select an operation to inspect it.',
       '原始 Python 函数在三个带记录功能的数值上执行。亮起的片段来自实际执行的算术指令。a 到 y 仅方便对照中间值。函数返回后才显示实测值和误差。接下来程序逐条计算该电池的剩余记录，可暂停后点任意运算细查。')]
  ];
  for(const [heading,body]of guideItems){
    const box=tag(guide,'section');tag(box,'h4','',heading);tag(box,'p','',body);
  }
  let formula='',mode='trace',last=null,at=0,open=false;
  const rows=[];
  for(let i=0;i<11;i++){
    const row=tag(code,'button','bc-line');
    const no=tag(row,'span','',String(i+1).padStart(2,'0'));
    const expr=tag(row,'code'),out=tag(row,'output');
    row.onclick=()=>select(i);
    rows.push({row,no,expr,out});
  }
  const span=(s,a,b)=>{
    line.replaceChildren(document.createTextNode(s.slice(0,a)));
    tag(line,'mark','',s.slice(a,b));
    line.append(s.slice(b));
  };
  function drawCalls(r,i){
    calls.replaceChildren();
    tag(calls,'h4','',t('Python · current record','Python · 当前记录'));
    tag(calls,'p','',t('Each row is an operation inside f. Select it to inspect both values.','每行是 f 内部的一次运算。点击查看两个操作数。'));
    const fn=tag(calls,'button','', 'observe → f(t, q, s)');fn.onclick=()=>select(0);
    r.ops.forEach((o,j)=>{
      const [op,a,b,,,x,y,z]=o;
      const row=tag(calls,'button');row.disabled=j>=i;
      tag(row,'span','','f → '+op+' · '+(a+1)+'–'+b);
      tag(row,'code','',j<i?fmt(x)+' '+math[op]+' '+fmt(y)+' = '+fmt(z):'—');
      row.onclick=()=>select(j+1);
    });
    const a=tag(calls,'button','',t('Score after return','返回后评估'));a.disabled=i<10;a.onclick=()=>select(10);
  }
  function draw(r,i,ensure=false){
    if(!r)return;
    const fresh=last!==r;
    last=r;at=i;
    const op=r.ops[i-1];
    if(mode!=='trace')return;
    if(i===0){span(formula,9,14);message.textContent=t('Read three charging features','读入三个充电特征')}
    else if(i===10){
      span(formula,0,1);message.textContent=t('Compare with measured capacity','与实测容量对照');
    }else{
      const [kind,a,b,,,x,y]=op;
      span(formula,a,b);
      message.textContent=fmt(x)+' '+math[kind]+' '+fmt(y)+' = '+fmt(op[7]);
    }
    if(open){drawCalls(r,i);return}
    const pct=x=>x.toFixed(3)+'%';
    for(const [j,item]of rows.entries()){
      const {row,expr,out}=item;
      const p=r.ops[j-1];
      if(fresh||!expr.textContent){
        expr.textContent=j===0?'f(t, q, s)':j===10?'|y / SOH − 1| × 100':names[j-1]+' = '+compose(p);
      }
      const label=j===0?t('3 inputs','3 项输入'):j===10?pct(r.err):j===9?pct(r.estimate*100):fmt(p[7]);
      out.textContent=j>i?'':label;
      out.title=j>i||!p?'':String(p[7]);
      row.classList.toggle('active',i===j);row.classList.toggle('read',j<i);
      row.setAttribute('aria-current',i===j?'step':'false');
    }
    if(ensure)reveal();
  }
  function reveal(){
    if(open||mode!=='trace')return;
    const el=rows[at].row,box=el.getBoundingClientRect(),v=scroll.getBoundingClientRect();
    if(box.top<v.top||box.bottom>v.bottom-6)scroll.scrollTop+=box.top-v.top-v.height*.52;
  }
  function toggle(key,expanded=false){
    mode=key;open=expanded;
    code.hidden=mode!=='trace'||open;
    guide.hidden=mode!=='guide';raw.hidden=mode!=='raw';
    header.hidden=mode!=='trace';calls.hidden=!open;
    inspect.textContent=open?t('Trace','逐行'):t('Calls','调用');
    inspect.setAttribute('aria-pressed',String(open));
    for(const b of all('[data-version]')){
      b.classList.toggle('on',b.dataset.version===mode);
      b.setAttribute('aria-pressed',String(b.dataset.version===mode));
    }
    scroll.scrollTop=0;
    draw(last,at,true);
  }
  for(const b of all('[data-version]'))b.onclick=()=>{select(null);toggle(b.dataset.version)};
  inspect.onclick=()=>{select(null);toggle('trace',!open)};
  $('.rv-location').onclick=()=>{select(null);toggle(mode==='guide'?'trace':'guide')};
  toggle('trace');
  return {draw,reveal,set(text){formula=text;$('.rv-raw pre').textContent=text;last=null;toggle('trace')},
    trace(){if(mode!=='trace'||open)toggle('trace')}};
}
