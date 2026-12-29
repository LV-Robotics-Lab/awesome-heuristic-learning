// Independent translation of the geometry in the first three whiteboard
// commands. Local coordinates, in metres, are relative to the board centre.
export const lines=[
  'c = denormalize_xy([0.5, 0.5])',
  'polygon = make_hexagon(0.05, c)',
  'loop = array(polygon.exterior.coords)',
  'draw(loop)',
  'cut = loop[[0, 3]]',
  'draw(cut)',
  'erase(loop, cut)',
  'for pts in [loop, cut]:',
  '    m = mean(pts, axis=0)',
  '    scaled = m + 2 * (pts - m)',
  '    draw(scaled)',
];

const cm=x=>(100*x).toFixed(2);
const coords=([x,y])=>'('+cm(x)+', '+cm(y)+')';
export function start(){
  return {revision:0, instruction:0, cursor:null, paths:[], preview:[], original:[], offset:null};
}
export function* step(state) {
  const trace=(line,value,hold=0)=>{state.revision++;return {line,value,hold}};
  function* draw(points,line) {
    const path=[];
    state.paths.push(path);
    state.preview=points;
    path.push(points[0]);
    state.cursor=points[0];
    yield trace(line,coords(state.cursor)+' cm');
    for(let i=1;i<points.length;i++) {
      const [x,y]=points[i-1], dx=points[i][0]-x, dy=points[i][1]-y;
      // Subdivide the displayed line into 1 cm segments. Original waypoints
      // remain unchanged. Interpolation does not prescribe robot velocity.
      const n=Math.max(1,Math.round(Math.hypot(dx,dy)*100));
      for(let k=1;k<=n;k++) {
        state.cursor=k===n?points[i]:[x+dx*k/n,y+dy*k/n];
        path.push(state.cursor);
        yield trace(line,coords(state.cursor)+' cm',i===points.length-1&&k===n?.22:0);
      }
    }
  }
  const c=[0,0];
  yield trace(0,coords(c)+' cm',.18);
  const r=.05, b=r/2, h=r*Math.sqrt(3)/2;
  const polygon=[[r,0],[b,h],[-b,h],[-r,0],[-b,-h],[b,-h]].map(([x,y])=>[x+c[0],y+c[1]]);
  state.preview=polygon;
  yield trace(1,'r = 5 cm',.18);
  // Shapely's exterior repeats the first point to close the polygon.
  const loop=[...polygon,polygon[0]];
  state.preview=loop;
  yield trace(2,'7 × 2',.18);
  yield* draw(loop,3);
  state.instruction=1;
  const cut=[loop[0],loop[3]];
  state.preview=cut;
  yield trace(4,'2 × 2',.24);
  yield* draw(cut,5);
  state.instruction=2;
  state.original=[loop,cut];
  state.preview=[];state.paths=[];state.cursor=null;
  yield trace(6,'0',.24);
  for (const pts of [loop,cut]){
    state.preview=pts;
    yield trace(7,pts.length+' × 2');
    const m=[0,1].map(i=>pts.reduce((sum,p)=>sum+p[i],0)/pts.length);
    yield trace(8,coords(m)+' cm',.26);
    const scaled=pts.map(p=>p.map((v,i)=>m[i]+2*(v-m[i])));
    state.preview=scaled;
    if (pts===loop)state.offset=(scaled[0][0]+scaled[3][0])/2;
    yield trace(9,scaled.length+' × 2',.2);
    yield* draw(scaled,10);
  }
  return true;
}
