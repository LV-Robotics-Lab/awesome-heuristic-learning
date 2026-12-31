export const defaults={ticket:930839204,lookup:930839168,export:930839210,tap:930839166};
export function labels(t){
  return {
    ticket:t('Create ticket','新建工单'),lookup:t('Look up order','查询订单'),
    export:t('Export CSV','导出 CSV'),tap:t('Find color','点击颜色'),
    '02':t('Round 2','第二轮'),'03':t('Round 3','第三轮'),frozen:t('Compact','精简版'),
    view:t('Read page','读取页面'),wait:t('Wait','等待'),click:t('Click','点击'),
    fill:t('Type','填写'),select:t('Select','选择'),canvas:t('Get pixels','读取像素'),
    mount:t('Build case','生成任务'),finish:t('Return','程序返回'),grade:t('Grade','判分')
  };
}

const words={
  '我知道了':'Dismiss','继续':'Continue','关闭':'Close','清空':'Clear',
  '查找':'Find','查询':'Query','搜索':'Search','输入完整订单号':'Order ID','订单号':'Order ID',
  '下载 CSV':'Download CSV','导出 CSV':'Export CSV','下载表格':'Download table',
  '添加工单':'Add ticket','新建工单':'New ticket','创建工单':'Create ticket','工单标题':'Title',
  '提交工单':'Submit ticket','保存工单':'Save ticket','提交':'Submit','取消':'Cancel',
  '选择日期':'Choose date','上一月':'Previous month','下一月':'Next month','优先级':'Priority',
  '紧急':'Urgent','普通':'Normal','已处理':'Processed','待处理':'Pending'
};
export function translate(value,t){return t(words[value]||value,value)}

export function answer(record,t){
  if(!record)return 'None';
  if(record.kind==='tap')return '('+record.x+', '+record.y+')';
  if(record.kind==='ticket')return record.id+' · '+record.date+' · '+translate(record.priority,t);
  return [record.id,record.customer,record.amount,translate(record.status,t)].join(' · ');
}
export function taskText(a,t){
  if(a.kind==='tap')return a.color;
  if(a.kind==='ticket')return [a.id,a.title,translate(a.priority,t),a.date].join(' · ');
  return a.id;
}
export function summary(e,t){
  const args=e.args||[];
  const ref='#'+args[0]+' ';
  const name=translate(e.anchor?.name||'',t);
  switch(e.op){
    case 'mount':return e.skin+' · '+e.latency+' ms · '+e.width+' × '+e.height;
    case 'view':return e.result.controls.length+t(e.result.controls.length===1?' control':' controls',' 个控件')+' · '+
        e.result.tables.length+t(e.result.tables.length===1?' table':' tables',' 张表')+(e.state.month?' · '+e.state.month:'');
    case 'click':return ref+name;
    case 'fill':case 'select':return ref+name+' → '+translate(args[1],t);
    case 'wait':return args[0]+' ms';
    case 'canvas':return e.state.board.w+' × '+e.state.board.h+' · '+(e.surface==='canvas'?'RGB':
      e.surface==='masked'?t('Dialog masked','弹窗遮挡'):t('Dialog visible','看见弹窗'));
    case 'tap':return '('+args.join(', ')+') · '+t('best ','最优值 ')+e.scan.best+' px';
    case 'finish':return 'act → '+answer(e.answer,t);
    case 'grade':{
      if(e.error){
        if(e.state.modal==='notice')return t('Failed · Notice still open','未通过 · 更新提示未关闭');
        if(!e.downloads.length&&e.error.includes('CSV'))return t('Failed · No CSV file','未通过 · 未生成 CSV');
        if(!e.events.length&&e.error.includes('必须仅执行'))return t('Failed · No event','未通过 · 无写入事件');
        return t('Failed · Inspect the grade','未通过 · 查看判分依据');
      }
      if(!e.target)return t('Passed · No target, no writes','通过 · 无目标，无写入');
      if(e.downloads.length)return t('Passed · ','通过 · ')+e.state.files[0].name;
      return t('Passed · ','通过 · ')+answer(e.answer??e.events[0],t);
    }
  }
}

export function explain(e,t,stage){
  switch(e.op){
    case 'mount':return t(
      'The author’s generator builds a private page and a separate request. Only the request goes to act. Half of these 96 requests have no target.',
      '原生成器把页面配置与任务分开，act 只收到任务。96 例中有一半找不到目标。');
    case 'view':return e.state.modal==='notice'?t(
      'The update notice takes focus. Only controls inside the dialog are returned. Round 2 misses a “Continue” button here on some layouts.',
      '更新提示占住焦点，程序仅能读到弹窗内的控件。部分布局把关闭按钮写成“继续”，第二轮程序会漏掉。'):
      e.state.modal==='ticket'?t(
      'Only form controls are visible. The program uses labels and date strings to find the next field. The month buttons can move into another year.',
      '程序只能读到表单里的控件，按标签与日期字符串找下一项。前后翻月可能跨年。'):
      t('VIEW from browser.py reads visible text, table cells and controls. Each read replaces the numbered references. No page configuration is sent.',
        'browser.py 中的 VIEW 返回可见文字、表格和控件，每次读取都重新编号。程序拿不到页面配置。');
    case 'fill':return t('The text goes into the indicated input. The policy must request another page read to see the value.',
      '文本写入指定输入框。程序要再次读页面，才能看见填入的值。');
    case 'select':return t('The program selects an option by label. The workbench reads the live selection when the form is submitted.',
      '程序按文字选项修改优先级。表单提交时，工作台读取实际选中值。');
    case 'click':return t('The reference identifies a visible control. Its DOM click runs the original handler. CSV bytes stay in browser memory for grading.',
      '程序按上次读到的编号点击可见控件，触发原页面事件处理函数。生成的 CSV 留在本次实验中判分。');
    case 'wait':return t('The page is still busy. A real timer runs for the requested delay, capped at 500 ms. Pausing or slowing the policy leaves page timers running.',
      '页面仍在处理。按请求实际等待，最长 500 毫秒。暂停或减慢程序时，页面计时器仍会运行。');
    case 'canvas':case 'tap':return (stage==='frozen'?t(
      'The compact program scans each row for the longest run of pixels exactly matching the requested RGB. It clicks that run’s midpoint.',
      '精简版逐行寻找与指定 RGB 完全相同的最长连续像素段，点击其中点。'):t(
      'The earlier program grows squares of matching pixels and chooses the center of the largest square.',
      '较早版本用相邻像素逐步扩展同色正方形，选取最大正方形的中心。'))+' '+t(
      'A missing color produces no click. Inspect the PNG to see the input.',
      '找不到颜色时不点击。可查看程序收到的 PNG。');
    case 'finish':return t(
      'A lookup returns the order. Other successes can return None. Wait for the page delay plus 65 ms and collect submissions and in-memory files before grading.',
      '查询要返回订单。其他任务即使成功也可能返回 None。按页面延迟再加 65 毫秒等待，收集提交事件与内存文件后判分。');
    case 'grade':return t(
      'The author’s grade function checks the answer, exact event count, location or form fields and CSV contents. An absent target requires None and no event or file.',
      '作者的 grade 核对返回值、事件次数、坐标或工单字段及 CSV 内容。目标不存在时必须返回 None，既不触发写入事件，也不生成文件。');
  }
}
