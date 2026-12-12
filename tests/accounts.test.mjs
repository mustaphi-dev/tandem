import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {authorization,finishConnection,connected,accountModels,disconnect,complete} from '../dist/openrouter.js';
import {blank,add,role,simulate} from '../dist/workspace.js';
import {addMember,liveModels} from '../dist/models.js';

test('sign-in carries a unique state and SHA-256 challenge, keeping the verifier local',async()=>{
 const callback='https://example.com/connect.html';
 const verifier='sufficiently-long-test-string-for-the-proof-key-exchange';
 const {origin,searchParams}=new URL(await authorization(callback,verifier,'test-state'));
 assert.equal(origin,'https://openrouter.ai');
 assert.equal(searchParams.get('code_challenge_method'),'S256');
 assert.equal(searchParams.get('code_challenge'),createHash('sha256').update(verifier).digest('base64url'));
 assert.equal(searchParams.get('state'),'test-state');
 assert.equal(searchParams.get('callback_url'),callback);
 assert.ok(!searchParams.toString().includes(verifier));
});

const catalogue=[
 {id:'google/gemini-test',name:'Google: Gemini Test',pricing:{prompt:0,completion:0}},
 {id:'google/gemma-test',name:'Google: Gemma Test'},
 {id:'other/chat',name:'Other: Chat'},
 {id:'other/image-only',architecture:{output_modalities:['image']}},
 {id:'other/speech',architecture:{input_modalities:['audio']}},
 {id:'openrouter/auto'}
];
test('live catalog keeps text variants and separates families from the same provider',()=>{
 const models=liveModels(catalogue);
 assert.deepEqual(models.map(x=>x.family),['Gemini','Gemma','AI-other']);
 assert.equal(models[0].name,'Gemini Test');
});

test('two accounts route separate live requests and keep credentials out of saved sessions',async t=>{
 const requests=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   const body=opts.body&&JSON.parse(opts.body);
   assert.equal(opts.credentials,'omit');
   assert.equal(opts.referrerPolicy,'no-referrer');
   if(url.endsWith('/auth/keys')){
     assert.equal(body.code_verifier,'verify-'+body.code);
     assert.equal(body.code_challenge_method,'S256');
     return Response.json({key:'mock-key-'+body.code});
   }
   if(url.endsWith('/models'))return Response.json({data:catalogue});
   assert.ok(url.endsWith('/chat/completions'));
   requests.push({body,auth:opts.headers.Authorization});
   return Response.json({choices:[{message:{content:'  Done.  '}}]});
 });
 const s=blank();
 for(const id of ['work','personal']){
   t.after(()=>disconnect(id));
   await finishConnection(id,id,'verify-'+id);
   assert.equal(connected(id),true);
   const m=accountModels(id)[0];
   addMember(s,{family:m.family,name:m.name,modelId:m.modelId,handle:'Gemini-'+id,accountId:id},role('Engineer'));
 }
 const text='@Gemini-personal @Gemini-work Design a photo library';
 add(s,'You',text);
 const keys=simulate(s,text).map(r=>r.author);
 assert.deepEqual(keys,['Gemini-personal','Gemini-work']);
 assert.equal(requests.length,0);
 const signal=new AbortController().signal;
 for(const key of keys){
   const agent=s.team.find(m=>m.handle===key);
   const answer=await complete({session:s,agent,keys,signal});
   add(s,key,answer,{live:true});
 }
 assert.equal(requests.length,2);
 assert.deepEqual(requests.map(r=>r.auth),['Bearer mock-key-personal','Bearer mock-key-work']);
 assert.equal(requests[0].body.model,'google/gemini-test');
 assert.match(requests[1].body.messages[1].content,/Gemini-personal — Done/);
 assert.doesNotMatch(JSON.stringify(s),/mock-key|verify-/);
 disconnect('work');
 assert.ok(!connected('work')&&connected('personal'));
 assert.deepEqual(accountModels('work'),[]);
 await assert.rejects(complete({session:s,agent:s.team[2],keys,signal}),/Reconnect/);
 assert.equal(requests.length,2);
});

test('a rejected live request never falls back to simulation or retries',async t=>{
 let calls=0;
 t.mock.method(globalThis,'fetch',async url=>{
   if(url.endsWith('/auth/keys'))return Response.json({key:'mock'});
   if(url.endsWith('/models'))return Response.json({data:catalogue});
   calls++;
   return Response.json({error:'Unexpected service details'},{status:402});
 });
 t.after(()=>disconnect('example'));
 await finishConnection('example','fake','verifier');
 const session=blank();
 const agent={accountId:'example',handle:'GPT',modelId:'google/gemini-test'};
 const signal=new AbortController().signal;
 await assert.rejects(complete({session,agent,keys:['GPT'],signal}),/credits/);
 await assert.rejects(complete({session,agent:{...agent,modelId:'unknown'},keys:['GPT'],signal}),/unavailable/);
 assert.equal(calls,1);
 assert.equal(session.messages.length,0);
});
test('an expired connection switches offline without affecting the other account',async t=>{
 t.mock.method(globalThis,'fetch',async (url,opts)=>{
   if(url.endsWith('/auth/keys'))return Response.json({key:'mock-'+JSON.parse(opts.body).code});
   if(url.endsWith('/models'))return Response.json({data:catalogue});
   return new Response('',{status:401});
 });
 for(const id of ['home','school']){
   t.after(()=>disconnect(id));
   await finishConnection(id,id,'verifier');
 }
 const agent={accountId:'home',handle:'GPT',modelId:'google/gemini-test'};
 await assert.rejects(complete({session:blank(),agent,keys:['GPT'],signal:new AbortController().signal}),/Reconnect/);
 assert.equal(connected('home'),false);
 assert.equal(connected('school'),true);
});
