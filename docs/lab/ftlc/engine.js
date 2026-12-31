import {build,run,canSuspend} from './probe.js';
export function init(){
  return {
    info:{live:canSuspend},
    async run({model,pixels}){return run(await build(model),pixels)}
  };
}
