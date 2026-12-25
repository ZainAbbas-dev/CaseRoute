const assert = require('node:assert/strict');

async function verifyTabSessions(browser, accounts, web) {
 const context = await browser.newContext();
 try {
  const pages = [];
  for (const account of accounts) {
   const page = await context.newPage();
   await page.goto(web+'/login');
   await page.getByLabel('Email address',{exact:true}).fill(account.email);
   await page.getByLabel('Password',{exact:true}).fill(account.password);
   await page.getByRole('button',{name:'Sign in',exact:true}).click();
   await page.waitForURL('**/dashboard/'+(account.role==='USER'?'user':'lawyer'));
   await page.getByRole('heading',{name:account.role==='USER'?'Client dashboard':'Lawyer dashboard',exact:true}).waitFor();
   pages.push(page);
  }
  const tokens = await Promise.all(pages.map(page=>page.evaluate(()=>sessionStorage.getItem('token'))));
  assert.ok(tokens[0] && tokens[1] && tokens[0] !== tokens[1]);
  // Legacy shared identity must never override either tab, even after reload.
  const { password: ignoredPassword, ...legacyIdentity } = accounts[1];
  void ignoredPassword;
  await pages[1].evaluate(account=>{localStorage.setItem('token','legacy-shared-token');localStorage.setItem('user',JSON.stringify(account));},legacyIdentity);
  for(let round=0;round<2;round++) {
   for(let index=0;index<pages.length;index++) {
    const page=pages[index], account=accounts[index];
    await page.reload();
    await page.getByRole('heading',{name:account.role==='USER'?'Client dashboard':'Lawyer dashboard',exact:true}).waitFor();
    const identity=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('user')));
    assert.equal(identity.id,account.id);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('token')),tokens[index]);
   }
  }
  await pages[0].getByRole('button',{name:'Account menu',exact:true}).click();
  await pages[0].getByRole('menuitem',{name:'Sign out',exact:true}).click();
  await pages[0].waitForURL('**/login');
  assert.equal(await pages[0].evaluate(()=>sessionStorage.getItem('token')),null);
  await pages[1].reload();
  await pages[1].getByRole('heading',{name:'Lawyer dashboard',exact:true}).waitFor();
  assert.equal(await pages[1].evaluate(()=>sessionStorage.getItem('token')),tokens[1]);
  assert.equal(await pages[1].evaluate(()=>JSON.parse(sessionStorage.getItem('user')).id),accounts[1].id);
  console.log('PASS: actual client/lawyer logins in two tabs of one browser retain distinct accounts/tokens through refresh; one-tab logout and legacy localStorage do not affect the other.');
 } finally { await context.close(); }
}
module.exports = { verifyTabSessions };

if(require.main===module) {
 if(!process.env.ASSISTANT_TEST_DATABASE_URL) throw Error('Dedicated test database required');
 process.env.DATABASE_URL=process.env.ASSISTANT_TEST_DATABASE_URL;
 const db=require('../backend/db');
 const bcrypt=require('../backend/node_modules/bcryptjs');
 const {randomUUID,randomBytes}=require('node:crypto');
 const {chromium}=require('../frontend/node_modules/playwright');
 (async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  const accounts=[];
  try {
   for(const role of ['USER','LAWYER']) {
    const password=randomBytes(24).toString('hex');
    const user=await db.user.create({data:{role,name:'Tab '+role+' fixture',email:randomUUID()+'@example.test',password:await bcrypt.hash(password,12),emailVerifiedAt:new Date(),isVerified:true}});
    accounts.push({...user,password});
   }
   await db.lawyerProfile.create({data:{userId:accounts[1].id,specialization:'Property',experience:5,location:'Lahore'}});
   await verifyTabSessions(browser,accounts,process.env.TEST_FRONTEND_URL||'http://localhost:3001');
  } finally {
   await browser.close();const ids=accounts.map(account=>account.id);
   await db.lawyerProfile.deleteMany({where:{userId:{in:ids}}});
   await db.user.deleteMany({where:{id:{in:ids}}});await db.$disconnect();
  }
 })().catch(error=>{console.error(error);process.exitCode=1});
}
