const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const path=require('node:path');
const {io}=require('socket.io-client');
const database=process.env.ASSISTANT_TEST_DATABASE_URL;
test('live chat persists once, enforces membership and read receipts, and signals audio calls', {skip:!database},async t=>{
 process.env.DATABASE_URL=database;
 const db=require('../db');const {createSession}=require('../services/session');
 const users=[],sockets=[];let record;
 const server=spawn(process.execPath,['index.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,DATABASE_URL:database,PORT:'5102'},stdio:'ignore'});
 t.after(async()=>{
  sockets.forEach(socket=>socket.disconnect());server.kill();
  if(record){const conversation=await db.conversation.findUnique({where:{caseId:record.id}});if(conversation){await db.callRecord.deleteMany({where:{conversationId:conversation.id}});await db.message.deleteMany({where:{conversationId:conversation.id}});await db.conversation.delete({where:{id:conversation.id}});}await db.case.delete({where:{id:record.id}});}
  await db.user.deleteMany({where:{id:{in:users.map(user=>user.id)}}});await db.$disconnect();
 });
 let ready=false;for(let n=0;n<50;n++){try{ready=(await fetch('http://127.0.0.1:5102/readyz')).ok;if(ready)break;}catch{}await new Promise(r=>setTimeout(r,100));}assert.equal(ready,true);
 for(const role of ['USER','LAWYER','USER']){const user=await db.user.create({data:{name:'Chat fixture',email:randomUUID()+'@example.test',password:'unused',role,emailVerifiedAt:new Date()}});users.push({...user,token:await createSession(user.id)});}
 record=await db.case.create({data:{title:'Chat fixture',description:'Synthetic chat fixture',userId:users[0].id,lawyerId:users[1].id,status:'ASSIGNED'}});
 for(const user of users){const socket=io('http://127.0.0.1:5102',{auth:{token:user.token},transports:['websocket'],reconnection:false,timeout:5000});sockets.push(socket);await new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('connect_error',reject);});}
 const emit=(index,event,payload)=>sockets[index].timeout(5000).emitWithAck(event,payload);
 assert.equal((await emit(0,'join_case_room',record.id)).ok,true);assert.equal((await emit(1,'join_case_room',record.id)).ok,true);assert.ok((await emit(2,'join_case_room',record.id)).error);
 const payload={caseId:record.id,text:'Synthetic message',requestId:randomUUID()};
 const sent=await emit(0,'send_message',payload);assert.ok(sent.message?.id);
 assert.equal((await emit(0,'send_message',payload)).message.id,sent.message.id);
 assert.equal(await db.message.count({where:{caseId:record.id}}),1);
 assert.ok((await emit(2,'send_message',{...payload,requestId:randomUUID()})).error);
 assert.ok((await emit(0,'send_message',{...payload,text:' ',requestId:randomUUID()})).error);
 assert.equal((await emit(1,'read_messages',{caseId:record.id,throughId:sent.message.id})).ok,true);
 assert.ok((await db.message.findUnique({where:{id:sent.message.id}})).readAt);
 const call=await emit(0,'call_start',{caseId:record.id});assert.equal(call.call.status,'RINGING');
 assert.ok((await emit(0,'call_action',{caseId:record.id,callId:call.call.id,action:'accept'})).error);
 assert.equal((await emit(1,'call_action',{caseId:record.id,callId:call.call.id,action:'accept'})).call.status,'CONNECTED');
 assert.equal((await emit(0,'call_signal',{caseId:record.id,callId:call.call.id,signal:{type:'offer',sdp:'synthetic'}})).ok,true);
 assert.equal((await emit(1,'call_action',{caseId:record.id,callId:call.call.id,action:'end'})).ok,true);
 await db.case.update({where:{id:record.id},data:{status:'CLOSED'}});
 assert.ok((await emit(0,'send_message',{...payload,requestId:randomUUID()})).error);
});
