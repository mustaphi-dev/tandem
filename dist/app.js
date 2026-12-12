import {mountWelcome} from './welcome.js';
import {helpContent,showPanel} from './panels.js';
import {mountIntegrations} from './integrations.js';
import {attachMentions} from './mentions.js';
import {brand} from './marks.js';
import {openPicker} from './picker.js';
import {availableModels,attachNamed,selectModels,prepareWorkspace,manualSession,isReady,reconcileSession,selectConfigured} from './library.js';
import {panelState,panelShortcut,panelKeys} from './shortcuts.js';
import {memberNames,member,route,initialTeam} from './models.js';
import {complete} from './openrouter.js';
import {startDraft,saveDraft,mountEditor,readPosition,restorePosition} from './editor.js';
import {openImporter} from './imports/dialog.js';
import {commitImport,exportTranscript,selectedStats} from './imports/session.js';
import {splitController} from './split.js';
import {esc,prose,renderDocument} from './markup.js';
import {icons} from './icons.js';
import {initialData,modes,roles,formats,role,compact,add,blank,freshSession,latest,dirty,snapshot,simulate,manualPrompt,titleFrom,id} from './workspace.js';
const $=q=>document.querySelector(q),el=id=>document.getElementById(id);
const icon=(name,size=18,cls='')=>`<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||''}</svg>`;
const button=(act,name,label,cls='',size=18,data='')=>`<button type="button" data-act="${act}" data-id="${esc(data)}" class="iconbtn ${cls}" title="${esc(label)}" aria-label="${esc(label)}">${icon(name,size)}</button>`;
const gpt=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.58" stroke-linecap="round" stroke-linejoin="round">${Array.from({length:6},(_,i)=>`<path transform="rotate(${60*i} 12 12)" d="M5.49 11.68V6.03A5.27 5.27 0 0 1 15.05 2.96M5.49 11.68l6.51 3.76"/>`).join('')}</svg>`;
const claude=`<svg viewBox="0 0 32 32" fill="currentColor">${Array.from({length:15},(_,i)=>`<path transform="rotate(${24*i+(i%3-1)*3} 16 16)" d="M14.65 17 14.4 ${i%3*0.7+1}q1.25 -1 2.7 -.3L17 17Z"/>`).join('')}<circle cx="16" cy="16" r="3.4"/></svg>`;
const modifier=/Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl';
const storageKey='tandem.workspace.v1';
const drafts=new Map();
let db,editor,saveFailed=false;
try{db=JSON.parse(localStorage.getItem(storageKey));}catch{}
if(!db?.sessions?.some(s=>s.id===db.active))db=initialData();
prepareWorkspace(db);
let mentionPicker;
const directory=()=>location.hash==='#integrations';
let s=db.sessions.find(s=>s.id===db.active),quote=null,running=null,mobileTab='conversation',expanded=false,hideDoc=false;
quote=s.messages.find(m=>m.id===s.quoteId)||null;
const mobile=matchMedia('(max-width: 820px)'),narrow=matchMedia('(max-width: 1080px)');
const dialog=el('dialog'),pop=el('pop');
let popAnchor,noticeTimer,dialogCallback=null;
const split=splitController({divider:el('splitter'),panel:el('synthesis'),panes:$('.panes'),onResize:()=>{if(el('input'))resize();}});
hideDoc=!mobile.matches&&split.hidden;
const initials=()=>db.name.trim().split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase();
const avatar=author=>{
 if(author==='You')return `<span aria-hidden="true" class="avatar You">${esc(initials())}</span>`;
 if(author==='GPT'||author==='Claude')return `<span aria-hidden="true" class="avatar ${author}">${author==='GPT'?gpt:claude}</span>`;
 return brand(author);
};
const pool=()=>availableModels(s,db.library);
const accountName=id=>db.accounts.find(a=>a.id===id)?.name;
const participant=(key,family)=>avatar(family||member(s,key)?.family||key);
const stack=keys=>`<span class="duo">${keys.slice(0,3).map(key=>participant(key)).join('')}</span>`;
const duo=()=>'<span class="duo">'+avatar('GPT')+avatar('Claude')+'</span>';
const time=v=>new Date(v).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
const dateTime=v=>new Date(v).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
function notice(message){
 const toast=el('toast');toast.textContent=message;
 if(toast.parentNode!==(dialog.open?dialog:document.body))(dialog.open?dialog:document.body).append(toast);
 toast.classList.add('visible');clearTimeout(noticeTimer);
 noticeTimer=setTimeout(()=>toast.classList.remove('visible'),3300);
}
function save(){
 s.quoteId=quote?.id||null;
 try{localStorage.setItem(storageKey,JSON.stringify(db));saveFailed=false;}
 catch{saveFailed=true;notice('Browser storage full or blocked. Download your work before leaving.');}
}
function groups(){
 const today=new Date(),out={'Today':[],'Yesterday':[],'Previous 7 days':[],Older:[]};
 const ago=n=>new Date(today.getFullYear(),today.getMonth(),today.getDate()-n).getTime();
 for(const t of [...db.sessions].sort((a,b)=>b.updated-a.updated))out[t.updated>=ago(0)?'Today':t.updated>=ago(1)?'Yesterday':t.updated>=ago(7)?'Previous 7 days':'Older'].push(t);
 return Object.entries(out).filter(([,items])=>items.length);
}
function shortcutHint(button,panel){
 const {digit}=panelKeys.find(item=>item.panel===panel);
 const title=button.getAttribute('aria-label')||button.textContent;
 button.title=title+' · '+modifier+' + Shift + '+digit;
 button.setAttribute('aria-keyshortcuts','Control+Shift+'+digit+' Meta+Shift+'+digit);
}
function sidebar(){
 const old=el('history')?.scrollTop||0;
 el('sidebar').innerHTML=`<div class="brand"><button type="button" data-act="home" class="home-brand" aria-label="Tandem home"><img src="./assets/mark.svg" alt="" width="33" height="33">Tandem</button>${button('toggle-side',narrow.matches?'X':'PanelLeft','Close sidebar','muted',19)}</div>
 <div class="side-top"><button class="primary new" data-act="new">${icon('Plus',19)}New session</button><button class="navitem search" data-act="search">${icon('Search')}Search <kbd>${modifier} K</kbd></button>
 <button class="navitem" data-act="import-new">${icon('FileInput',18)}Import conversation</button></div>
 <nav id="history" aria-label="Sessions">${groups().map(([group,items])=>`<h2>${group}</h2>${items.map(t=>`<div class="session ${t===s?'selected':''}">
 <button data-act="select" data-id="${t.id}" ${t===s&&!directory()?'aria-current="page"':''} ${t.title==='New session'?'aria-label="Resume untitled session"':''} title="${esc(t.title)}">${icon('MessageSquare',17)}<span class="truncate">${esc(t.title)}</span></button>
 ${button('session-menu','Ellipsis','Options for '+t.title,'',17,t.id)}</div>`).join('')}`).join('')}</nav>
 <div class="bottomnav"><button class="navitem" data-act="integrations" ${directory()?'aria-current="page"':''}>${icon('Plug',19)}Integrations</button><button class="navitem" data-act="help">${icon('CircleHelp',19)}Help & shortcuts</button>
 <button class="me" data-act="settings" title="Workspace settings">${avatar('You')}<span class="truncate">${esc(db.name)}</span>${icon('Settings',18)}</button></div>`;
 el('history').scrollTop=old;
 shortcutHint(el('sidebar').querySelector('[data-act="toggle-side"]'),'left');
}
function topbar(){
 const live=s.team.filter(item=>item.accountId);
 const status=!s.team.length&&(!s.messages.length||s.messages.some(m=>m.live))?'No models':!live.length?'Simulated':live.length===s.team.length?'Live':'Mixed';
 el('topbar').innerHTML=`${button('toggle-side',narrow.matches?'Menu':'PanelLeft','Open sidebar','reopen',20)}
 <button class="title" data-act="session-menu" data-id="${s.id}" aria-label="${esc(s.title)}, session options"><span class="truncate">${esc(s.title)}</span>${icon('ChevronDown',17)}</button>
 <div class="top-actions"><button class="sim ${status==='Live'?'live':''}" data-act="integrations" title="View integrations">${icon(status==='Simulated'?'FlaskConical':'Plug',15)}<span>${status}</span></button><i class="separator"></i>
 <button class="basic context" data-act="context" aria-label="Edit shared context">${icon('BookOpen',18)}<span>Shared context</span></button>
 ${hideDoc?`<button data-act="toggle-doc" class="paneltoggle off">${icon('PanelRight',17)}Show synthesis</button>`:button('toggle-doc','PanelRight','Hide synthesis','paneltoggle',20)}</div>`;
 shortcutHint(el('topbar').querySelector('[data-act="toggle-side"]'),'left');
 shortcutHint(el('topbar').querySelector('[data-act="toggle-doc"]'),'right');
 el('mobile-tabs').innerHTML=`<button data-act="chat-tab" class="${mobileTab==='conversation'?'active':''}">${icon('MessagesSquare',17)}Conversation</button><button data-act="doc-tab" class="${mobileTab==='doc'?'active':''}">${icon('Sparkles',17)}Synthesis${dirty(s)?'<i class="dot"></i>':''}</button>`;
}
function toolbar(){
 el('tools').innerHTML=`<button class="mode" data-act="mode" aria-label="Collaboration mode, ${s.mode}">${icon(modes[s.mode][0],18,'accent')}${s.mode} ${icon('ChevronDown',15)}</button><button class="basic" data-act="roles" ${s.team.length?'':'disabled'}>${icon('SlidersHorizontal',16)}Model roles</button>`;
}
function messageMarkup(m,mixed){
 const mine=m.author==='You',family=m.family||member(s,m.author)?.family||m.author;

 const content=prose(m.text);
 const rich=mine&&m.recipients?content.replace(/<pre>[\s\S]*?<\/pre>|(^|[\s>([{,;:])(@[\w-]+)/g,
  (match,prefix,tag)=>tag?prefix+'<span class="ping">'+tag+'</span>':match):content;
 return `<article class="message ${mine?'mine':''}" id="msg-${m.id}">${participant(m.author,family)}
 <div class="message-content"><div class="by"><b>${esc(m.author)}</b>${mine||m.manual?'':`<button data-act="roles" class="role ${esc(family)}" data-id="${esc(m.author)}" title="Edit model roles">${esc(m.role)}</button>`}
 ${m.manual?`<button class="import-badge" data-act="import-info" data-id="${m.id}" title="View import details">${m.simulated?'Imported demo':'Imported'}${icon('Info',12)}</button>`:mine?'':m.live?'<span class="live-badge">Live</span>':mixed?'<span class="simulated-flag">Simulated</span>':'<span class="sr-only">Simulated response</span>'}
 ${m.originalModel?`<small class="original-model truncate">${esc(m.originalModel)}</small>`:''}
 ${m.hasOriginalTime===false?'':`<time title="${dateTime(m.time)}">${m.hasOriginalTime?dateTime(m.time):time(m.time)}</time>`}
 <div class="msg-actions">${button('msg-menu','Ellipsis','Actions for '+m.author+' message','muted',17,m.id)}</div></div>
 ${m.note?`<div class="note">${icon('CornerDownRight',15)}${esc(m.note)}</div>`:''}<div class="prose">${rich}</div></div></article>`;
}
const starters=[
 ['Lightbulb','Plan an MVP','I’m building a habit tracker for busy students. Help me choose the smallest useful feature set.','Product brief','Product strategist','UX designer','Co-create'],
 ['Workflow','Design a system','Design an API for a video editor that handles background exports and recovers from failed jobs.','Technical spec','Engineer','Critic','Critique'],
 ['PencilLine','Plan a launch','Plan a launch campaign for a budgeting app that helps freelancers see upcoming payments.','Creative brief','Growth lead','Copywriter','Handoff']
];
function feed(scroll='keep'){
 const box=el('feed'),top=box.scrollTop,isRunning=s.id===running?.session.id;
 box.classList.toggle('empty',!s.messages.length);
 const mixed=s.team.some(x=>x.accountId)||s.messages.some(x=>x.live);
 box.innerHTML=s.messages.length?`<div class="stream">${s.messages.map(m=>messageMarkup(m,mixed)).join('')}
 ${isRunning?`<div class="typing">${participant(running.author)}<span>${esc(running.author)} is working<i></i><i></i><i></i></span></div>`:''}</div>`:
 `<div class="intro">${s.team.length?stack(memberNames(s)):''}${s.context.brief?`<h1>Your brief is ready</h1><p>${esc(compact(s.context.brief,240))}</p><div><button class="bordered" data-act="context">${icon('BookOpen',16)}Edit brief</button> <button class="primary" data-act="begin">${icon('Workflow',16)}Start round</button></div>`:`<h1>What are we working on?</h1><p>Choose models below or mention them with @.</p>
 <div class="starters">${starters.map(([ic,label],i)=>`<button class="bordered" data-act="starter" data-id="${i}">${icon(ic,16)}${label}</button>`).join('')}</div>`}</div>`;
 box.scrollTop=scroll==='end'?box.scrollHeight:scroll==='top'?0:top;
}
function composer(focus=false){
 if(popAnchor?.matches('[data-act="target"]'))closePop();
 const active=running?.session===s;
 el('composer').innerHTML=`<div id="mentions" role="listbox" aria-label="Mention a model" hidden></div><div class="writebox">
 ${quote?`<div class="quoting">${icon('Reply',16)}<span class="truncate">${esc(quote.author)} · ${esc(compact(quote.text,90))}</span>${button('clear-quote','X','Cancel reply','',16)}</div>`:''}
 <textarea aria-label="Message" id="input" rows="1" role="combobox" aria-autocomplete="list" aria-controls="mentions" aria-expanded="false"
 maxlength="25000">${esc(s.input)}</textarea>
 <div class="writebar">${button('add-menu','Plus','Add context or import a conversation','add',20)}
 <button type="button" data-act="target" class="target" aria-haspopup="dialog" aria-expanded="false"></button>
 ${active?button('stop','Square','Stop responses','send stop',15):button('send','ArrowUp','Send message','send',22)}</div></div>
 ${saveFailed?'<div class="disclosure">Storage unavailable. Download your work before leaving.</div>':''}`;
 const input=el('input');
 mentionPicker=attachMentions({input,list:el('mentions'),audience:$('.target'),session:s,avatars:stack,icon,accountName,pool,avatar,
   send,canEnter:()=>db.enter,change:caret=>{attachFromDraft(caret);resize();save();},openModels:pickTeam});
 resize();if(focus)input.focus();
}
function resize(){
 const input=el('input');input.style.height='auto';input.style.height=input.scrollHeight+'px';
 const btn=$('[data-act="send"]');if(btn)btn.disabled=!input.value.trim()||!!running;
}
function synthesis(scroll='keep'){
 const draft=drafts.get(s.id),panel=el('synthesis');
 if(editor&&editor.draft!==draft){editor.destroy();editor=null;}
 panel.classList.toggle('editing',!!draft);
 if(draft){
  // Keep the same textarea, including its undo history, during layout changes
  // and incoming replies. A different session gets its own draft.
  if(!editor)editor=mountEditor({panel,draft,session:s,icon,button,select,
    onSave:()=>finishDraft(true),onCancel:()=>finishDraft(false)});
  editor.sync(expanded);split.sync();
  return;
 }
 const v=latest(s),previous=el('doc-body')?.scrollTop||0;
 el('synthesis').innerHTML=`<div class="toolbar dochead"><h2>${icon('Sparkles',19,'accent')}Synthesis</h2>
 ${v?`<button data-act="versions" class="version" title="Version history">v${v.number}${icon('ChevronDown',13)}</button>`:''}
 <span class="spacer"></span>${v?button('versions','History','Version history','muted',18):''}
 ${button('expand',expanded?'Minimize2':'Maximize2',expanded?'Exit full view':'Full view','muted expand',17)}
 ${button('close-doc','X','Close synthesis','muted',19)}</div>
 <div id="doc-body" tabindex="0">${v?`<div class="paper">${renderDocument(v.text,s,button('edit','Pencil','Edit synthesis','muted',17))}</div>`:
 `<div class="blank-doc"><span>${icon('FilePenLine',28)}</span><h3>Your shared draft</h3><p>Create a shared ${esc(s.context.format.toLowerCase())}.</p><button class="basic" data-act="edit">${icon('Pencil',15)}Start writing</button></div>`}</div>
 <div class="doc-foot">${dirty(s)?'<div class="pending"><i class="dot"></i> New input since the last draft</div>':''}
 <div class="doc-buttons"><button data-act="synthesize" class="primary" ${!s.messages.length&&!s.context.brief||running?.session===s?'disabled':''}>${icon(v?'RefreshCw':'Sparkles',17)}${v?'Update synthesis':'Create synthesis'}</button>
 ${v?button('copy-doc','Copy','Copy synthesis','bordered')+button('download','Download','Download Markdown','bordered'):''}</div></div>`;
 split.sync();
 const body=el('doc-body');body.scrollTop=scroll==='end'?body.scrollHeight:scroll==='top'?0:previous;
}
function layout(){
 const c=el('workspace').classList;
 c.toggle('collapsed',db.collapsed);c.toggle('hide-doc',hideDoc);c.toggle('expanded',expanded);c.toggle('doc-tab',mobileTab==='doc');
}
function draw(scroll='keep'){
 layout();sidebar();topbar();toolbar();composer();feed(scroll);synthesis(scroll==='top'?'top':'keep');
 if(!el('workspace').inert&&!directory())document.title=s.title+' · Tandem';
}
function togglePanels(panel){
 closePop();
 const wasTyping=document.activeElement===el('input');
 const left=narrow.matches?el('workspace').classList.contains('show-side'):!db.collapsed;
 const right=mobile.matches?mobileTab==='doc':!hideDoc;
 const next=panelState(panel,left,right);
 if(next.left!==left){
  if(narrow.matches){
   if(next.left){
    el('workspace').classList.add('show-side');el('sidebar').inert=false;
    el('sidebar').querySelector('[data-act="toggle-side"]').focus();
   }else closeSide();
  }else{
   db.collapsed=!next.left;save();layout();
  }
 }
 if(next.right!==right)setPanelVisible(next.right);
 if(wasTyping&&!(next.left&&narrow.matches)&&!(next.right&&mobile.matches)){
   el('input').focus({preventScroll:true});
 }
}
function setPanelVisible(visible){
 expanded=false;
 if(mobile.matches)mobileTab=visible?'doc':'conversation';
 else{hideDoc=!visible;split.hidden=hideDoc;}
 layout();topbar();split.paint();synthesis();
 if(mobile.matches&&!visible)$('[data-act="chat-tab"]').focus({preventScroll:true});
 if(!visible&&!mobile.matches)$('[data-act="toggle-doc"]').focus({preventScroll:true});
}
function revealDoc(scroll='top'){if(!mobile.matches)split.hidden=false;hideDoc=false;mobileTab='doc';layout();topbar();synthesis(scroll);}
function switchTo(item){
 reconcileSession(item,db.library);
 if(directory())returnToSession();
 closePop();closeDialog();closeSide();s=item;db.active=s.id;quote=s.messages.find(m=>m.id===s.quoteId)||null;mobileTab='conversation';expanded=false;
 save();draw(s.messages.length>4?'end':'top');if(!editor)el('doc-body').scrollTop=0;
 if(!editor&&!s.messages.length&&!mobile.matches)el('input').focus();
}
function newSession(){
 const empty=db.sessions.find(t=>!drafts.has(t.id)&&!t.input&&!t.messages.length&&!t.versions.length&&t.title==='New session'&&t.mode==='Co-create'&&!t.context.brief&&!t.context.constraints&&!t.context.audience&&!t.team.length);
 const item=empty||freshSession();
 if(!empty)db.sessions.unshift(item);
 switchTo(item);el('history').scrollTop=0;
}
function closeSide(){el('workspace').classList.remove('show-side');el('sidebar').inert=narrow.matches;}
function refreshTeam(){
 topbar();toolbar();feed();
}
function attachFromDraft(caret){
 if(s.input.includes('@')&&attachNamed(s,pool(),caret))refreshTeam();
}
function pickTeam(query='',mention){
 const anchor=$('[data-act="target"]'),options=pool();
 mentionPicker.hide();
 openPicker({anchor,menu,pop,session:s,pool:options,icon,avatar,accountName,query,
  configure:setup=>integrations({...setup,mention}),
  apply(handles){
    const previous={...s};
    selectModels(s,pool(),handles);
    save();
    if(saveFailed)Object.assign(s,previous);
    refreshTeam();mentionPicker.refresh();resize();
  },
  finish(focus=true){
    closePop();
    if(focus)el('input').focus({preventScroll:true});
  }
 });
}
function send(){
 if(running||!s.input.trim())return;
 if(reconcileSession(s,db.library))refreshTeam();
 attachFromDraft();mentionPicker.refresh();save();
 const {setup}=pool();
 const selection=route({...s,setup},s.input);
 if(selection.unknown.length){
   const name=selection.unknown[0];
   if(setup.some(({agent})=>agent.handle.toLowerCase()===name.toLowerCase()))return pickTeam(name);
   notice('Unknown model: @'+selection.unknown.join(', @')+'. Type @ to see models.');
   el('input').focus();return;
 }
 if(!selection.keys.length){pickTeam();return;}
 if(!selection.prompt){notice('Add a message after the mention.');el('input').focus();return;}
 const paid=selection.keys.map(k=>member(s,k)).filter(item=>item.accountId);
 if(!paid.length)return beginRound(selection);
 modal('Send to live models?',`<p>${esc(paid.map(m=>'@'+m.handle+' · '+m.name+' ('+accountName(m.accountId)+')').join(', '))}</p>
  <p>OpenRouter will send your message, session history, brief and saved draft to these models. API charges may apply.</p>`,
  'Send message',()=>beginRound(selection),'','Plug');
}
function beginRound({keys,prompt,everyone,tags}){
 if(!keys.every(handle=>isReady(member(s,handle),db.library)))return pickTeam();
 const session=s,text=s.input.trim();
 if(s.title==='New session')s.title=titleFrom(prompt);
 const note=quote?'Replying to '+quote.author:everyone||tags.length?'':'To '+keys.join(', ');
 add(s,'You',text,{recipients:keys,request:prompt,note,replyTo:quote?.id});
 if(!s.context.brief&&s.messages.length===1)s.context.brief=prompt;
 // Snapshot roles, context, and recipients at send time, including for delayed live replies.
 const context={...s,context:{...s.context},team:s.team.slice(),roles:{...s.roles},messages:s.messages.slice(),versions:s.versions.slice(),input:'',quoteId:quote?.id};
 const replies=simulate(context,text,quote,keys);
 quote=null;s.input='';
 const run=running={session,recipients:keys.map(k=>member(context,k)),author:replies[0].author,controller:new AbortController()};
 save();draw('end');el('input').focus();
 const schedule=()=>{run.timer=setTimeout(advance,member(context,run.author).accountId?0:680);};
 async function advance(){
  if(run!==running)return;
  const model=member(context,run.author);
  const {author,text,...extra}=replies.shift();
  let response=text;
  if(model.accountId){
   try{
    response=await complete({session:context,agent:model,keys,signal:run.controller.signal});
    if(run!==running)return;
    delete extra.safeguard;
    Object.assign(extra,{takeaway:response,live:true,originalModel:model.name,section:1});
   }catch(error){
    if(run!==running)return;
    running=null;
    notice('@'+author+' · '+error.message);
    reconcileAccess();refreshAccess();save();hub.refresh();
    if(session===s){feed();composer();synthesis();}else resize();
    return;
   }
  }
  const item=add(session,author,response,{...extra,role:context.roles[author].name,family:model.family});
  if(context.mode!=='Parallel')context.messages.push(item);
  save();
  if(replies.length){run.author=replies[0].author;schedule();}else running=null;
  sidebar();
  if(s===session){
   const box=el('feed'),end=box.scrollHeight-box.scrollTop-box.clientHeight<90;
   feed(end?'end':'keep');synthesis();topbar();
   if(!running)composer(document.activeElement===el('input')&&!mobile.matches);
  }else resize();
 }
 schedule();
}
function stop(){
 clearTimeout(running?.timer);running?.controller.abort();running=null;
 feed();composer();synthesis();notice('Stopped. Completed responses were kept.');
}

function closePop(){
 if(pop.matches(':popover-open'))pop.hidePopover();
 if(popAnchor?.hasAttribute('aria-expanded'))popAnchor.setAttribute('aria-expanded','false');
 popAnchor?.classList.remove('opened');popAnchor=null;
}
const option=(act,ic,label,data='',active=false,desc='',cls='')=>`<button type="button" data-act="${act}" data-id="${esc(data)}" class="option ${cls} ${active?'chosen':''}">${ic.startsWith('<')?ic:icon(ic,17)}<span>${esc(label)}${desc?`<small>${esc(desc)}</small>`:''}</span>${active?icon('Check',16):''}</button>`;
function menu(anchor,html,width=222,align='left',above=false){
 pop.innerHTML=html;pop.style.width=Math.min(width,innerWidth-24)+'px';
 popAnchor=anchor;anchor.classList.add('opened');pop.showPopover();
 const r=anchor.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
 const x=align==='left'?r.left:r.right-w,y=(above||r.bottom+6+h>innerHeight-8)&&r.top>h+6?r.top-h-6:r.bottom+6;
 pop.style.left=Math.max(10,Math.min(innerWidth-w-10,x))+'px';
 pop.style.top=Math.max(10,Math.min(innerHeight-h-10,y))+'px';
 if(anchor.matches(':focus-visible'))pop.querySelector('button')?.focus();
}
function closeDialog(){if(dialog.open)dialog.close();dialogCallback=null;}
function modal(title,content,submit,callback,cls='',ic=''){
 closePop();document.body.append(el('toast'));dialog.className=cls;
 dialog.innerHTML=`<form id="form"><div class="modal-head"><h2 id="modal-title">${ic?icon(ic,20,'accent'):''}${esc(title)}</h2>${button('dismiss','X','Close','muted',20)}</div>
 <div class="modal-body">${content}</div>${submit?`<div class="modal-footer"><button type="button" class="bordered" data-act="dismiss">Cancel</button><button class="primary" type="submit">${esc(submit)}</button></div>`:''}</form>`;
 dialog.setAttribute('aria-labelledby','modal-title');dialogCallback=callback;
 if(!dialog.open)dialog.showModal();
 (dialog.querySelector('[autofocus]')||dialog.querySelector('button')).focus();
}
dialog.addEventListener('close',()=>document.body.append(el('toast')));
dialog.addEventListener('submit',e=>{
 e.preventDefault();if(!dialogCallback)return;
 const data=Object.fromEntries(new FormData(e.target));
 for(const k of Object.keys(data))data[k]=data[k].trim();
 for(const input of e.target.querySelectorAll('[required]')){
  if(!input.value.trim()){input.focus();input.setCustomValidity('Enter some text to continue.');input.reportValidity();input.oninput=()=>input.setCustomValidity('');return;}
 }
 const result=dialogCallback(data);
 if(result!==false){closeDialog();save();}
});
const field=(label,key,value,attrs='')=>`<label>${label}<input name="${key}" value="${esc(value)}" ${attrs}></label>`;
const area=(label,key,value,rows=3,attrs='')=>`<label>${label}<textarea name="${key}" rows="${rows}" ${attrs}>${esc(value)}</textarea></label>`;
const select=(label,key,items,value)=>`<label>${label}<span class="select"><select name="${key}">${items.map(k=>`<option ${k===value?'selected':''}>${esc(k)}</option>`).join('')}</select>${icon('ChevronDown',16)}</span></label>`;
function contextDialog(){
 const c=s.context,custom=!formats.includes(c.format)||c.format==='Custom';
 modal('Shared context',`<p>Every model in this session sees this brief.</p>
 ${area('Idea or project brief','brief',c.brief,4,'autofocus placeholder="What do you want to achieve?" maxlength="40000"')}
 ${field('Audience','audience',c.audience,'placeholder="Who is this for?" maxlength="220"')}
 ${area('Constraints and notes','constraints',c.constraints,3,'placeholder="Include deadlines, budget or requirements…" maxlength="8000"')}
 ${select('Deliverable','format',formats,custom?'Custom':c.format)}
 <div id="custom" ${custom?'':'hidden'}>${field('Custom deliverable','custom',custom?c.format:'','maxlength="65" placeholder="e.g. Investor pitch"')}</div>`,'Save context',data=>{
  const format=data.format==='Custom'?data.custom:data.format;
  s.context={brief:data.brief,audience:data.audience,constraints:data.constraints,format};
  if(s.title==='New session'&&data.brief)s.title=titleFrom(data.brief);
  s.updated=Date.now();topbar();sidebar();synthesis();if(!s.messages.length)feed();notice('Shared context saved');
 },'','BookOpen');
 const setCustom=()=>{const show=$('[name="format"]').value==='Custom';el('custom').hidden=!show;$('[name="custom"]').required=show;};
 $('[name="format"]').onchange=setCustom;setCustom();
}
function rolesDialog(active){
 if(!s.team.length)return pickTeam();
 const names=memberNames(s);
 const tabs=names.map((who,i)=>`<button type="button" data-model="${i}">${participant(who)}<span class="truncate">${esc(who)}</span></button>`).join('');
 const fields=names.map((who,i)=>{
   const r=s.roles[who],custom=!Object.hasOwn(roles,r.name);
   return `<div class="role-page" hidden>
    ${select(esc(who)+' role','role'+i,[...Object.keys(roles),'Custom'],custom?'Custom':r.name)}
    <div ${custom?'':'hidden'}>${field('Role name','name'+i,custom?r.name:'','maxlength="50"')}</div>
    ${area('Responsibility','task'+i,r.task,3,'maxlength="750" class="task"')}</div>`;
 }).join('');
 modal('Model roles',`<div class="model-selector" role="group" aria-label="Choose model">${tabs}</div>${fields}
   <div class="role-lead">${select('First to respond','lead',names,s.lead)}</div>`,
   'Save roles',data=>{
     const next={};
     for(const [i,who] of names.entries()){
       const custom=data['role'+i]==='Custom';
       const name=custom?data['name'+i]:data['role'+i],task=data['task'+i];
       if(!name||!task){
         activate(i);
         const field=$('[name="'+(!name?'name':'task')+i+'"]');
         field.focus();field.setCustomValidity('Enter some text to continue.');field.reportValidity();
         field.oninput=()=>field.setCustomValidity('');
         return false;
       }
       next[who]={name,task};
     }
     s.lead=data.lead;s.roles=next;
     notice('Roles saved');toolbar();composer();hub.refresh();
   },'roles','SlidersHorizontal');
 const controls=Array.from(dialog.querySelectorAll('[data-model]'));
 const blocks=Array.from(dialog.querySelectorAll('.role-page'));
 function activate(index){
   controls.forEach((item,i)=>{
     item.setAttribute('aria-pressed',String(index===i));
     blocks[i].hidden=index!==i;
   });
   controls[index].scrollIntoView({block:'nearest',inline:'nearest'});
 }
 controls.forEach((tab,i)=>{
  tab.onclick=()=>activate(i);
  const picker=$('[name="role'+i+'"]');
  picker.onchange=()=>{
   const name=picker.value,custom=name==='Custom';
   blocks[i].querySelectorAll('input,textarea').forEach(input=>input.setCustomValidity(''));
   blocks[i].querySelector('div').hidden=!custom;
   $('[name="task'+i+'"]').value=roles[name]||'';
  };
 });
 activate(Math.max(0,names.indexOf(active)));
}
function editDoc(generate=false){
 const position=readPosition(el('doc-body'));
 drafts.set(s.id,startDraft(s,generate,position));
 synthesis();
}
function finishDraft(commit){
 const draft=drafts.get(s.id),previous=latest(s);
 if(commit&&!saveDraft(s,draft,()=>{save();return !saveFailed;}))return;
 drafts.delete(s.id);
 synthesis();
 restorePosition(el('doc-body'),draft.page.position);
 if(commit){
  sidebar();topbar();
  notice(previous===latest(s)?'Draft is up to date':'Synthesis saved · v'+latest(s).number);
 }
 const action=draft.generate?'synthesize':'edit';
 el('synthesis').querySelector('[data-act="'+action+'"]')?.focus({preventScroll:true});
}
function toggleFullView(){
 const body=el('doc-body'),position=readPosition(body);
 expanded=!expanded;
 layout();synthesis();
 restorePosition(el('doc-body'),position);
 resize();
}
function versionsDialog(){
 modal('Version history',`<p>Restoring a draft creates a new version.</p><div class="versions">${[...s.versions].reverse().map(v=>`<details><summary>${icon('ChevronRight',16)}<b>v${v.number}</b> ${v.tag} <small>${dateTime(v.time)}</small></summary><div class="prose">${prose(v.text)}</div>${v===latest(s)?'':`<button type="button" class="bordered" data-act="restore" data-id="${v.number}">${icon('RotateCcw',15)}Restore v${v.number}</button>`}</details>`).join('')}</div>`,null,null,'wide','History');
}
function reconcileAccess(){
 for(const session of db.sessions)reconcileSession(session,db.library);
}
function refreshAccess(){
 if(running?.recipients.some(agent=>!isReady(agent,db.library)))stop();
 if(popAnchor?.matches('[data-act="target"]'))closePop();
 refreshTeam();mentionPicker.refresh();resize();
}
function changeLibrary(update,select){
 const next=structuredClone(db.library);
 update(next);
 const previous=db.library;
 const before=db.sessions.map(session=>({...session}));
 try{
  db.library=next;
  reconcileAccess();
  if(select)selectConfigured(s,next,select);
  save();
  if(saveFailed)throw new Error('Could not save this change. Check your browser storage.');
 }catch(error){
  db.library=previous;
  db.sessions.forEach((session,i)=>Object.assign(session,before[i]));
  reconcileAccess();
  throw error;
 }finally{
  refreshAccess();
 }
}
let feedPosition=null;
function showDirectory(active,setup){
 if(active){
  if(!el('workspace').classList.contains('directory')){
   const box=el('feed');
   feedPosition=box.scrollHeight-box.clientHeight-box.scrollTop<36?'end':box.scrollTop;
  }
  closePop();closeDialog();closeSide();
  document.title='Integrations · Tandem';
 }
 el('workspace').classList.toggle('directory',active);
 el('integrations').hidden=!active;
 sidebar();
 if(active)hub.open(setup);
 else{
  split.paint();resize();
  const box=el('feed');
  if(feedPosition!==null)box.scrollTop=feedPosition==='end'?box.scrollHeight:feedPosition;
  feedPosition=null;
 }
}
function integrations(setup){
 if(!directory())history.pushState(null,'','#integrations');
 showDirectory(true,setup);
}
function returnToSession(){
 history.replaceState(null,'','#workspace');
 showDirectory(false);
 document.title=s.title+' · Tandem';
 if(!mobile.matches&&!expanded)el('input').focus({preventScroll:true});
}
function startImport(preferNew){
 closeDialog();closeSide();
 const active=s;
 const choices=pool();
 openImporter({active,available:choices.team,preferNew,icon,commit:options=>{
   if(options.target===running?.session)throw new Error('Wait for this round to finish or import into a new session.');
   const next=commitImport(db,options,payload=>localStorage.setItem(storageKey,payload));
   const count=selectedStats(options.rows).count;
   db=next;
   switchTo(db.sessions.find(item=>item.id===db.active));
   el('history').scrollTop=0;
   if(options.target)el('feed').scrollTop=el('feed').scrollHeight;
   notice(`${count} message${count===1?'':'s'} imported`);
 }});
}
function importInfo(msg){
 const source=s.imports?.[msg.importId];
 const url=source?.url;
 const showSource=source?.kind==='share'&&/^https:\/\/(?:chatgpt\.com|chat\.openai\.com|claude\.ai)\/share\/[\w-]+\/?$/.test(url);
 modal('Import details',`<div class="explain import-info">
   <p><strong>${esc(msg.author)}</strong>${msg.originalModel?' · '+esc(msg.originalModel):''}${msg.simulated?' · Simulated at source':''}</p>
   ${msg.hasOriginalTime?`<p>Originally sent on ${dateTime(msg.time)}</p>`:''}
   <p>${source?`Imported from <strong>${esc(source.label)}</strong> on ${dateTime(source.time)}. ${source.count} message${source.count===1?' was':'s were'} included.`:'Pasted into Tandem as a single reply.'}</p>
   ${showSource?`<p><a href="${esc(url)}" target="_blank" rel="noreferrer">Open shared chat ${icon('ExternalLink',15)}</a></p>`:''}
   <p>Imported messages are snapshots. Changes in the original chat do not sync to this session.</p>
 </div>`,null,null,'','FileInput');
}
function searchDialog(){
 modal('Search sessions',`<input aria-label="Search by title, context or message" id="search" placeholder="Search by title, context or message…" autofocus><div id="results"></div>`,null,null,'','Search');
 const input=el('search');
 function search(){
  const q=input.value.trim().toLowerCase();
  el('results').innerHTML=groups().flatMap(([,items])=>items).map(t=>{
   const line=[t.title,...Object.values(t.context),...t.messages.map(m=>m.text),latest(t)?.text||''].find(text=>text.toLowerCase().includes(q));
   if(!line)return '';
   return option('select','MessageSquare',t.title,t.id,false,line===t.title?dateTime(t.updated):compact(line.slice(Math.max(0,line.toLowerCase().indexOf(q)-23)),75));
  }).join('')||'<p class="noresults">No matching sessions</p>';
 }
 input.oninput=search;search();
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('#results button')?.click();}};
}
function settings(){
 modal('Workspace settings',`${field('Display name','name',db.name,'autofocus required maxlength="55"')}<label class="check"><input type="checkbox" name="enter" ${db.enter?'checked':''}>Send with Enter</label>
 <p>Saved in this browser. Export your work before clearing site data.</p>`,
 'Save settings',data=>{db.name=data.name;db.enter=!!data.enter;sidebar();feed();notice('Settings saved');},'','Settings');
}
function help(){
 showPanel(modal,'Help & shortcuts','CircleHelp',helpContent({icon,enter:db.enter,modifier}));
}
async function copy(text,label='Copied',control){
 try{
  await navigator.clipboard.writeText(text);
  if(!control){notice(label);return;}
  if(!control.isConnected)return;
  control.classList.add('copied');
  control.innerHTML=icon('Check',17);notice(label);
  control.setAttribute('aria-label',label);
  clearTimeout(control.revert);
  control.revert=setTimeout(()=>{
    control.classList.remove('copied');
    control.innerHTML=icon('Copy',17);
    control.setAttribute('aria-label',control.dataset.label);
  },1800);
 }
 catch{modal('Copy text',area('Select the text and copy it to your clipboard.','copy',text,9,'readonly autofocus'),null,null,'wide','Copy');$('[name="copy"]').select();}
}
function download(text,name,format='md'){
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([text+'\n'],{type:format==='md'?'text/markdown;charset=utf-8':'application/json;charset=utf-8'}));
 link.download=(name.replace(/[\\/:*?"<>|]/g,'-').slice(0,100)||'Tandem')+'.'+format;
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}


function requestPeer(message,peer,action){
 quote=message;
 const instruction=action==='challenge'?'Critique this suggestion and propose a practical fix.':'Build on this suggestion with a concrete next step.';
 s.input='@'+peer+' '+instruction+(s.input.trim()?'\n'+route(s,s.input).prompt:'');
 save();composer(true);
}
function handle(act,anchor,key){
  const item=db.sessions.find(t=>t.id===key);
  const msg=s.messages.find(m=>m.id===key);
  switch(act){
    case 'home':welcome.goHome();break;
    case 'toggle-side':togglePanels('left');break;
    case 'toggle-doc':setPanelVisible(hideDoc);break;
    case 'close-doc':setPanelVisible(false);break;
    case 'expand':toggleFullView();break;
    case 'chat-tab':mobileTab='conversation';layout();topbar();resize();break;
    case 'doc-tab':revealDoc('keep');break;
    case 'dismiss':closeDialog();break;
    case 'new':newSession();break;
    case 'search':searchDialog();break;
    case 'select':switchTo(item);break;
    case 'session-menu':
      menu(anchor,option('rename','Pencil','Rename',key)+option('duplicate','Copy','Duplicate',key)+option('export','FileDown','Export session (.md)',key)+option('export-json','FileText','Transcript (.json)',key)+'<hr>'+option('delete','Trash2','Delete session',key,false,'','danger'),212,anchor.closest('#sidebar')?'right':'left');break;
    case 'rename':
      modal('Rename session',field('Session name','title',item.title,'maxlength="100" required autofocus'),'Save',data=>{
        item.title=data.title;sidebar();topbar();hub.refresh();
        if(!directory())document.title=s.title+' · Tandem';
      });$('[name="title"]').select();break;
    case 'duplicate':{
      const dupe=structuredClone(item);dupe.id=id();dupe.title=compact(item.title+' (copy)',100);dupe.updated=Date.now();
      db.sessions.unshift(dupe);switchTo(dupe);notice('Session duplicated');break;
    }
    case 'export-json':
      download(exportTranscript(item),item.title+' - Transcript','json');break;
    case 'export':
      download(['# '+item.title,'## Shared context',...Object.entries(item.context).map(([k,v])=>k+' — '+v),'## Conversation',
        ...item.messages.map(m=>'### '+m.author+(m.simulated?' (simulated)':m.manual?' (imported)':m.role?' · '+m.role+(m.live?' (live)':' (simulated)'):'')+'\n'+m.text),
        '## Synthesis',latest(item)?.text||''].join('\n\n'),item.title+' - Session');break;
    case 'delete':
      modal('Delete session?',`<p>This will remove “${esc(item.title)}” and its draft history from this browser. You can’t undo this action.</p>`,'Delete session',()=>{
        if(item===running?.session)stop();
        drafts.delete(item.id);
        db.sessions=db.sessions.filter(t=>t!==item);
        if(!db.sessions.length)db.sessions.push(freshSession());
        if(item===s)switchTo(db.sessions[0]);else sidebar();
        notice('Session deleted');
      },'destructive');break;
    case 'mode':menu(anchor,`<div class="pop-label">Collaboration mode</div>`+Object.entries(modes).map(([mode,[ic,desc]])=>option('choose-mode',ic,mode,mode,s.mode===mode,desc)).join(''),323);break;
    case 'choose-mode': s.mode=key;save();toolbar();notice(key+' mode selected');break;
    case 'roles':rolesDialog(key);break;
    case 'context':contextDialog();break;
    case 'add-menu':menu(anchor,option('context','BookOpen','Edit shared context')+option('import','FileInput','Import conversation')+option('integrations','Plug','Integrations'),228,'left',true);break;
    case 'target':pickTeam();break;
    case 'starter':{
      const [,,prompt,format,a,b,mode]=starters[+key];s.input=prompt;s.context.format=format;if(s.team.length===2&&s.team[0].handle==='GPT'&&s.team[1].handle==='Claude'&&s.roles.GPT.name==='Product strategist'&&s.roles.Claude.name==='UX designer')s.roles={GPT:role(a),Claude:role(b)};s.mode=mode;save();toolbar();composer(true);synthesis();break;
    }
    case 'begin':
      if(!s.input.trim()){s.input='Use the shared brief to create a '+s.context.format.toLowerCase()+'.';composer();}
      send();break;
    case 'send':send();break;
    case 'stop':stop();break;
    case 'msg-menu':{
      const peers=memberNames(s).filter(name=>name!==msg.author);
      const only=peers.length===1?peers[0]:'';
      const actions=msg.author==='You'||!peers.length?'':option('challenge','ScanEye',only?'Ask '+only+' to critique':'Ask for critique…',key)+option('extend','GitMerge',only?'Ask '+only+' to build on this':'Build on this…',key)+'<hr>';
      menu(anchor,actions+option('reply','Reply','Reply to message',key)+option('include','FilePlus2','Add to synthesis',key)+option('copy-msg','Copy','Copy message',key),252,'right');break;
    }
    case 'challenge':
    case 'extend':{
      const peers=memberNames(s).filter(name=>name!==msg.author);
      if(peers.length===1)requestPeer(msg,peers[0],act);
      else{
        const trigger=el('msg-'+key).querySelector('[data-act="msg-menu"]');
        menu(trigger,'<div class="pop-label">Choose a model</div>'+peers.map(peer=>option('pick-peer',participant(peer),'@'+peer,key+':'+act+':'+peer,false,s.roles[peer].name)).join(''),245,'right');
      }
      break;
    }
    case 'pick-peer':{
      const [messageId,action,peer]=key.split(':');
      requestPeer(s.messages.find(m=>m.id===messageId),peer,action);break;
    }
    case 'reply':quote=msg;save();composer(true);break;
    case 'clear-quote':quote=null;save();composer(true);break;
    case 'include':{
      const existing=latest(s);
      const text=msg.takeaway||msg.text;
      const working=drafts.get(s.id);
      if((working?.page.text??existing?.text)?.includes(text)){notice('This contribution is already in your draft');break;}
      const note='\n\n## '+(msg.author==='You'?'Direction':msg.role+' note')+'\n'+text;
      if(working){
        revealDoc();editor.append(note);notice('Added to your unsaved draft');break;
      }
      snapshot(s,(existing?.text||'# '+s.title)+note,'Added from conversation',
        existing||{at:0,context:JSON.stringify(s.context)});
      revealDoc('end');sidebar();save();notice('Contribution added to synthesis');break;
    }
    case 'copy-msg':copy(msg.text,'Message copied');break;
    case 'edit':editDoc();break;
    case 'synthesize':editDoc(true);break;
    case 'versions':versionsDialog();break;
    case 'restore':{
      const source=s.versions[+key-1];
      snapshot(s,source.text,'Restored v'+key,source);save();closeDialog();revealDoc();sidebar();notice('Restored version '+key);break;
    }
    case 'copy-doc':copy(latest(s).text,'Synthesis copied');break;
    case 'download':download(latest(s).text,s.title+' - v'+latest(s).number);notice('Markdown export prepared');break;
    case 'help':help();break;
    case 'integrations':integrations();break;
    case 'import':startImport(false);break;
    case 'import-new':startImport(true);break;
    case 'import-info':importInfo(msg);break;
    case 'prompt':
      if(!member(pool(),key))return notice('Configure this model first.');
      anchor.dataset.label??=anchor.getAttribute('aria-label');
      copy(manualPrompt(manualSession(s,db.library,key),key),'Prompt for '+key+' copied',anchor);break;
    case 'settings':settings();break;
  }
}
document.addEventListener('click',e=>{
  const anchor=e.target.closest('button[data-act]');
  const same=anchor&&anchor===popAnchor;
  if(!pop.contains(e.target)||anchor)closePop();
  if(same)return;
  if(e.target===dialog){
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();
  }
  if(e.target===el('shade'))closeSide();
  if(!anchor||anchor.disabled)return;
  handle(anchor.dataset.act,anchor,anchor.dataset.id);
});
document.addEventListener('keydown',e=>{
  if($('dialog.importer[open]')||el('workspace').inert)return;
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!dialog.open){e.preventDefault();searchDialog();return;}
  if(dialog.open)return;
  const panel=panelShortcut(e);
  if(panel&&!directory()){
    e.preventDefault();
    if(!e.repeat)togglePanels(panel);
    return;
  }
  if(editor&&el('synthesis').contains(document.activeElement)&&!e.isComposing){
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
      e.preventDefault();el('draft-save').click();return;
    }
    if(e.key==='Escape'&&editor.draft.preview){
      e.preventDefault();el('draft-edit').click();return;
    }
  }
  if(e.key==='Escape'){
    if(directory()&&!popAnchor){returnToSession();return;}
    if(popAnchor){popAnchor.focus();closePop();}
    else if(el('workspace').classList.contains('show-side'))closeSide();
    else if(expanded)toggleFullView();
    else if(quote){quote=null;save();composer(true);}
  }
  if(popAnchor&&['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();
    const buttons=[...pop.querySelectorAll('button')],idx=buttons.indexOf(document.activeElement);
    buttons[(idx+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length].focus();
  }
});
document.addEventListener('scroll',e=>{if(popAnchor&&e.target.contains?.(popAnchor))closePop();},true);
window.addEventListener('beforeunload',event=>{
 if([...drafts.values()].some(draft=>draft.edited)){
  event.preventDefault();
  event.returnValue=true;
 }
});
window.addEventListener('resize',()=>{closePop();resize();});
narrow.addEventListener('change',()=>{closeSide();sidebar();topbar();});
mobile.addEventListener('change',()=>{expanded=false;hideDoc=!mobile.matches&&split.hidden;draw();});
draw(s.messages.length>4?'end':'top');closeSide();save();


const hub=mountIntegrations({page:el('integrations'),avatar,icon,getSession:()=>s,
 getLibrary:()=>db.library,getAccounts:()=>db.accounts,accountInUse:id=>[db.library,...db.sessions].some(item=>item.team.some(m=>m.accountId===id)),
 notice,returnToSession,change:changeLibrary});
const demoReady=()=>initialTeam().every(agent=>isReady(agent,db.library));
const welcome=mountWelcome({
 duo,demoReady,enter:()=>db.enter,title:()=>s.title+' · Tandem',
 home(){showDirectory(false);closeSide();closePop();closeDialog();$('dialog.importer[open]')?.close();},
 open(){
  showDirectory(directory());
  if(directory())return;
  resize();
  if(!mobile.matches&&!expanded&&!editor)el('input').focus({preventScroll:true});
 },
 begin(text){
  if(text){
   // Only use the advertised pair when both simulations are configured.
   const session=demoReady()?blank():freshSession();
   session.input=text;
   db.sessions.unshift(session);
   switchTo(session);
   if(running)notice('Send your idea when the current round ends.');
   else send();
  }else newSession();
 }
});
