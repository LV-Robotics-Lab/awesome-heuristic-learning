
const en=[
  ['Read visible objects','The policy indexes the tags and numeric coordinates it received. The points are measurements on a fixed input. A command cannot change the next observation.'],
  ['Update memory','The policy stores earlier observations of other objects. Its memory count can differ from the number visible now.'],
  ['Finish observation','The first function updates its private state and returns an empty list. Six more functions run in this order on the same input.'],
  ['Choose a phase','This step reads time, available objects and prior state. The phase guides the resource targets below.'],
  ['Set a worker target','This is a desired count. A later function can spend available resources to approach it.'],
  ['Set a meeting point','The policy calculates a location from the observation. A cross marks that coordinate before the command list is complete.'],
  ['Finish planning','The plan passes updated data to the remaining functions. This return itself contains no commands.'],
  ['Check capacity','The program checks capacity and may start a command list. Only commands returned by the function go to the interpreter.'],
  ['Consider construction','The program checks the plan, previous requests, available resources and placement. The command can reference an object tag or coordinates.'],
  ['Consider research','The policy checks prerequisites before adding any requests. A request can specify an upgrade number without a position.'],
  ['Consider production','The model adds requests for new objects if the conditions hold. Their tags identify the actors.'],
  ['Return production requests','Inspect the candidates before the interpreter checks their fields. The order matters in the final comparison.'],
  ['Evaluate worker response','The policy may redirect workers in response to the current observation. Their tags identify which observed objects receive the command.'],
  ['Return worker requests','The interpreter will check the worker assignments and include the valid list in order.'],
  ['Assign support roles','The program links observed tags to local responsibilities and can adjust the assignment as observations change.'],
  ['Return support requests','Objects in support roles can send commands referencing an ability number and sometimes a target tag.'],
  ['Assign scouts','The program selects a destination using what it knows of other objects. The plot uses its coordinates only when a command contains them.'],
  ['Return scout requests','The scout branch returns its candidates. Empty lists are valid.'],
  ['Update group mode','The state stores a group mode based on the plan and observations. Changes to this value affect later calls.'],
  ['Plan the response','The program chooses responsibilities for groups of object tags. The chart still uses the input positions.'],
  ['Issue group requests','This helper appends candidate commands. Select one to see its actor and target. A request without a target has no arrow.'],
  ['Compare ordered lists','After the last function returns, the original interpreter validates and collects all commands. The check includes exact coordinates, tags, order and empty lists.']
];
const zh=[
  ['读取可见对象','程序用输入的编号和数值坐标建立索引。图上的点来自固定观测，本次指令不会改变下一次输入。'],
  ['更新记忆','程序保存此前发现的对象。记忆里的数量可能与当前可见数量不同。'],
  ['结束观测','第一个函数更新自身状态，返回空指令列表。接下来六个函数依次读取同一份观测。'],
  ['选择阶段','程序读取时间、可用对象和先前状态。选择的阶段会影响资源目标。'],
  ['设定人手目标','这里是期望的数量。后续函数会根据可用资源决定是否发出指令。'],
  ['确定集合点','程序根据观测计算集合位置。发出指令前，图中的十字标记这处坐标。'],
  ['结束规划','计划把更新后的数据传给后续函数。此处返回的指令列表为空。'],
  ['检查容量','程序检查剩余容量，可能开始填写指令列表。只有函数返回的指令才会交给解释器。'],
  ['评估建造需求','程序检查计划、上次请求、可用资源和位置。目标可以是对象编号或坐标。'],
  ['评估研究需求','程序先检查前置条件，再决定是否提出研究请求。这类请求可带升级编号，不一定有空间位置。'],
  ['评估生产需求','条件符合时，程序会增加生产请求。对象编号表示指令的执行者。'],
  ['返回生产请求','此时可以查看交给解释器核验的候选指令。最终比较时也要核对指令顺序。'],
  ['评估人手调整','程序根据本次观测决定是否重新分配人手。编号决定哪个可见对象收到指令。'],
  ['返回分工请求','解释器会检查返回的指令列表，并按原顺序收录通过检查的指令。'],
  ['分配支援职责','程序把可见对象的编号和不同职责关联起来。观测变化时，分工也会变化。'],
  ['返回支援请求','承担支援任务的对象可以发出带有能力编号的指令，也可能指定另一个对象为目标。'],
  ['分配探查任务','程序根据已知信息选择目的地。只有指令里包含目标时，图上才会画出实际方向。'],
  ['返回探查请求','探查分支返回候选请求，空列表也是合法结果。'],
  ['更新群体模式','程序根据计划和本次观测更新群体模式。后面的函数会使用这个状态。'],
  ['制订响应计划','程序按对象编号分配任务。图上的点仍使用观测输入的坐标。'],
  ['生成群体请求','这个函数追加候选指令。选择一条可查看执行者和目标。没有空间目标的指令不画箭头。'],
  ['核对有序列表','最后一个函数返回后，原解释器核验并收集所有指令。核对包括精确坐标、编号、指令顺序，也包括双方都没有指令的情况。']
];
export function stops(t,groups){
  const rows=groups.flat();
  if(rows.length!==en.length||zh.length!==en.length)throw Error('Changed breakpoint list');
  return rows.map((line,i)=>[line,...t(en[i],zh[i])]);
}
export function names(t){
  return t(['Observe','Plan','Allocate','Workers','Support','Scout','Group'],
           ['观测','规划','资源','分工','支援','探查','群体']);
}
export function examples(t){
  return [
    [1,t('First input','首条输入')],
    [198,t('Construction','建造请求')],
    [206,t('First difference','首次分歧')],
    [335,t('Collect','采集指令')],
    [527,t('Two destinations','两个目标')],
    [570,t('Same actor','同一执行者')],
    [1033,t('35 visible rivals','35 个可见对方对象')],
    [1035,t('Upgrade','升级指令')],
    [1079,t('Busy step','密集指令')],
    [1460,t('Last input','最后输入')]
  ];
}
