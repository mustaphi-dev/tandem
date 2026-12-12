import test from 'node:test';
import assert from 'node:assert/strict';
import {startDraft,saveDraft,readPosition,restorePosition} from '../dist/editor.js';
import {initialData,blank,dirty,add,latest} from '../dist/workspace.js';
import {renderDocument} from '../dist/markup.js';

test('Long drafts preview without changing history and save as a single version',()=>{
  const session=initialData().sessions[0],previous=latest(session);
  const draft=startDraft(session);
  draft.page.text+='\n\n'+Array.from({length:70},(_,i)=>'## Chapter '+(i+1)+'\n\n**Review** this section.').join('\n\n');
  const preview=renderDocument(draft.page.text,session);
  assert.ok(draft.edited);
  assert.match(preview,/<h3>Chapter 70<\/h3>/);
  assert.equal(latest(session),previous);
  assert.ok(saveDraft(session,draft,()=>true));
  assert.equal(latest(session).number,previous.number+1);
  assert.equal(renderDocument(latest(session).text,session),preview);
  assert.ok(saveDraft(session,startDraft(session),()=>assert.fail('Unchanged draft should not write')));
});
test('Blank text and failed saves leave the session and edit intact',()=>{
  const session=blank(),before=structuredClone(session),draft=startDraft(session);
  draft.page.text='   ';
  assert.equal(saveDraft(session,draft,()=>true),false);
  draft.page.text='# First draft';
  assert.equal(saveDraft(session,draft,()=>false),false);
  assert.deepEqual(session,before);
  assert.equal(draft.page.text,'# First draft');
});
test('Review alternatives retain separate changes and later replies remain pending',()=>{
  const session=initialData().sessions[0];
  add(session,'You','Include a deadline.');
  const draft=startDraft(session,true);
  draft.page.text+=' Edited extension';
  draft.index=1;
  assert.doesNotMatch(draft.page.text,/Edited extension/);
  draft.index=0;
  add(session,'Claude','Consider a fallback date.');
  assert.ok(saveDraft(session,draft,()=>true));
  assert.match(latest(session).text,/Edited extension$/);
  assert.ok(dirty(session));
});
test('Reading position scales with page length and safely handles short drafts',()=>{
  const body={scrollTop:500,clientHeight:600,scrollHeight:1600};
  const position=readPosition(body);
  body.scrollHeight=3600;
  restorePosition(body,position);
  assert.equal(body.scrollTop,1500);
  body.scrollHeight=600;
  assert.equal(readPosition(body),0);
});
