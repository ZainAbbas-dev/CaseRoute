const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
if (!process.env.ASSISTANT_TEST_DATABASE_URL) throw Error('Dedicated test database required');
process.env.DATABASE_URL = process.env.ASSISTANT_TEST_DATABASE_URL;
const db = require('../backend/db');
const { createSession } = require('../backend/services/session');
const { chromium } = require('../frontend/node_modules/playwright');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM1sAAAAASUVORK5CYII=', 'base64');
(async()=>{
 const browser = await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 const ids=[];
 try {
  for(const role of ['USER','LAWYER','ADMIN']) {
   const user=await db.user.create({data:{role,name:'Account UI fixture',email:randomUUID()+'@example.test',password:'unused',emailVerifiedAt:new Date()}});ids.push(user.id);
   const token=await createSession(user.id);
   const context=await browser.newContext();
   await context.addInitScript(({user,token})=>{sessionStorage.setItem('user',JSON.stringify(user));sessionStorage.setItem('token',token)},{user,token});
   const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
   for(const width of [1440,390]) {
    await page.setViewportSize({width,height:350});
    await page.goto((process.env.TEST_FRONTEND_URL||'http://localhost:3001')+'/dashboard/analytics');
    await page.getByRole('heading',{name:'Cases by status'}).waitFor();
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    assert.ok(await page.evaluate(()=>window.scrollY>30));
    const bounds=await page.locator('header').boundingBox();
    assert.ok(Math.abs(bounds.y)<2,'Workspace header sticks at viewport top for '+role+' '+width);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   }
   if(role!=='LAWYER') {
    await page.goto((process.env.TEST_FRONTEND_URL||'http://localhost:3001')+'/dashboard/account');
    await page.getByLabel('Account photo',{exact:true}).setInputFiles({name:'profile.png',mimeType:'image/png',buffer:png});
    await page.getByAltText('Account photo preview').waitFor();
    await page.getByRole('button',{name:'Save account details',exact:true}).click();
    await page.getByText('Account details saved.',{exact:true}).waitFor();
    await page.reload();
    await page.getByAltText('Account photo preview').waitFor();
    await page.locator('header button[aria-label="Account menu"] img').waitFor();
    assert.ok((await db.user.findUnique({where:{id:user.id}})).avatar);
    await page.getByRole('button',{name:'Remove photo',exact:true}).click();
    await page.getByRole('button',{name:'Save account details',exact:true}).click();
    await page.getByText('Account details saved.',{exact:true}).waitFor();
    assert.equal((await db.user.findUnique({where:{id:user.id}})).avatar,null);
   }
   assert.deepEqual(errors,[]);await context.close();
  }
  console.log('PASS: three roles keep header visible on desktop/mobile scroll; client/admin photos persist, render in header and can be removed.');
 }finally{await browser.close();await db.user.deleteMany({where:{id:{in:ids}}});await db.$disconnect();}
})().catch(error=>{console.error(error);process.exitCode=1});
