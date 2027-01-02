import init from './engine.mjs';

export const directions=['U','D','L','R'];
const offset=[-4,4,-1,1];
export const cap=4_000_000;
export const legal=z=>offset.map((d,i)=>[directions[i],z+d]).filter(([,n])=>n>=0&&n<16&&Math.abs(z%4-n%4)<=1);
export function move(board,z,next){
  const v=board.slice();v[z]=v[next];v[next]=0;return v;
}

export async function solver(){
  const mod=await init();
  let mode=0;
  function write(board){
    if(board.length!==16||new Set(board).size!==16||board.some(x=>!Number.isInteger(x)||x<0||x>15))throw Error('Invalid board');
    mod.HEAP32.set(board,mod._puzzleInput()>>>2);
  }
  function result(count){
    if(!count)throw Error('Invalid run');
    const start=mod._puzzleData()>>>2;
    return mod.HEAP32.slice(start,start+count);
  }
  function evaluate(board){
    write(board);
    const data=result(mod._puzzleRead()),partitions=[];
    for(let i=10;i<data.length;i+=7){
      const costs=[data[i+2],data[i+4],data[i+6]];
      const keys=[data[i+1],data[i+3],data[i+5]];
      partitions.push({sum:data[i],costs,keys});
    }
    const taxicab=data[0],lines=Array.from(data.slice(1,9)),pattern=data[9];
    const linear=taxicab+lines.reduce((a,b)=>a+b,0);
    return {taxicab,lines,linear,pattern,partitions,h:mode===1?linear:pattern};
  }
  function solve(board,version){
    if(![1,2,4].includes(version))throw Error('Unknown mode');
    write(board);mode=version;
    const raw=result(mod._puzzleRun(mode));
    let ptr=0;
    const take=n=>raw.subarray(ptr,(ptr+=n));
    const [steps,expanded,bound,nRounds]=take(4);
    const path=steps<0?'-':String.fromCharCode(...take(steps));
    const rounds=[];
    for(let i=0;i<nRounds;i++){
      const [limit,start,end,count]=take(4),nodes=[];
      let tiles=board.slice();
      for(let depth=0;depth<count;depth++){
        const [h,hole,prev,before,num,seen,gate]=take(7),children=[];
        const status=({52:'cut',53:'goal',54:'budget',55:'expand'})[gate];
        for(let j=0;j<num;j++){
          const [next,tile,from,to,h2,line,partial,ok]=take(8);
          const direction=directions[offset.indexOf(next-hole)];
          const state=move(tiles,hole,next);
          const status=ok?'goal':depth+1+h2>limit?'cut':to>=cap?'budget':'returned';
          children.push({next,tile,from,to,h2,line,partial,ok:!!ok,direction,state,status});
        }
        nodes.push({depth,h,hole,prev,before,children,tiles,status,seen,gate});
        if(children.length)tiles=children.at(-1).state;
      }
      rounds.push({limit,start,end,nodes});
    }
    if(ptr!==raw.length)throw Error('Incomplete search trace');
    return {version,steps,expanded,bound,path,rounds};
  }
  function inspect(round){
    const cache=new Map();
    function read(b){
      const id=b.join(',');
      if(!cache.has(id))cache.set(id,evaluate(b));
      return cache.get(id);
    }
    for(const node of round.nodes){
      node.score=read(node.tiles);
      if(node.h!==node.score.h)throw Error('Recorded bound differs from C++');
      for(const child of node.children){
        child.score=read(child.state);
        if(child.h2!==child.score.h)throw Error('Recorded child bound differs from C++');
      }
    }
    return round;
  }
  return {solve,evaluate,inspect};
}
