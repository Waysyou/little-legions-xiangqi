async(page)=>{
  const report={version:'2.1.0',checks:[],errors:[]};
  page.on('pageerror',e=>report.errors.push(e.message));
  const s=()=>page.evaluate(()=>window.__LEGIONS__.snapshot());
  const check=(condition,text)=>{if(!condition)throw new Error(text);report.checks.push(text);};
  const ground=async(row,col)=>{
    const point=await page.evaluate(({x,z})=>window.__LEGIONS__.project(x,z),{x:-22.5+row*5,z:-20+col*5});
    await page.mouse.click(point.x,point.y);
  };
  await page.goto('http://127.0.0.1:5178/?v=2.1');
  await page.waitForFunction(()=>window.__LEGIONS__?.snapshot().phase==='deploy');
  await page.setViewportSize({width:1920,height:1200});
  await page.locator('#sandbox-mode').click();
  await page.locator('#sandbox-budget').selectOption('999999');
  for(const team of ['red','blue']){
    await page.locator(`[data-team="${team}"]`).click();
    if(!await page.locator('#clear').isDisabled())await page.locator('#clear').click();
  }
  await page.locator('#camera-top').click();
  await page.waitForTimeout(400);
  for(const [team,kind,row,col] of [['red','cannon',0,4],['red','king',3,4],['blue','king',9,4],['blue','pawn',6,8]]){
    await page.locator(`[data-team="${team}"]`).click();
    await page.locator(`[data-kind="${kind}"]`).click();
    await ground(row,col);
  }
  check((await s()).army.length===4,'Actual mouse places the cannon, dormant screen and protected opposing general.');
  check((await s()).visuals.every(v=>Math.abs(v.facing-(v.team==='red'?-Math.PI/2:Math.PI/2))<1e-6),'Red and black models face opposite banks like a normal chess set.');
  await page.screenshot({path:'output/playwright/20-normal-facing.png'});
  await page.locator('#start').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().projectiles.length>0,null,{timeout:15000});
  await page.locator('#pause').click();
  let state=await s(),black=state.units.find(u=>u.team==='blue'&&u.kind==='king');
  check(black.hp===390&&!black.awake,'Cannon flight starts before health loss or general activation.');
  const flight=JSON.stringify(state.projectiles),pose=JSON.stringify(state.visuals);
  await page.waitForTimeout(200);
  state=await s();
  check(JSON.stringify(state.projectiles)===flight&&JSON.stringify(state.visuals)===pose,'Pause freezes projectile timing and interpolated piece poses.');
  await page.screenshot({path:'output/playwright/21-cannon-flight.png'});
  await page.locator('#pause').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().units.find(u=>u.team==='blue'&&u.kind==='king').hp<390,null,{timeout:15000});
  await page.locator('#pause').click();
  state=await s();black=state.units.find(u=>u.team==='blue'&&u.kind==='king');
  check(black.hp===312&&black.awake&&black.wakeReason==='damage','Cannon impact deals its 78 damage once and then wakes the general.');
  await page.locator('#return-deploy').click();
  await page.locator('#sandbox-budget').selectOption('4000');
  await page.locator('#classic-armies').click();
  await page.locator('#start').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().time>.4);
  const motion=await page.evaluate(()=>new Promise(resolve=>{
    let last='',changes=0,frames=0,moving=0;
    const run=()=>{
      const state=window.__LEGIONS__.snapshot();
      const key=state.visuals.map(v=>v.x.toFixed(4)+','+v.z.toFixed(4)).join(';');
      if(key!==last){changes++;last=key;}
      if(state.units.some(u=>u.moving))moving++;
      if(++frames<120)requestAnimationFrame(run);else resolve({frames,changes,moving});
    };
    requestAnimationFrame(run);
  }));
  check(motion.moving>100&&motion.changes>100,'Piece movement updates smoothly on over 100 of 120 actual animation frames.');
  report.motion=motion;
  await page.locator('#pause').click();
  await page.screenshot({path:'output/playwright/22-smooth-chess-battle.png'});
  await page.locator('#return-deploy').click();
  check(report.errors.length===0,'No uncaught errors in facing, projectile timing, pause and motion tests.');
  return report;
}
