export const repo='Eason1201/heuristic-learning';
export const sha='59cc22d934c52df60714bfa1db133eea01adaf20';
export const source='https://github.com/'+repo+'/blob/'+sha+'/control.py';
export const seeds=Array.from({length:100},(_,i)=>870000+i);
export const parse=n=>seeds.includes(+n)?+n:870035;
