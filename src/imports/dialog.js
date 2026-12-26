import {esc} from '../markup.js';
import {compact} from '../workspace.js';
import {isLink,linkInfo} from './sources.js';
import {markDuplicates,reviewRows,selectedStats,suggestedTitle,maxMessages,maxCharacters} from './session.js';

const countLabel=n=>n.toLocaleString('en-GB')+(n===1?' message':' messages');
const prettyTime=t=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});

const fileTypes='.md,.markdown,.txt,.json,.zip';

export function openImporter({icon,active,available=active.team,preferNew,commit}){
  const roles=['You',...available.map(m=>m.handle)];
  const dialog=document.createElement('dialog');
  dialog.className='wide importer';
  dialog.setAttribute('aria-labelledby','import-title');
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector);
  const field=(label,id,options,selected)=>`<label>${label}<span class="select">
    <select id="${id}">${options.map(([key,value])=>`<option value="${esc(key)}" ${selected===key?'selected':''}>${esc(value)}</option>`).join('')}</select>${icon('ChevronDown',16)}</span></label>`;
  let stage='source',paste='',file=null,link=null,worker=null;
  let choices=[],query='',rows=[],chat=null,source={},newSession=preferNew,title='',page=0,excluded=0;
  const perPage=24;
  const close=()=>dialog.close();
  const stopWorker=()=>{worker?.terminate();worker=null;};
  dialog.addEventListener('close',()=>{stopWorker();dialog.remove();},{once:true});
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const b=dialog.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();
  });
  function fail(text){
    const error=$('.import-error');
    error.textContent=text;
    error.hidden=!text;
    if(text)error.scrollIntoView({block:'nearest'});
  }
  function render(heading,content,submit,back,action){
    dialog.innerHTML=`<form>
      <div class="modal-head"><h2 id="import-title">${heading}</h2>
      <button class="iconbtn muted" type="button" id="exit-import" aria-label="Close import">${icon('X',18)}</button></div>
      <div class="modal-body">${content}<p role="alert" class="import-error" hidden></p></div>
      <div class="modal-footer"><span class="import-status"></span><button type="button" class="bordered" id="import-back">${back?'Back':'Cancel'}</button>
      ${submit?`<button type="submit" class="primary" id="import-submit">${submit}</button>`:''}</div>
    </form>`;
    $('#exit-import').onclick=close;
    $('#import-back').onclick=back||close;
    $('form').onsubmit=e=>{e.preventDefault();if(action&&!$('#import-submit')?.disabled)action();};
    if(!dialog.open)dialog.showModal();
    else $('#exit-import').focus({preventScroll:true});
    $('.modal-body').scrollTop=0;
  }
  function sourceView(){
    stopWorker();stage='source';choices=[];excluded=0;query='';rows=[];chat=null;source={};file=null;
    // A chat link can't be read, so the same box then asks for the messages.
    render('Import conversation',`${link?`<p id="import-help">Tandem can’t read chat links. Open the chat, select all and copy, then paste it here.</p>
      <a class="bordered open-chat" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">Open chat${icon('ExternalLink',14)}<span class="sr-only"> (opens in a new tab)</span></a>`:''}
      <textarea id="import-text" rows="8" aria-label="${link?'Copied messages':'Conversation or link'}" ${link?'aria-describedby="import-help"':''}
        placeholder="${link?'Paste the messages':'Paste a conversation or a link'}">${esc(paste)}</textarea>
      ${link?'':`<input type="file" id="upload-chat" accept="${fileTypes}" hidden>
      <button type="button" class="drop" id="choose-file">${icon('FileText',18)}<span>Choose a file or drop it here</span><small>Markdown, TXT, JSON or ZIP</small></button>`}`,
      'Continue',link&&(()=>{link=null;paste='';sourceView();}),read);
    const text=$('#import-text'),submit=$('#import-submit');
    submit.disabled=!paste.trim();
    text.oninput=e=>{
      paste=text.value;submit.disabled=!paste.trim();fail('');
      if(!link&&e.inputType==='insertFromPaste'&&isLink(paste))openLink();
    };
    text.focus({preventScroll:true});
    const zone=$('#choose-file');
    if(!zone)return;
    const upload=$('#upload-chat');
    const take=files=>{
      if(files.length>1){fail('Drop one conversation file at a time.');return;}
      if(files[0]){file=files[0];read();}
    };
    zone.onclick=()=>upload.click();
    upload.onchange=()=>{take(upload.files);upload.value='';};
    zone.ondragover=e=>{e.preventDefault();zone.classList.add('over');};
    zone.ondragleave=()=>zone.classList.remove('over');
    zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');take(e.dataTransfer.files);};
  }
  // True when the pasted link is a chat to copy from, not a file to read.
  function openLink(){
    try{
      const info=linkInfo(paste);
      if(info.kind!=='chat')return false;
      link=info;paste='';sourceView();
      return true;
    }catch(error){fail(error.message);return true;}
  }
  function busy(state){
    const button=$('#import-submit');
    if(!button)return;
    for(const input of dialog.querySelectorAll('.modal-body :is(input,textarea,button,select)'))input.disabled=state;
    button.disabled=state;button.textContent=state?'Reading…':'Continue';
    if(!state)button.disabled=!paste.trim();
  }
  function read(){
    let request;
    try{
      if(file){
        source={kind:'file',label:compact(file.name,95)};
        request={type:'file',file};
        file=null;
      }else if(isLink(paste)){
        if(link){fail('Paste the messages, not the link.');return;}
        if(openLink())return;
        const info=linkInfo(paste);
        source={kind:'link',label:info.host};
        request={type:'link',url:info.url};
      }else{
        source=link?{kind:'share',label:link.host}:{kind:'paste',label:'Pasted text'};
        request={type:'paste',text:paste};
      }
      fail('');busy(true);
      stopWorker();
      worker=new Worker(new URL('./reader.js',import.meta.url),{type:'module'});
      worker.onmessage=({data})=>{
        if(!dialog.open)return;
        if(data.error){busy(false);fail(data.error);return;}
        if(data.skipped!=null)excluded=data.skipped;
        if(data.choices){choices=data.choices;chooseChat();return;}
        if(data.chat){
          chat=data.chat;
          const fallback=link?.provider||'Assistant';
          rows=reviewRows(chat,fallback);
          title=suggestedTitle(chat);
          newSession=preferNew||rows.length>1;
          page=0;
          markDuplicates(rows,newSession?null:active);
          review();
        }
      };
      worker.onerror=()=>{busy(false);fail('The file reader stopped. Try a smaller file or paste the conversation.');};
      worker.postMessage(request);
    }catch(error){busy(false);fail(error.message);}
  }
  function chooseChat(){
    stage='choose';
    render('Choose a conversation',`<p>${choices.length.toLocaleString('en-GB')} conversations found. Select one to review.${excluded?' Skipped '+excluded+' unreadable or empty conversations.':''}</p>
      <input id="find-chat" type="search" placeholder="Find a conversation by title" aria-label="Find a conversation" value="${esc(query)}">
      <div class="thread-list"></div>`,null,sourceView);
    const list=$('.thread-list');
    function filter(){
      const matches=choices.filter(item=>item.title.toLowerCase().includes(query.trim().toLowerCase()));
      let count=0;
      function show(){
        list.querySelector('.load-more')?.remove();
        const chunk=matches.slice(count,count+40);
        list.insertAdjacentHTML('beforeend',chunk.map(item=>`<button type="button" class="option" data-index="${item.index}">
          ${icon('MessageSquare',17)}<span>${esc(item.title)}<small>${esc(item.type)} · ${countLabel(item.count)}${item.time?' · '+prettyTime(item.time):''}</small></span>${icon('ChevronRight',16)}</button>`).join(''));
        count+=chunk.length;
        if(count<matches.length)list.insertAdjacentHTML('beforeend','<button type="button" class="basic load-more">Show more</button>');
      }
      list.innerHTML=matches.length?'':'<p>No matching conversations</p>';show();
      list.onclick=e=>{
        const button=e.target.closest('button');
        if(!button)return;
        if(button.matches('.load-more')){show();return;}
        if(stage==='choose')worker.postMessage({type:'choose',index:Number(button.dataset.index)});
      };
    }
    $('#find-chat').oninput=e=>{query=e.target.value;filter();};
    filter();$('#find-chat').focus();
  }

  function review(){
    stage='review';
    const notes=[];
    if(chat.branch)notes.push(chat.inferred?'Showing the most recent branch. No active branch was specified.':'Only the active conversation branch is included.');
    if(chat.skipped)notes.push('Skipped '+chat.skipped+' non-chat or empty records.');
    if(excluded)notes.push('Skipped '+excluded+' empty or unreadable conversations.');
    const missing=chat.messages.filter(m=>!m.author).length;
    const bulkSpeaker=missing>1&&!link?.provider
      ?field('Unlabelled replies','bulk-speaker',['Assistant',...roles].map(name=>[name,name]),'Assistant'):'';
    const destinations=[['new','New session'],['append','Add to '+compact(active.title,36)]];
    render('Review import',`<div class="source-summary">${icon('FileText',17)}
      <span class="truncate">${esc(source.label)}</span><b>${countLabel(rows.length)}</b></div>
      <div class="destination">
        ${field('Destination','import-destination',destinations,newSession?'new':'append')}
        <label id="title-box">Session title<input id="import-title-field" maxlength="100" value="${esc(title)}"></label>
      </div>
      ${notes.length?`<p class="support">${esc(notes.join(' '))}</p>`:''}
      ${bulkSpeaker}
      <div class="review-tools" ${rows.length===1?'hidden':''}><strong>Messages</strong>
        <button type="button" class="basic" id="all">Select all</button>
        <button type="button" class="basic" id="none">Clear</button></div>
      <p class="support" id="duplicates" hidden></p>
      <div class="review-list"></div>
      <div id="pages"></div>`,
      'Import',choices.length?chooseChat:sourceView,finish);
    const bulk=$('#bulk-speaker');
    if(bulk)bulk.onchange=()=>{
      rows.forEach((row,i)=>{
        if(!chat.messages[i].author&&!row.corrected)row.author=bulk.value;
      });
      markDuplicates(rows,newSession?null:active);paintReview();
    };
    $('#import-destination').onchange=e=>{
      newSession=e.target.value==='new';
      markDuplicates(rows,newSession?null:active);paintReview();
    };
    $('#import-title-field').oninput=e=>{title=e.target.value;counts();};
    for(const key of ['all','none'])$('#'+key).onclick=()=>{
      rows.forEach(row=>{row.chosen=key==='all';row.automatic=false;});paintReview();
    };
    paintReview();
  }
  function counts(){
    const {count,characters,duplicates}=selectedStats(rows);
    const over=count>maxMessages||characters>maxCharacters;
    $('.import-status').textContent=rows.length===1?'':count.toLocaleString('en-GB')+' of '+rows.length.toLocaleString('en-GB')+' selected';
    $('#import-submit').disabled=!count||over||(newSession&&!title.trim());
    const note=$('#duplicates');
    note.hidden=!duplicates;
    note.textContent=rows.length===1?'Already in this session. Tick the box to import again.':duplicates+' already in this session. Tick to include again.';
    const warning=$('.import-error');
    warning.hidden=!over;
    warning.textContent=over?'Choose up to 1,000 messages and 800,000 characters.':'';
  }
  function paintReview(){
    $('#title-box').hidden=!newSession;
    $('.destination').classList.toggle('append',!newSession);
    const start=page*perPage;
    const list=$('.review-list');
    list.innerHTML=rows.slice(start,start+perPage).map((row,i)=>{
      const n=i+start;
      const speakers=[...new Set([...roles,chat.messages[n].author,row.author,'Assistant'].filter(Boolean))];
      return `<article data-index="${n}" class="review-turn ${row.chosen?'':'omitted'}">
        <div class="review-by">
          <input type="checkbox" ${rows.length===1&&!row.duplicate&&row.chosen?'hidden':''} aria-label="Include message ${n+1}" ${row.chosen?'checked':''}>
          ${!chat.messages[n].author&&!link?.provider&&rows.length===1?'<label for="speaker-1">Who wrote this?</label>':''}
          <span class="select"><select id="speaker-${n+1}" aria-label="Speaker for message ${n+1}">
            ${speakers.map(w=>`<option ${row.author===w?'selected':''}>${esc(w)}</option>`).join('')}
          </select>${icon('ChevronDown',14)}</span>
          ${row.duplicate&&rows.length>1?'<small class="match">Match</small>':''}
          ${row.time?`<time>${prettyTime(row.time)}</time>`:''}
          <button type="button" class="iconbtn edit-turn" title="Edit message ${n+1}" aria-label="Edit message ${n+1}">${icon('Pencil',15)}</button>
        </div>
        ${row.model||row.simulated?`<small>${esc([row.model,row.simulated?'Simulated at source':''].filter(Boolean).join(' · '))}</small>`:''}
        <div class="turn-text">${esc(row.text)}</div>
      </article>`;
    }).join('');
    for(const card of list.querySelectorAll('.review-turn')){
      const index=Number(card.dataset.index),row=rows[index];
      card.querySelector('[type="checkbox"]').onchange=e=>{
        row.chosen=e.target.checked;row.automatic=false;
        card.classList.toggle('omitted',!row.chosen);counts();
      };
      card.querySelector('select').onchange=e=>{
        row.author=e.target.value;row.corrected=true;row.model='';row.automatic=true;
        markDuplicates(rows,newSession?null:active);paintReview();
      };
      card.querySelector('.edit-turn').onclick=()=>{
        const editor=card.querySelector('textarea');
        if(editor){
          if(!editor.value.trim()){editor.focus();return;}
          markDuplicates(rows,newSession?null:active);paintReview();return;
        }
        const node=card.querySelector('.turn-text');
        const input=document.createElement('textarea');
        input.value=row.text;input.rows=5;
        input.setAttribute('aria-label','Text for message '+(index+1));
        input.oninput=()=>{row.text=input.value;counts();};
        node.replaceWith(input);
        card.querySelector('.edit-turn').innerHTML=icon('Check',16);
        card.querySelector('.edit-turn').title='Done editing message '+(index+1);
        card.querySelector('.edit-turn').setAttribute('aria-label',card.querySelector('.edit-turn').title);
        input.focus();
      };
    }
    const pagination=$('#pages');
    pagination.hidden=rows.length<=perPage;
    if(!pagination.hidden){
      pagination.innerHTML=`<button type="button" class="basic" ${page===0?'disabled':''}>Previous</button>
        <span>${page+1} of ${Math.ceil(rows.length/perPage)}</span>
        <button type="button" class="basic" ${start+perPage>=rows.length?'disabled':''}>Next</button>`;
      [...pagination.querySelectorAll('button')].forEach((button,i)=>button.onclick=()=>{
        page+=i?1:-1;paintReview();$('.review-tools').scrollIntoView({block:'start'});
      });
    }
    counts();
  }
  function finish(){
    try{
      commit({target:newSession?null:active,title,rows,source:{...source,type:chat.type}});
      close();
    }catch(error){fail(error.message);}
  }
  sourceView();
}
