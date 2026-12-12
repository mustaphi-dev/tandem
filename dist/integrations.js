import {esc} from './markup.js';
import {id,role,roles} from './workspace.js';
import {catalogue,nextHandle,addMember,removeMember,member} from './models.js';
import {profileStatus} from './library.js';
import {accountModels,connected,connect,disconnect} from './openrouter.js';

const matches=(candidate,agent,accountId)=>agent.family===candidate.family&&
  (agent.accountId||'')===accountId&&(!accountId||agent.modelId===candidate.modelId);
const display=model=>model.name||model.family;

export function mountIntegrations({page,icon,avatar,getSession,getLibrary,getAccounts,change,notice,returnToSession,accountInUse}){
  let view='explore',search='',source='',detail=null,pending=null,error='',limit=36;
  let selecting=null;
  const $=q=>page.querySelector(q);
  const account=key=>getAccounts().find(a=>a.id===key);
  const choices=()=>source?accountModels(source):catalogue;
  const selected=option=>getLibrary().team.filter(item=>matches(option,item,source));
  const sub=(id,label)=>`<button type="button" data-section="${id}" aria-pressed="${view===id}">${label}</button>`;
  const action=(key,title,glyph,cls='bordered',data='')=>`<button type="button" class="${cls}" data-hub="${key}" data-value="${esc(data)}">${glyph?icon(glyph,16):''}${esc(title)}</button>`;
  const empty=(title,line)=>`<div class="catalog-empty">${icon('Search',24)}<strong>${esc(title)}</strong><span>${esc(line)}</span></div>`;

  function render(reset=true){
    const s=getSession();
    if(source&&!connected(source)){source='';detail=null;}
    const inDetail=detail!==null;
    page.innerHTML=`<header class="hub-nav">
       <button type="button" class="basic back-session" data-hub="back" aria-label="Back to session" title="Back to session">${icon('ChevronLeft',17)}<span class="truncate">${esc(s.title)}</span></button>
       <button type="button" class="basic" data-act="import">${icon('FileInput',17)}Import conversation</button>
      </header>
      <div class="hub-view">
       <div class="hub-heading"><h1 tabindex="-1">Integrations</h1>
        ${view==='accounts'?'':action('accounts','Connect account','Plug','primary')}
       </div>
       <div class="hub-tabs" role="group" aria-label="Integrations">
        ${sub('explore','Explore')}${sub('team','My models <span>'+getLibrary().team.length+'</span>')}${sub('accounts','Accounts')}
       </div>
       ${view==='explore'&&!inDetail?`<div class="hub-tools">
         <label class="model-search">${icon('Search',18)}<input type="search" placeholder="Search models" aria-label="Search models or providers" value="${esc(search)}"></label>
         <label class="catalog-source">${icon(source?'Plug':'FlaskConical',16)}
          <select aria-label="Model source"><option value="">Simulated</option>${getAccounts().filter(a=>connected(a.id)).map(a=>`<option value="${a.id}" ${source===a.id?'selected':''}>Live · ${esc(a.name)}</option>`).join('')}
           <option value="connect">Connect account…</option>
          </select>${icon('ChevronDown',15)}
         </label>
       </div>`:''}
       <div class="hub-content"></div>
      </div>`;
    if(reset)page.scrollTop=0;
    const searchBox=$('input[type=search]');
    if(searchBox){
      searchBox.oninput=()=>{search=searchBox.value;limit=36;showGrid();};
      $('.catalog-source select').onchange=e=>switchSource(e.target.value);
    }
    if(view==='team')showTeam();
    else if(view==='accounts')showAccounts();
    else if(inDetail)showDetail();
    else showGrid();
  }
  function switchSource(value){
    if(value==='connect')return section('accounts');
    source=value;search='';limit=36;section('explore');
  }
  function section(tab){
    view=tab;detail=null;error='';selecting=null;
    render();
  }
  function showGrid(){
    const q=search.trim().toLowerCase();
    const cards=choices().map((m,i)=>({m,i})).filter(({m})=>
      [display(m),m.provider,m.alias,m.modelId].some(label=>label?.toLowerCase().includes(q)));
    const grid=cards.slice(0,limit).map(({m,i})=>{
      const added=selected(m).length;
      const label=display(m);
      return `<article class="model-card">
        <button type="button" class="model-page" data-hub="detail" data-value="${i}" aria-label="View ${esc(label)}">
          ${avatar(m.family)}
          <span class="model-label">${esc(label)}</span>
          <span class="provider-label">${esc(m.provider)}</span>
        </button>
        <button type="button" data-hub="detail" data-value="${i}" class="model-add ${added?'present':''}" aria-label="${added?'Manage':'Configure'} ${esc(label)}">
          ${added?icon('Check',15)+'Added':'Configure'}
        </button>
      </article>`;
    }).join('');
    $('.hub-content').innerHTML=grid?`<div class="catalog-grid">${grid}</div>${cards.length>limit?action('more','Show more models','','bordered more-models'):''}`:
      empty('No matching models','Try a model family or provider name.');
  }
  function teamRow(agent){
    const {handle,family,accountId}=agent;
    const s=getLibrary();
    const status=profileStatus(agent);
    const provider=accountId?esc(account(accountId)?.name||'Disconnected')+({ready:' · Live',signin:' · Offline',unavailable:' · Unavailable'})[status]:'Simulated';
    const setup=status==='signin'?action('reconnect','Sign in','','bordered',accountId):
      action('use','Configure','','bordered',accountId);
    return `<div class="team-entry">
      ${avatar(family)}
      <div class="team-text"><strong>@${esc(handle)}</strong><small>${esc(agent.name||family)} · ${provider}</small></div>
      <span class="team-role">${esc(s.roles[handle].name)}</span>
      ${status!=='ready'?setup:`<button class="iconbtn muted" type="button" data-act="prompt" data-id="${esc(handle)}" title="Copy prompt for ${esc(handle)}" aria-label="Copy prompt for ${esc(handle)}">${icon('Copy',17)}</button>`}
      <button class="iconbtn muted" type="button" data-hub="remove" data-value="${esc(handle)}" title="Remove from My models" aria-label="Remove ${esc(handle)} from My models">${icon('X',17)}</button>
     </div>`;
  }
  function showTeam(){
    $('.hub-content').innerHTML=`<div class="hub-section">
      <div class="section-top"><h2>My models</h2></div>
      ${getLibrary().team.map(teamRow).join('')||'<p>Choose a model in Explore to add it here.</p>'}
      ${action('browse','Add models','Plus','basic accent add-another')}
    </div>`;
  }
  function showDetail(){
    const m=choices()[detail];
    if(!m)return section('explore');
    const roster=selected(m);
    const suffix=source?account(source)?.name:'';
    const nickname=nextHandle(getLibrary(),m.family,suffix);
    const price=[m.pricing?.prompt,m.pricing?.completion].map(n=>Number(n)*1e6);
    const free=price.every(n=>n===0);
    const costs=price.every(n=>Number.isFinite(n)&&n>=0)?(free?'Free tokens':'$'+price[0].toFixed(2)+' input · $'+price[1].toFixed(2)+' output per million tokens'):'';
    $('.hub-content').innerHTML=`<div class="hub-section model-detail">
      ${action('browse','All models','ChevronLeft','basic')}
      <div class="detail-title">${avatar(m.family)}<div><h2>${esc(display(m))}</h2><p>${esc(m.provider)} · ${source?'Live with '+esc(suffix):'Simulated'}</p></div></div>
      ${source&&costs?'<p>'+esc(costs)+'</p>':''}
      ${roster.map(teamRow).join('')}
      <form class="profile-form">
        <label>Mention name<div class="handle-field"><span>@</span><input name="handle" required maxlength="24" value="${esc(nickname)}" autocomplete="off" spellcheck="false"></div></label>
        <label>Role<span class="select"><select name="role">${Object.keys(roles).map(r=>`<option ${r===m.role?'selected':''}>${r}</option>`).join('')}</select>${icon('ChevronDown',16)}</span></label>
        <button type="submit" class="primary">${selecting?'Save and select':roster.length?'Add another':'Add to My models'}</button>
      </form>
      <p class="hub-error" role="alert"></p>
      ${!source?'<div class="live-hint">'+icon('Plug',16)+'<span>For live models, </span><button type="button" data-hub="accounts">connect an account</button></div>':''}
    </div>`;
    $('.profile-form').onsubmit=e=>{
      e.preventDefault();
      const fields=new FormData(e.target);
      add(m,fields.get('handle').trim(),fields.get('role'));
    };
  }
  function add(m,handle,job){
    const agent={family:m.family,handle};
    if(source)Object.assign(agent,{accountId:source,modelId:m.modelId,name:m.name});
    try{
      if(profileStatus(agent)!=='ready')throw new Error('Check the account in Integrations.');
      change(s=>addMember(s,agent,role(job)),selecting?{handle,mention:selecting.mention}:null);
      if(selecting){
        returnToSession();
        notice('@'+handle+' added to this session');
        return;
      }
      $('[data-section="team"] span').textContent=getLibrary().team.length;
      showDetail();
      notice('@'+handle+' added to My models');
    }catch(err){
      if($('.hub-error'))$('.hub-error').textContent=err.message;else notice(err.message);
    }
  }
  function remove(handle){
    const agent=member(getLibrary(),handle);
    if(!agent)return;
    try{
      change(s=>removeMember(s,handle));
      render(false);
      notice('@'+handle+' removed from My models');
    }catch(err){notice(err.message);}
  }
  function showAccounts(){
    const accounts=getAccounts();
    const rows=accounts.map(a=>`<div class="account-row">
      <div class="team-text"><strong>${esc(a.name)}</strong><small>OpenRouter · ${connected(a.id)?'Connected':'Offline'}</small></div>
      ${connected(a.id)?action('use','Browse','', 'bordered',a.id):action('reconnect','Sign in','','bordered',a.id)}
      ${connected(a.id)?action('disconnect','Disconnect','','basic',a.id):action('forget','Remove','','basic',a.id)}
    </div>`).join('');
    $('.hub-content').innerHTML=`<div class="hub-section accounts">
      ${rows}
      <div class="detail-title"><span class="router-symbol">${icon('GitBranch',24)}</span>
        <div><h2>OpenRouter</h2><p>Use one account across providers, or connect several.</p></div>
      </div>
      ${pending?`<div class="connect-form"><span role="status">Waiting for OpenRouter…</span>${action('cancel','Cancel')}</div>`:`<form class="connect-form">
       <label>Account name<input name="name" maxlength="32" placeholder="Personal or work" required autocomplete="off"></label>
       <button type="submit" class="primary">Connect with OpenRouter</button>
      </form>`}
      <p role="alert" class="hub-error">${esc(error)}</p>
      <p class="account-hint">Live access lasts until reload. API usage is billed separately from ChatGPT Plus and Claude subscriptions.</p>
      <div class="account-links"><a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">Manage keys ${icon('ExternalLink',14)}</a>
      <a href="https://openrouter.ai/models" target="_blank" rel="noreferrer">Model pricing ${icon('ExternalLink',14)}</a></div>
    </div>`;
    if(pending){
      page.querySelectorAll('.account-row button').forEach(button=>button.disabled=true);
      return;
    }
    $('.connect-form').onsubmit=e=>{
      e.preventDefault();
      const name=new FormData(e.target).get('name').trim();
      if(!name||accounts.some(a=>a.name.toLowerCase()===name.toLowerCase())){
        $('.hub-error').textContent='Choose a unique account name.';return;
      }
      authorize({id:id(),name});
    };
  }
  async function authorize(info,setup){
    const requested=setup?.agent;
    if(pending)return;
    if(!info)return notice('Connect this account in Integrations.');
    const session=getSession();
    if(view!=='accounts')section('accounts');
    pending=new AbortController();error='';
    showAccounts();
    try{
      await connect(info.id,pending.signal);
      const accounts=getAccounts();
      const resume=requested&&!page.hidden&&view==='accounts'&&getSession()===session&&
        member(getLibrary(),requested.handle)===requested&&profileStatus(requested)==='ready';
      if(!account(info.id)){
        accounts.push(info);
        try{change(()=>{});}
        catch(e){accounts.pop();throw e;}
      }else change(()=>{},resume?{handle:requested.handle,mention:setup.mention}:null);
      if(resume)return returnToSession();
      notice(requested&&profileStatus(requested)!=='ready'?'Model unavailable. Choose another model.':info.name+' connected');
      if(!page.hidden&&view==='accounts')switchSource(info.id);
    }catch(e){
      disconnect(info.id);
      error=e.message;
      if(view!=='accounts'||page.hidden)notice(error);
    }finally{
      pending=null;
      if(!page.hidden&&view==='accounts')showAccounts();
    }
  }
  page.addEventListener('click',e=>{
    const tab=e.target.closest('[data-section]');
    if(tab)return section(tab.dataset.section);
    const control=e.target.closest('[data-hub]');
    if(!control)return;
    const {hub,value}=control.dataset;
    switch(hub){
      case 'back':returnToSession();break;
      case 'detail':detail=Number(value);render();break;
      case 'browse':section('explore');break;
      case 'more':limit+=36;showGrid();break;
      case 'remove':remove(value);break;
      case 'accounts':section('accounts');break;
      case 'cancel':pending?.abort();break;
      case 'use':switchSource(value);break;
      case 'disconnect':disconnect(value);change(()=>{});showAccounts();notice('Disconnected in this tab');break;
      case 'reconnect':authorize(account(value));break;
      case 'forget':{
        if(accountInUse(value))return notice('Remove this account’s models from My models and your sessions first.');
        const list=getAccounts();
        const index=list.findIndex(a=>a.id===value);
        if(index===-1)break;
        const [removed]=list.splice(index,1);
        try{change(()=>{});}
        catch(e){list.splice(index,0,removed);notice(e.message);}
        showAccounts();break;
      }
    }
  });
  return {
    open(setup){
      search='';limit=36;selecting=null;error='';detail=null;view='explore';
      if(setup){
        const {agent,status}=setup;
        source=agent.accountId||'';
        if(status==='signin'){
          section('accounts');
          return authorize(account(source),setup);
        }
        if(status==='configure'){
          detail=catalogue.findIndex(m=>m.family===agent.family);
          selecting=setup;
        }
      }
      render();
      $('h1').focus({preventScroll:true});
    },
    refresh(){if(!page.hidden)render(false);}
  };
}
