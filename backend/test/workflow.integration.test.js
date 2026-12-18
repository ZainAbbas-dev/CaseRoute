const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const database = process.env.ASSISTANT_TEST_DATABASE_URL;
test('verified client, lawyer and administrator complete a case lifecycle through HTTP', { skip: !database }, async t => {
 process.env.DATABASE_URL = database;
 const db = require('../db');
 const { createSession } = require('../services/session');
 const users = [], cases = [];
 const server = spawn(process.execPath, ['index.js'], { cwd: path.resolve(__dirname, '..'), env: { ...process.env, DATABASE_URL: database, PORT: '5101' }, stdio: ['ignore','pipe','pipe'] });
 t.after(async () => {
  server.kill();
  const ids = users.map(user=>user.id);
  const requests = await db.caseRequest.findMany({ where: { caseId: { in: cases } }, select: { id:true } });
  await db.conflictScreening.deleteMany({ where: { requestId: { in: requests.map(r=>r.id) } } });
  for(const model of ['caseRequest','caseHistory','caseUpdate','caseMilestone','document']) await db[model].deleteMany({ where: { caseId: { in: cases } } });
  await db.case.deleteMany({where:{id:{in:cases}}});
  await db.verificationRecord.deleteMany({where:{OR:[{lawyerId:{in:ids}},{reviewerId:{in:ids}}]}});
  await db.auditLog.deleteMany({where:{actorId:{in:ids}}});
  await db.lawyerProfile.deleteMany({where:{userId:{in:ids}}});
  await db.user.deleteMany({where:{id:{in:ids}}});
  await db.$disconnect();
 });
 const base='http://127.0.0.1:5101';
 let ready=false;
 for(let n=0;n<50;n++){try{ready=(await fetch(base+'/readyz')).ok;if(ready)break;}catch{} await new Promise(r=>setTimeout(r,100));}
 assert.equal(ready,true,'API must start with the migrated test database');
 for(const role of ['USER','LAWYER','ADMIN','USER']) {
 const user=await db.user.create({data:{name:'Workflow fixture',email:randomUUID()+'@example.test',password:'unused-fixture',role,emailVerifiedAt:new Date(),isVerified:false}});
 users.push({...user,token:await createSession(user.id)});
 }
 const [client,lawyer,admin,outsider]=users;
 await db.lawyerProfile.create({data:{userId:lawyer.id,specialization:'Property',experience:12,location:'Lahore',jurisdiction:'Lahore',qualifications:'Test qualification',licenseNumber:'FIXTURE',available:true,barIdImageUrl:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jM1sAAAAASUVORK5CYII='}});
 const call=async (route,user,method='GET',body) => {
 const response=await fetch(base+route,{method,headers:{authorization:'Bearer '+user.token,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 const payload=await response.text();
 return {status:response.status,data:response.headers.get('content-type')?.includes('application/json') ? JSON.parse(payload) : payload};
 };
 const fields={title:'Tenancy fixture',description:'Landlord tenancy dispute fixture',jurisdiction:'Lahore',location:'Lahore',opposingParties:[]};
 const assessment=await call('/api/workflow/assessment',client,'POST',fields);assert.equal(assessment.status,200);
 const created=await call('/api/workflow/cases',client,'POST',{...fields,confirm:true,category:assessment.data.category});
 assert.equal(created.status,201);cases.push(created.data.id);const root='/api/workflow/cases/'+created.data.id;
 assert.equal(created.data.status,'AWAITING_ASSIGNMENT');
 assert.equal((await call(root,outsider)).status,404);
 assert.equal((await call('/api/admin/stats',client)).status,403);
 assert.equal((await call('/api/admin/stats',admin)).status,200);
 assert.equal((await call('/api/analytics',client)).status,200);
 const beforeApproval=await call(root+'/recommendations',client);assert.equal(beforeApproval.data.some(item=>item.id===lawyer.id),false);
 const queue=await call('/api/admin/verification-queue',admin);assert.equal(queue.status,200);assert.ok(queue.data.some(item=>item.id===lawyer.id));
 assert.equal((await call('/api/admin/lawyer/'+lawyer.id+'/verify',client,'PUT',{})).status,403);
 assert.equal((await call('/api/admin/lawyer/'+lawyer.id+'/verify',admin,'PUT',{})).status,200);
 assert.equal((await db.user.findUnique({where:{id:lawyer.id}})).isVerified,true);
 const recommendations=await call(root+'/recommendations',client);assert.ok(recommendations.data.some(item=>item.id===lawyer.id));
 const request=await call(root+'/requests',client,'POST',{lawyerId:lawyer.id});assert.equal(request.status,201);
 const requestRoot='/api/workflow/requests/'+request.data.id;
 assert.equal((await call(requestRoot+'/accept',lawyer,'POST',{})).status,409);
 assert.equal((await call(requestRoot+'/screen',lawyer,'POST',{result:'CLEAR'})).status,200);
 assert.equal((await call(requestRoot+'/accept',lawyer,'POST',{})).status,200);
 const assigned=await call(root,client);assert.equal(assigned.data.record.status,'ASSIGNED');assert.equal(assigned.data.record.lawyerId,lawyer.id);
 for(const member of [client,lawyer]){const conversations=await call('/api/messages/conversations',member);assert.equal(conversations.status,200);assert.ok(conversations.data.some(item=>item.id===created.data.id));}
 assert.equal((await call('/api/messages/'+created.data.id,outsider)).status,403);
 assert.equal((await call(root+'/transition',client,'POST',{action:'start'})).status,409);
 assert.equal((await call(root+'/transition',lawyer,'POST',{action:'start'})).data.status,'IN_PROGRESS');
 assert.equal((await call(root+'/updates',lawyer,'POST',{kind:'INTERNAL',body:'Private fixture note'})).status,201);
 assert.equal((await call(root+'/updates',lawyer,'POST',{kind:'PROGRESS',body:'Public fixture update'})).status,201);
 const visible=await call(root,client);assert.equal(visible.data.updates.some(entry=>entry.kind==='INTERNAL'),false);
 const milestone=await call(root+'/milestones',lawyer,'POST',{kind:'HEARING',title:'Fixture hearing',dueAt:'2027-01-20'});assert.equal(milestone.status,201);
 assert.equal((await call(root+'/milestones/'+milestone.data.id+'/complete',lawyer,'POST',{})).status,200);
 assert.equal((await call('/api/documents/case/'+created.data.id,outsider)).status,404);
 assert.equal((await call('/api/documents/case/'+created.data.id,client)).status,200);
 assert.equal((await call(root+'/transition',lawyer,'POST',{action:'resolve',reason:'Fixture settled'})).data.status,'RESOLVED');
 assert.equal((await call(root+'/transition',client,'POST',{action:'close'})).data.status,'CLOSED');
 assert.equal((await call(root+'/transition',admin,'POST',{action:'reopen',reason:'Fixture review'})).data.status,'IN_PROGRESS');
 assert.equal((await call(root+'/transition',admin,'POST',{action:'reassign',reason:'Fixture reassignment review'})).data.status,'AWAITING_ASSIGNMENT');
 const reassigned=await call(root,client);assert.equal(reassigned.data.record.lawyerId,null);
 assert.equal((await call('/api/messages/'+created.data.id,lawyer)).status,403);
});
