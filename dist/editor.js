import {coverMarkup,renderDocument} from './markup.js';
import {consolidate,dirty,latest,snapshot} from './workspace.js';

// Keep edits separate from saved versions. Both generated options use the
// conversation as it stood when the user started the review.
export function startDraft(session,generate=false,position=0){
  const version=latest(session);
  const initial=version?.text??'# '+(session.title==='New session'?session.context.format:session.title)+'\n\n';
  const offerSources=generate&&!!version;
  const extend=offerSources&&(dirty(session)||version.tag!=='Initial synthesis');
  const page=(text,position=0)=>({text,initial:text,position,selection:[0,0]});
  const pages=offerSources?
    [page(consolidate(session,true),dirty(session)?1:0),page(consolidate(session,false))]:
    [generate?page(consolidate(session,false)):page(initial,position)];
  if(!version&&!generate)pages[0].selection=[initial.length,initial.length];
  return {
    generate,version:version?.number,preview:false,pages,index:offerSources&&!extend?1:0,
    base:generate?{at:session.messages.length,context:JSON.stringify(session.context)}:
      {at:version?.at??0,context:version?.context??JSON.stringify(session.context)},
    get page(){return this.pages[this.index];},
    get edited(){return this.pages.some(p=>p.text!==p.initial);}
  };
}

export function saveDraft(session,draft,persist){
  const text=draft.page.text.trim();
  if(!text)return false;
  const previous=latest(session);
  if(text===previous?.text&&(!draft.generate||
    (previous.at===draft.base.at&&previous.context===draft.base.context)))return true;
  const updated=session.updated;
  snapshot(session,text,draft.generate?'Simulated synthesis':'Manual edit',draft.base);
  if(persist())return true;
  session.versions.pop();
  session.updated=updated;
  return false;
}

export function readPosition(element){
  const range=element.scrollHeight-element.clientHeight;
  return range>0?Math.max(0,Math.min(1,element.scrollTop/range)):0;
}
export function restorePosition(element,position){
  element.scrollTop=position*Math.max(0,element.scrollHeight-element.clientHeight);
}

export function mountEditor({panel,draft,session,icon,button,select,onSave,onCancel}){
  const source=draft.pages.length>1?select('Source','source',
    ['Add new input to this draft','Rebuild from the full conversation'],''):'';
  const saveLabel=draft.generate?'Save synthesis':'Save changes';
  panel.innerHTML=`
    <header class="toolbar draft-bar">
      <div class="draft-title">${icon('Sparkles',19,'accent')}<h2>Synthesis</h2>${draft.version?`<span class="version">v${draft.version}</span>`:''}</div>
      <div class="view-switch" role="group" aria-label="Draft view">
        <button type="button" id="draft-edit" aria-controls="draft-text">${icon('Pencil',15)}Edit</button>
        <button type="button" id="draft-preview" aria-controls="draft-rendered">${icon('Eye',16)}Preview</button>
      </div>
      <div class="draft-actions">
        ${button('expand','Maximize2','Full view','muted expand',17)}
        ${button('close-doc','X','Close synthesis','muted',19)}
      </div>
    </header>
    ${draft.generate?`<div class="draft-source"><span>${icon('FlaskConical',15)}Simulated draft</span>${source}</div>`:''}
    <div id="doc-body" tabindex="-1">
      <div id="draft-writing" class="paper">${coverMarkup(session)}
        <textarea id="draft-text" aria-label="Draft" spellcheck="true" aria-describedby="draft-hint"
          placeholder="Start writing your synthesis…" rows="1"></textarea>
      </div>
      <section id="draft-rendered" class="paper" aria-label="Synthesis preview" hidden></section>
    </div>
    <footer class="draft-foot">
      <div class="draft-details">
        <span id="draft-count"></span>
        <span id="draft-status" role="status"></span>
        <span class="sr-only" id="draft-hint">Use # for the title, ## for headings, - for lists and **bold** for emphasis.</span>
      </div>
      <button type="button" class="basic" id="draft-cancel">Cancel</button>
      <button type="button" class="primary" id="draft-save" aria-keyshortcuts="Control+S Meta+S">${saveLabel}</button>
    </footer>`;

  const $=selector=>panel.querySelector(selector);
  const body=$('#doc-body'),input=$('#draft-text'),writing=$('#draft-writing'),preview=$('#draft-rendered');
  const editButton=$('#draft-edit'),previewButton=$('#draft-preview'),submit=$('#draft-save');
  const picker=$('[name="source"]'),expand=$('[data-act="expand"]');
  const nativeSizing=CSS.supports('field-sizing','content');
  function fit(){
    if(nativeSizing||!input.clientWidth)return;
    input.style.height='auto';
    input.style.height=input.scrollHeight+'px';
  }
  // Only the page scrolls, including in browsers without field-sizing.
  const observer=nativeSizing?null:new ResizeObserver(fit);
  observer?.observe(body);
  function updateStatus(){
    const text=draft.page.text;
    const words=(text.match(/[^\s#*\x60-]\S*/gu)||[]).length;
    $('#draft-count').textContent=words.toLocaleString('en-GB')+(words===1?' word':' words');
    const status=draft.edited?'Unsaved changes':'';
    if($('#draft-status').textContent!==status)$('#draft-status').textContent=status;
    submit.disabled=!text.trim();
  }
  function remember(){
    if(body.clientHeight)draft.page.position=readPosition(body);
    draft.page.selection=[input.selectionStart,input.selectionEnd];
  }
  function show(focus){
    const page=draft.page;
    if(input.value!==page.text)input.value=page.text;
    editButton.setAttribute('aria-pressed',String(!draft.preview));
    previewButton.setAttribute('aria-pressed',String(draft.preview));
    writing.hidden=draft.preview;
    preview.hidden=!draft.preview;
    body.tabIndex=draft.preview?0:-1;
    if(draft.preview){
      preview.innerHTML=page.text.trim()?renderDocument(page.text,session):
        '<p class="empty-preview">Start writing in Edit to see your draft here.</p>';
      if(focus)body.focus({preventScroll:true});
    }else{
      fit();
      input.setSelectionRange(...page.selection);
      if(focus)input.focus({preventScroll:true});
    }
    updateStatus();
    restorePosition(body,page.position);
  }
  function switchView(preview){
    if(draft.preview===preview)return;
    remember();
    draft.preview=preview;
    show(true);
  }
  if(picker){
    picker.selectedIndex=draft.index;
    picker.onchange=()=>{
      remember();
      draft.index=picker.selectedIndex;
      show(false);
    };
  }
  editButton.onclick=()=>switchView(false);
  previewButton.onclick=()=>switchView(true);
  input.oninput=()=>{
    draft.page.text=input.value;
    fit();
    updateStatus();
  };
  $('#draft-cancel').onclick=onCancel;
  submit.onclick=()=>{remember();onSave();};
  show(true);
  return {
    draft,
    sync(expanded){
      const label=expanded?'Exit full view':'Full view';
      if(expand.title!==label){
        expand.title=label;
        expand.setAttribute('aria-label',label);
        expand.innerHTML=icon(expanded?'Minimize2':'Maximize2',17);
      }
      fit();
    },
    append(note){
      draft.page.text=draft.page.text.trimEnd()+note;
      draft.page.position=1;
      draft.page.selection=[draft.page.text.length,draft.page.text.length];
      show(true);
    },
    destroy(){remember();observer?.disconnect();}
  };
}
