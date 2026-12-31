// Loading the gallery or following a hash must never contact a third party.
// A verified selection is held only for the current page lifetime.
let sessionFiles;
const modes=['manual','stand','forward_02','forward_04','forward_08','forward_06','reverse',
  'left','right','ccw','cw','start_stop','arc'];

async function acquire(loading,signal,t){
  const start=()=>{loading.classList.remove('elf-request');
    loading.textContent=t('Starting Python and MuJoCo…','正在启动 Python 和 MuJoCo…')};
  if(sessionFiles){start();return sessionFiles}
  const watch=loading.closest('.bench').querySelector('.watch span');
  watch.textContent=t('Choose a source to start','选择文件来源后启动');
  const {manifest,checked,remote,release,revision}=await import('./sources.js');
  signal.throwIfAborted();
  const spec=await manifest(signal);
  if(spec.revision!==revision)throw Error('ELF3 version mismatch');
  const link=release+'/tree/'+revision;
  loading.classList.add('elf-request');
  loading.innerHTML='<strong>'+t('Run ELF3 in this browser','在浏览器运行 ELF3')+'</strong>'+
    '<p>'+t('This simulation needs ten files of Python and robot geometry from ',
      '仿真需要十个 Python 和机器人模型文件，来自')+
    '<a target="_blank" rel="noopener noreferrer" href="'+link+'">'+t('the author’s repository','作者仓库')+'</a>'+
    t('. This revision includes no redistribution license. Files load only on request.',
      '。仓库未附再分发许可，按需从原址载入。')+'</p>'+
    '<div><button type="button" class="elf-get">'+t('Load from GitHub','从 GitHub 加载')+'</button>'+
    '<button type="button" class="elf-open">'+t('Choose local folder','选择本地文件夹')+'</button></div>'+
    '<input type="file" hidden multiple webkitdirectory><small role="status"></small>';
  const q=s=>loading.querySelector(s),get=q('.elf-get'),open=q('.elf-open'),input=q('input'),status=q('small');
  open.hidden=!('webkitdirectory' in input);
  status.textContent='faccdd8 · 139 kB · '+t('SHA-256 checked locally','本地校验 SHA-256');
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason);
    signal.addEventListener('abort',abort,{once:true});
    async function fetchFiles(selection){
      get.disabled=open.disabled=true;
      try{
        status.textContent=t('Checking release files…','正在核验文件…');
        let files;
        if(selection){
          files={};
          for(const f of selection){
            const path=f.webkitRelativePath.split('/').slice(1).join('/');
            if(!Object.hasOwn(spec.files,path))continue;
            if(f.size!==spec.files[path][0])throw Error(path);
            files[path]=new Uint8Array(await f.arrayBuffer());
          }
        }else files=await remote(signal,(n,total)=>{status.textContent=t('Verified ','已核验 ')+n+' / '+total});
        const valid=await checked(files,signal);
        signal.throwIfAborted();
        sessionFiles=valid;
        signal.removeEventListener('abort',abort);
        watch.textContent=t('Initializing','初始化');start();resolve(valid);
      }catch(e){
        if(signal.aborted)return;
        status.textContent=(selection?t('Choose the repository root at faccdd8. ','请选择 faccdd8 的仓库根目录。'):
          t('Try again or use a local checkout. ','请重试，或选择本地仓库。'))+e.message;
        get.disabled=open.disabled=false;
      }
    }
    get.onclick=()=>fetchFiles(null);
    open.onclick=()=>{input.value='';input.click()};
    input.onchange=()=>{if(input.files?.length)fetchFiles([...input.files])};
  });
}

function overview(panel,t){
  const item=document.createElement('section');
  item.className='elf-overview';
  item.innerHTML='<h3>'+t('How the walker balances','机器人怎样保持平衡')+'</h3>'+
    '<p>'+t('The 43.22 kg robot carries an inertial unit and joint encoders. Watch how delayed readings affect its next step.',
      '这台 43.22 千克的人形机器人用惯性单元和关节编码器感知身体状态。可以观察延迟的读数如何影响下一步。')+'</p>'+
    '<dl><dt>500 Hz</dt><dd>'+t('Python estimates motion and foot loading, then solves for joint angles and gains.',
      'Python 估算身体运动和双脚承重，求解关节目标角与增益。')+'</dd><dt>1 kHz</dt><dd>'+
    t('The motor loop computes torques. MuJoCo solves floor contacts and updates the body.',
      '电机控制环计算力矩，MuJoCo 求解足底接触并更新姿态。')+'</dd></dl>'+
    '<h4>'+t('Two experiments','两种试法')+'</h4><p>'+
    t('Inspect one of 12 flat-ground tests at 2.3 s. Or switch to Manual, press W twice, then push the waist with 80 N.',
      '可从十二项平地测试中任选一项，停在 2.3 秒查看。也可切换到手动，按两次 W，再用 80 牛顿推腰部。')+'</p>';
  panel.querySelector('.scrollcode').prepend(item);
  return item;
}

export function elf3(search,t,signal){
  const arg=search.get('elf');
  const choice=/^(?:[0-9]|1[0-2])$/.test(arg)?Number(arg):modes.indexOf(arg);
  const number=choice<0?4:choice,manual=!number;
  const labels=[
    t('Manual · pushes','手动 · 受推'),t('Stand','站立'),t('Walk 0.2 m/s','前进 0.2 米/秒'),
    t('Walk 0.4 m/s','前进 0.4 米/秒'),t('Walk 0.8 m/s','前进 0.8 米/秒'),t('Walk 0.6 m/s','前进 0.6 米/秒'),
    t('Reverse','后退'),t('Step left','左移'),t('Step right','右移'),t('Turn left','逆时针转向'),
    t('Turn right','顺时针转向'),t('Start and stop','起步与急停'),t('Arc','弧线')
  ];
  const options=labels.map((l,i)=>'<option value="'+modes[i]+'"'+(i===number?' selected':'')+'>'+
    (i?String(i).padStart(2,'0')+' · ':'')+l+'</option>');
  const head='<select class="elf-select" aria-label="'+t('ELF3 scenario','ELF3 情景')+'">'+options[0]+
    '<optgroup label="Gate A">'+options.slice(1).join('')+'</optgroup></select>';
  const button=(key,label,title)=>'<button class="elf-key" type="button" data-elf="'+key+'" aria-label="'+
    title+'" title="'+title+'">'+label+'</button>';
  const pad='<div class="elf-manual"><div>'+button('Q','↶ Q',t('Turn left','左转'))+
    button('W','↑ W',t('Forward','前进'))+button('E','↷ E',t('Turn right','右转'))+
    button('A','← A',t('Sidestep left','左移'))+button('S','↓ S',t('Backward','后退'))+
    button('D','D →',t('Sidestep right','右移'))+button(' ',t('Stop · Space','停步 · 空格'),t('Zero velocity command','速度指令归零'))+
    '</div><div>'+[60,80,100].map((n,i)=>button(String(i+1),n+' N',t('Set force ','设置推力 ')+n+' N')).join('')+
    button('[','−30°',t('Rotate the push clockwise','推力顺时针转 30°'))+
    button('P',t('Push','推一下'),t('Push the waist for 150 ms','推腰部 150 毫秒'))+
    button(']','+30°',t('Rotate the push counterclockwise','推力逆时针转 30°'))+
    button('M','μ 0.80 · M',t('Change sole friction','切换足底摩擦系数'))+'</div></div>';
  const extra='<div class="g1-probes elf-panel" tabindex="-1"><div class="elf-soles" title="'+
    t('Ground contact by sole capsule','足底碰撞体与地面接触')+'">'+t('L','左')+'<span>'+('<i></i>'.repeat(7))+'</span>'+
    t('R','右')+'<span>'+('<i></i>'.repeat(7))+'</span></div><output class="elf-split"></output>'+
    '<output class="elf-goal"></output><output class="elf-result"></output></div>'+
    (manual?pad+'<output class="elf-queue"></output>':'<button type="button" class="g1-inspect elf-inspect">'+
      t('Inspect at 2.3 s','停在 2.3 秒')+'</button>');
  const note=manual?t('W/S and A/D change speed by 0.1 m/s. Q/E change yaw by 0.2 rad/s. Space stops. Pick a force and direction, then press P. This manual trial is unscored.',
    'W/S 与 A/D 每次调速 0.1 米/秒，Q/E 每次调转速 0.2 弧度/秒。空格停步。选好推力与方向后按 P。手动试验不计分。'):
    t('Orange dots show foot contact with the floor. Compare them with the estimated load split. This controller was tested in simulation. Earlier hardware footage shows a helper and a fall.',
    '橙点表示足底实际触地，可与估计承重比例对照。此版策略仅在仿真中评测。早期真机视频有人搀扶，最后摔倒。');
  let intro,q,dots,split,cmd,outcome,queue,selector,pending='',finished=false;
  function bind(panel,reload,pause){
    q=s=>panel.querySelector(s);
    if(!sessionFiles)intro=overview(panel,t);
    q('.elf-select').onchange=e=>{
      const url=new URL(location.href);
      url.searchParams.set('elf',e.target.value);url.searchParams.delete('line');
      reload(url,e.target.value==='manual'?'.elf-panel':'.elf-select');
    };
    dots=Array.from(panel.querySelectorAll('.elf-soles i'));
    split=q('.elf-split');cmd=q('.elf-goal');outcome=q('.elf-result');
    if(!manual){q('.elf-inspect').onclick=pause;return}
    queue=q('.elf-queue');
    const buttons=Array.from(panel.querySelectorAll('.elf-key'));
    const keys=buttons.map(b=>b.dataset.elf);
    function press(ch){
      if(finished||buttons[0].disabled||pending.length>=24)return;
      pending+=ch;
      queue.textContent=t('Queued ','待执行 ')+pending.replaceAll(' ','␣');
    }
    buttons.forEach((b,i)=>{b.onclick=()=>press(keys[i])});
    document.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.isComposing||e.repeat||document.hidden||
        e.target.closest?.('select,input,textarea,[contenteditable],[role=slider]')||document.querySelector('dialog[open]'))return;
      if(e.key===' '&&e.target.closest?.('button,a')&&!e.target.closest('.elf-key'))return;
      const key=e.key.toUpperCase(),r=panel.getBoundingClientRect();
      if(!keys.includes(key)||r.bottom<0||r.top>innerHeight||buttons[0].disabled||finished)return;
      e.preventDefault();press(key);
    },{signal});
  }
  function keys(action){
    if(!manual)return;
    const value=pending;
    pending='';queue.textContent='';
    return action==='step'||action==='advance'?value:'';
  }
  function paint({elf:s,done}){
    if(!s)return;
    finished=done;
    const hit=new Set(s.touch.map(p=>p[0]));
    dots.forEach((el,i)=>el.classList.toggle('lit',hit.has(i)));
    split.textContent=s.weights?t('Load est. ','估计承重 ')+s.weights.map(x=>Math.round(x*100)+'%').join(' / '):'';
    const [x,y,w]=s.cmd;
    cmd.textContent=(x||y?t('Cmd ','指令 ')+x.toFixed(1)+(y?' / '+y.toFixed(1):'')+' m/s':'')+
      (w?(x||y?'\n':'')+t('Turn ','转向 ')+w.toFixed(1)+' rad/s':'');
    if(manual){
      for(const i of [1,2,3])q('[data-elf="'+i+'"]').setAttribute('aria-pressed',String(s.magnitude===40+i*20));
      q('[data-elf="M"]').textContent='μ '+s.mu.toFixed(2)+' · M';
      outcome.textContent=done?t('Safety stop','停止条件触发'):
        s.magnitude+' N · '+s.direction+'°'+(Math.hypot(...s.force)>0?t(' · pushing',' · 受推'):'');
      outcome.classList.toggle('fail',done);
    }else{
      const measured=s.passed!=null;
      outcome.textContent='Gate A · '+(measured?(s.passed?t('Pass','通过'):t('Fail','未通过')):s.seed)+
        (s.width==null?'':'\n'+t('Min ','最小足距 ')+(s.width*100).toFixed(3)+' cm')+
        (s.reasons.length?'\n'+s.reasons.join('\n'):'');
      outcome.classList.toggle('pass',s.passed===true);
      outcome.classList.toggle('fail',s.passed===false);
    }
  }
  function originals(raw,scroller,task,render){
    intro?.remove();
    if(selector||!task.typed)return;
    selector=document.createElement('label');selector.className='g1-files elf-files';
    const select=document.createElement('select');select.ariaLabel=t('Original source file','原始文件');
    task.typed.forEach((file,i)=>{
      const size=new TextEncoder().encode(file.text).length;
      select.append(new Option(file.name+' · '+size+' B',String(i)));
    });
    selector.append(select);raw.before(selector);
    select.onchange=()=>{
      const {text,href}=task.typed[Number(select.value)];
      task.language=href.endsWith('.xml')?'MJCF':'Python';
      task.source=href;task.raw=text;render();scroller.scrollTop=0;
      q('.watch output').textContent=task.language;
    };
  }
  return {elf:true,options:{number},head,extra,note,bind,paint,keys,originals,request:node=>acquire(node,signal,t)};
}
