import test from 'node:test';
import assert from 'node:assert/strict';
import {renderDocument} from '../dist/markup.js';

test('The saved panel and preview render identical text and formatting',()=>{
 const session={title:'Example',cover:true};
 const text='  # A new title\n\n## Priorities\n**Launch** this month.\n- Edit\n- Review\n\nNext steps.  ';
 const preview=renderDocument(text,session);
 const editAction='<button>Edit</button>';
 assert.equal(renderDocument(text.trim(),session,editAction).replace(editAction,''),preview);
 assert.match(preview,/<img class="cover"/);
 assert.match(preview,/<h1>A new title<\/h1>/);
 assert.match(preview,/<h3>Priorities<\/h3>/);
 assert.match(preview,/<strong>Launch<\/strong>/);
 assert.match(preview,/<ul><li>Edit<\/li><li>Review<\/li><\/ul><p>Next steps.<\/p>/);
});
test('Untitled drafts use the session title without adding a cover',()=>{
 const html=renderDocument('A working draft',{title:'Shared notes'});
 assert.match(html,/<h1>Shared notes<\/h1>/);
 assert.match(html,/<p>A working draft<\/p>/);
 assert.doesNotMatch(html,/<img/);
});
test('Typed HTML stays visible as text in the title and body',()=>{
 const html=renderDocument('# <b>Chapters</b>\n**<img src=x>**\n- <script>test</script>',{title:'Example'});
 assert.doesNotMatch(html,/<(?:b|img|script)\b/);
 assert.ok(html.includes('&lt;img src=x&gt;'));
 assert.ok(html.includes('&lt;script&gt;test&lt;/script&gt;'));
});
