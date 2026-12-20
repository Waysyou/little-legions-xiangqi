async (page) => {
  const report = { campaign: [], errors: [] };
  page.on('pageerror', e => report.errors.push(e.message));
  await page.goto('http://127.0.0.1:5178/');
  await page.waitForFunction(()=>window.__LEGIONS__?.snapshot().phase==='deploy');
  await page.setViewportSize({width:1600,height:1000});
  const s=()=>page.evaluate(()=>window.__LEGIONS__.snapshot());
  for (let level=0;level<8;level++) {
    if ((await s()).level!==level) throw new Error('Unexpected level progression');
    await page.locator('#suggested').click();
    let victory=false, attempts=0;
    while(!victory && attempts<5) {
      attempts++;
      await page.locator('#start').click();
      await page.locator('[data-speed="4"]').click();
      await page.waitForFunction(()=>window.__LEGIONS__.snapshot().phase==='result',null,{timeout:45000});
      const result=(await s()).result;
      victory=result.winner==='red';
      if(!victory) await page.locator('#result-deploy').click();
      if(victory) report.campaign.push({level:level+1,attempts,time:+result.time.toFixed(2),survivors:result.counts.red});
    }
    if(!victory) throw new Error(`Level ${level+1} failed after five attempts.`);
    if(level===7) await page.screenshot({path:'output/playwright/17-xiangqi-campaign-complete.png'});
    await page.locator('#result-next').click();
  }
  const final=await s();
  if(!final.stars.every(star=>star>0) || final.mode!=='sandbox') throw new Error('Final campaign progression or sandbox transition failed');
  report.stars=final.stars;
  if(report.errors.length) throw new Error(report.errors.join('\n'));
  return report;
}
