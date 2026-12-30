import {recordings,clipped,leftSession,archive,terms} from './samples.js';

export function dialogs(t,choose){
  const modal=document.createElement('dialog');
  modal.className='emg-dialog';
  document.body.append(modal);
  const q=s=>modal.querySelector(s);
  let active=null,ticket=0,sessions,index=0,offset=0;
  function clear(){active?.terminate();active=null;ticket++}
  function show(title,content){
    clear();
    modal.innerHTML='<div class="ed-title"><strong id="ed-title">'+title+'</strong><button aria-label="'+
      t('Close','关闭')+'">×</button></div>'+content;
    modal.setAttribute('aria-labelledby','ed-title');
    q('.ed-title button').onclick=()=>modal.close();
    modal.showModal();
    modal.scrollTop=0;
  }
  modal.onclose=clear;
  function file(data){
    show(t('Open a 16-channel recording','打开 16 通道记录'),
      '<p>'+t('Processing stays in this tab. Choose a local window, a Meta .hdf5 recording or the original mini .tar. The decoder gets one measured pose at the start.',
        '所有计算都在当前标签页完成。可选本地窗口、Meta 的 .hdf5 文件或 mini 的原始 .tar 包。解码器只接收开始时的一个实测姿势。')+'</p>'+
      '<input aria-label="'+t('Local recording','本地记录')+'" type="file" accept=".emg,.hdf5,.tar,.json">'+
      '<p class="ed-msg" role="status"></p><div class="ed-choice" hidden><div>'+
      '<label>'+t('Record','记录')+' <select class="ed-session"></select></label>'+
      '<label>'+t('Start row','起始行')+' <select class="ed-offset"></select></label>'+
      '<button class="ed-run">'+t('Use window','载入窗口')+'</button></div><small></small></div>'+
      '<h4>'+t('Try a real window from Meta','试用 Meta 的真实记录')+'</h4>'+
      '<p>'+t('For noncommercial use under the ','请遵守 Meta 的 ')+
      '<a href="'+terms+'" target="_blank" rel="noreferrer">CC BY-NC-SA 4.0</a>'+
      t(' terms. Choose an excerpt from the official mini archive. Run the command in a terminal, then open the saved file here. In Windows PowerShell use curl.exe.',
        ' 许可，仅限非商业用途。选择官方 mini 包中的片段，在终端运行命令后，回到此处打开保存的文件。Windows PowerShell 请改用 curl.exe。')+'</p>'+
      '<select class="ed-clip" aria-label="'+t('Meta recording','Meta 记录')+'"><option>'+t('Right · 1 window · 1.8 MB','右手 · 1 个窗口 · 1.8 MB')+
      '</option><option>'+t('Left · 10 windows · 18.4 MB','左手 · 10 个窗口 · 18.4 MB')+'</option></select>'+
      '<pre></pre><div class="ed-actions"><button class="ed-copy">'+t('Copy command','复制命令')+'</button>'+
      '<a target="_blank" rel="noreferrer" href="'+archive+'">'+t('Mini archive · 617 MiB','完整 mini 包 · 617 MiB')+' ↗</a></div>'+
      '<p>'+t('Both samples are from validation recordings. Salter et al., Meta, 2024. ',
        '两段样例都来自验证集。Salter 等人，Meta，2024 年。')+
      '<a href="https://github.com/facebookresearch/emg2pose" target="_blank" rel="noreferrer">emg2pose ↗</a></p>'+
      '<details><summary>'+t('Own JSON and layout details','自备 JSON 与数据布局')+'</summary>'+
      '<p>'+t('A JSON object accepts sample_rate = 2000, side = "right" or "left", X as 11,790 × 16 samples and p as 20 radians. Optionally add targets as 10,000 × 20 radians with targets[0] equal to p. Preserve channel order and signal units.',
        'JSON 对象需要 sample_rate = 2000、side = "right" 或 "left"、11,790 × 16 的采样矩阵 X 和 20 个起始关节角 p（弧度）。可附带 10,000 × 20 的实测角 targets，首行须等于 p。请保持通道顺序与信号单位。')+'</p>'+
      '<p>'+t('The HDF5 reader supports Meta’s original contiguous 152-byte rows with _left.hdf5 and _right.hdf5 names. It skips windows with an invalid starting pose. The short wrist.emg must be byte-exact.',
        'HDF5 读取器支持 Meta 原始 152 字节连续记录，文件名以 _left.hdf5 或 _right.hdf5 结尾。起始姿势无效的窗口会被跳过。wrist.emg 需要逐字节校验通过。')+'</p></details>');
    const input=q('input'),status=q('.ed-msg'),choices=q('.ed-choice'),use=q('.ed-run');
    const names=q('.ed-session'),starts=q('.ed-offset');
    q('pre').textContent=clipped;
    q('.ed-clip').onchange=e=>{
      q('pre').textContent=e.currentTarget.selectedIndex?leftSession:clipped;
      q('.ed-copy').textContent=t('Copy command','复制命令');
    };
    q('.ed-copy').onclick=async e=>{
      const btn=e.currentTarget;
      try{await navigator.clipboard.writeText(q('pre').textContent);btn.textContent=t('Copied','已复制')}
      catch{
        const selection=getSelection(),range=document.createRange();
        range.selectNodeContents(q('pre'));selection.removeAllRanges();selection.addRange(range);
        btn.textContent=t('Selected','已选中');
      }
    };
    function windows(){
      const session=sessions[index];
      starts.replaceChildren(...session.starts.map(s=>new Option(String(s),s)));
      starts.value=String(offset);
      q('small').textContent=session.name;
    }
    function list(){
      names.replaceChildren(...sessions.map(({side},i)=>new Option((i+1)+' · '+(side==='left'?t('Left','左手'):t('Right','右手')),i)));
      names.value=String(index);choices.hidden=false;windows();
    }
    names.onchange=()=>{index=+names.value;offset=sessions[index].starts[0];windows()};
    starts.onchange=()=>{offset=+starts.value};
    use.onclick=async()=>{
      const nonce=++ticket;
      use.disabled=true;
      try{
        const sample=await sessions[index].read(offset);
        if(nonce!==ticket)return;
        modal.close();choose(sample);
      }catch{
        if(nonce===ticket)status.textContent=t('Invalid samples, timing or starting pose in this window. Try another offset.',
          '该窗口采样、时间或起始姿势无效，请换一个起始行。');
      }finally{use.disabled=false}
    };
    async function open(item){
      if(!item)return;
      const nonce=++ticket;
      status.textContent=t('Checking windows…','正在检查窗口…');choices.hidden=true;
      try{
        const result=await recordings(item);
        if(ticket!==nonce)return;
        sessions=result;index=0;offset=sessions[0].starts[0];
        status.textContent='';list();
      }catch(error){
        if(ticket!==nonce)return;
        status.textContent=error.message==='hash'?t('The first window failed its SHA-256 check. Verify the download.',
          '首个窗口的 SHA-256 校验失败，请核对下载内容。'):t('Unable to read this file. Check its layout, name and starting pose.',
          '无法读取该文件，请检查布局、文件名和起始手势。');
      }
    }
    input.onchange=()=>open(input.files[0]);
    if(data)open(data);
    else if(sessions)list();
  }
  function compare(sample,label){
    show(t('Check this window','核对当前窗口'),
      '<p class="ed-which"></p><p>'+t('The reference and the trace run independently on this device. Python uses the local NumPy runtime. The hand keeps its current pose.',
        '原程序和逐行版本在当前设备上独立计算。Python 使用本地 NumPy 运行环境。手模型保持当前姿势。')+'</p>'+
      '<dl class="ed-results"></dl><p class="ed-msg" role="status"></p>'+
      '<p>'+t('The causality test adds 9,999 to every channel starting at X[5790]. It checks all outputs before row 4,040. The initial pose must equal p. Both checks report maximum absolute differences in radians.',
        '因果性测试从 X[5790] 起给各通道加上 9,999，检查第 4,040 行前的全部输出。首个姿势必须等于 p。两项都显示最大绝对误差（弧度）。')+'</p>'+
      '<p>'+t('The JavaScript and double-precision Python predictions use matching numeric inputs. The published evaluator uses float32 inputs and rounds its outputs to float32.',
        'JavaScript 和双精度 Python 接收相同数值。原评测程序使用单精度输入，并把输出转为单精度。')+'</p>');
    q('.ed-which').textContent=label;
    const report=q('.ed-results'),status=q('.ed-msg');
    function row(label,value){
      const a=document.createElement('dt'),b=document.createElement('dd');
      a.textContent=label;b.textContent=typeof value==='number'?(value===0?'0':value.toExponential(3)):value;
      report.append(a,b);
    }
    status.textContent=t('Running the 489 B JavaScript…','正在运行 489 字节 JavaScript…');
    const worker=active=new Worker(new URL('./check-worker.js',import.meta.url),{type:'module'});
    function failed(){
      status.textContent=t('Check incomplete. Reload and try again.','核对未完成，请重新载入后再试。');
      worker.terminate();
    }
    worker.onmessage=({data:v})=>{
      if(v.phase==='js'){
        row(t('Live code vs JS · 200,000 angles','逐行对比 JS · 200,000 个角度'),v.exact?t('Identical','完全一致'):t('Mismatch','有差异'));
        row(t('JS · initial pose','JS · 起始姿势'),v.init);
        row(t('JS · past 4,040 rows','JS · 前 4,040 行'),v.delta);
        row(t('First changed output row','输出首次变化的行号'),v.first===null?'—':String(v.first));
        status.textContent=t('Loading NumPy and checking the 449 B Python…','正在载入 NumPy，核对 449 字节 Python…');
      }else if(v.phase==='py'){
        row(t('NumPy · past 4,040 rows','NumPy · 前 4,040 行'),v.causal);
        row(t('JS vs NumPy · float64','JS 对比 NumPy · 双精度'),v.diff64);
        row(t('JS vs eval · float32','JS 对比评测 · 单精度'),v.diff32);
        status.textContent=t('All 10,000 × 20 values checked.','已核对全部 10,000 × 20 个值。');
        worker.terminate();
      }else failed();
    };
    worker.onerror=failed;
    worker.postMessage({X:sample.X,p:sample.p});
  }
  return {file,compare,destroy(){clear();modal.remove();sessions=null}};
}
