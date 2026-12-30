import {invoke} from '../calls.js';

// Preserve each actual native math entry point, including the aliases used
// by the generated controllers. Reset, rendering and inspection keep the
// original library. Only calls made during a controller resume are traced.
export function kernels(math){
  const wrapped={};
  for(const name of ['sin','cos','atan2','asin','acos','sat','phase_sin','phase_cos','tilt_angle','bend_angle','gap_length']){
    const fn=math[name];
    if(fn)wrapped[name]=(...args)=>invoke(name,()=>fn(...args));
  }
  return wrapped;
}
