import {esc} from './markup.js';
import {definition,member,memberNames} from './models.js';

// Keep the rows in place as people check several models in sequence.
export function openPicker({anchor,menu,pop,session,pool,icon,avatar,accountName,configure,apply,finish,query=''}){
  const markup=`<div class="team-picker" role="dialog" aria-label="Session models">
    <div class="pick-head"><strong>Session models</strong><span aria-live="polite" class="pick-count"></span>
      <button type="button" data-pick="clear" aria-label="Clear selection">Clear</button>
    </div>
    <label class="pick-filter">${icon('Search',16)}<input type="search" placeholder="Find a model" aria-label="Find a model" autocomplete="off"></label>
    <div class="pick-list" role="group" aria-label="Available models"></div>
    <div class="pick-foot"><button type="button" data-act="integrations">${icon('Plug',16)}Integrations</button>
      <button type="button" data-pick="done">Done</button></div>
  </div>`;
  menu(anchor,markup,335,'left',true);
  const panel=pop.querySelector('.team-picker');
  const count=panel.querySelector('.pick-count'),clear=panel.querySelector('[data-pick=clear]');
  const list=panel.querySelector('.pick-list'),filter=panel.querySelector('input');
  function update(){
    count.textContent=session.team.length;
    clear.disabled=!session.team.length;
    for(const button of list.querySelectorAll('[role=checkbox]')){
      const active=!!member(session,button.dataset.name);
      button.setAttribute('aria-checked',String(active));
      button.nextElementSibling.hidden=active&&session.team.length===1;
    }
  }
  function render(){
    const q=filter.value.trim().toLowerCase().replace(/^@/,'');
    function row(agent,index){
      const {family,handle,accountId}=agent,def=definition(family);
      const account=accountId&&accountName(accountId);
      const job=pool.roles[handle]?.name;
      if(q&&![handle,family,agent.name,def?.provider,def?.alias,account,job].some(x=>x?.toLowerCase().includes(q)))return '';
      const status=index===undefined?null:pool.setup[index].status;
      const info=(accountId?[status==='unavailable'?'Unavailable':status==='signin'?'': 'Live',account,agent.name]:
        ['Simulated',job||def?.provider]).filter(Boolean).join(' · ');
      const title=avatar(family)+`<span class="pick-name"><b class="truncate">${esc(handle)}</b><small class="truncate">${esc(info)}</small></span>`;
      if(status){
        const action=status==='signin'?'Sign in':'Configure';
        return `<div class="pick-row"><button type="button" data-setup="${index}" aria-label="${action} ${esc(handle)}" title="${esc(info)}">
          ${title}<span class="pick-action">${action}</span>
        </button></div>`;
      }
      return `<div class="pick-row">
        <button type="button" role="checkbox" aria-label="${esc(handle)}" data-name="${esc(handle)}" title="${esc(info)}">
         ${title}<span class="pick-box">${icon('Check',13)}</span>
        </button>
        <button type="button" class="pick-only" data-only="${esc(handle)}" aria-label="Select only ${esc(handle)}">Only</button>
      </div>`;
    }
    const ready=pool.team.map(agent=>row(agent)).join('');
    const setup=pool.setup.map(({agent},i)=>row(agent,i)).join('');
    list.innerHTML=ready+(ready&&setup?'<p class="pick-group">Set up</p>':'')+setup||'<p class="pick-empty">No matching models</p>';
    list.scrollTop=0;
    update();
  }
  filter.oninput=render;
  panel.onclick=e=>{
    const button=e.target.closest('button');
    if(!button||button.dataset.act)return;
    const {pick,only,name,setup}=button.dataset;
    if(setup!==undefined){
      finish(false);
      return configure(pool.setup[setup]);
    }
    if(pick==='done')return finish();
    const names=new Set(memberNames(session));
    if(pick==='clear'||only)names.clear();
    if(only)names.add(only);
    if(name)names.has(name)?names.delete(name):names.add(name);
    apply([...names]);
    update();
    if(only)finish();
  };
  panel.onkeydown=e=>{
    const rows=[...list.querySelectorAll('[role=checkbox],[data-setup]')];
    const i=rows.indexOf(e.target);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.stopPropagation();e.preventDefault();
      if(i===0&&e.key==='ArrowUp')filter.focus();
      else rows[i===-1&&e.key==='ArrowUp'?rows.length-1:i+(e.key==='ArrowDown'?1:-1)]?.focus();
    }
    if(e.target===filter&&e.key==='Enter'){
      e.preventDefault();rows[0]?.click();
    }
  };
  panel.onfocusout=e=>{
    if(e.relatedTarget&&!panel.contains(e.relatedTarget)&&!anchor.contains(e.relatedTarget))finish(false);
  };
  filter.value=query;
  render();
  anchor.setAttribute('aria-expanded','true');
  if(matchMedia('(pointer:fine)').matches)filter.focus({preventScroll:true});
}
