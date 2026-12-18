import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readStoredUser } from '../src/lib/session.mjs';
test('restores supported account roles from persisted sessions', () => {
 for (const role of ['USER','LAWYER','ADMIN']) {
 const user={id:1,name:'Professional User',role};
 assert.deepEqual(readStoredUser({getItem:()=>JSON.stringify(user)}),user);
 }
});
test('corrupt, absent, invalid and inaccessible storage cannot crash authentication', () => {
 for (const value of [null,'undefined','{','null','[]','42',JSON.stringify({id:1,name:'User',role:'ROOT'}),JSON.stringify({id:'1',name:'User',role:'USER'})]) assert.equal(readStoredUser({getItem:()=>value}),null);
 assert.equal(readStoredUser({getItem:()=>{throw Error('Storage denied');}}),null);
});
