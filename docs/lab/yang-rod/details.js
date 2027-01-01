import {tag} from '../program-view/view.js';
import {methods} from './data.js';
import {digits,labels} from './guide.js';

function table(parent,caption,head){
  const el=tag(parent,'table','yr-table');
  tag(el,'caption','',caption);
  const header=tag(tag(el,'thead'),'tr');
  for(const x of head)tag(header,'th','',x).scope='col';
  const body=tag(el,'tbody');
  return (label,items,law)=>{
    const row=tag(body,'tr');tag(row,'th','',label).scope='row';row.dataset.row=law;
    return items.map(item=>tag(row,'td','',item));
  };
}

const workers=new URL('./worker.js',import.meta.url);
export function details({panel,tr:t,signal},source,settings,useFit,halt){
  const $=s=>panel.querySelector(s);
  const sheet=$('.yr-sheet'),work=$('.yr-work'),fit=$('.yr-fit'),test=$('.yr-test');
  const names=labels(t);
  let owner,worker;
  function stop(){worker?.terminate();worker=null}
  function close(focus=true){
    stop();sheet.hidden=true;work.inert=false;
    fit.ariaExpanded=test.ariaExpanded='false';
    if(focus)owner?.focus({preventScroll:true});
  }
  const p=(s,cls='')=>tag(sheet,'p',cls,s);
  function show(kind,wide=false){
    const {hz,models,origin}=settings();
    const isFit=kind==='fit';
    stop();halt();sheet.hidden=false;work.inert=true;
    owner=isFit?fit:test;
    fit.ariaExpanded=String(isFit);test.ariaExpanded=String(!isFit);
    sheet.replaceChildren();sheet.dataset.state='running';
    sheet.dataset.kind=kind;sheet.dataset.wide=String(wide);
    const header=tag(sheet,'div','yr-heading');
    const title=isFit?t('Fit six experiments','六次实验拟合'):t('Test on 100 °C','100 °C 留出检验');
    tag(header,'h3','',title+' · '+hz+' Hz');
    const back=tag(header,'button','yr-dismiss',t('Close','关闭')+' ×');
    back.onclick=()=>close();
    sheet.scrollTop=0;back.focus({preventScroll:true});
    if(isFit){
      p(t('Three trials at 50 °C and three at 75 °C. Each row fits a fresh set of coefficients. The browser minimizes the interior error on those six runs only.',
        '使用 50 °C 与 75 °C 各三次实验。浏览器为每种方程重新寻找系数，拟合仅使用这六次的内部温升误差。'));
    }else{
      p(origin+' · '+t('Current coefficients, frozen across all three trials. The first readings initialize the model. TC1 and TC6 then supply the boundary history. TC2–TC5 are revealed after each prediction.',
        '三次实验共用当前系数。开局以实测值初始化，随后由 TC1 与 TC6 提供边界条件。每次预测结束才读取 TC2 至 TC5。'));
    }
    const head=isFit?[t('Model','模型'),'k',t('β or c','β 或 c'),'RMSE']:
      [t('Model','模型'),'#1','#2','#3',t('Pooled','合计')];
    const cap=isFit?t('Training RMSE · °C','训练均方根误差 · °C'):t('Test RMSE · °C','测试均方根误差 · °C');
    const add=table(sheet,cap,head),cells={};
    for(const m of methods)cells[m]=add(names[m],head.slice(1).map(()=>'—'),m);
    const status=p(t('Computing locally…','本机计算中…'),'yr-sheet-state');
    status.role='status';
    const highlight=law=>{for(const key of methods)cells[key][0].parentElement.classList.toggle('yr-running',key===law)};
    const update=(law,{k,loss,rmse})=>{
      const [a,b,c]=cells[law];
      a.textContent=digits(k,5);b.textContent=law==='none'?'—':digits(loss,5);
      c.textContent=digits(rmse,5);
      a.title=String(k);b.title=String(loss);c.title=String(rmse);
    };
    function finishFit(results){
      for(const m of methods)update(m,results[m]);
      highlight();
      const evaluations=methods.reduce((total,m)=>total+results[m].evaluations,0);
      status.textContent=t('Evaluations','误差计算')+' '+evaluations.toLocaleString('en-US')+' · '+t(wide?'Wide search':'Start at k = 1',wide?'宽范围搜索':'从 k = 1 开始');
      p(t('k and β are rates in s⁻¹. Fixed loss c is in °C/s. The local search starts at k = 1. Wide search first scans rates from 10⁻⁵ to 10⁷. Both refine the bracket by golden sections.',
        'k 与 β 的单位是 s⁻¹，固定散热率 c 为 °C/s。局部搜索从 k = 1 起步，宽搜索先在 10⁻⁵ 至 10⁷ 之间扫描。两者都用黄金分割法缩小范围。'));
      if(results.constant.atLimit)p(t('Fixed loss reached our search limit. Very large k and c can give similar errors. Check all three 100 °C trials before choosing a fit.',
        '固定散热模型碰到本页搜索边界。很大的 k 和 c 也能得到相近误差。可应用拟合，再看三次 100 °C 检验。'),'yr-caution');
      else p(t('Try a wider search. Fixed loss can improve the training score yet increase the error on 100 °C. Yang described a bound but did not publish its value.',
        '可以扩大搜索范围。固定散热模型可能在训练集误差更低，在 100 °C 反而更高。Yang 提到边界，未给出界值。'));
      const actions=tag(sheet,'div','yr-buttons');
      tag(actions,'button','yr-apply',t('Apply fit','应用拟合')).onclick=()=>{close();useFit(results,wide)};
      tag(actions,'button','yr-wide',t(wide?'Local search':'Wider search',wide?'局部搜索':'宽范围搜索')).onclick=()=>show('fit',!wide);
      tag(actions,'button','yr-fit-source','fit.js ↗').onclick=()=>{close();source.file('fit.js')};
    }
    function finishTest(results){
      const {rows,total}=results;
      for(const {law,perRun,pooled}of rows){
        const values=[...perRun,pooled];
        cells[law].forEach((x,i)=>{x.textContent=digits(values[i],4);x.title=String(values[i])});
      }
      status.textContent='3 × '+(300*hz).toLocaleString('en-US')+' × 4 = '+total.toLocaleString('en-US')+' '+t('errors · t > 0','个误差 · t > 0');
      p(t('Yang reported 8.62, 0.49 and 4.20 °C in row order. His solver and fitting bounds are unavailable. The values above come from the local implementation and use your settings.',
        'Yang 依表中顺序报告 8.62、0.49、4.20 °C。原求解器与拟合边界未公开。上表是本页独立实现按当前设置的实算结果。'));
      p(t('This measures reconstruction with both outer temperatures supplied. It does not test forecasts of future boundary temperatures, wind changes or other materials.',
        '本实验给出两端实测温度，检验内部温升重建。没有检验对未来边界的预测，风速与材料也未变化。'));
      const actions=tag(sheet,'div','yr-buttons');
      tag(actions,'button','yr-next-fit',t('Refit on six','六次重新拟合')).onclick=()=>show('fit');
      tag(actions,'button','yr-test-source','experiment.js ↗').onclick=()=>{close();source.file('experiment.js')};
    }
    function fail(reason){
      stop();status.textContent=t('Could not compute','计算失败')+' · '+reason;sheet.dataset.state='error';
    }
    try{
      const live=new Worker(workers,{type:'module'});worker=live;
      live.onerror=e=>{if(worker===live)fail(e.message)};
      live.onmessage=({data})=>{
        if(worker!==live||signal.aborted)return;
        if(data.error){fail(data.error);return}
        if(data.progress){
          const {law,progress}=data;
          highlight(law);update(law,progress);
          status.textContent=names[law]+' · '+t('Round ','第 ')+progress.round+' / 45';
          return;
        }
        stop();sheet.dataset.state='complete';
        if(isFit)finishFit(data.results);else finishTest(data.results);
      };
      live.postMessage({kind,hz,models,wide});
    }catch(e){fail(e.message)}
  }
  signal.addEventListener('abort',stop,{once:true});
  fit.onclick=()=>show('fit');test.onclick=()=>show('test');
  close(false);
  return {close,get visible(){return !sheet.hidden}};
}
