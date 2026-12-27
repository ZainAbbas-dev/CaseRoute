import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {authClient,authFailureMessage} from '../src/lib/auth-request.mjs';
test('rate-limited HTML gateway errors become actionable messages',()=>{
 assert.equal(authFailureMessage({response:{status:429,data:'<html>challenge</html>'}},'fallback'),'The sign-in service is temporarily busy. Please try again shortly.');
 assert.equal(authFailureMessage({response:{status:401,data:{error:'Invalid credentials'}}},'fallback'),'Invalid credentials');
 assert.equal(authFailureMessage({response:{status:503,data:'<html>unavailable</html>'}},'fallback'),'fallback');
});
test('stalled authentication requests abort without automatic retries',async t=>{
 let requests=0;
 const server=createServer(()=>{requests++;});server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(()=>{server.closeAllConnections();server.close();});
 // Bounded, but long enough for the API host to finish starting after a quiet period (up to about a minute).
 assert.ok(authClient.defaults.timeout>=60000&&authClient.defaults.timeout<=120000);
 try{await authClient.post(`http://127.0.0.1:${server.address().port}`,{}, {timeout:100,proxy:false});assert.fail('Stalled request did not abort');}
 catch(error){assert.equal(error.code,'ECONNABORTED');assert.match(authFailureMessage(error,'fallback'),/took too long/);}
 assert.equal(requests,1);
});
test('network failures report connectivity rather than invalid credentials',()=>{
 assert.match(authFailureMessage({code:'ERR_NETWORK'},'fallback'),/Could not reach/);
});
