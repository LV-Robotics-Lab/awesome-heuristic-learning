(()=>{
  const {t,pick,q,el,anchor,links,local,update,init,reveal}=window.guide;
  const {source,categories,works}=window.wspStudy;
  const main=q('main'), categoriesInOrder=['core','cross','related','out','unclear','duplicate'];
  const byId=new Map(works.map(row=>[row.id,row]));
  const counts=Object.fromEntries(categoriesInOrder.map(key=>[key,works.filter(r=>r.category===key).length]));
  const versions=new Map();
  for(const row of works)if(row.duplicateOf){
    if(!versions.has(row.duplicateOf))versions.set(row.duplicateOf,[]);
    versions.get(row.duplicateOf).push(row);
  }
  const size=works.length,unique=size-counts.duplicate;
  init('wsp',['Programs, weights and feedback','程序、权重与评测反馈'],
    ['Weight-space programming / Source index','权重空间编程 / 来源索引'],
    [
      `Agents test and revise task programs in ${counts.core} studies. In ${counts.cross} others, evaluation guides changes to model weights.`,
      `${counts.core} 项研究中，智能体根据任务结果改进程序。另有 ${counts.cross} 项研究用评测结果指导权重修改。`
    ],
    [[source.url+'/tree/'+source.revision,['WSP collection ↗','原始 WSP 目录 ↗']],['works.csv',['Bilingual CSV ↓','下载中英文 CSV ↓']]]);
  q('.mast a[href="works.csv"]').download='works.csv';

  const guide=el('details','criteria');
  guide.id='criteria';
  guide.append(el('summary',null,['How to read the categories','分类标准与来源说明']));
  const intro=el('p',null,[
    'Start with the artifact that runs on the task. An agent can write code at every step even when the final policy lives in neural weights. A result counts as feedback when it changes the next proposal or determines which candidate survives.',
    '先看最终用什么执行任务。智能体即使全程编程，最终策略也可能保存在神经网络的权重中。只有评测结果影响下一次提案，或决定保留哪个候选方案，才构成这里所说的反馈。'
  ]);
  const examples=el('div','examples');
  for(const [id,name,what] of [
    ['manicycle','ManiCycle',['A robot’s failed attempts guide the next change to the demonstration script.','机器人失败后，智能体修改采集示范的脚本。']],
    ['weightcode','WeightCode',['The program writes changes into weights. Tests measure both the new skill and what the network retains.','程序把修改写入权重，评测同时检查新增能力和原有能力。']],
    ['tracr','Tracr',['A compiler translates an existing program into weights to study how the network works.','编译器把已有程序转换成权重，用于研究网络的内部机制。']]
  ]){
    const row=byId.get(id),box=el('div');
    box.append(el('p','caption',categories[row.category].label),anchor(local('wsp',id),name+' ↓'),el('p',null,what));
    examples.append(box);
  }
  const definitions=el('dl');
  for(const key of categoriesInOrder){
    const {label,description}=categories[key];
    definitions.append(el('dt',null,label),el('dd',null,description));
  }
  const method=el('p','scope',[
    `The ${size} sources represent ${unique} distinct works. Each work appears in one category. When a paper studies both programs and weight edits, a qualifying task program takes priority. The explanation identifies the relevant experiment. Performance figures come from the cited sources. Repository links may lead to software, logs or supplementary files. Some publishers and OpenReview may request browser verification. Additional links can lead to author pages or bibliographic records.`,
    `共 ${size} 个来源，对应 ${unique} 项不同工作。每项工作只归一类。同一论文若同时研究程序与权重编辑，且任务程序符合核心标准，优先列入 HL 核心。具体实验范围见每条理由。成绩来自所引来源，仓库可能提供代码、日志或补充材料。部分出版方与 OpenReview 会要求浏览器验证。附加链接也可能指向作者页或书目记录。`
  ]);
  const attribution=el('p','scope');
  attribution.append(t('The source list follows ','原始来源目录为 '),
    anchor(source.url,source.owner+' · '+source.name+' ↗'),t(' at ','，版本 '),
    anchor(source.catalog,source.revision.slice(0,7)+' ↗'),
    t('. This index provides independent classifications and explanations. See the ','。这里的分类与说明由本项目独立撰写。参见'),
    anchor(source.notice,['original scope and license notice ↗','原目录的许可范围说明 ↗']),t('.','。'));
  guide.append(intro,examples,definitions,method,attribution);
  main.append(guide);

  const controls=el('section','controls');
  controls.id='sources';
  controls.setAttribute('aria-label',t('Find a source','查找来源'));
  const searchLine=el('div','tools'),search=el('input'),total=el('span','total');
  search.type='search';
  search.placeholder=t('Search titles, reasons or sources','搜索标题、理由或来源');
  search.setAttribute('aria-label',search.placeholder);
  search.setAttribute('aria-controls','matches');
  total.setAttribute('role','status');
  total.setAttribute('aria-atomic','true');
  searchLine.append(search,total);
  const choices=el('div','choices');
  choices.setAttribute('role','group');
  choices.setAttribute('aria-label',t('Categories','分类'));
  for(const key of ['',...categoriesInOrder]){
    const btn=el('button');
    btn.type='button';btn.value=key;
    btn.setAttribute('aria-controls','matches');
    btn.append(el('span',null,key?categories[key].label:['All','全部']),el('span','num',String(key?counts[key]:size)));
    choices.append(btn);
  }
  const note=el('p','note'),reset=el('button','reset',['Clear filters','清除筛选']);
  reset.type='button';
  const empty=el('div','no-matches');
  empty.append(el('p',null,['No matching sources. Try a shorter phrase or clear the filters.','没有匹配的来源。试试更短的关键词，或清除筛选。']),reset);
  controls.append(searchLine,choices,note,empty);
  const list=el('div','rows');
  list.id='matches';
  main.append(controls,list);

  const fold=s=>s.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[‐‑–—]/g,'-');
  const sourceLabel=href=>{
    const {hostname}=new URL(href);
    return ({'arxiv.org':'arXiv','github.com':'GitHub','doi.org':'DOI','huggingface.co':'Hugging Face',
      'openreview.net':'OpenReview','proceedings.mlr.press':'PMLR','www.alphaxiv.org':'alphaXiv',
      'proceedings.iclr.cc':'ICLR','openaccess.thecvf.com':'CVF'})[hostname]||t('Source','原始来源');
  };
  const render=r=>{
    const row=el('article','entry'),head=el('div'),meta=el('div','meta'),heading=el('h3');
    row.id=r.id;row.dataset.group=r.category;
    const cat=categories[r.category];
    meta.append(el('span','kind',cat.label),el('span','year',String(r.year)));
    const permalink=anchor('#'+r.id,r.title);
    permalink.lang='en';
    permalink.title=t('Link to this source','此来源的固定链接');
    heading.append(permalink);
    const ref=[[r.source,sourceLabel(r.source)+' ↗']];
    if(r.evidence!==r.source)ref.push([r.evidence,r.evidence.startsWith('https://api.crossref.org/')?['Metadata ↗','题录 ↗']:['Evidence ↗','依据 ↗']]);
    if(r.material&&r.material!==r.evidence&&r.material!==r.source)
      ref.push([r.material,r.material.startsWith('https://github.com/')?['Repository ↗','仓库 ↗']:['Materials ↗','材料 ↗']]);
    head.append(meta,heading,links(ref));
    const body=el('div','rationale');
    body.append(el('p',null,r.reason),el('p','small',r.locator));
    const related=r.duplicateOf?[byId.get(r.duplicateOf)]:(versions.get(r.id)||[]);
    for(const other of related){
      const label=r.duplicateOf?t('Main study','对应研究'):t('Other version','其他来源');
      const target=anchor(local('wsp',other.id),label+' → '+other.title,'relation');
      body.append(target);
    }
    row.append(head,body);
    const index=fold([r.id,r.title,r.year,r.category,...cat.label,...r.reason,...r.locator,r.source,r.evidence,
      r.material,...related.map(s=>s.title)].join(' '));
    return {row,index};
  };
  const records=categoriesInOrder.flatMap(key=>works.filter(r=>r.category===key).map(render));
  list.append(...records.map(r=>r.row));

  let selected='';
  function refresh(){
    const words=fold(search.value.trim()).split(/\s+/);
    let n=0;
    for(const {row,index} of records){
      const show=(!selected||selected===row.dataset.group)&&words.every(word=>index.includes(word));
      row.hidden=!show;
      if(show)n++;
    }
    for(const button of choices.children)button.setAttribute('aria-pressed',String(button.value===selected));
    total.textContent=t(`${n} / ${size} sources`,`${n} / ${size} 个来源`);
    note.hidden=!selected;
    if(selected)note.textContent=pick(categories[selected].description);
    empty.hidden=!!n;list.hidden=!n;
  }
  function change(key){
    selected=key;
    const u=new URL(location.href);
    if(u.hash&&byId.has(u.hash.slice(1))){
      u.hash='';history.replaceState(null,'',u);
    }
    update({group:selected,q:search.value});refresh();
  }
  function restore(){
    const url=new URL(location.href),key=url.searchParams.get('group');
    search.value=url.searchParams.get('q')||'';
    selected=categoriesInOrder.includes(key)?key:'';
    refresh();
    const id=url.hash.slice(1);
    if(id===guide.id)guide.open=true;
    if(byId.has(id)&&document.getElementById(id).hidden){
      search.value='';selected='';update({group:'',q:''});refresh();
    }
    reveal();
  }
  for(const b of choices.children)b.addEventListener('click',()=>change(b.value));
  search.addEventListener('input',()=>change(selected));
  reset.addEventListener('click',()=>{search.value='';change('');search.focus()});
  window.addEventListener('hashchange',restore);
  restore();
})();
