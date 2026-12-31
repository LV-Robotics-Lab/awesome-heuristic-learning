// All tabletop variants share one rail tab. Its project picker changes the
// sensor, policy and simulator together. Aliases retain direct links to a policy.
const rgb={label:['Brian / JEPA RGB','Brian / JEPA RGB'],dir:'jepa2265',physics:'mj42',runtime:'python',finish:true};
const programs={
  hl3550:{label:['cooleryu · RGB','cooleryu · RGB'],dir:'hl3550',physics:'mj42',runtime:'python',custom:true,finish:true},
  jepa3d:{label:['DrErwin · JEPA 3D','DrErwin · JEPA 3D'],dir:'jepa3d',physics:'mj42',runtime:'python',finish:true},
  fivedemos:{label:['Five Demos','五次示范'],dir:'fivedemos',physics:'mj42'},
  motion:{...rgb,label:['Motion JEPA','动态 JEPA'],dir:'motion'},
  jepa2265:rgb,
  jepa1827:{label:['geraldpeng6 · RGB','geraldpeng6 · RGB'],dir:'gerald',physics:'mj42',runtime:'python',finish:true},
  jepa1593:{...rgb,alias:'jepa2265'},
  evojepa:{label:['zirui · 2,867 B','zirui · 2,867 B'],dir:'evojepa',physics:'mj42',runtime:'python',finish:true},
  jepa4948:{label:['5 KB Robot','5 KB Robot'],dir:'jepa4948',physics:'mj42',runtime:'python',finish:true},
  'jepa-jiufeng':{label:['Trinkle / INTACT','Trinkle / INTACT'],dir:'jepalive',runtime:'python',finish:true},
  jepa4plus1:{label:['PzMNo1 · 4+1','PzMNo1 · 4+1'],dir:'jepa4plus1',physics:'mj42',runtime:'python',custom:true,finish:true},
  giuliano:{label:['Giuliano · RGB','Giuliano · RGB'],dir:'giuliano',runtime:'python',finish:true},
  'five4564':{label:['Five · 4,564 B','五项 · 4,564 B'],dir:'five4564',physics:'mj42',runtime:'python',custom:true,finish:true},
  'camera4999':{label:['Camera · 4,999 B','相机 · 4,999 B'],dir:'camera4999',physics:'mj42',runtime:'python',finish:true},
  'piper3658':{label:['PiPER · 3,658 B','PiPER · 3,658 B'],dir:'piper3658',physics:'mj42',runtime:'python',custom:true,finish:true},
  'jepa2985':{label:['JEPA · 2,985 B','JEPA · 2,985 B'],dir:'moyi',physics:'mj42',runtime:'python',custom:true,finish:true},
  'jepa-copula':{label:['Copula Lab','Copula Lab'],dir:'copula',physics:'mj42',custom:true},
  'jepa-fivecpu':{label:['Gao · Five on CPU','Gao · CPU 五项'],dir:'gaofive',finish:true},
  jepa999:{label:['Cheng · 999 B','Cheng · 999 B'],dir:'code2jepa',physics:'mj42',runtime:'python',custom:true},
  code2jepa:{label:['Code2JEPA','Code2JEPA'],dir:'code2jepa',physics:'mj42',runtime:'python',custom:true},
  'kori-adroit':{label:['Adroit Hand','Adroit 灵巧手'],dir:'adroit',physics:'mj42',runtime:'python',custom:true,finish:true},
  'kori-transport':{label:['Transport','协作搬箱'],dir:'transport',runtime:'python',custom:true,finish:true},
  'nero':{label:['NERO · Depth','NERO · 深度'],dir:'nero',physics:'mj42',runtime:'python',custom:true,finish:true},
  'kori-fetch':{label:['Fetch','Fetch 机械臂'],dir:'fetch',physics:'mj42',runtime:'python',custom:true,finish:true},
  'airpods499':{label:['AirPods · 499 B','双耳归仓 · 499 B'],dir:'pods499',physics:'mj42',runtime:'python',finish:true,custom:true},
  'jepa-hl':{label:['JEPA-HL · RGB','JEPA-HL · RGB'],dir:'gain',physics:'mj42',runtime:'python',finish:true},
  'kori-five':{label:['11M-ACT','11M-ACT'],dir:'kori',physics:'mj42',runtime:'python',finish:true},
  'one-miss':{label:['Panda · Throw','Panda · 投球'],dir:'throw',physics:'mj42',custom:true,finish:true},
  'make-it-miss':{label:['Misakago · Five','Misakago · 五项'],dir:'missfive',physics:'mj42',runtime:'python',custom:true,finish:true},
  ruhl:{label:['RUHL · Conveyor','RUHL · 传送带'],dir:'ruhl',custom:true},
  'word-switch':{label:['Angrycain · Spell','Angrycain · 改词'],dir:'word-switch',physics:'mj42',custom:true,finish:true},
  letters1746:{label:['Ken Wu · JEPA','Ken Wu · 拼字'],dir:'letters',runtime:'python',finish:true},
  'demoparty':{label:['DemoParty · YAM','DemoParty · YAM'],dir:'demoparty',runtime:'python',finish:true},
  hl15:{label:['HL-15 · Di Zhang','HL-15 · Di Zhang'],dir:'hl15',physics:'mj42',finish:true},
  'myjepa':{label:['MyJEPA · PiPER','MyJEPA · PiPER'],dir:'myjepa',physics:'mj42',finish:true},
  jepa4868:{label:['Tang · Approach','Tang · 接近测试'],dir:'gaofive',finish:true},
};
export const tables=Object.freeze(Object.assign(Object.create(null),programs));
export const visibleTables=Object.keys(programs).filter(id=>!tables[id].alias);
export const tableParams=['task','revision','layout','shift','offset','fixture','draw','push','seed','depth','mix','pose','actor','pair','cue'];
