import {esc} from '../markup.js';
import {compact} from '../workspace.js';
import {linkInfo} from './sources.js';
import {markDuplicates,reviewRows,selectedStats,suggestedTitle,maxMessages,maxCharacters} from './session.js';

const sample=`# Planning a group trip

You: What should our trip planner do before anyone books a ticket?

ChatGPT: Give everyone a vote on the destination and dates. Let the organiser set a deadline.

You: How do we handle a tie?

Claude: Collect each person’s second choice and use it to break ties. Show the result before moving to the itinerary.`;

const tabs=[['paste','ClipboardPaste','Paste'],['file','FileText','File'],['link','Link2','Link']];
const countLabel=n=>n.toLocaleString('en-GB')+(n===1?' message':' messages');
const prettyTime=t=>new Date(t).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
const sizeLabel=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';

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
  let tab='paste',stage='source',paste='',example=false,file=null,url='',sharedText='',worker=null;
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
      <div class="modal-head"><h2 id="import-title">${icon('FileInput',21,'accent')}${heading}</h2>
      <button class="iconbtn muted" type="button" id="exit-import" aria-label="Close import">${icon('X',20)}</button></div>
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
    stopWorker();stage='source';choices=[];excluded=0;query='';rows=[];chat=null;source={};
    const body=tab==='paste'?`<div class="labels"><label for="import-text">Conversation or single reply</label>
      <button type="button" class="example" id="example">Try example</button></div>
      <textarea id="import-text" aria-label="Conversation or single reply" rows="7" placeholder="Paste a reply or a whole conversation…">${esc(paste)}</textarea>`:
      tab==='file'?`<input type="file" id="upload-chat" accept="${fileTypes}" hidden>
      <button type="button" class="drop" id="choose-file"></button>
      <p class="support">Up to 64 MB of text. Only conversations are read from ZIP exports.</p>
      <div class="export-guides"><span>Export guides</span>
        <a href="https://help.openai.com/en/articles/7260999-exporting-your-chatgpt-history-and-data" target="_blank" rel="noreferrer">ChatGPT ${icon('ExternalLink',13)}</a>
        <a href="https://support.claude.com/en/articles/9450526-export-your-claude-data" target="_blank" rel="noreferrer">Claude ${icon('ExternalLink',13)}</a>
      </div>`:
      `<label>Shared chat or direct file link<input id="import-url" type="url" placeholder="https://…" value="${esc(url)}" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
      <div class="share-instructions" id="share-box" hidden></div>
      <p id="url-guide" class="support">Use a ChatGPT or Claude share link, or a direct link to a text, Markdown or JSON file.</p>`;
    render('Import conversation',`<div class="import-tabs" role="group" aria-label="Import method">${tabs.map(([id,ic,label])=>`<button type="button" aria-pressed="${tab===id}" data-tab="${id}">${icon(ic,17)}${label}</button>`).join('')}</div>
      <div class="source-content">${body}</div>
      <div class="import-private">${icon('Info',15)}<span>${tab==='link'?'Direct file links contact the file host.':'Selected messages are saved to your workspace.'}</span></div>`,
      'Review messages',null,read);
    for(const button of dialog.querySelectorAll('[data-tab]')){
      button.onclick=()=>{if(tab!==button.dataset.tab){tab=button.dataset.tab;sourceView();$('[data-tab="'+tab+'"]').focus();}};
    }
    if(tab==='paste'){
      const text=$('#import-text');
      const changed=()=>{paste=text.value;$('#example').hidden=!!paste.trim();fail('');};
      text.oninput=()=>{example=false;changed();};
      $('#example').onclick=()=>{text.value=sample;example=true;changed();text.focus();text.scrollTop=0;};
      changed();
    }else if(tab==='file'){
      const upload=$('#upload-chat'),zone=$('#choose-file');
      const showFile=()=>{
        zone.innerHTML=file?`<span>${icon('FileText',23)}</span><strong>${esc(file.name)}</strong><small>${sizeLabel(file.size)} · Choose another file</small>`:
          `<span>${icon('FileInput',23)}</span><strong>Choose a file or drop it here</strong><small>Markdown, TXT, JSON or ZIP</small>`;
      };
      showFile();
      zone.onclick=()=>upload.click();
      upload.onchange=()=>{if(upload.files[0]){file=upload.files[0];showFile();fail('');}};
      zone.ondragover=e=>{e.preventDefault();zone.classList.add('over');};
      zone.ondragleave=()=>zone.classList.remove('over');
      zone.ondrop=e=>{
        e.preventDefault();zone.classList.remove('over');
        if(e.dataTransfer.files.length!==1){fail('Drop one conversation file at a time.');return;}
        file=e.dataTransfer.files[0];showFile();fail('');
      };
    }else{
      $('#import-url').oninput=e=>{
        if(url!==e.target.value.trim())sharedText='';
        url=e.target.value.trim();showLink();fail('');
      };
      showLink();
    }
  }
  function showLink(){
    let info;
    try{info=linkInfo(url);}catch{}
    const box=$('#share-box'),shared=info?.kind==='share';
    box.hidden=!shared;$('#url-guide').hidden=shared;$('.import-private').hidden=shared;
    if(!shared){box.innerHTML='';return;}
    const label=info.provider==='GPT'?'ChatGPT':'Claude';
    box.innerHTML=`<div class="labels"><strong>${label} shared chat</strong>
      <a href="${esc(info.url)}" target="_blank" rel="noopener noreferrer">Open source ${icon('ExternalLink',14)}</a></div>
      <p class="support">Paste the messages below. Tandem keeps the link as a reference.</p>
      <label>Conversation text<textarea id="shared-text" rows="5" placeholder="Paste the messages from ${label} here">${esc(sharedText)}</textarea></label>`;
    $('#shared-text').oninput=e=>{sharedText=e.target.value;fail('');};
  }
  function busy(state){
    const button=$('#import-submit');
    if(!button)return;
    for(const input of dialog.querySelectorAll('.modal-body :is(input,textarea,button,select)'))input.disabled=state;
    button.disabled=state;button.textContent=state?'Reading…':'Review messages';
  }
  function read(){
    let request;
    try{
      if(tab==='paste'&&/^https?:\/\/\S+$/i.test(paste.trim())){
        tab='link';url=paste.trim();paste='';sourceView();return;
      }
      if(tab==='link'){
        const info=linkInfo(url);
        if(info.kind==='share'){
          if(!sharedText.trim()||/^https?:\/\/\S+$/i.test(sharedText.trim()))throw new Error('Copy the conversation text from the shared page and paste it below the link.');
          source={kind:'share',label:info.provider==='GPT'?'ChatGPT shared chat':'Claude shared chat',url:info.url};
          request={type:'paste',text:sharedText};
        }else{
          source={kind:'link',label:info.host};
          request={type:'link',url:info.url};
        }
      }else if(tab==='file'){
        if(!file)throw new Error('Choose a conversation file first.');
        source={kind:'file',label:compact(file.name,95)};
        request={type:'file',file};
      }else{
        if(!paste.trim())throw new Error('Paste your conversation or choose Try example.');
        source={kind:'paste',label:example?'Example conversation':'Pasted text'};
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
          const fallback=source.kind==='share'?linkInfo(source.url).provider:'Assistant';
          rows=reviewRows(chat,fallback);
          if(example&&source.kind==='paste')for(const row of rows)row.simulated=row.author!=='You';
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
    const bulkSpeaker=missing>1&&source.kind!=='share'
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
          ${!chat.messages[n].author&&source.kind!=='share'&&rows.length===1?'<label for="speaker-1">Who wrote this?</label>':''}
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
