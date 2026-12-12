import {mentionRange,replaceMention,candidates,route,all} from './models.js';
import {esc} from './markup.js';

export function attachMentions({input,list,audience,session,avatars,icon,accountName,connected,send,canEnter,change,openModels}){
  let position=0,range,items=[];
  const description=item=>item.accountId?
    (connected(item.accountId)?'Live':'Offline')+' · '+(accountName(item.accountId)||item.title):item.title;
  const iconFor=item=>item.handle===all?'<span class="all-mark">'+icon('UsersRound',17)+'</span>':avatars([item.handle]);
  function target(){
    const {keys,unknown,everyone}=route(session,input.value);
    const partial=unknown.length===1&&range?.query===unknown[0].toLowerCase()&&items.length&&!list.hidden;
    const label=partial?'Choose a model':unknown.length?'Unknown mention':everyone?'All models':keys.length===1?keys[0]:keys.length+' models';
    audience.innerHTML=(partial?icon('AtSign',16):unknown.length?icon('CircleHelp',16):avatars(keys))+'<span class="truncate">'+esc(label)+'</span>'+icon('ChevronDown',14);
    audience.title=partial?'Choose a model':unknown.length?'Not in this session: @'+unknown.join(' @'):'Send to '+keys.join(', ');
    audience.setAttribute('aria-label','Send to '+label);
    audience.classList.toggle('unresolved',!partial&&!!unknown.length);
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
    items=candidates(session,range.query);
    const exact=items.findIndex(item=>item.handle.toLowerCase()===range.query);
    if(items.length===1&&exact===0){hide();return;}
    position=Math.max(0,exact);
    list.innerHTML=items.map((item,i)=>`<button type="button" tabindex="-1" id="suggest-${i}" data-index="${i}" role="option">
      ${iconFor(item)}<strong>@${esc(item.handle)}</strong><span class="truncate">${esc(description(item))}</span>
    </button>`).join('')+
      `<button type="button" tabindex="-1" data-index="${items.length}" id="suggest-${items.length}" role="option" class="add-models">${icon('Plus',17)}Add models</button>`;
    list.hidden=false;
    input.setAttribute('aria-expanded','true');
    highlight();
  }
  function choose(index){
    hide();
    if(index===items.length){
      if(!range.query)input.setRangeText('',range.start,range.end,'end');
      session.input=input.value;change();target();
      return openModels();
    }
    const replacement=replaceMention(input.value,range,items[index].handle);
    input.value=replacement.value;input.focus();input.setSelectionRange(replacement.caret,replacement.caret);
    update();
  }
  function update(){
    session.input=input.value;
    change();suggest();target();
  }
  function insert(){
    const start=input.selectionStart,end=input.selectionEnd;
    const prefix=start&&!/\s/.test(input.value[start-1])?' @':'@';
    input.setRangeText(prefix,start,end,'end');
    input.focus();update();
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
        if(!items.length&&e.key==='Enter'){hide();send();return;}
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
    if(option)choose(+option.dataset.index);
  };
  target();
  return {insert,hide};
}
