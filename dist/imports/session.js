import {blank,compact,id,titleFrom,models} from '../workspace.js';
import {speaker} from './parse.js';

// Long exports can be filtered in the review. Apply the budgets to what
// will actually enter the workspace, not the number of chats in the export.
export const maxMessages=1000;
export const maxCharacters=800000;

export function suggestedTitle(chat){
  const question=chat.messages.find(m=>m.author==='You')||chat.messages[0];
  return chat.title||titleFrom(compact(question.text,90).replace(/^#+\s*/,''))||'Imported conversation';
}
export function signature({author,text}){
  return JSON.stringify([author,text.trim().replace(/\r\n?/g,'\n')]);
}
export function reviewRows(chat,fallback){
  return chat.messages.map(m=>({...m,author:m.author||fallback,chosen:true,automatic:true}));
}

// Count matching occurrences. A repeated "Yes" can be a real turn and should
// not be discarded simply because it occurs elsewhere in the same transcript.
export function markDuplicates(rows,target){
  const available=new Map();
  for(const m of target?.messages||[]){
    const key=signature(m);
    available.set(key,(available.get(key)||0)+1);
  }
  for(const m of rows){
    const key=signature(m);
    const count=available.get(key)||0;
    m.duplicate=count>0;
    if(count)available.set(key,count-1);
    if(m.automatic)m.chosen=!m.duplicate;
  }
}
export function selectedStats(rows){
  let count=0,characters=0,duplicates=0;
  for(const row of rows){
    if(row.duplicate)duplicates++;
    if(!row.chosen)continue;
    count++;characters+=row.text.length;
  }
  return {count,characters,duplicates};
}
export function makeSession({target,title,rows,source,teamSource}){
  const {count,characters}=selectedStats(rows);
  if(!count)throw new Error('Select at least one message.');
  if(count>maxMessages||characters>maxCharacters)throw new Error('Select up to 1,000 messages and 800,000 characters per import.');
  const selected=rows.filter(m=>m.chosen);
  const time=Date.now();
  const batch=id();
  const session=target?{...target,context:{...target.context},messages:[...target.messages]}:blank(teamSource);
  const empty=!session.messages.length;
  if(!target)session.title=compact(title,100)||'Imported conversation';
  else if(empty&&session.title==='New session')session.title=compact(title,100)||'Imported conversation';
  session.imports={...session.imports,[batch]:{...source,count,time}};
  for(const m of selected){
    if(!m.text.trim()||!m.author.trim())throw new Error('Each selected message needs a speaker and text.');
    const author=speaker(m.author,m.author);
    session.messages.push({id:id(),author,text:m.text.trim(),manual:true,importId:batch,
      role:m.model||(!models.includes(author)?author:'Imported reply'),originalModel:m.model||'',
      time:m.time??time,hasOriginalTime:m.time!=null,simulated:!!m.simulated});
  }
  if(empty&&!session.context.brief){
    const initial=selected.find(m=>m.author==='You');
    session.context.brief=initial?initial.text.slice(0,40000):session.title;
  }
  session.updated=time;
  return session;
}

// Do not mutate the open session before the browser accepts the full write.
export function commitImport(db,options,persist){
  const session=makeSession({...options,teamSource:db.sessions.find(item=>item.id===db.active)});
  const sessions=options.target?db.sessions.map(t=>t.id===session.id?session:t):[session,...db.sessions];
  const next={...db,sessions,active:session.id};
  try{persist(JSON.stringify(next));}
  catch{throw new Error('Browser storage is full or unavailable. Your sessions are unchanged. Select fewer messages and try again.');}
  return next;
}
export function exportTranscript(s){
  return JSON.stringify({format:'tandem-transcript-v1',title:s.title,
    messages:s.messages.map(m=>({
      author:m.author,content:m.text,model:m.originalModel||undefined,
      timestamp:m.hasOriginalTime===false?null:m.time,simulated:m.author!=='You'&&!m.live&&(!m.manual||!!m.simulated)
    }))},null,2);
}
