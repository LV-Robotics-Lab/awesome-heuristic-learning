export const options={
  skill:['balls_40','balls_34','pen'],
  policy:['closed_loop','open_loop'],
  world:['nominal','mismatch','mismatch_late'],
  seed:Array.from({length:8},(_,i)=>i)
};
export const parameter=k=>'c2'+k[0].toUpperCase()+k.slice(1);
export function normalize(input){
  return Object.fromEntries(Object.entries(options).map(([k,values])=>
    [k,values.find(v=>String(v)===String(input[k]))??values[0]]));
}
export function settings(params){
  return normalize(Object.fromEntries(Object.keys(options).map(k=>[k,params.get(parameter(k))])));
}
