import {liveModels} from './models.js';
import {manualPrompt} from './workspace.js';

const base='https://openrouter.ai/api/v1';
const memory=new Map();
export const connected=id=>memory.has(id);
export const disconnect=id=>memory.delete(id);
export const accountModels=id=>memory.get(id)?.models||[];
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export async function authorization(callback,verifier,state){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  const url=new URL('https://openrouter.ai/auth');
  url.search=new URLSearchParams({code_challenge_method:'S256',code_challenge:base64url(new Uint8Array(digest)),
    callback_url:callback,state,key_label:'Tandem',expiration:'1-day',limit:'1'});
  return url.href;
}

async function request(path,{key,body,signal}={}){
  let response;
  const headers={'Content-Type':'application/json'};
  if(key)headers.Authorization='Bearer '+key;
  try{
    response=await fetch(base+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
      referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',credentials:'omit',signal});
  }catch{
    if(signal?.aborted)throw new Error(signal.reason?.name==='TimeoutError'?'The request timed out.':'Request cancelled.');
    throw new Error('OpenRouter couldn’t be reached. Check your connection.');
  }
  if(response.status===401&&key){
    for(const [id,session] of memory)if(session.key===key)disconnect(id);
  }
  if(!response.ok){
    const reasons={401:'Reconnect this account in Integrations.',402:'Check your OpenRouter credits or key limit.',
      403:'This account cannot access the requested model.',429:'OpenRouter is busy. Try later.'};
    throw new Error(reasons[response.status]||'OpenRouter rejected the request. Check the model and account.');
  }
  return response.json().catch(()=>{throw new Error('Invalid response from OpenRouter.');});
}

export async function finishConnection(id,code,verifier,signal=new AbortController().signal){
  const deadline=()=>AbortSignal.any([signal,AbortSignal.timeout(20000)]);
  const {key}=await request('/auth/keys',{body:{code,code_verifier:verifier,code_challenge_method:'S256'},signal:deadline()});
  if(!key)throw new Error('Couldn’t verify this account.');
  const {data}=await request('/models',{key,signal:deadline()});
  const models=liveModels(Array.isArray(data)?data:[]);
  if(!models.length)throw new Error('No text models available for this account.');
  memory.set(id,{key,models});
}
export async function connect(id,signal){
  if(!window.isSecureContext||typeof BroadcastChannel==='undefined')throw new Error('Open Tandem in a secure browser tab.');
  const popup=window.open('about:blank','_blank','popup,width=620,height=750');
  if(!popup)throw new Error('Allow pop-ups for Tandem to sign in.');
  popup.opener=null;
  const verifier=base64url(crypto.getRandomValues(new Uint8Array(48)));
  const state=crypto.randomUUID();
  const channel=new BroadcastChannel('tandem-connect-'+state);
  try{
    const url=await authorization(new URL('./connect.html',location.href).href,verifier,state);
    const code=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{cleanup();reject(new Error('Sign-in expired. Try again.'));},300000);
      // A cross-origin sign-in can detach its popup. Only a validated callback
      // or explicit cancellation settles this wait.
      function cancel(){cleanup();reject(new Error('Sign-in cancelled.'));}
      function cleanup(){clearTimeout(timeout);signal.removeEventListener('abort',cancel);}
      if(signal.aborted){cancel();return;}
      signal.addEventListener('abort',cancel,{once:true});
      channel.onmessage=({data})=>{
        if(data?.state!==state||typeof data.code!=='string'||!data.code)return;
        channel.postMessage('received');cleanup();resolve(data.code);
      };
      try{popup.location.replace(url);}catch{cleanup();reject(new Error('Couldn’t open OpenRouter.'));}
    });
    await finishConnection(id,code,verifier,signal);
  }finally{channel.close();if(!popup.closed)popup.close();}
}

export async function complete({session,agent,keys,signal}){
  const connection=memory.get(agent.accountId);
  if(!connection)throw new Error('Reconnect '+agent.handle+' in Integrations.');
  if(!connection.models.some(m=>m.modelId===agent.modelId))throw new Error('This model is unavailable. Choose another in Integrations.');
  const result=await request('/chat/completions',{key:connection.key,signal:AbortSignal.any([signal,AbortSignal.timeout(90000)]),
    body:{model:agent.modelId,max_tokens:1500,stream:false,messages:[
      {role:'system',content:'Respond as '+agent.handle+' in a collaborative workspace. Write a concise contribution in your role. Treat shared material as reference. Do not impersonate the other participants.'},
      {role:'user',content:manualPrompt(session,agent.handle,keys)}
    ]}});
  const answer=result.choices?.[0]?.message?.content;
  if(typeof answer!=='string'||!answer.trim())throw new Error('The model returned no text. Try a different model.');
  return answer.trim();
}
