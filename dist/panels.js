import {panelKeys} from './shortcuts.js';
import {esc} from './markup.js';

const titleLine=(heading,detail)=>`<span class="panel-text"><strong>${esc(heading)}</strong><span>${esc(detail)}</span></span>`;
export function helpContent({icon,enter,modifier}){
  const keys=[
    ['Search sessions',modifier,'K'],
    ['Send message',...(enter?[]:[modifier]),'Enter'],
    ['New line','Shift','Enter'],
    ['Save synthesis',modifier,'S'],
    ...panelKeys.map(({digit,label})=>[label,modifier,'Shift',digit]),
    ['Close menu or dialog','Esc']
  ];
  const guide=[
    ['SlidersHorizontal','Model roles','Choose who starts and what each model does.'],
    ['AtSign','Session models','Choose models below your message or type @name. @all reaches this session.'],
    ['MessagesSquare','Feedback','Use a reply’s ••• menu to ask for a critique.'],
    ['FilePenLine','Synthesis','Collect replies, edit the draft and save a version.']
  ];
  return [
    ['Shortcuts',keys.map(([label,...keys])=>`<div class="panel-entry keybinding">${label}<span>${keys.map(key=>`<kbd>${key}</kbd>`).join('')}</span></div>`).join('')],
    ['Quick guide',guide.map(([glyph,title,detail])=>`<div class="panel-entry guide-item"><span class="panel-glyph">${icon(glyph,18)}</span>${titleLine(title,detail)}</div>`).join('')]
  ];
}

// Keep the tab bar in place on small screens.
export function showPanel(modal,title,glyph,sections){
  const tabs=sections.map(([label],i)=>`<button type="button" role="tab" id="view-${i}" aria-controls="page-${i}" aria-selected="${!i}" tabindex="${i?-1:0}">${label}</button>`).join('');
  const pages=sections.map(([,body],i)=>`<section role="tabpanel" tabindex="0" id="page-${i}" aria-labelledby="view-${i}" ${i?'hidden':''}>${body}</section>`).join('');
  modal(title,`<div role="tablist" aria-label="${title}" class="panel-tabs">${tabs}</div>${pages}`,null,null,'utility',glyph);
  const list=document.querySelector('#dialog .panel-tabs');
  const buttons=Array.from(list.children);
  function activate(index){
    buttons.forEach((button,i)=>{
      button.tabIndex=i===index?0:-1;
      button.setAttribute('aria-selected',String(i===index));
      const section=document.getElementById(button.getAttribute('aria-controls'));
      section.hidden=i!==index;
      if(!section.hidden)section.scrollTop=0;
    });
    buttons[index].focus();
  }
  buttons.forEach((button,i)=>{
    button.onclick=()=>activate(i);
    button.onkeydown=event=>{
      const n=buttons.length;
      const moves={ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1};
      if(!Object.hasOwn(moves,event.key))return;
      event.preventDefault();
      activate(moves[event.key]);
    };
  });
}
