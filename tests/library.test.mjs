import test from 'node:test';
import assert from 'node:assert/strict';
import {addMember,memberNames,removeMember,route,candidates} from '../dist/models.js';
import {add,blank,freshSession,role,simulate,manualPrompt} from '../dist/workspace.js';
import {prepareWorkspace,availableModels,attachNamed,selectModels,manualSession} from '../dist/library.js';
import {panelShortcut,panelKeys,panelState} from '../dist/shortcuts.js';
import {helpContent} from '../dist/panels.js';

function fixture(){
  const original=blank(),fresh=freshSession();
  const db={sessions:[original,fresh]};
  prepareWorkspace(db);
  const library=db.library;
  addMember(library,{family:'Gemini',handle:'Gemini'},role('Researcher'));
  return {db,library,original,fresh,pool:availableModels(fresh,library)};
}

test('adding to Integrations does not attach or expose another session’s instructions',()=>{
  const {db,library,original,fresh}=fixture();
  assert.deepEqual(memberNames(original),['GPT','Claude']);
  assert.deepEqual(memberNames(library),['GPT','Claude','Gemini']);
  assert.deepEqual(memberNames(fresh),[]);
  original.roles.Claude.task='Classified edits';
  delete db.library;
  prepareWorkspace(db);
  assert.notEqual(db.library.roles.Claude.task,original.roles.Claude.task);
  assert.equal(original.roles.Claude.task,'Classified edits');
  assert.deepEqual(memberNames(fresh),[]);
});

test('selecting multiple profiles, removing the lead and clearing are session-local and survive reload',()=>{
  const {db,library,original,fresh,pool}=fixture();
  selectModels(fresh,pool,['Gemini','GPT','Gemini']);
  assert.deepEqual(route(fresh,'@all begin').keys,['Gemini','GPT']);
  assert.deepEqual(route(fresh,'@GPT review').keys,['GPT']);
  const saved=add(fresh,'Gemini','An original idea');
  fresh.roles.Gemini.task='Prepare test questions';
  selectModels(fresh,availableModels(fresh,library),['GPT']);
  assert.equal(fresh.lead,'GPT');
  assert.equal(fresh.messages[0],saved);
  selectModels(fresh,availableModels(fresh,library),['GPT','Gemini']);
  assert.equal(fresh.roles.Gemini.task,'Prepare test questions');
  assert.notEqual(library.roles.Gemini.task,fresh.roles.Gemini.task);
  assert.deepEqual(memberNames(original),['GPT','Claude']);
  const restored=JSON.parse(JSON.stringify(db));prepareWorkspace(restored);
  assert.deepEqual(memberNames(restored.sessions[1]),['GPT','Gemini']);
  selectModels(fresh,pool,[]);
  prepareWorkspace(db);
  assert.deepEqual(route(fresh,'@all help').keys,[]);
  assert.equal(fresh.messages[0],saved);
  assert.equal(library.team.length,3);
});

test('typed names attach independently of the default audience, @all stays local',()=>{
  const {fresh,pool,library}=fixture();
  fresh.input='@Claude @gemini @Claude start';
  assert.equal(attachNamed(fresh,pool),true);
  assert.deepEqual(memberNames(fresh),['Claude','Gemini']);
  fresh.input='@Grok check this';
  assert.equal(attachNamed(fresh,availableModels(fresh,library)),true);
  assert.deepEqual(simulate(fresh,fresh.input).map(r=>r.author),['Grok']);
  assert.deepEqual(route(fresh,'@all answer').keys,['Claude','Gemini','Grok']);
  assert.deepEqual(route(fresh,'again').keys,['Claude','Gemini','Grok']);
  assert.deepEqual(memberNames(library),['GPT','Claude','Gemini']);
});

test('typing part of a longer handle, quotes in code and email addresses add nobody',()=>{
  const {fresh,pool}=fixture();
  fresh.input='@Gemini';
  assert.equal(attachNamed(fresh,pool,fresh.input.length),false);
  fresh.input='@GeminiX @all team@GPT.com `@Claude`';
  assert.equal(attachNamed(fresh,pool),false);
  fresh.input='@gemini ';
  assert.equal(attachNamed(fresh,pool,fresh.input.length),true);
  assert.equal(attachNamed(fresh,pool),false);
  assert.deepEqual(memberNames(fresh),['Gemini']);
});

test('unchecking a model removes only its draft address and keeps other tags and code',()=>{
 const {original,library}=fixture();
 original.input='@GPT @Claude check `@GPT` with x@GPT.com';
 selectModels(original,availableModels(original,library),['Claude']);
 assert.equal(original.input,'@Claude check `@GPT` with x@GPT.com');
 assert.deepEqual(route(original,original.input).keys,['Claude']);
});

test('separate account handles support autocomplete and explicit opt-in',()=>{
 const {fresh,library}=fixture();
 for(const id of ['work','home'])addMember(library,{family:'GPT',handle:'GPT-'+id,accountId:id,modelId:'openai/test'},role('Engineer'));
 const pool=availableModels(fresh,library);
 assert.deepEqual(candidates(pool,'gpt-').map(x=>x.handle),['GPT-work','GPT-home']);
 fresh.input='@GPT-home brief';
 attachNamed(fresh,pool);
 assert.deepEqual(fresh.team.map(x=>x.accountId),['home']);
 assert.deepEqual(route(fresh,'@all review').keys,['GPT-home']);
 removeMember(library,'GPT-home');
 assert.equal(fresh.team[0].accountId,'home');
});

test('copying a manual prompt never attaches its model',()=>{
 const {fresh,library}=fixture();
 assert.match(manualPrompt(manualSession(fresh,library,'Gemini'),'Gemini'),/Researcher/);
 assert.deepEqual(fresh.team,[]);
});

test('shortcuts toggle the correct panels, including a partially collapsed workspace',()=>{
 assert.deepEqual(panelState('left',true,true),{left:false,right:true});
 assert.deepEqual(panelState('right',true,true),{left:true,right:false});
 for(const state of [[true,true],[false,true],[true,false]])assert.deepEqual(panelState('both',...state),{left:false,right:false});
 assert.deepEqual(panelState('both',false,false),{left:true,right:true});
});
test('shortcuts are discoverable and work with Command or Control, including shifted key symbols',()=>{
 for(const [modifier,prop] of [['⌘','metaKey'],['Ctrl','ctrlKey']]){
   const html=helpContent({icon:()=>'',modifier,enter:true})[0][1];
   for(const {label,digit,panel} of panelKeys){
     const event={[prop]:true,shiftKey:true,code:'Digit'+digit};
     assert.equal(panelShortcut(event),panel);
     for(const extras of [{shiftKey:false},{altKey:true},{isComposing:true},{defaultPrevented:true},{[prop]:false}])
       assert.equal(panelShortcut({...event,...extras}),undefined);
     assert.ok(html.includes(label)&&html.includes('<kbd>'+digit+'</kbd>'));
   }
 }
});
