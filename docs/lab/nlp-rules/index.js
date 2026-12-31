import {view,tag} from '../program-view/view.js';
import {repo,sha,historyFiles,source} from './manifest.js';

const set=['baseline','proposal','release'];
const examples=[
  'Who saw whom?', 'Cat and dog', 'Passive voice', 'Negation', 'Past tense',
  '17 or 71?', 'Measure words', 'Comparisons', 'Time', 'Conditions',
  'Robot and moon','Units','Duration','Two senses of light','Questions','Possession',
  'More than','Time or place','Waiting','Days and weeks','Money'
];
function lines(t){
  return [
    [12,t('Lexicon','词典'),t('The engine expands plurals and verb forms from the word list. A word can have more than one reading.',
      '引擎从词表展开复数和动词变化。同一个词可以有多种读法。')],
    [53,t('Index rules','规则索引'),t('A grammar rule starts with a type or a fixed word. The parser looks it up by that first element.',
      '语法规则以类别或固定单词开头。程序根据首项查找可以匹配的规则。')],
    [139,t('Tokenize','分词'),t('Normalize quotes, expand contractions and split English into words, numbers and punctuation.',
      '统一引号，展开缩写，再把英文分成单词、数字和标点。')],
    [64,t('Build a chart','建立解析表'),t('The chart stores phrases by start, category and end. A question mark changes the order of the candidate roots.',
      '解析表按起点、类别和终点保存短语。问号会改变程序尝试根节点的顺序。')],
    [92,t('Read a word','读取单词'),t('Start at the rightmost word. Add its dictionary readings and a fallback. If the word is unknown, keep the original spelling.',
      '从最右边的词开始，把词典译法和保底译法加入表内。未收录的词留下原文。')],
    [83,t('Keep a phrase','保留短语'),t('Recursive matches build Chinese from numbered slots. Crossed lines show a new order. The display stops at the first retained phrase of each span and its first crossing. A later rule can replace it.',
      '递归匹配按编号拼合中文。连线交叉表示语序变化。每段词显示首次入表的短语和首次换序，后续规则仍可替换它们。')],
    [122,t('Best ending','优选后半句'),t('Choose the best way to translate from this word onward. Fewer unknowns come first, then fewer pieces, fewer steps and fewer reversed pairs.',
      '选出从当前词到句尾的译法。依次比较未知词、片段、步骤和换序词对数量，越少越优。')],
    [151,t('Close a clause','合并分句'),t('Keep the selected trees and a separate literal reading. Punctuation closes a clause. At most 32 tokens share one chart.',
      '保存选中的解析树和单独的逐词译法。遇到标点或积累 32 个词元就结束一个片段。')],
    [164,t('Translation','完整译文'),t('Join the clauses. “Steps” counts entries and grammar rules in the chosen result. The larger trace includes candidates that did not win.',
      '拼接分句得到最终译文。结果中的步数只算入选的词条和语法规则。执行记录还包括参与比较但未入选的短语。')]
  ];
}
function names(t){
  return {baseline:t('Control','原始对照'),proposal:t('+ minutes','新增分钟规则'),release:t('Release','作者发布版')};
}
function layout(t){
  return {
    id:'nlp-rules',style:new URL('style.css',import.meta.url),link:source,delay:205,
    loading:t('Checking the translation engine and rule tables…','正在核对翻译引擎、词典和语法表…'),
    note:t('SaladDay · Switch A and B to change who stole the moon. Edit the English or compare three grammars on the public tests.',
      'SaladDay · 切换 A 和 B，看看谁偷了月亮。可以改写英文，也可以用公开题对比三版语法。'),
    top:'<span class="nl-title"></span><select class="nl-version" aria-label="'+t('Grammar revision','语法版本')+'"></select>'+
      '<button class="nl-tests">'+t('Test 21 pairs','对比 21 组')+'</button>',
    html:'<div class="nl-stage"><div class="nl-form"><div class="nl-choices">'+
      '<select class="nl-pair" aria-label="'+t('Contrast pair','对照句组')+'"></select>'+
      '<div class="nl-sides" role="group" aria-label="'+t('Sentence in the pair','选择对照句')+'">'+
      '<button data-side="0">A</button><button data-side="1">B</button></div>'+
      '<button class="nl-translate">'+t('Translate','翻译')+' ↵</button></div>'+
      '<textarea class="nl-input" rows="2" lang="en" maxlength="240" spellcheck="false" aria-label="'+t('English input','输入英文')+'"></textarea></div>'+
      '<div class="nl-board"><div class="nl-step"><b></b><button class="nl-rule" hidden></button></div>'+
      '<div class="nl-map"></div><div class="nl-caption"></div></div>'+
      '<div class="nl-result"><div><small class="nl-label"></small><span class="nl-stat"></span></div>'+
      '<output lang="zh-Hans"></output><div class="nl-literal"></div></div></div>'+
      '<div class="nl-report" hidden><div class="nl-report-head"><strong>'+t('Public checks','公开题对比')+'</strong>'+
      '<button class="nl-close">'+t('Back to translation','返回翻译')+' ×</button></div><div class="nl-scores"></div></div>',
    bind
  };
}

function selectNode(n){
  let chosen=null,score=-1;
  const visit=v=>{
    if(!v)return;
    // Prefer the strongest local reordering among the selected derivations.
    // Child swaps are counted only in the child that actually performed them.
    const inside=v.children||[];
    const local=v.swaps-inside.reduce((s,c)=>s+c.swaps,0);
    const weight=local*100+(v.j-v.i)+(inside.length>1?0.25:0);
    if(weight>score){score=weight;chosen=v}
    inside.forEach(visit);
  };
  n?.trees?.forEach(visit);
  return chosen;
}
function slots(n,words,t){
  const items=n?.children?.length?n.children:[n];
  const from=items.filter(Boolean).map((x,k)=>({slot:k+1,src:words.slice(x.i,x.j).join(' '),out:x.z||x.t}));
  let order=n?.pattern?[...n.pattern.matchAll(/(?<!@)[1-9]/g)].map(m=>+m[0]):[];
  if(!from.length)return null;
  if(!order.length||order.some(i=>!from[i-1]))order=from.map(p=>p.slot);
  const reversed=order.some((x,i)=>order.slice(0,i).some(y=>y>x));
  return {from,order,reversed,kind:reversed?t('Order changed','语序调整'):t('In order','顺序拼合')};
}
function map(root,diagram){
  const {from,order}=diagram;
  const fragment=document.createDocumentFragment();
  const rack=(items,title)=>{
    const row=tag(fragment,'div','nl-rack');
    row.style.gridTemplateColumns='repeat('+items.length+',minmax(0,1fr))';
    for(const item of items){
      const part=tag(row,'div','nl-chip');part.dataset.slot=item.slot;
      const text=item[title];
      tag(part,'i','',item.slot);
      tag(part,'span','',text);part.title=text;
      if(title==='out')part.lang='zh-Hans';
    }
  };
  rack(from,'src');
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 600 55');svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  for(const [k,i] of order.entries()){
    const a=600*(i-.5)/from.length,b=600*(k+.5)/order.length;
    const path=document.createElementNS(ns,'path');
    path.dataset.slot=i;path.setAttribute('d','M'+a+',0 C'+a+',33 '+b+',22 '+b+',55');
    path.setAttribute('vector-effect','non-scaling-stroke');svg.append(path);
  }
  fragment.append(svg);rack(order.map(i=>from[i-1]),'out');
  root.replaceChildren(fragment);
}
function bind(ui){
  const {$,all,t}=ui,namesByKey=names(t);
  const version=$('.nl-version'),pair=$('.nl-pair'),sides=all('.nl-sides button');
  const input=$('.nl-input'),translate=$('.nl-translate'),run=$('.nl-tests'),box=$('.nl-report');
  const graphic=$('.nl-map'),caption=$('.nl-caption'),output=$('.nl-result output'),result=$('.nl-result');
  const rule=$('.nl-rule'),label=$('.nl-label'),phase=$('.nl-step b');
  let sourceInfo,sentences=[],selected=10,side=0,report=null,grammarLine=null;
  $('.nl-title').replaceWith(ui.languagePicker('nlp-rules'));
  for(const name of set)version.add(new Option(namesByKey[name],name));
  for(const o of [version,pair,...sides,translate,input,run])o.disabled=true;
  function current(){return {input:input.value.trim(),version:version.value}}
  function edit(){
    side=sentences[selected].indexOf(input.value.trim());
    sides.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===side)));
    translate.disabled=!input.value.trim();
  }
  function publish(){
    const url=new URL(location.href);
    if(url.hash!=='#nlp-rules')return;
    for(const [name,v,def] of [['grammar',version.value,'release'],['pairing',selected,10],['side',side,0]]){
      if(v===def||v===-1)url.searchParams.delete(name);else url.searchParams.set(name,v);
    }
    history.replaceState(null,'',url);
  }
  function begin(){
    if(!input.value.trim())return;
    box.hidden=true;edit();publish();ui.start(current());
  }
  function select(i,j=0,key=version.value,go=true){
    selected=i;side=j;version.value=key;pair.value=i;
    input.value=sentences[i][j];edit();if(go)begin();
  }
  pair.onchange=()=>select(+pair.value,0);
  for(const b of sides)b.onclick=()=>select(selected,+b.dataset.side);
  version.onchange=begin;
  translate.onclick=begin;
  input.oninput=()=>{edit();ui.edit()};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();begin()}};
  run.onclick=()=>{
    ui.pause();box.hidden=false;
    if(!report){$('.nl-scores').textContent=t('Running all three grammars…','正在运行三版语法…');ui.check()}
    $('.nl-close').focus({preventScroll:true});
  };
  $('.nl-close').onclick=()=>{box.hidden=true;run.focus({preventScroll:true})};
  box.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();$('.nl-close').click()}};
  rule.onclick=()=>{if(grammarLine){ui.pause();ui.detail(...grammarLine)}};
  function empty(title,text){
    graphic.replaceChildren();tag(graphic,'div','nl-empty',title);tag(graphic,'p','',text);
  }
  function paint(e,c){
    rule.hidden=true;grammarLine=null;
    phase.textContent=lines(t).find(([n])=>n===e?.pos)?.[1]||t('English → Chinese','英语 → 中文');
    const finish=e?.output,span=finish?.spans.at(-1)||e?.span;
    let n=span?selectNode(span):e?.pos===122?selectNode(e.best):e?.node;
    let words=span?.words||e?.words||[];
    const word=e?.pos===92;
    if(word)n={i:e.i,j:e.i+1,z:e.entries.map(a=>a.z).filter((v,i,a)=>a.indexOf(v)===i).join(' · ')||e.raw};
    const d=n&&slots(n,words,t);
    if(d){
      map(graphic,d);
      caption.textContent=(word?(e.entries.length?t('Dictionary','词典'):t('Unknown word','未收录词')):d.kind)+'  ·  '+words.slice(n.i,n.j).join(' ')+' → '+n.z;
      caption.title=caption.textContent;
      if(n.rule){
        const grammar=c.version==='release'?'rules/grammar.txt':c.version;
        const pos=sourceInfo.data[grammar].split('\n').findIndex(s=>s.trim().replace(/\s*=>\s*/,' => ')===n.rule+' => '+n.pattern)+1;
        rule.textContent=n.rule+' → '+n.pattern+(pos?' ↗':'');rule.title=rule.textContent;
        rule.hidden=false;rule.disabled=!pos;grammarLine=pos?[grammar,pos]:null;
      }
    }else{
      caption.textContent='';caption.title='';
      if(e?.pos===12)empty(e.dict.toLocaleString()+t(' spellings',' 种拼写'),e.entries.toLocaleString()+t(' word readings',' 种词义'));
      else if(e?.pos===53)empty(e.rules.toLocaleString()+t(' rules',' 条规则'),e.heads+t(' first elements in the index',' 个规则首项'));
      else if(words.length||e?.tokens){
        graphic.replaceChildren();
        const wrap=tag(graphic,'div','nl-tokens');
        for(const word of words.length?words:e.tokens)tag(wrap,'span','',word);
        caption.textContent=t('The parser starts on the right.','解析从最右边的词开始。');
      }else empty(t('English → 中文','英语 → 中文'),e?t('No word tokens','没有词元'):t('Select A or B, or edit the text and press Translate.','切换 A 和 B，或编辑英文后点翻译。'));
    }
    result.dataset.final=String(!!finish);
    label.textContent=finish?t('Translation','完整译文'):span?t('Clause','分句'):e?.pos===122?t('Best ending','后半句优选'):t('Current reading','当前译法');
    output.textContent=finish?.text||span?.text||(e?.pos===122?e.tail.trees.map(a=>a.z).join(''):n?.z)||'—';
    output.title=output.textContent;
    $('.nl-stat').textContent=finish?[
      e.pass==null?'':e.pass?t('Matched','符合参考'):t('Miss','未匹配'),
      finish.steps+t(' steps',' 步'),finish.swaps+t(' swaps',' 个换序词对'),
      finish.unknown?finish.unknown+t(' unknown',' 个未知词'):''
    ].filter(Boolean).join(' · '):e?.compared?e.compared+t(' comparisons',' 次比较'):'';
    const info=$('.nl-literal');
    info.textContent=finish?t('Literal · ','逐词 · ')+finish.literal:
      e?.pos===83?t('A candidate. The chart can replace it.','候选短语仍可能被其他规则替换。'):
      e?.pos===122?t('The next word extends this ending.','程序会尝试把前面的词接入这段译文。'):'';
    info.title=info.textContent;
  }
  function value(e){
    switch(e.pos){
      case 12:return e.dict+' '+t('keys','个词形');
      case 53:return e.rules+' '+t('indexed rules','条语法规则');
      case 139:return e.tokens.join(' · ');
      case 64:return e.words.length+' '+t('columns','列');
      case 92:return e.raw+' → '+(e.entries[0]?.z||e.raw);
      case 83:return '['+e.node.i+','+e.node.j+') '+e.node.t+' → '+e.node.z;
      case 122:return e.tail.trees.map(a=>a.z).join('');
      case 151:return e.span.text;
      case 164:return e.output.text;
    }
  }
  function showReport(data){
    report=data;const root=$('.nl-scores');root.replaceChildren();
    const table=tag(root,'table'),head=tag(table,'thead'),line=tag(head,'tr');
    [t('Grammar','语法'),t('Pairs','句对'),t('Sentences','单句'),t('Substitutions','替换一致')].forEach(x=>tag(line,'th','',x));
    for(const v of set){
      const row=tag(table,'tr'),q=data.all[v];
      [namesByKey[v],q.total+'/21',q.correct+'/42',q.hold.filter(Boolean).length+'/'+data.tests.length].forEach(x=>tag(row,'td','',x));
    }
    const lost=data.all.proposal.lost[0];
    const gain=data.all.proposal.marks.findIndex((r,i)=>r.every(Boolean)&&!data.all.baseline.marks[i].every(Boolean));
    const pick=(id,j)=>{
      const s=sentences[id][j];
      const item=tag(root,'section','nl-change');
      tag(item,'b','',s);
      for(const v of ['baseline','proposal']){
        const b=tag(item,'button');
        tag(b,'span','',namesByKey[v]);tag(b,'strong','',data.all[v].translations[s]);tag(b,'span','','↗');
        b.onclick=()=>select(id,j,v);
      }
    };
    if(gain>=0){
      tag(root,'p','',t('The minute rule fixes a duration. Try either translation.','新增规则修正了时长。点任一译文可以单步检查。'));
      pick(gain,data.all.baseline.marks[gain].findIndex(ok=>!ok));
    }
    if(lost!==undefined){
      tag(root,'p','',t('But changing seconds to minutes now moves the time phrase onto the lamp.','换一个句式，分钟却错修饰了灯。'));
      pick(sourceInfo.pairs.length+lost,1);
    }
    tag(root,'p','nl-limit',t('The same engine ran all three grammars. A pair counts only when both translations match. Private tests and the 9,003-sentence corpus are excluded.',
      '三版共用同一引擎。两句都匹配才算通过一组。这里只核对公开题，不含保留试卷与 9,003 句语料。'));
  }
  return {
    files(info){
      const list={};
      for(const [key,text] of Object.entries(info.data)){
        const h=historyFiles[key],path=h?'rules/grammar.txt':key;
        list[key]={text,title:h?namesByKey[key]+' · grammar.txt':key,
          link:'https://github.com/'+repo+'/blob/'+(h?.sha||sha)+'/'+path};
      }
      return list;
    },
    ready(info){
      sourceInfo=info;
      sentences=info.pairs.map(([,items])=>items.map(r=>r[0])).concat(info.tests.map(a=>a.slice(0,2)));
      for(const [i,[name]] of info.pairs.entries())pair.add(new Option((i+1)+' · '+t(examples[i],name),i));
      for(const [i,row] of info.tests.entries())pair.add(new Option(t('Swap ','替换 ')+(i+1)+' · '+row[2]+' / '+row[3],i+info.pairs.length));
      for(const o of [version,pair,...sides,translate,input,run])o.disabled=false;
      const u=new URLSearchParams(location.search),key=u.get('grammar');
      const i=Number(u.get('pairing')??10);
      select(Number.isInteger(i)&&sentences[i]?i:10,u.get('side')==='1'?1:0,set.includes(key)?key:'release',false);
      return current();
    },
    program(){return {size:'7,836 B JS',file:'src/engine.js',lines:lines(t)}},
    paint,value,report:showReport,resume(){box.hidden=true}
  };
}
export function mount(options){view(options,layout(options.tr))}
