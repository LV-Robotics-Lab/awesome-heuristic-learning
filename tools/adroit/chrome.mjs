import {createRequire} from 'node:module';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
export const start=()=>chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--disable-component-update','--no-first-run',
  '--disable-sync','--disable-default-apps','--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--renderer-process-limit=1','--num-raster-threads=1'
]});
