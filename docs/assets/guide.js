(()=>{
  const params=new URLSearchParams(location.search);
  const zh=params.get('lang')==='zh';
  const t=(en,zhLabel)=>zh?zhLabel:en;
  const pick=a=>Array.isArray(a)?t(...a):a;
  document.documentElement.lang=t('en','zh-CN');
  const q=sel=>document.querySelector(sel);
  function el(tag,cls,txt){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(txt!==undefined)node.textContent=pick(txt);
    return node;
  }
  function anchor(href,txt,cls){
    const a=el('a',cls,txt);a.href=href;return a;
  }
  function links(items){
    const line=el('div','links');
    for(const item of items.filter(Boolean))line.append(anchor(...item));
    return line;
  }
  function local(dir='',hash='',args=''){
    const doc=location.protocol==='file:'?'index.html':'';
    const parts=[zh?'lang=zh':'',args].filter(Boolean);
    return '../'+(dir?dir+'/':'')+doc+(parts.length?'?'+parts.join('&'):'')+(hash?'#'+hash:'');
  }
  function updateLanguage(){
    const u=new URL(location.href);
    if(zh)u.searchParams.delete('lang');else u.searchParams.set('lang','zh');
    q('.lang').href=u.href;
  }
  function update(params){
    const u=new URL(location.href);
    for(const [k,v]of Object.entries(params))if(v)u.searchParams.set(k,v);else u.searchParams.delete(k);
    history.replaceState(null,'',u);updateLanguage();
  }
  const guides=[['jepa','JEPA','双臂操作'],['experiments','Experiments','实验'],['wsp','WSP','权重编程']];
  function init(id,title,overline,summary,references){
    document.title=pick(title)+' · Heuristic Learning';
    const bar=el('div','bar'),home=anchor(local(),'','brand');
    const logo=el('img');logo.src='../assets/mark.svg';logo.alt='';logo.width=logo.height=30;
    home.append(logo,'Heuristic Learning');
    const nav=el('nav');
    nav.append(anchor(local('','collection'),['Collection','资源库'],'back'));
    for(const [dir,en,cn] of guides)if(dir!==id)nav.append(anchor(local(dir),[en,cn]));
    nav.append(anchor('?',t('中文','English'),'lang'));
    bar.append(home,nav);q('header').append(bar);updateLanguage();
    window.addEventListener('hashchange',updateLanguage);
    const mast=el('div','mast');mast.append(el('p','eyebrow',overline),el('h1',null,title),el('p','lead',summary),links(references));
    q('main').prepend(mast);
    const foot=el('div','foot');
    foot.append(anchor('#top',['Back to top ↑','返回顶部 ↑']),anchor(local('','citation'),'BibTeX'),
      anchor('https://github.com/LV-Robotics-Lab/awesome-heuristic-learning','GitHub ↗'));
    q('footer').append(foot);
  }
  function filterBar(filterName,options,caption){
    const bar=el('div','tools'),sel=el('select'),field=el('input'),count=el('span','total');
    sel.setAttribute('aria-label',pick(filterName));
    for(const [k,label]of options)sel.add(new Option(pick(label),k));
    sel.value=options.some(([k])=>params.get('group')===k)?params.get('group'):'';
    field.type='search';field.placeholder=pick(caption);
    field.setAttribute('aria-label',field.placeholder);
    field.value=params.get('q')||'';count.setAttribute('role','status');
    const empty=el('p',null,['No matches. Try another search or group.','没有匹配项，请更换关键词或分组。']);
    empty.id='empty';empty.hidden=true;
    bar.append(field,sel,count);q('main').append(bar,empty);
    return (rows,sections=[])=>{
      const refresh=()=>{
        const query=field.value.trim().toLowerCase().split(/\s+/);
        let n=0;
        for(const node of rows){
          const match=(!sel.value||sel.value===node.dataset.group)&&query.every(word=>node.dataset.search.includes(word));
          node.hidden=!match;if(match)n++;
        }
        for(const section of sections)section.hidden=!section.querySelector('.entry:not([hidden])');
        count.textContent=n+' / '+rows.length;empty.hidden=n>0;
      };
      function change(){update({group:sel.value,q:field.value});refresh()}
      sel.onchange=change;field.oninput=change;refresh();
    };
  }
  function reveal(){
    const target=document.getElementById(location.hash.slice(1));
    if(target)requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
  }
  window.guide={zh,t,pick,params,q,el,anchor,links,local,update,init,filterBar,reveal};
})();
