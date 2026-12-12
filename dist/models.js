// Simulations are model families. Live variants come from the signed-in account.
export const catalogue=[
 ['GPT','OpenAI','Product strategist','openai','chatgpt'],
 ['Claude','Anthropic','UX designer','anthropic',''],
 ['Gemini','Google','Researcher','google',''],
 ['Grok','xAI','Critic','x-ai',''],
 ['DeepSeek','DeepSeek','Engineer','deepseek',''],
 ['Llama','Meta','Editor','meta-llama',''],
 ['Mistral','Mistral AI','Engineer','mistralai',''],
 ['Qwen','Alibaba Cloud','Researcher','qwen',''],
 ['Sonar','Perplexity','Researcher','perplexity','perplexity'],
 ['Kimi','Moonshot AI','Project manager','moonshotai',''],
 ['Command','Cohere','Copywriter','cohere','cohere'],
 ['GLM','Z.ai','Critic','z-ai',''],
 ['MiniMax','MiniMax','Growth lead','minimax',''],
 ['Nova','Amazon','Product strategist','amazon',''],
 ['Gemma','Google','Editor','google',''],
 ['Phi','Microsoft','Engineer','microsoft',''],
 ['Copilot','Microsoft','Project manager','microsoft',''],
 ['Codex','OpenAI','Engineer','openai','']
].map(([family,provider,role,slug,alias])=>({family,provider,role,slug,alias}));
const definitions=new Map(catalogue.map(x=>[x.family,x]));
export const definition=family=>definitions.get(family);
export const defaults=['GPT','Claude'];
export const all='all';
export const memberNames=s=>s.team.map(item=>item.handle);
export const member=(s,handle)=>s.team.find(item=>item.handle===handle);
export const initialTeam=()=>defaults.map(family=>({family,handle:family}));

export function migrate(s){
  if(!Array.isArray(s.team))s.team=initialTeam();
  if(!member(s,s.lead))s.lead=s.team[0]?.handle||'';
  if(!member(s,s.target))s.target=all;
  return s;
}
export function nextHandle(s,family,suffix=''){
  const base=(family+'-'+suffix).replace(/[^a-z0-9_-]+/gi,'-').replace(/-+/g,'-').slice(0,24).replace(/-+$/,'');
  const used=new Set(memberNames(s).map(k=>k.toLowerCase()));
  let handle=base;
  for(let i=2;used.has(handle.toLowerCase());i++)handle=base.slice(0,21)+'-'+i;
  return handle;
}
export function addMember(s,item,role){
  const handle=item.handle;
  if(!/^[a-z][\w-]{0,23}$/i.test(handle)||/^(you|all|assistant|user|bot|me|model|ai|human)$/i.test(handle)
     ||Object.hasOwn(Object.prototype,handle))throw new Error('Use a short name with letters, numbers, underscores or hyphens.');
  if(s.team.some(m=>m.handle.toLowerCase()===handle.toLowerCase()))throw new Error('That mention is taken.');
  if(catalogue.some(m=>m.family!==item.family&&[m.family.toLowerCase(),m.alias].includes(handle.toLowerCase())))throw new Error('That name belongs to another model.');
  s.team.push({...item});
  s.roles[handle]={...role};
  if(!s.lead)s.lead=handle;
  s.target=all;
}
export function removeMember(s,handle){
  s.team=s.team.filter(x=>x.handle!==handle);
  delete s.roles[handle];
  migrate(s);
}

export function liveModels(data){
  return data.filter(m=>typeof m?.id==='string'&&m.id.includes('/')&&m.id!=='openrouter/auto'&&
    (!m.architecture?.output_modalities||m.architecture.output_modalities.includes('text'))&&
    (!m.architecture?.input_modalities||m.architecture.input_modalities.includes('text')))
  .map(m=>{
    const [slug,key]=m.id.split('/');
    const providerModels=catalogue.filter(x=>x.slug===slug);
    const def=providerModels.find(x=>key.toLowerCase().includes(x.family.toLowerCase())&&x.family!=='GPT')||providerModels[0];
    const name=(m.name||key).replace(/^.{1,30}:\s/,'');
    const family=def?.family||('AI-'+slug.replace(/[^a-z0-9]/ig,'').slice(0,14));
    return {family,modelId:m.id,name,provider:def?.provider||slug,role:def?.role||'Researcher',pricing:m.pricing};
  });
}

const tagPattern=/(^|[\s([{,;:])@([a-z0-9_][\w-]*)(?![\w-])/gi;
function resolve(s,tag){
  const k=tag.toLowerCase();
  if(k===all)return all;
  const exact=s.team.find(x=>x.handle.toLowerCase()===k);
  if(exact)return exact.handle;
  // An offline exact handle cannot fall through to a different account.
  if(s.setup?.some(({agent})=>agent.handle.toLowerCase()===k))return;
  const matches=s.team.filter(x=>x.family.toLowerCase()===k||definition(x.family)?.alias===k);
  if(matches.length===1)return matches[0].handle;
}
// Ignore code samples when resolving recipients. Email addresses are not mentions.
const codeSample=/^```[^\n]*\n[\s\S]*?^(?:```)[^\n]*|^~~~[^\n]*\n[\s\S]*?^~~~[^\n]*|`[^`\n]*`/gm;
function scanMentions(s,text,visit){
  const code=[...text.matchAll(codeSample)];
  let i=0;
  return text.replace(tagPattern,(value,space,tag,index)=>{
    const at=index+space.length;
    while(i<code.length&&at>=code[i].index+code[i][0].length)i++;
    if(i<code.length&&at>=code[i].index)return value;
    return visit(resolve(s,tag),tag,at)?space:value;
  });
}
export function route(s,text){
  const tags=new Set(),unknown=new Set();
  const prompt=scanMentions(s,text,(handle,tag)=>{
    if(!handle){unknown.add(tag);return false;}
    tags.add(handle);
    return true;
  }).replace(/^[\s,:;]+/,'').trim();
  const everyone=tags.has(all)||(!tags.size&&!member(s,s.target));
  const keys=everyone?[s.lead,...memberNames(s).filter(n=>n!==s.lead)].filter(Boolean):tags.size?[...tags]:[s.target];
  return {keys,unknown:[...unknown],tags:[...tags],prompt:tags.size?prompt:text.trim(),everyone};
}
export function namedModels(pool,text,caret){
  const handles=new Set();
  const editing=caret==null?null:mentionRange(text,caret);
  scanMentions(pool,text,(handle,tag,at)=>{
    if(handle&&handle!==all&&at!==editing?.start)handles.add(handle);
  });
  return [...handles];
}
export function withoutMentions(s,text,removed){
  const result=scanMentions(s,text,handle=>removed.has(handle));
  return result===text?text:result.replace(/^[ ,;:]+/,'');
}
export function mentionRange(text,caret){
  const match=/(^|[\s([{,;:])@([\w-]*)$/.exec(text.slice(0,caret));
  if(!match)return null;
  return {start:caret-match[2].length-1,end:caret+text.slice(caret).match(/^[\w-]*/)[0].length,query:match[2].toLowerCase()};
}
export function candidates(s,query){
  return [{handle:all,title:'All models'},...s.team.map(x=>({...x,title:s.roles[x.handle].name}))]
    .filter(x=>[x.handle,x.family,definition(x.family)?.alias].some(value=>value?.toLowerCase().startsWith(query)));
}
export function replaceMention(text,range,handle){
  const token='@'+handle+' ';
  return {value:text.slice(0,range.start)+token+text.slice(range.end).replace(/^ /,''),caret:range.start+token.length};
}
