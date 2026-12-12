import {addMember,all,catalogue,definition,member,memberNames,migrate,namedModels,nextHandle,withoutMentions} from './models.js';
import {role} from './workspace.js';

const key=name=>name.toLowerCase();
const same=(a,b)=>a.family===b.family&&a.accountId===b.accountId&&a.modelId===b.modelId;
const defaultRole=a=>role(definition(a.family)?.role||'Researcher');

export function prepareWorkspace(db){
  db.accounts??=[];
  for(const s of db.sessions){
    migrate(s);
    s.target=all;
  }
  if(db.library)return;
  const library=db.library={team:[],roles:{}};
  for(const session of db.sessions){
    for(const agent of session.team){
      const found=library.team.find(a=>key(a.handle)===key(agent.handle));
      if(found&&same(agent,found))continue;
      const handle=found?nextHandle(library,agent.handle):agent.handle;
      // Session-specific instructions belong only to their original session.
      addMember(library,{...agent,handle},defaultRole(agent));
    }
  }
}

// Session profiles take priority in the event of a legacy handle collision.
export function availableModels(session,library){
  const pool={team:[],roles:{},examples:new Set()};
  const seen=new Set();
  function include(agent,job){
    if(seen.has(key(agent.handle)))return;
    seen.add(key(agent.handle));
    pool.team.push(agent);
    pool.roles[agent.handle]=job;
  }
  for(const agent of session.team)include(agent,session.roles[agent.handle]);
  for(const agent of library.team)include(agent,library.roles[agent.handle]);
  for(const {family} of catalogue){
    if(seen.has(key(family))||pool.team.some(a=>a.family===family))continue;
    const agent={family,handle:family};
    include(agent,defaultRole(agent));
    pool.examples.add(family);
  }
  return pool;
}

// Keep previous roles private to this session when a checkmark is toggled off.
export function selectModels(s,pool,handles){
  const chosen=new Set(handles),roles={},team=[],inactive={...s.inactive};
  for(const handle of chosen){
    const agent=member(pool,handle);
    if(!agent)throw new Error('Model unavailable. Check Integrations.');
    const old=inactive[handle];
    const job=old&&same(old.agent,agent)?old.job:pool.roles[handle];
    team.push({...agent});
    roles[handle]={...job};
    delete inactive[handle];
  }
  const removed=new Set();
  for(const agent of s.team){
    if(chosen.has(agent.handle))continue;
    removed.add(agent.handle);
    inactive[agent.handle]={agent,job:s.roles[agent.handle]};
  }
  if(removed.size)s.input=withoutMentions(s,s.input,removed);
  const lead=chosen.has(s.lead)?s.lead:team[0]?.handle||'';
  Object.assign(s,{team,roles,inactive,lead,target:all});
}

export function attachNamed(s,pool,caret){
  const additions=namedModels(pool,s.input,caret).filter(name=>!member(s,name));
  if(!additions.length)return false;
  selectModels(s,pool,[...memberNames(s),...additions]);
  return true;
}
export function manualSession(s,library,handle){
  if(member(s,handle))return s;
  const copy={...s};
  selectModels(copy,availableModels(s,library),[...memberNames(s),handle]);
  return copy;
}
