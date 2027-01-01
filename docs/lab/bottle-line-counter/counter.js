// All seven camera inputs follow firmware/heuristic/stress.py. The same
// Wasm function runs for each. Neither detector nor tracker gets a log.
export const width=512,height=192,plane=width*height,bytes=plane*3,frames=104;
export const conditions=['original','exposure_70pct','grayscale','red_blue_swap','down_8px','down_16px','blur_x_11px'];

export function pixels(src,mode,dst){
  if(src.length!==bytes||dst.length!==bytes)throw Error('Bad RGB tensor');
  if(mode==='original')dst.set(src);
  else if(mode==='grayscale'){
    for(let i=0;i<plane;i++)dst[i]=dst[i+plane]=dst[i+plane*2]=(src[i]+src[i+plane]+src[i+plane*2])/3;
  }else if(mode==='red_blue_swap'){
    dst.set(src.subarray(plane*2));dst.set(src.subarray(plane,plane*2),plane);dst.set(src.subarray(0,plane),plane*2);
  }else if(mode==='exposure_70pct'){
    for(let i=0;i<bytes;i++)dst[i]=src[i]*7/10;
  }else if(mode==='down_8px'||mode==='down_16px'){
    const rows=mode==='down_8px'?8:16;
    for(let i=0;i<bytes;i+=plane){
      for(let j=0;j<rows;j++)dst.set(src.subarray(i,i+width),i+j*width);
      dst.set(src.subarray(i,i+plane-rows*width),i+rows*width);
    }
  }else if(mode==='blur_x_11px'){
    // cv2.blur, 11 by 1, default BORDER_REFLECT_101.
    for(let row=0;row<bytes;row+=width){
      let sum=src[row];
      for(let k=1;k<=5;k++)sum+=2*src[row+k];
      for(let x=0;x<width;x++){
        dst[row+x]=(sum+5)/11;
        if(x+1<width)sum+=src[row+(x+6<width?x+6:2*width-8-x)]-src[row+Math.abs(x-5)];
      }
    }
  }else throw Error('Unknown camera condition');
  return dst;
}

export async function decodePart(part,buffer){
  const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('deflate'));
  const data=new Uint8Array(await new Response(stream).arrayBuffer());
  if(data.length!==part.count*bytes)throw Error('Truncated RGB block');
  for(let i=bytes;i<data.length;i++)data[i]+=data[i-bytes];
  const check=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
  if(Array.from(check,n=>n.toString(16).padStart(2,'0')).join('')!==part.hash)throw Error('RGB integrity check');
  return Array.from({length:part.count},(_,i)=>data.subarray(i*bytes,(i+1)*bytes));
}

export function counter(wasm){
  const api=new WebAssembly.Instance(wasm,{}).exports;
  const mem=api.memory.buffer;
  const input=new Uint8Array(mem,api.input(),bytes);
  const box=new Int32Array(mem,api.boxes(),12*9);
  const log=new Int32Array(mem,api.trace(),512*6);
  const points=new Int32Array(mem,api.scores(),512);
  const rules=new Int16Array(mem,api.rules(),48);
  let index=0;
  return {input,rules,
    run(src,mode){
      pixels(src,mode,input);
      const k=index++,stop=api.frame(k*200),n=api.detections();
      const boxes=[];
      for(let i=0;i<n;i++){
        const [x,y,w,h,q,id,done,ms,cy]=box.subarray(9*i,9*i+9);
        boxes.push({x,y,w,h,q,id,done,ms,cy});
      }
      const hits=[];
      for(let i=0;i<stop;i++){
        const [line,a,b,c,d,total]=log.subarray(6*i,6*i+6);
        // A scan emits 300 cap readings or 97 neck readings. They are
        // column writes, not 397 extra calls to scan. Keep the exact values.
        if(line===18||line===29){
          let group=hits.at(-1);
          if(group?.line!==line){
            group={line,sites:[],total};
            hits.push(group);
          }
          if(b!==points[a])throw Error('Detector trace mismatch');
          group.sites.push({x:a,score:b});
        }else hits.push({line,a,b,c,d,total});
      }
      return {k,boxes,hits,total:api.count()};
    }
  };
}

// The expanded list traces actual calls to scan, finish and add, then the
// assignments visited inside it. A missing branch has no fabricated value.
export const stops=[[9,0],[27],[9,1],[17],[56],[68],[79],[50],[101],[105],[107],[111],[113],[119]];
export function eventLog(frame,t){
  const ops=[];
  const prefix='main › ';
  let found=0,assigned=0,focus=-1,scan=-1,red,necks;
  for(const hit of frame.hits){
    const {line,a,b,c,d,sites,total}=hit;
    let value,owner=prefix+'finish',row=line;
    if(line===9){
      scan=a;owner=prefix+'scan';
      value=a?t('Neck · green','瓶口 · 绿通道'):t('Cap · RGB','瓶盖 · RGB');
    }else if(sites){
      owner=prefix+'scan';row=line===18?17:27;
      if(line===18){
        necks=sites;value=sites.filter(x=>x.score>=11).length+' / '+sites.length+' ≥ 11';
      }else{
        red=sites;value=sites.filter(x=>x.score>=2).length+' / '+sites.length+' ≥ 2';
      }
    }else if(line===56){
      value=(a/1000).toFixed(1)+' s';
    }else if(line===34){
      focus=-1;row=a>=300?79:68;owner+=' › add';value='x '+a+' · q '+b;
    }else if(line===50){
      found=a+1;focus=a;owner+=' › add';
      value='x '+(b/10).toFixed(1)+' · q '+d;
    }else{
      focus=a;
      if(line===102){row=101;value='#'+b+t(' · new',' · 新轨迹')}
      if(line===105)value='#'+b+' · Δx '+(c/10).toFixed(1)+' px';
      if(line===108){row=107;value='#'+b+' · '+(c/1000).toFixed(3)+' s · y '+d}
      if(line===111)value='#'+b+' · x '+(c/10).toFixed(1)+' px';
      if(line===113)value='#'+b+' · '+(c/1000).toFixed(3)+' s · +1';
      if(line===119){assigned=a+1;value='#'+b+' · x '+(d/10).toFixed(1)+' px'}
    }
    const idx=stops.findIndex(([v,half])=>v===row&&(half===undefined||half===scan));
    if(idx<0||!value)throw Error('Unmapped trace stop '+line);
    ops.push({line:idx,sourceLine:row===9||row===56?12:row,value,owner,total,found,assigned,focus,hit});
  }
  return {ops,red,necks};
}
