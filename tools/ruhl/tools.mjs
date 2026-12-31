import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
export const arg=k=>process.argv.includes(k)?process.argv[process.argv.indexOf(k)+1]:null;
export const base=new URL(arg('--url')||'http://127.0.0.1:4311/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname));
const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const launch=()=>chromium.launch({headless:true,executablePath:process.env.CHROME||(existsSync(mac)?mac:undefined),
  args:['--disable-default-apps','--disable-sync','--disable-extensions','--disable-background-networking',
    '--disable-component-update','--enable-unsafe-swiftshader','--renderer-process-limit=1']});
