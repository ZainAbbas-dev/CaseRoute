import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dashboardDestination} from '../src/lib/dashboard-access.mjs';
const user=role=>({role,emailVerifiedAt:'2026-01-01'});
test('verified roles can navigate their dashboard and shared settings',()=>{
 for(const [role,home] of [['USER','user'],['LAWYER','lawyer'],['ADMIN','admin']]){
  for(const route of ['/dashboard/'+home,'/dashboard/'+home+'/case/1','/dashboard/account','/dashboard/analytics'])assert.equal(dashboardDestination(user(role),route),null);
 }
 for(const role of ['USER','LAWYER'])for(const path of ['/dashboard/messages','/dashboard/chat/1'])assert.equal(dashboardDestination(user(role),path),null);
});
test('role restrictions reject other dashboards and prefix lookalikes',()=>{
 assert.equal(dashboardDestination(user('USER'),'/dashboard/admin'),'/dashboard/user');
 assert.equal(dashboardDestination(user('LAWYER'),'/dashboard/user/case/1'),'/dashboard/lawyer');
 assert.equal(dashboardDestination(user('ADMIN'),'/dashboard/chat/1'),'/dashboard/admin');
 assert.equal(dashboardDestination(user('USER'),'/dashboard/user-fake'),'/dashboard/user');
});
test('absent, unknown and unverified identities cannot open dashboards',()=>{
 assert.equal(dashboardDestination(null,'/dashboard/admin'),'/login');
 assert.equal(dashboardDestination(user('UNKNOWN'),'/dashboard/admin'),'/login');
 assert.equal(dashboardDestination({role:'USER'},'/dashboard/user'),'/verify-email');
});
