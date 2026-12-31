export function danceView(search,t){
  const dances=[48,50,54,81],n=Number(search.get('dance'));
  const dance=dances.includes(n)?n:54;
  const head='<select class="r1-dance" aria-label="'+t('Reference dance','参考舞蹈')+'">'+
    dances.map(id=>'<option value="'+id+'"'+(id===dance?' selected':'')+'>'+t('Dance ','舞蹈 ')+id+'</option>').join('')+'</select>';
  function bind(panel,onChange,inspect){
    panel.querySelector('.r1-dance').onchange=e=>{
      const url=new URL(location.href);
      url.searchParams.set('dance',e.target.value);
      url.hash='r1';
      onChange(url);
    };
    panel.querySelector('.r1-jump').onclick=inspect;
  }
  function originals(raw,scroller,task,render){
    if(scroller.querySelector('.g1-files')||!task.typed)return;
    const sources=document.createElement('label'),select=document.createElement('select');
    sources.className='g1-files';
    select.setAttribute('aria-label',t('Published source file','作者的源文件'));
    task.typed.forEach((file,i)=>select.append(new Option(file.name,String(i))));
    sources.append(select);raw.before(sources);
    select.onchange=()=>{
      const file=task.typed[Number(select.value)];
      task.language=file.name.endsWith('.py')?'Python':'C++';
      task.source=file.href;task.raw=file.text;render();scroller.scrollTop=0;
      raw.closest('.bench').querySelector('.watch output').textContent=task.language;
    };
  }
  return {options:{dance},head,bind,originals,
    extra:'<button class="r1-jump">'+t('Inspect plan','查看规划')+'</button>'};
}
