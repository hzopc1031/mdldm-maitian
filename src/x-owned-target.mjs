import {setTimeout as delay} from 'node:timers/promises';

// Closing is asynchronous. Send the close once and wait for the exact target.
export async function closeOwnedXTarget(browser,targetId,{wait=delay}={}){
  const exists=async()=>(await browser.send('Target.getTargets')).targetInfos.some(target=>target.targetId===targetId);
  if(!await exists())return;
  const result=await browser.send('Target.closeTarget',{targetId});
  if(result?.success===false&&await exists())throw Error('关闭本次 X 页面未成功');
  for(let i=0;i<12;i++){
    if(!await exists())return;
    await wait(250);
  }
  throw Error('本次 X 页面仍打开');
}
