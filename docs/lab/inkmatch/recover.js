// Loaded only after neither verified public image URL supplied this archive.
import {tag} from '../program-view/view.js?v=inkmatch1';
import {archiveKey,dataset} from './assets.js';
import {archives} from './hashes.js';

export function recover(api,config,ticket,reason){
  const {t,$}=api;
  const [path,digest]=archives[archiveKey(config.suite)];
  const panel=tag($('.im-body'),'section','im-recover');
  const file=path.split('/').at(-1);
  tag(panel,'h3','',t('Open the Omniglot images','打开 Omniglot 原图'));
  tag(panel,'p','',t(
    'The original archive could not be downloaded or verified. Retry, or open the matching ZIP from this device. Keep it compressed.',
    '下载或核对原图未成功。可以重试，也可以从这台设备选择下面的原始压缩包，无需解压。'));
  const link=tag(panel,'a','',file+' ↗');
  link.href=dataset.replace('/tree/','/blob/')+'/'+path;
  link.target='_blank';link.rel='noopener noreferrer';
  tag(panel,'p','',t('The file stays in this browser. Its SHA-256 must match before any image can be read.',
                     '文件仅在本机处理。浏览器先核对 SHA-256，完全匹配后才会读取图片。'));
  tag(panel,'code','',digest);
  const actions=tag(panel,'div','');
  const select=tag(actions,'button','im-file-open',t('Choose ZIP','选择 ZIP'));
  const again=tag(actions,'button','im-retry',t('Retry download','重新下载'));
  const input=tag(panel,'input','im-file');
  input.type='file';input.accept='.zip,application/zip';input.hidden=true;
  const status=tag(panel,'output','',reason.match(/\bHTTP \d{3}\b/)?.[0]||'');
  status.setAttribute('aria-live','polite');
  select.onclick=()=>input.click();
  again.onclick=()=>api.start(config,false);
  input.onchange=()=>{
    const choice=input.files?.[0];
    if(!choice)return;
    input.value='';
    select.disabled=again.disabled=true;
    panel.dataset.result='checking';
    status.textContent=t('Checking archive…','核对文件中…');
    api.check({suite:config.suite,ticket,choice});
  };
  return {
    close(){panel.remove()},
    report(result){
      if(result.ticket!==ticket||api.signal.aborted)return;
      if(result.ok){
        api.start(config,false);
        return;
      }
      select.disabled=again.disabled=false;
      panel.dataset.result='rejected';
      status.textContent=t('The file does not match '+file+'. Check the original ZIP and try again.',
                           '文件与 '+file+' 不符。请核对原始压缩包后重新选择。');
    }
  };
}
