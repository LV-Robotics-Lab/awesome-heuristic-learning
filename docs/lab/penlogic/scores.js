import {tag} from '../program-view/view.js';
import {reference,source} from './references.js';

const percent=(n,d)=>(100*n/d).toFixed(1)+'%';
const tasks={
  boolean_expressions:'布尔表达式',causal_judgement:'因果判断',date_understanding:'日期',disambiguation_qa:'指代消歧',
  dyck_languages:'括号配对',formal_fallacies:'逻辑谬误',geometric_shapes:'形状',hyperbaton:'形容词序',
  logical_deduction_five_objects:'排序 · 五件',logical_deduction_seven_objects:'排序 · 七件',
  logical_deduction_three_objects:'排序 · 三件',movie_recommendation:'电影推荐',multistep_arithmetic_two:'多步算术',
  navigate:'导航',object_counting:'计数',penguins_in_a_table:'表格',reasoning_about_colored_objects:'颜色推理',
  ruin_names:'改名双关',salient_translation_error_detection:'翻译错误',snarks:'讽刺',sports_understanding:'体育',
  temporal_sequences:'时间顺序',tracking_shuffled_objects_five_objects:'交换 · 五件',tracking_shuffled_objects_seven_objects:'交换 · 七件',
  tracking_shuffled_objects_three_objects:'交换 · 三件',web_of_lies:'真假话',word_sorting:'字词排序'
};
function table(parent,head,rows){
  const table=tag(parent,'table','pl-table');
  const tr=tag(tag(table,'thead'),'tr');
  head.forEach(name=>tag(tr,'th','',name).scope='col');
  const body=tag(table,'tbody');
  for(const [name,values] of rows){
    const row=tag(body,'tr');
    tag(row,'th','',name).scope='row';
    for(const v of values)tag(row,'td','',v);
  }
}
export function scores(body,t){
  let worker=null;
  const status=tag(body,'div','pl-status');
  const label=tag(status,'b'),button=tag(status,'button','',t('Run 1,080','重算 1,080 题'));
  label.setAttribute('role','status');
  label.textContent=t('Native Python check','原生 Python 核对');
  const hint=tag(body,'p','',t('Recompute in this browser with the original scripts and 27 public data files (≈3 MB). Qwen uses saved grades. No model runs.','在浏览器中用原脚本和 27 个公开数据文件重算，额外读取约 3 MB。Qwen 一列读取作者保存的判分，不重新运行模型。'));
  const details=tag(body,'div');
  function display(stats){
    details.replaceChildren();
    const head=tag(details,'div','pl-numbers');
    for(const [name,num] of [[t('Frozen','冻结版'),stats.correct],[t('Manual','手工版'),stats.manual],[t('Qwen · saved','Qwen · 存档'),stats.model]]){
      const entry=tag(head,'div');
      tag(entry,'small','',name);tag(entry,'strong','',percent(num,stats.total));
      tag(entry,'span','',num+' / '+stats.total);
    }
    const decisive=stats.won+stats.lost;
    tag(details,'p','',t(
      'PenLogic won '+stats.won+', lost '+stats.lost+' and tied '+stats.ties+'. Its '+percent(stats.won,decisive)+' win rate counts only the '+decisive+' questions where exactly one system was correct.',
      'PenLogic 胜 '+stats.won+'、负 '+stats.lost+'、平 '+stats.ties+'。胜率 '+percent(stats.won,decisive)+' 只在两方恰有一方答对的 '+decisive+' 题中计算。'));
    tag(details,'p','',t(
      'Qwen3.5-0.8B answered directly with thinking off. It hit the 96-token limit '+stats.capped+' times and missed '+stats.capped_wrong+' of those. PenLogic abstained '+stats.abstained+' times, all scored wrong.',
      'Qwen3.5-0.8B 关闭思考直接回答。触及 96 词元上限 '+stats.capped+' 次，其中 '+stats.capped_wrong+' 次答错。PenLogic 弃答 '+stats.abstained+' 题，全计为错。'));
    tag(details,'h4','',t('Name-change test · correct answers','改名测试 · 答对题数'));
    table(details,t(['Input','Total','Frozen','Follow-up'],['输入','题数','冻结版','后续版']),
      ['original','renamed','generated'].map((k,j)=>[t(['Original','Renamed','Synthetic'],['原名','改名','合成'])[j],stats.transfer[k]]));
    tag(details,'p','',t(
      'The follow-up parser only solves swaps. It never contributes to the main score. Synthetic questions share one new template.',
      '后续解析器只做交换题，不计入主成绩。合成题共用一个新模板。'));
    tag(details,'h4','',t('Per file · 40 questions each','每个文件 40 题'));
    tag(details,'p','',t(
      'The custom split holds out 40 questions after 10 development examples per file. Formats were familiar. Manual removes the extracted word labels. They added six correct answers, all on adjective order.',
      '作者自定划分，每份文件先选 10 道开发题，随后 40 道评测。题型已知。手工版去掉模型派生的词表，扩展词表多答对 6 题，全部来自形容词排序。'));
    table(details,t(['File','Frozen','Manual','Qwen','Skip'],['题型','冻结','手工','Qwen','弃答']),
      Object.entries(stats.files).map(([k,values])=>[t(k.replaceAll('_',' '),tasks[k]),values]));
    for(const [path,name] of [['BLOG.md',t('Author’s experiment','作者实验说明')],['final.log',t('Per-file log','逐项结果表')],['replay.py',t('Scoring script','评分脚本')]]){
      const a=tag(details,'a','',name+' ↗');a.href=source.replace('/tree/','/blob/')+'/'+path;
      a.rel='noopener noreferrer';a.target='_blank';
    }
  }
  display(reference);
  button.onclick=()=>{
    if(worker)return;
    button.disabled=true;delete label.dataset.verified;
    label.textContent=t('Checking inputs…','正在核验输入…');
    const w=worker=new Worker(new URL('./verify-worker.js',import.meta.url),{type:'module'});
    const finish=()=>{worker?.terminate();worker=null;button.disabled=false};
    const fail=err=>{
      finish();
      label.textContent=t('Check failed','核验中止');
      hint.textContent=t('Showing the native check. Could not verify every source. ','仍显示原生结果。未能核验全部资源。')+err;
      display(reference);
    };
    w.onmessage=({data})=>{
      if(data.count){
        label.textContent=data.count===data.total?t('Scoring…','计算中…'):data.count+'/'+data.total+t(' files',' 个文件');return;
      }
      if(data.error){fail(data.error);return}
      finish();display(data.stats);
      label.textContent=data.match?t('Browser matches native','与原生结果一致'):t('Browser differs','与原生结果不符');
      hint.textContent=t('The script checked every prompt and target. The comparison includes both sets of 1,080 Python answers. Qwen grades are saved.',
                         '脚本核验了全部题目与标准答案，同时对照两个版本各 1,080 条 Python 输出。Qwen 使用作者存档。');
      label.dataset.verified=String(data.match);
    };
    w.onerror=e=>fail(e.message);
  };
  return ()=>worker?.terminate();
}
