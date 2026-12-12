import {mentionRange,replaceMention,candidates,route,all} from './models.js';
import {esc} from './markup.js';

export function attachMentions({input,list,audience,session,avatars,avatar,pool,icon,accountName,send,canEnter,change,openModels}){
  let position=0,range,items=[];
  function description(item){
    if(item.handle===all)return 'Session models';
    if(item.accountId)return 'Live · '+accountName(item.accountId);
    return 'Simulated · '+item.title;
  }
  const iconFor=item=>item.handle===all?'<span class="all-mark">'+icon('UsersRound',17)+'</span>':avatar(item.family);
  function target(){
    const options=pool();
    const {keys,unknown,everyone}=route({...session,setup:options.setup},input.value);
    const setup=unknown.length&&options.setup.find(({agent})=>agent.handle.toLowerCase()===unknown[0].toLowerCase());
    const pending=!list.hidden&&!setup&&unknown.length===1&&range?.query===unknown[0].toLowerCase();
    const missing=unknown.length&&!pending;
    const label=missing?(setup?'Set up model':'Unknown mention'):!session.team.length?'Select models':
      keys.length===1?keys[0]:keys.length+' models';
    audience.title=missing?(setup?'Set up @':'Unknown model: @')+unknown.join(' @'):
      !session.team.length?'Select models':(everyone?'Session models: ':'Send to ')+keys.join(', ');
    audience.innerHTML=(missing?icon('CircleHelp',16):session.team.length?avatars(keys):icon('UsersRound',17))+
      '<span class="truncate">'+esc(label)+'</span>'+icon('ChevronDown',14);
    audience.setAttribute('aria-label','Select models for this session'+(session.team.length?', '+session.team.length+' selected':''));
    audience.classList.toggle('unresolved',!!missing);
    input.placeholder=session.team.length===1?'Message '+session.team[0].handle+'…':
      session.team.length?'Message the team or type @ to mention…':'Type @ to add a model or write a message…';
  }
  function hide(){
    list.hidden=true;
    input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');
  }
  function highlight(){
    [...list.children].forEach((button,i)=>{
      button.setAttribute('aria-selected',String(i===position));
      if(i===position){
        input.setAttribute('aria-activedescendant',button.id);
        button.scrollIntoView({block:'nearest'});
      }
    });
  }
  function suggest(){
    range=mentionRange(input.value,input.selectionStart);
    if(!range||input.selectionStart!==input.selectionEnd){hide();return;}
    const options=pool();
    items=candidates(options,range.query).filter(item=>item.handle!==all||session.team.length);
    const exact=items.findIndex(item=>item.handle.toLowerCase()===range.query);
    if(items.length===1&&exact===0&&session.team.some(m=>m.handle===items[0].handle)){hide();return;}
    position=Math.max(0,exact);
    list.innerHTML=items.map((item,i)=>`<button type="button" tabindex="-1" id="suggest-${i}" data-index="${i}" role="option">
      ${iconFor(item)}<strong>@${esc(item.handle)}</strong><span class="truncate">${esc(description(item))}</span>
    </button>`).join('')||
      `<button type="button" tabindex="-1" data-index="0" id="suggest-0" role="option" class="add-models">${icon('Plug',17)}Configure models</button>`;
    list.hidden=false;
    input.setAttribute('aria-expanded','true');
    highlight();
  }
  function choose(index){
    hide();
    if(index===items.length){
      return openModels(range.query,{...range,draft:input.value});
    }
    const replacement=replaceMention(input.value,range,items[index].handle);
    input.value=replacement.value;input.focus();input.setSelectionRange(replacement.caret,replacement.caret);
    update();
  }
  function update(){
    session.input=input.value;
    change(input.selectionStart);suggest();target();
  }
  function refresh(){
    if(input.value!==session.input)input.value=session.input;
    hide();target();
  }
  input.oninput=update;
  input.onclick=suggest;
  input.onblur=hide;
  input.onkeyup=e=>{
    if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))suggest();
  };
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(!list.hidden){
      if(e.key==='Escape'){
        hide();e.preventDefault();e.stopPropagation();return;
      }
      if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault();
        position=(position+(e.key==='ArrowDown'?1:-1)+list.children.length)%list.children.length;
        highlight();return;
      }
      if((e.key==='Enter'||e.key==='Tab')&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey){
        e.preventDefault();
        choose(position);return;
      }
    }
    if(e.key==='Enter'&&!e.shiftKey&&(canEnter()||e.ctrlKey||e.metaKey)){
      e.preventDefault();hide();send();
    }
  };
  list.onmousedown=e=>e.preventDefault();
  list.onclick=e=>{
    const option=e.target.closest('[data-index]');
    if(option){e.stopPropagation();choose(+option.dataset.index);}
  };
  target();
  return {refresh,hide};
}
