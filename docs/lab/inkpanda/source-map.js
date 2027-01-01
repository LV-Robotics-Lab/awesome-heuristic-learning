const policy='plain.py',sim='arena.py',quality='quality.py',metric='metrics.py';
export const points={
  begin:[sim,148,149],thin:[policy,170],graph:[policy,187],network:[policy,225],order:[policy,307],
  state:[policy,382],relative:[policy,388],estimate:[policy,101],move:[policy,98],
  lower:[policy,122],close:[policy,124],hold:[policy,125],lift:[policy,130],
  steady:[policy,134],approach:[policy,135],hover:[policy,136],
  trajectory:[policy,369],write:[policy,372],limits:[policy,390],
  physics:[sim,115],ink:[quality,124],blocked:[sim,139],visible:[sim,142],settle:[sim,219],
  mask:[metric,41],compare:[metric,132],done:[metric,165,167]
};
export const order=Object.keys(points);
export function address(k,early){
  const [file,n,b]=points[k];
  if(!early||file!==policy)return points[k];
  return ['round1/plain.py',n>=300?n-(k==='order'?13:14):n,b];
}
export function verify(e,early) {
  const pos=order.indexOf(e.kind)+1;
  if(!pos)throw Error('Unknown stop '+e.kind);
  const ref=address(e.kind,early);
  if(!pos||e.file!==ref[0]||e.raw!==ref[1])throw Error('Unmatched trace stop '+e.kind+' in '+e.file+' L'+e.raw);
  e.pos=pos;
  return e;
}
