import {esc} from './markup.js';
import {definition,member,memberNames} from './models.js';

// Keep the rows in place as people check several models in sequence.
export function openPicker({anchor,menu,pop,session,pool,icon,avatar,accountName,connected,apply,finish}){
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
    let examples=false;
    list.innerHTML=pool.team.map(agent=>{
      const {family,handle,accountId}=agent,def=definition(family);
      const account=accountId&&accountName(accountId);
      const job=pool.roles[handle]?.name;
      if(q&&![handle,family,agent.name,def?.provider,def?.alias,account,job].some(x=>x?.toLowerCase().includes(q)))return '';
      const info=accountId?[connected(accountId)?'Live':'Offline',account,agent.name].filter(Boolean).join(' · '):
        pool.examples.has(handle)?def.provider:job+' · Simulated';
      const label=!examples&&pool.examples.has(handle)?'<p class="pick-group">Other simulations</p>':'';
      if(label)examples=true;
      return label+`<div class="pick-row">
        <button type="button" role="checkbox" aria-label="${esc(handle)}" data-name="${esc(handle)}" title="${esc(info)}">
         ${avatar(family)}<span class="pick-name"><b class="truncate">${esc(handle)}</b><small class="truncate">${esc(info)}</small></span>
         <span class="pick-box">${icon('Check',13)}</span>
        </button>
        <button type="button" class="pick-only" data-only="${esc(handle)}" aria-label="Select only ${esc(handle)}">Only</button>
      </div>`;
    }).join('')||'<p class="pick-empty">No matching models</p>';
    list.scrollTop=0;
    update();
  }
  filter.oninput=render;
  panel.onclick=e=>{
    const button=e.target.closest('button');
    if(!button||button.dataset.act)return;
    const {pick,only,name}=button.dataset;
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
    const rows=[...list.querySelectorAll('[role=checkbox]')];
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
  render();
  anchor.setAttribute('aria-expanded','true');
  if(matchMedia('(pointer:fine)').matches)filter.focus({preventScroll:true});
}
