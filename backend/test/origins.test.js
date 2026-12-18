const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const path=require('node:path');
test('HTTP preflight permits owned CaseRoute deployment links and rejects lookalikes',async t=>{
 const child=spawn(process.execPath,['index.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:'5103',FRONTEND_URL:'https://case-route.vercel.app'},stdio:['ignore','pipe','pipe']});
 t.after(()=>child.kill());
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('API startup timed out')),10000);child.stdout.on('data',chunk=>{if(String(chunk).includes('Server running')){clearTimeout(timer);resolve();}});child.once('error',reject);child.once('exit',code=>{clearTimeout(timer);reject(Error('API exited '+code));});});
 const preflight=origin=>fetch('http://127.0.0.1:5103/api/auth/register',{method:'OPTIONS',headers:{origin,'access-control-request-method':'POST','access-control-request-headers':'content-type'}});
 for(const origin of ['https://case-route.vercel.app','https://case-route-2v8hkdiqa-iamzainabbass-gmailcoms-projects.vercel.app']){
 const r=await preflight(origin);assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.ok(r.headers.get('access-control-allow-methods').includes('POST'));
 }
 for(const origin of ['https://evil.vercel.app','https://case-route-2v8hkdiqa-attacker.vercel.app','https://case-route-2v8hkdiqa-iamzainabbass-gmailcoms-projects.vercel.app.evil.test','http://case-route-2v8hkdiqa-iamzainabbass-gmailcoms-projects.vercel.app'])assert.equal((await preflight(origin)).headers.get('access-control-allow-origin'),null);
});
