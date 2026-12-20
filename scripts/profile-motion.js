async(page)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5178/');
  await page.waitForFunction(()=>window.__LEGIONS__?.snapshot().phase==='deploy');
  await page.setViewportSize({width:1600,height:1000});
  await page.locator('#sandbox-mode').click();
  await page.locator('#classic-armies').click();
  await page.locator('#start').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().time>.4);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');await cdp.send('Profiler.start');
  const frames=await page.evaluate(()=>new Promise(resolve=>{
    const durations=[];let previous=performance.now(),poses=0,last='',visualPoses=0,visualLast='',movingFrames=0;
    const tick=now=>{
      durations.push(now-previous);previous=now;
      const s=window.__LEGIONS__.snapshot();
      const pose=s.units.filter(u=>u.alive).map(u=>u.x.toFixed(3)+','+u.z.toFixed(3)).join(';');
      if(s.units.some(u=>u.moving))movingFrames++;
      if(pose!==last){poses++;last=pose;}
      const vp=s.visuals?.map(u=>u.x.toFixed(3)+','+u.z.toFixed(3)).join(';');
      if(vp&&vp!==visualLast){visualPoses++;visualLast=vp;}
      if(durations.length<240)requestAnimationFrame(tick);
      else{
        const sorted=durations.slice(5).sort((a,b)=>a-b);
        resolve({frames:durations.length,movingFrames,logicalPoseChanges:poses,visualPoseChanges:visualPoses||null,
          medianMs:+sorted[Math.floor(sorted.length/2)].toFixed(2),p95Ms:+sorted[Math.floor(sorted.length*.95)].toFixed(2)});
      }
    };
    requestAnimationFrame(tick);
  }));
  const {profile}=await cdp.send('Profiler.stop');await cdp.detach();
  const total=profile.nodes.reduce((n,x)=>n+(x.hitCount||0),0);
  const top=profile.nodes.filter(x=>x.hitCount).sort((a,b)=>b.hitCount-a.hitCount).slice(0,12).map(n=>({function:n.callFrame.functionName,url:n.callFrame.url.split('/').pop(),samples:n.hitCount,percent:+(n.hitCount/total*100).toFixed(1)}));
  const s=await page.evaluate(()=>window.__LEGIONS__.snapshot());
  await page.locator('#return-deploy').click();
  return {frames,cpuSamples:total,cpuTop:top,rendering:s.rendering,errors};
}
