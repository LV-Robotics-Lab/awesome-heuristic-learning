export const options={
  skill:['balls_40','balls_34','pen','bulb','bulb_thin','bulb_thick','bulb_stiff','cube'],
  policy:['closed_loop','open_loop'],
  world:['nominal','mismatch','mismatch_late'],
  seed:Array.from({length:8},(_,i)=>i)
};
export const parameter=k=>'c2'+k[0].toUpperCase()+k.slice(1);
export function normalize(input){
  const out=Object.fromEntries(Object.entries(options).map(([k,values])=>
    [k,values.find(v=>String(v)===String(input[k]))??values[0]]));
  if(out.skill==='cube')out.policy='closed_loop';
  return out;
}
export function settings(params){
  return normalize(Object.fromEntries(Object.keys(options).map(k=>[k,params.get(parameter(k))])));
}
