// Synthetic fixtures only. Start API/frontend with the same dedicated test DB.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
process.env.DATABASE_URL = process.env.ASSISTANT_TEST_DATABASE_URL;
if (!process.env.DATABASE_URL) throw Error('ASSISTANT_TEST_DATABASE_URL is required. Never use production.');
const db = require('../backend/db');
const { createSession } = require('../backend/services/session');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '../frontend/node_modules/playwright');
const api = process.env.TEST_API_URL || 'http://localhost:5000';
const web = process.env.TEST_FRONTEND_URL || 'http://localhost:3001';
(async () => {
  for (const endpoint of [api+'/readyz',web+'/login']) {
    let ready = false;
    for (let attempt=0; attempt<60; attempt++) {
      try { ready = (await fetch(endpoint, { signal: AbortSignal.timeout(2000) })).ok; } catch {}
      if (ready) break;
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    assert.ok(ready, 'Test service must be ready: '+endpoint);
  }
  const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), headless: true, args: ['--no-sandbox'] });
  const users = []; let record;
  try {
    for (const role of ['USER','LAWYER','ADMIN']) {
      const user = await db.user.create({ data: { role, name: 'Realtime fixture', email: randomUUID()+'@example.test', password: 'unused', emailVerifiedAt: new Date(), isVerified: true } });
      users.push({ ...user, token: await createSession(user.id) });
    }
    await db.lawyerProfile.create({ data: { userId: users[1].id, specialization: 'Property', experience: 5, location: 'Lahore' } });
    record = await db.case.create({ data: { title: 'Realtime case fixture', description: 'Synthetic verification', userId: users[0].id, status: 'AWAITING_ASSIGNMENT' } });
    const context = await browser.newContext();
    await context.addInitScript(user => { sessionStorage.setItem('user',JSON.stringify(user)); sessionStorage.setItem('token', user.token); }, users[0]);
    const dashboard = await context.newPage(); const detail = await context.newPage();
    const errors = [];
    for (const page of [dashboard,detail]) page.on('pageerror',error => errors.push(error.message));
    await dashboard.goto(web+'/dashboard/user');
    await detail.goto(web+'/dashboard/user/case/'+record.id);
    await dashboard.getByText('Live case updates connected',{exact:true}).waitFor();
    await detail.getByText('Live case updates connected',{exact:true}).waitFor();
    const mutate = async (path, body, user=users[1]) => {
      const response = await fetch(api+'/api/workflow/cases/'+record.id+path, { method:'POST', headers:{ authorization:'Bearer '+user.token, 'content-type':'application/json' }, body:JSON.stringify(body) });
      assert.ok(response.ok,await response.text());
    };
    const adminContext = await browser.newContext();
    await adminContext.addInitScript(user => { sessionStorage.setItem('user',JSON.stringify(user)); sessionStorage.setItem('token', user.token); }, users[2]);
    const adminPage = await adminContext.newPage();
    await adminPage.goto(web+'/dashboard/admin/cases');
    const assignment = adminPage.getByRole('form',{name:'Assign lawyer to case '+record.id,exact:true});
    await assignment.getByRole('combobox').selectOption(String(users[1].id));
    await assignment.getByLabel('Assignment reason',{exact:true}).fill('Browser assignment verification');
    await assignment.getByRole('checkbox').check();
    await assignment.getByRole('button',{name:'Assign lawyer',exact:true}).click();
    await dashboard.getByText('Assigned',{exact:true}).waitFor();
    await adminPage.getByText('Lawyer assigned successfully.',{exact:true}).waitFor();
    await adminContext.close();
    let navigations=0;
    for (const page of [dashboard,detail]) page.on('framenavigated',frame=> { if (frame===page.mainFrame()) navigations++; });
    await mutate('/transition',{action:'start'});
    await dashboard.getByText('In progress',{exact:true}).waitFor();
    await detail.getByText('In progress',{exact:true}).first().waitFor();
    await mutate('/updates',{kind:'INTERNAL',body:'Private note must stay hidden'});
    await mutate('/updates',{kind:'PROGRESS',body:'Documents reviewed in realtime'});
    await dashboard.getByText('Latest case update: Documents reviewed in realtime',{exact:true}).waitFor();
    await detail.getByText('Documents reviewed in realtime',{exact:true}).waitFor();
    assert.equal(await detail.getByText('Private note must stay hidden',{exact:true}).count(),0);
    await mutate('/milestones',{kind:'HEARING',title:'Upcoming realtime hearing',dueAt:'2027-01-20'});
    await dashboard.getByText(/Next: Upcoming realtime hearing/).waitFor();
    const milestone = await db.caseMilestone.findFirst({ where: { caseId:record.id } });
    await mutate('/milestones/'+milestone.id+'/complete',{});
    await dashboard.getByText('Milestones completed: 1 / 1',{exact:true}).waitFor();
    await context.setOffline(true);
    await mutate('/updates',{kind:'PROGRESS',body:'Update while client was offline'});
    await context.setOffline(false);
    await dashboard.getByText('Latest case update: Update while client was offline',{exact:true}).waitFor({timeout:30000});
    await mutate('/transition',{action:'reassign',reason:'Realtime reassignment fixture'},users[2]);
    await dashboard.getByText('Awaiting assignment',{exact:true}).waitFor();
    await detail.getByText('Awaiting assignment',{exact:true}).waitFor();
    assert.equal(navigations,0,'Live changes must not reload pages');
    assert.deepEqual(errors,[]);
    for (const page of [dashboard,detail]) {
      await page.setViewportSize({width:390,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'No horizontal overflow');
    }
    console.log('PASS: admin assignment UI and live dashboard/detail status, progress, milestones, private notes, offline recovery and admin reassignment; no reload or browser errors.');
  } finally {
    await browser.close();
    if(record) {
      for (const model of ['caseRequest','caseHistory','caseUpdate','caseMilestone']) await db[model].deleteMany({where:{caseId:record.id}});
      await db.case.delete({where:{id:record.id}});
    }
    const ids=users.map(user=>user.id);
    await db.auditLog.deleteMany({where:{actorId:{in:ids}}});
    await db.lawyerProfile.deleteMany({where:{userId:{in:ids}}});
    await db.user.deleteMany({where:{id:{in:ids}}});
    await db.$disconnect();
  }
})().catch(error=>{ console.error(error); process.exitCode=1; });
