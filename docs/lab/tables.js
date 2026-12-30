// All tabletop variants share one rail tab. Its project picker changes the
// sensor, policy and simulator together. Aliases retain direct links to a policy.
const rgb={label:['Brian / JEPA RGB','Brian / JEPA RGB'],dir:'jepa2265',physics:'mj42',runtime:'python',finish:true};
const programs={
  fivedemos:{label:['Five Demos','五次示范'],dir:'fivedemos',physics:'mj42'},
  'jepa-copula':{label:['Copula Lab','Copula Lab'],dir:'copula',physics:'mj42',custom:true},
  'jepa-jiufeng':{label:['Trinkle / INTACT','Trinkle / INTACT'],dir:'jepalive',runtime:'python',finish:true},
  jepa2265:rgb,
  jepa1593:{...rgb,alias:'jepa2265'},
};
export const tables=Object.freeze(Object.assign(Object.create(null),programs));
export const visibleTables=Object.keys(programs).filter(id=>!tables[id].alias);
export const tableParams=['task','revision','layout','shift','offset','fixture'];
