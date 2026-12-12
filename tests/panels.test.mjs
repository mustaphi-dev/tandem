import test from 'node:test';
import assert from 'node:assert/strict';
import {helpContent} from '../dist/panels.js';
import {blank,manualPrompt} from '../dist/workspace.js';
import {catalogue,addMember} from '../dist/models.js';

const icon=()=>'';
test('Each provider can hand off the current role without sending a request',()=>{
  const session=blank();
  for(const {family} of catalogue){
    if(!session.roles[family])addMember(session,{handle:family,family},{name:'Editor',task:'Review for '+family});
    assert.ok(manualPrompt(session,family).includes(session.roles[family].task));
  }
  assert.match(helpContent({icon,enter:true,modifier:'Ctrl'})[1][1],/@all/);
});

test('Shortcuts use the current Send with Enter preference and platform modifier',()=>{
  for(const modifier of ['Ctrl','⌘']){
    for(const enter of [true,false]){
      const [[,shortcuts],[,guide]]=helpContent({icon,modifier,enter});
      const send=shortcuts.split('Send message')[1].split('</span>')[0];
      assert.equal(send.includes(modifier),!enter);
      assert.ok(send.includes('<kbd>Enter</kbd>'));
      assert.ok(shortcuts.includes('<kbd>'+modifier+'</kbd><kbd>S</kbd>'));
      assert.doesNotMatch(guide,/<kbd>/);
    }
  }
});
