// Public order from experiments/cube/test-solve.mjs. Only inputs are present.
// No solved moves, scores or physics observations are read from trials.json.
const rows=[];
function add(seed,depth,mix=false,options={}){
  const row={task:'shuffle',layout:rows.length+1,seed,depth,mix,fault:'',...options};
  if(row.moves)Object.freeze(row.moves);
  if(row.start)Object.freeze(row.start);
  rows.push(Object.freeze(row));
}
for(const face of 'URFDLB')for(const suffix of ['',"'","2"]){
  add(729+rows.length,1,false,{moves:[face+suffix]});
}
for(let i=0;i<8;i++){
  const start=[i&1 ? .025 : -.025,i&2 ? .025 : -.025,(i&4?1:-1)*Math.PI/30];
  add(10601,3,false,{moves:['F','L','U'],start});
}
for(let i=0;i<24;i++)add(1587314219+185391*i,[5,3,8][i%3],i%2===0);
for(const fault of ['blind','wrist','open']){
  add(81,1,false,{moves:['U'],start:[.021,.022,.03],fault});
}

export const cases=Object.freeze(rows);
export const defaultLayout=27;
const unsigned=(s,limit)=>/^\d+$/.test(s)&&Number(s)<=limit;

// The author's run-cube.mjs allows 3-, 5- and 8-turn custom experiments.
// The optional pose follows their browser convention in metres and radians.
export function settings(params){
  const layout=params.get('layout');
  if(unsigned(layout,53)&&Number(layout)>0)return {...cases[Number(layout)-1]};
  if(!['seed','depth','mix','pose'].some(k=>params.has(k))&&layout!=='0')
    return {...cases[defaultLayout-1]};
  const seed=params.get('seed'),depth=Number(params.get('depth'));
  const custom={task:'shuffle',layout:0,seed:unsigned(seed,4294967295)?Number(seed):1587314219,
    depth:[3,5,8].includes(depth)?depth:5,mix:params.get('mix')==='1',fault:''};
  const pose=params.get('pose')?.split(',');
  if(pose?.length===3&&pose.every((v,i)=>v.trim()!==''&&Math.abs(Number(v))<=[.025,.025,Math.PI/30][i]))
    custom.start=pose.map(Number);
  return custom;
}

// Use exactly the public inputs for every numbered start, even if other query
// parameters are present. Custom starts must be explicitly marked with layout 0.
export function checked(input={}){
  const layout=input.layout??defaultLayout;
  if(Number.isInteger(layout)&&layout>0&&layout<=cases.length)return cases[layout-1];
  if(layout!==0||!Number.isInteger(input.seed)||input.seed<0||input.seed>4294967295||
     ![3,5,8].includes(input.depth)||typeof input.mix!=='boolean')
    throw Error('Invalid six-face start');
  const {seed,depth,mix,start}=input;
  if(start!=null&&(!Array.isArray(start)||start.length!==3||
     !start.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=[.025,.025,Math.PI/30][i])))
    throw Error('Invalid six-face pose');
  return {task:'shuffle',layout,seed,depth,mix,fault:'',...(start?{start:start.slice()}:{})};
}
