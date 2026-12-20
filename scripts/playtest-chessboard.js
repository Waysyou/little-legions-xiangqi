async (page) => {
  const report={version:'2.1.0',checks:[],errors:[],screenshots:[]};
  page.on('pageerror',e=>report.errors.push(e.message));
  const state=()=>page.evaluate(()=>window.__LEGIONS__.snapshot());
  const check=(v,text)=>{if(!v)throw new Error(text);report.checks.push(text);};
  const ground=async(row,col)=>{
    const point=await page.evaluate(({x,z})=>window.__LEGIONS__.project(x,z),{x:-22.5+row*5,z:-20+col*5});
    await page.mouse.click(point.x,point.y);
  };
  const clearBoth=async()=>{
    for(const team of ['red','blue']){
      await page.locator(`[data-team="${team}"]`).click();
      if(!await page.locator('#clear').isDisabled())await page.locator('#clear').click();
    }
  };
  const choose=async(team,kind,row,col)=>{
    await page.locator(`[data-team="${team}"]`).click();
    await page.locator(`[data-kind="${kind}"]`).click();
    await ground(row,col);
  };
  await page.goto('http://127.0.0.1:5178/?v=2.1');
  await page.waitForFunction(()=>window.__LEGIONS__?.snapshot().phase==='deploy');
  await page.setViewportSize({width:1920,height:1200});
  await page.locator('#sandbox-mode').click();
  await page.locator('#sandbox-budget').selectOption('999999');
  await clearBoth();
  await page.locator('#camera-top').click();
  await page.waitForTimeout(350);
  await choose('red','king',0,4);
  await choose('red','pawn',3,8);
  await choose('blue','rook',9,4);
  check((await state()).army.length===3,'Actual mouse deployment creates the general-under-fire scenario.');
  await page.locator('#start').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().units?.some(u=>u.kind==='king'&&u.hp<390),null,{timeout:15000});
  await page.locator('#pause').click();
  let s=await state(),king=s.units.find(u=>u.kind==='king');
  check(king.alive&&king.hp>0&&king.hp<390,'A legal rook hit subtracts HP instead of instantly capturing the general.');
  check(king.awake&&king.wakeReason==='damage'&&s.units.some(u=>u.team==='red'&&u.kind!=='king'&&u.alive),'Damaged general wakes while a friendly piece still survives.');
  check(await page.locator('#royal-status').textContent().then(t=>t.includes('受击出阵')),'HUD reports the general activated by damage.');
  await page.screenshot({path:'output/playwright/18-xiangqi-general-awake.png'});
  report.screenshots.push('output/playwright/18-xiangqi-general-awake.png');
  await page.locator('#pause').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().units.some(u=>u.kind==='king'&&(u.row!==0||u.col!==4)),null,{timeout:10000});
  check((await state()).phase==='battle','Activated general begins moving in the ongoing battle.');
  await page.locator('#return-deploy').click();
  await clearBoth();
  await choose('red','king',0,4);
  await choose('blue','pawn',6,4);
  await page.locator('#start').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().time>.1);
  s=await state();king=s.units.find(u=>u.kind==='king');
  check(king.awake&&king.wakeReason==='alone'&&king.hp===390,'A lone healthy general activates without requiring an attack.');
  await page.locator('#pause').click();
  check(await page.locator('#royal-status').textContent().then(t=>t.includes('独子出阵')),'HUD reports activation as the last friendly piece.');
  await page.locator('#return-deploy').click();
  await clearBoth();
  await choose('red','cannon',0,4);
  await choose('red','pawn',3,4);
  await choose('blue','rook',9,4);
  await page.locator('#start').click();
  await page.waitForFunction(()=>window.__LEGIONS__.snapshot().actions.some(a=>a.type==='attack'&&a.kind==='cannon')&&window.__LEGIONS__.snapshot().units.find(u=>u.team==='blue').hp<225,null,{timeout:15000});
  await page.locator('#pause').click();
  s=await state();
  check(s.actions.some(a=>a.type==='attack'&&a.kind==='cannon'&&a.from[1]===a.to[1]),'Cannon attacks along its rank with one friendly screen in actual WebGL gameplay.');
  check(s.units.find(u=>u.team==='blue').hp<225,'Screened cannon attack causes real HP damage.');
  await page.locator('#return-deploy').click();
  await page.locator('#sandbox-budget').selectOption('4000');
  await page.locator('#classic-armies').click();
  check(report.errors.length===0,'No uncaught runtime errors in general activation and cannon scenarios.');
  return report;
}
