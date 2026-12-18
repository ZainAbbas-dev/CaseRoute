import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emailError,fieldError} from '../src/lib/validation.mjs';
test('email fields reject malformed addresses beyond native browser validation',()=>{
 for(const email of ['a..b@company.com','a@-company.com','a@company','a@company..com','name@company.c','a'.repeat(65)+'@company.com'])assert.ok(emailError(email),email);
 for(const email of ['name@company.com','first.last+legal@company.co.uk'])assert.equal(emailError(email),'');
});
test('name and password fields reject whitespace, markup and unicode byte overflow',()=>{
 assert.ok(fieldError('name','text','  '));assert.ok(fieldError('name','text','<User>'));
 assert.equal(fieldError('name','text','سارہ احمد'),'');
 assert.ok(fieldError('password','password','é'.repeat(37)));
 assert.ok(fieldError('password','password',' '.repeat(9)));
 assert.equal(fieldError('password','password','secure phrase'),'');
});
