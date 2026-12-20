async (page) => {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const s=()=>page.evaluate(()=>window.__LEGIONS__.snapshot());
  const ground=async(row,col)=>{
    const p=await page.evaluate(({x,z})=>window.__LEGIONS__.project(x,z),{x:-22.5+row*5,z:-20+col*5});
    await page.mouse.click(p.x,p.y);
  };
  if((await s()).phase!=='deploy')await page.locator('#return-deploy').click();
  if((await s()).mode!=='sandbox')await page.locator('#sandbox-mode').click();
  await page.setViewportSize({width:1920,height:1200});
  await page.locator('#sandbox-budget').selectOption('999999');
  for(const team of ['red','blue']){
    await page.locator(`[data-team="${team}"]`).click();
    if(!await page.locator('#clear').isDisabled())await page.locator('#clear').click();
  }
  await page.locator('#camera-top').click();
  await page.waitForTimeout(350);
  await page.locator('[data-kind="pawn"]').click();
  for(const team of ['red','blue']){
    await page.locator(`[data-team="${team}"]`).click();
    for(let i=0;i<40;i++)await ground(Math.floor(i/9)+(team==='red'?0:5),i%9);
  }
  const before=await s();
  if(before.army.filter(u=>u.team==='red').length!==40||before.army.filter(u=>u.team==='blue').length!==40)throw new Error(`80-piece mouse placement failed: ${before.army.length}`);
  await ground(9,8);
  if((await s()).army.length!==80)throw new Error('41st piece was not rejected.');
  await page.locator('#start').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().time>1);
  const frame=await page.evaluate(()=>new Promise(resolve=>{
    const timings=[];let previous=performance.now();
    const loop=now=>{
      timings.push(now-previous);previous=now;
      if(timings.length<60)requestAnimationFrame(loop);
      else{const sorted=timings.slice(5).sort((a,b)=>a-b);resolve({medianMs:+sorted[Math.floor(sorted.length/2)].toFixed(2),p95Ms:+sorted[Math.floor(sorted.length*.95)].toFixed(2)});}
    };
    requestAnimationFrame(loop);
  }));
  await page.locator('#pause').click();
  const after=await s();
  if(after.units.some(u=>![u.x,u.z,u.hp].every(Number.isFinite)))throw new Error('Non-finite piece state.');
  await page.screenshot({path:'output/playwright/19-xiangqi-eighty-pieces.png'});
  await page.locator('[data-speed="4"]').click();
  await page.locator('#pause').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().phase==='result',null,{timeout:45000});
  const result=(await s()).result;
  if(result.winner!=='draw'&&result.counts.red>0&&result.counts.blue>0)throw new Error('Victory before elimination.');
  await page.locator('#result-deploy').click();
  if((await s()).army.length!==80)throw new Error('Pre-battle army restore failed.');
  await page.locator('#sandbox-budget').selectOption('4000');
  await page.locator('#classic-armies').click();
  await page.locator('#camera-reset').click();
  if(errors.length)throw new Error(errors.join('\n'));
  return {version:'2.1.0',placed:80,capChecked:true,frame,rendering:after.rendering,counts:after.counts,time:after.time,result,errors};
}
