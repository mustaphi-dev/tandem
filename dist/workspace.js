import {defaults,initialTeam,memberNames,member,all,route} from './models.js';
// Preserve the original starter pair for existing examples.
export const models=defaults;
export const other=a=>models.find(name=>name!==a);
export const id=()=>crypto.randomUUID();
export const compact=(txt,n=90)=>{
  const t=String(txt).replace(/\s+/g,' ').replace(/\*\*/g,'').trim();
  return t.length>n?t.slice(0,n-1).trimEnd()+'…':t;
};
export const modes={
 'Co-create':['Workflow','Propose an idea, build on it and refine it together.'],
 'Parallel':['Split','Explore the brief from independent perspectives.'],
 'Critique':['ScanEye','Draft a proposal, challenge it and address the main risk.'],
 'Handoff':['GitMerge','Pass each contribution to the next model.']
};
export const roles={
 'Product strategist':'Prioritise features, set the scope and define success.',
 'UX designer':'Design the user journey and remove friction.',
 'Engineer':'Plan the architecture and identify technical trade-offs.',
 'Researcher':'Identify assumptions and design a test to validate them.',
 'Critic':'Find weak points and suggest a practical fix.',
 'Copywriter':'Write concise, audience-specific copy with a clear action.',
 'Project manager':'Break work into milestones, owners and deadlines.',
 'Growth lead':'Develop acquisition and retention experiments.',
 'Editor':'Improve the structure, tone and clarity of the draft.'
};
export const formats=['Product brief','Action plan','Technical spec','Decision memo','Creative brief','Research plan','Outline','Custom'];
export const role=name=>({name,task:roles[name]});
export function blank(source){
  return {id:id(),title:'New session',updated:Date.now(),mode:'Co-create',lead:source?.lead??'GPT',target:all,team:source?structuredClone(source.team):initialTeam(),input:'',
    roles:source?structuredClone(source.roles):{GPT:role('Product strategist'),Claude:role('UX designer')},
    context:{brief:'',audience:'',constraints:'',format:'Product brief'},messages:[],versions:[]};
}
export const freshSession=()=>blank({lead:'',team:[],roles:{}});
export function add(s,author,text,extra={}){
  const m={id:id(),author,text,role:s.roles[author]?.name,time:Date.now(),...extra};
  s.messages.push(m);s.updated=Date.now();return m;
}
export const latest=s=>s.versions.at(-1);
export const dirty=s=>!!latest(s)&&(latest(s).at!==s.messages.length||latest(s).context!==JSON.stringify(s.context));
export function snapshot(s,text,tag,base={at:s.messages.length,context:JSON.stringify(s.context)}){
  const v={text:text.trim(),tag,at:base.at,context:base.context,number:s.versions.length+1,time:Date.now()};
  s.versions.push(v);s.updated=v.time;return v;
}
export function titleFrom(text){
  const t=text.replace(/^(?:please |help me |can you |i want to |i’m building |we need to |build |write |make |create |design |a |an |the )+/i,'').split(/[.!?\n]| that | where | with /i)[0].trim()||text;
  return compact(t[0].toUpperCase()+t.slice(1),45);
}
// A first step, refinement and validation test for each topic.
const ideas=[
 [/moneti[sz]|business model|pric[ie]|revenue|charge|paid tier|profit/i,'Keep the first useful outcome free. Offer paid history and exports for repeat use.','Explain the upgrade at the point of a second use and keep the original result accessible.','Show a pricing preview to ten returning users and count requests to join the paid pilot.'],
 [/privacy|data protection|security/i,'Collect only essential fields. Set a retention period and allow deletion.','Preview exactly what will be shared before asking for consent. Give the owner a way to revoke access.','Revoke a test invitation and confirm the original link no longer works.'],
 [/roadmap|timeline|milestone|sprint|deadline|week[s]?\b/i,'Spend the first quarter on a working prototype, the middle half on implementation and the rest on testing.','Review the prototype with a user before implementation. Cut the lowest priority feature if they get stuck.','Reserve the final day for an end-to-end rehearsal and a rollback check.'],
 [/onboard|sign.up|first.time/i,'Open with a working example and one highlighted action. Let people try it before requesting details.','Move sign-up to the first save and preserve progress if someone leaves that screen.','Compare the percentage reaching a useful outcome before and after moving sign-up.'],
 [/launch|acquisition|go.to.market|growth/i,'Invite a small pilot group from one relevant community. Share a short walkthrough with a single invitation.','Offer a shareable example so pilot users can invite a peer after their first success.','Compare activations from invitations and the original community post.'],
 [/offline|no internet/i,'Keep a local copy of the latest work and queue changes offline.','Show the last sync time. Offer a side-by-side choice if two edits conflict.','Edit on two disconnected devices, reconnect both and check for lost changes.'],
 [/accessibil|disabilit|inclusive/i,'Make the main flow usable with only a keyboard. Use explicit labels and announce progress to screen readers.','Keep the same reading order at high zoom. Provide text descriptions for actions represented by colour or icons.','Complete a full session with a keyboard and a screen reader, including recovery from an invalid input.'],
 [/competi|differentiat|positioning/i,'Compare the product with the method people use today. Pick one task that currently forces them to switch tools.','Show that task end to end in a one-minute demo. Highlight what the user can keep, edit and export.','Give five target users the same job in both workflows and ask which result they would reuse.'],
 [/risk|weakness|assumption|fail/i,'List what has to be true for a first-time user to return. Rank each assumption by the cost of getting it wrong.','Test the most expensive assumption manually before building an integration. Offer an alternative path when it fails.','Ask five users to come back voluntarily within a week. Interview anyone who stops halfway.'],
 [/metric|kpi|measure|track success/i,'Make the first completed outcome the activation event. Count it once per project.','Separate people who try the feature once from those who repeat it unprompted in the following week.','Review completion, time to first outcome and seven-day return rate together before expanding the pilot.'],
 [/trips?|travel|itinerar|destination|holiday|roam\b/i,'Put dates and destinations on one shared ballot. Give the organiser a shortlist when votes close.','Let guests rank their top two options from a link. Flag ties for the organiser.','Check whether three people vote on a trip within 24 hours.'],
 [/\b(ai|gpt|claude|llm|agents?|models?|chatbot|copilot)\b/i,'Give each model a section to own and let everyone refer to the same brief.','Let the user accept individual changes beside the draft without replacing their own writing.','Compare the team’s draft with a solo draft. Track time spent and suggestions retained.'],
 [/football|sport|soccer|scout|player|athlete/i,'Build a shortlist for one position. Put match minutes, skills and evidence clips on a player profile.','Offer side-by-side comparisons with each rating linked to a match clip. Flag missing evidence.','Ask three scouts to shortlist two players each and explain their picks.'],
 [/budget|subscription|money|financ|expense|spending|payment/i,'Show upcoming costs and the balance left after each payment. Make recurring items easy to change.','Highlight the first projected shortfall on a calendar and offer a reminder before it happens.','Ask five users to spot their next shortfall in a sample month and check their answers.'],
 [/habit|fitness|wellness|workout|exercise|gym|running/i,'Start with one daily goal, a one-tap check-in and a weekly recap.','Let people choose a lighter goal on busy days and resume after a missed day without resetting progress.','Count how many people record progress on three different days in the first week.'],
 [/meal|food|recipe|kitchen|restaurant|grocery/i,'Suggest three meals based on available ingredients, budget and preparation time. Combine them into a shopping list.','Offer substitutions and flag over-budget items before confirmation.','Ask five people to plan three meals within their own budget and record unaided completions.'],
 [/study|student|educat|learn|tutor|school|lesson|revision|course/i,'Use one diagnostic question to identify a skill gap and set a practice task.','Show a worked example after the first attempt, then let learners retry with a fresh question.','Compare unaided performance before practice and one week later.'],
 [/rota|shift|staff|schedule/i,'Match availability to required coverage for a week and total each person’s hours.','Highlight uncovered shifts and conflicting assignments before manager approval.','Compare unfilled hours and manual corrections with a past week.'],
 [/api\b|architect|backend|database|software|deploy/i,'Define one request contract with a job ID, explicit states and clear failure cases.','Keep retries safe with an idempotency key. Save failures for review.','Repeat a timed-out request and verify that exactly one job is created.'],
 [/video|podcast|animation|creator|audio|studio/i,'Turn a rough idea into one editable scene with a script, timing and visual cues.','Offer a short preview and let the creator replay just the edited segment.','Observe three creators making their first clip. Record where they need help.'],
 [/marketplace|rental|shop|seller|vendor/i,'Launch in one city with one category and a simple reservation request.','Show availability and total cost up front. Offer sellers a single accept or decline action.','Count requests receiving a useful reply within one day.'],
 [/research|paper|study|experiment|thesis/i,'Define a falsifiable question, one baseline and a primary outcome before collecting data.','Reserve an evaluation sample. Report variation across subgroups and inspect baseline errors.','Repeat the comparison on unseen data and report uncertainty.'],
 [/app\b|product|mvp|dashboard|website|tool|system/i,'Build one end-to-end task with a sample project people can change and save.','Show a filled-in example and an undo action so first-time users can explore safely.','Ask five first-time users to complete the main task unaided. Record where they hesitate.'],
 [/.*/,'Start with a one-page proposal and one concrete example of what changes for the intended audience.','Show the example first and ask a reader to describe the next action in their own words.','Give the draft to three readers and record the steps that need extra explanation.']
];
// Use the substance of the preceding proposal to shape a simulated review.
const challenges=[
 [/meal|recipe|substitution|ingredients|grocery/i,'A cheap recipe can still be expensive if the user has to buy an entire pack of each ingredient.','Calculate the basket from whole packs and use leftovers in the next meal.'],
 [/over-budget|basket|shopping list/i,'An automatic substitution might ignore an allergy or remove a favourite ingredient.','Keep dietary restrictions fixed and ask before replacing an ingredient.'],
 [/comparison|evidence|rating/i,'Raw totals can favour players who simply had more time on the pitch.','Show minutes alongside comparable per-match rates and flag small samples.'],
 [/tie|ranking|top two/i,'The most popular choice might still be impossible for one person.','Separate hard constraints from preferences before ranking the options.'],
 [/revis|accept individual|author approve/i,'Accepting one suggestion in isolation can leave conflicting information elsewhere in the draft.','Highlight related sections for review before saving a new version.'],
 [/substitutions|lighter goal|resume after/i,'Changing the target midweek can make progress hard to interpret.','Keep the original target visible beside the adjustment.'],
 [/trip|ballot|destination|guest|vote/i,'A vote can end in a tie, or leave out the one person with a fixed travel date.','Let the organiser set non-negotiable dates and resolve ties before publishing.'],
 [/model|draft|suggestion/i,'A second writer can undo a good edit without explaining why.','Keep revisions separate until the author approves them.'],
 [/player|scout|match clip/i,'A polished highlight reel can hide missing match context.','Ask scouts to inspect one unedited passage of play before confirming a selection.'],
 [/balance|cost|payment|budget/i,'An estimate can look like a confirmed payment and make the available balance misleading.','Let people mark an amount as estimated and correct it before relying on the total.'],
 [/free|paid|pricing|upgrade/i,'Interest in a free preview may tell us very little about willingness to pay.','Track requests for the paid pilot separately from free sign-ups.'],
 [/job|retry|request|service|version/i,'A timeout can look like failure even after the server accepts the work.','Look up the existing job by its ID before creating another.'],
 [/offline|sync|edit/i,'Two people can make conflicting changes while disconnected.','Keep the earlier version until both changes have been reviewed.'],
 [/goal|habit|progress/i,'A broken streak can make people feel they have lost all their progress.','Show a weekly total and let people resume without a penalty.'],
 [/learner|skill|question|diagnostic/i,'A familiar question can make memorisation look like understanding.','Check the skill again with a different example.'],
 [/community|pilot|growth/i,'Early volunteers may already understand the product.','Invite at least one person who has never seen a demo.'],
 [/flow|sample|task|example/i,'A polished example can hide the effort required to start from scratch.','Run the same task again with a blank project and compare the two runs.'],
 [/.*/,'We still need to see whether someone can finish the first step without help.','Give one person the draft without an introduction and record the first question they ask.']
];
export function simulate(s,prompt,quote=null,recipients){
  const destination=route(s,prompt);
  const keys=recipients||destination.keys;
  if(!keys.length||(!recipients&&destination.unknown.length))return [];
  prompt=destination.prompt;
  const [a,b]=keys;
  const {brief,audience,constraints,format}=s.context;
  const round=s.messages.filter(m=>m.author==='You').length;
  const match=str=>ideas.find(([re])=>re.test(str));
  const raw=match(prompt.startsWith('Use the shared brief to create a ')?brief:prompt);
  const imported=[...s.messages].reverse().find(m=>m.manual&&m.author!=='You');
  const kit=raw===ideas.at(-1)?match((quote?.text||'')+' '+brief+' '+s.title+' '+(imported?.text||'').slice(0,2000)):raw;
  const [,core,refine,test]=kit;
  function proposal(who,second){
    const {name,task}=s.roles[who],r=name+' '+task;
    if(/copywriter|branding/i.test(r))return 'Lead with “'+(s.title.match(/budget/i)?'Know what’s left before you spend.':s.title.match(/roam|travel/i)?'Pick a trip everyone can make.':'See what you can do with '+compact(s.title,42)+'.')+'” Follow it with one concrete example and a “Try it now” button.';
    if(/engineer|architect|developer|backend/i.test(r))return kit[0].test('backend')?core:'Build one path from input to saved result. Store the owner, version and timestamp with each change. Check for conflicting writes before saving.';
    if(/research|scientist|analyst/i.test(r))return test;
    if(/growth|sales|market/i.test(r))return 'Recruit ten pilot users from one community. Track completions and ask returning users for a referral.';
    if(/manager|planner|operat/i.test(r))return 'Assign one owner to the prototype and another to testing. Review a working example halfway through and cut anything that delays the pilot.';
    if(/designer|UX|editor|critic/i.test(name))return refine;
    return second?refine:core;
  }
  const result=(author,text,takeaway,note='')=>({author,text,takeaway,note,section:takeaway===test?2:takeaway===refine?1:0});
  let x=proposal(a,false);
  if(round>1&&s.messages.some(m=>m.takeaway===x))x=core===x?test:core;
  const prior=quote?.takeaway||quote?.text||x;
  const candidates=challenges.filter(([re])=>re.test(prior));
  const [,risk,fix]=candidates.find(([,risk])=>!s.messages.some(m=>m.text.includes(risk)))||candidates[0];
  const limit=constraints&&round===1?'\n\n**Scope check**\n'+compact(constraints,150):'';
  let intro=audience?'For **'+compact(audience,70)+'**, I’d start here.':'';
  if(!quote&&imported&&s.messages.at(-2)===imported)intro='Building on '+imported.author+'’s point, “'+compact(imported.text,90)+'”';
  if(quote)intro='I’d build on '+(quote.author==='You'?'your brief':quote.author+'’s point')+' — “'+compact(prior,100)+'”';
  const start=result(a,[intro,x+limit].filter(Boolean).join('\n\n'),x,quote?'Responding to '+quote.author:'');
  if(!b){
    if(quote&&/criti(que|ci)|challenge|review/i.test(prompt))return [result(a,risk+'\n\n'+fix,fix,'Reviewing '+quote.author)];
    if(quote)return [result(a,fix+'\n\n'+test,fix+' '+test,'Building on '+quote.author)];
    if(s.roles[a].name==='Critic'||/\b(critique|review|challenge)\b/i.test(prompt)){
      return [result(a,risk+'\n\n'+fix,fix)];
    }
    start.text=x+limit;
    return [start];
  }
  const output=[start],used=new Set([x]);
  const alternatives=[refine,core,test,fix,
    'Keep a record of the open decisions and assign an owner before the next review.',
    'Compare the first version against the current process using time to completion.',
    'Try the same workflow with an incomplete brief and record which steps still work.'];
  for(const [i,who] of keys.entries()){
    if(!i)continue;
    const previous=keys[i-1],review=s.mode==='Critique';
    let y=proposal(who,true);
    if(used.has(y))y=alternatives.find(item=>!used.has(item))||s.roles[who].task;
    used.add(y);
    if(s.mode==='Parallel'){
      output.push(result(who,y,y,'Independent take'));
    }else if(s.mode==='Handoff'){
      const end=i===keys.length-1;
      const z=[test,fix,core].find(v=>!used.has(v))||'Have a second person verify the final '+format.toLowerCase()+'.';
      const check=end?'\n\n**Acceptance check**\n'+z:'';
      output.push(result(who,y+check,y+(end?'\n\n'+z:''),'Continuing '+previous+'’s work'));
    }else{
      const critic=review||s.roles[who].name==='Critic';
      const riskText=i===1?risk:'Check whether the proposal still works without the usual support.';
      output.push(result(who,(critic?riskText+'\n\n':'')+y,y,(critic?'Reviewing ':'Building on ')+(review?a:previous)));
    }
  }
  // Keep the original pair's refinement, but avoid repeat turns or extra paid calls in a team.
  if(keys.length===2&&!destination.tags.length&&!keys.some(name=>member(s,name).accountId)&&['Critique','Co-create'].includes(s.mode)){
    const z=[test,core,refine].find(v=>!used.has(v))||fix;
    const revision=result(a,fix+'\n\n'+z,z,'Refining with '+b);
    revision.safeguard=fix;
    output.push(revision);
  }
  return output;
}
export function consolidate(s,extend=true){
  const v=extend&&latest(s),recent=s.messages.slice(v?v.at:0);
  const first=s.messages.find(m=>m.author==='You'),{format,brief,audience,constraints}=s.context;
  const req=recent.filter(m=>m.author==='You'&&(v||m!==first)&&!['Critique this suggestion and propose a practical fix.','Build on this suggestion with a concrete next step.'].includes(m.request||m.text));
  const contributions=recent.filter(m=>m.author!=='You').sort((a,b)=>(a.section??1)-(b.section??1));
  const choices=[...new Set(contributions.flatMap(m=>[m.takeaway||m.text,m.safeguard]).filter(Boolean))].filter(t=>!v||!v.text.includes(t));
  const items=v?[v.text]:['# '+s.title,'## '+format+'\n'+(brief||first?.request||first?.text||s.title)];
  if(!v&&brief&&first&&!first.replyTo&&(first.request||first.text)!==brief&&!first.text.startsWith('Use the shared brief to create a '))items.push('## Original request\n'+(first.request||first.text));
  if(!v||v.context!==JSON.stringify(s.context)){
    const lines=[v&&format,v&&brief,audience&&'Audience – '+audience,constraints&&'Constraints – '+constraints].filter(Boolean);
    if(lines.length)items.push((v?'## Revised brief':'## Scope')+'\n'+lines.join('\n'));
  }
  if(req.length)items.push('## New direction\n'+req.map(m=>'- '+(m.request||m.text)).join('\n'));
  const labels=({'Action plan':['First steps','Delivery','Milestone check'],'Decision memo':['Recommendation','Trade-offs','Decision criteria'],'Research plan':['Approach','Experiment design','Validation'],'Technical spec':['Design','Implementation','Acceptance criteria'],'Creative brief':['Concept','Execution','Review'],'Product brief':['Core experience','Design priorities','Success measure']})[format]||['Direction','Proposal','Next step'];
  if(choices.length){
    if(v||choices.length>5)items.push('## '+(v?'Proposed changes':labels[1])+'\n'+choices.map(c=>'- '+c).join('\n'));
    else {
      const sections=[[],[],[]];
      for(const c of choices){
        const message=contributions.find(m=>(m.takeaway||m.text)===c);
        sections[message?.section??1].push(c);
      }
      sections.forEach((list,i)=>{
        if(list.length)items.push('## '+labels[i]+'\n'+(list.length===1?list[0]:list.map(c=>'- '+c).join('\n')));
      });
    }
  }
  return items.join('\n\n');
}
export function manualPrompt(s,m,participants=memberNames(s)){
  const peers=participants.filter(x=>x!==m).map(x=>x+' ('+s.roles[x].name+')');
  return ['You are '+m+', the '+s.roles[m].name+' in a '+s.mode.toLowerCase()+' session'+(peers.length?' with '+peers.join(', '):'')+'. '+s.roles[m].task,modes[s.mode][1],
    ...Object.entries(s.context).filter(([,v])=>v).map(([k,v])=>k+' — '+v),
    ...s.messages.map(item=>item.author+(item.manual?(item.simulated?' (imported simulation)':' (imported)'):item.author==='You'||item.live?'':' (simulated)')+' — '+item.text),
    s.quoteId&&'Respond specifically to this contribution — '+(s.messages.find(r=>r.id===s.quoteId)?.text||''),
    latest(s)&&'Draft\n'+latest(s).text,s.input&&'Next request\n'+s.input,
    'Return your contribution. Separate assumptions from evidence.'].filter(Boolean).join('\n\n');
}

const examples = [
  ['Pricing page copy',0,'Copywriter','Editor','Creative brief',
    'Write a pricing page for a design tool that charges per editor but lets guests comment for free.',
    'Use **“Pay for editors. Invite everyone else for free.”** Then show a simple example with two designers and five reviewers.',
    'Make the boundary clear. A guest can view and comment. Only someone who changes a design needs a paid seat.',
    'Pricing page','Headline','Pay for editors. Invite everyone else for free.','How it works','Two designers and five reviewers? You pay for two seats. Guests can view and comment on any design you share.','Call to action','Start designing for free'],
  ['Onboarding flow',1,'UX designer','Researcher','Action plan',
    'Help me simplify onboarding for a collaborative whiteboard.',
    'Drop new users straight into a sample board with one sticky note they can change.',
    'Test whether people can share a board without a tour. Watch where they expect to find permissions.',
    'First board experience','Goal','Help a new user make a small, visible change within a minute.','Flow','- Open a sample board\n- Edit one sticky note\n- Invite a guest with view access','Test','Observe five first-time users. Record the time to first edit and whether they find sharing unaided.'],
  ['API architecture',1,'Engineer','Critic','Technical spec',
    'How should we handle slow exports in a video editor?',
    'Respond with a job ID and queue the export. Expose a status endpoint so the editor can show progress.',
    'A retry could create duplicate jobs. Use an idempotency key and return the existing job while it is running.',
    'Export service','Contract','Submit the export, return a job ID and let the user keep working.','Job states','- Queued\n- Rendering\n- Ready or failed','Failure handling','Use an idempotency key on creation. Show a retry option only when the previous job has failed.'],
  ['Launch strategy',3,'Growth lead','Product strategist','Action plan',
    'Plan a small beta launch for a motion graphics editor.',
    'Recruit ten teachers who already make short tutorials and give them one lesson template each.',
    'Start with a live working session. Ask participants to export a ten-second clip before they leave.',
    'Educator beta','Audience','Ten teachers who create their own visual lesson materials.','Pilot','- Send an editable example\n- Host a short studio session\n- Collect a finished clip','Follow-up','Ask who made a second clip during the next week and what slowed them down.'],
  ['Research outline',5,'Researcher','Editor','Research plan',
    'Outline a study of defect grading across different manufacturing environments.',
    'Train on one domain and hold out a separate environment for testing. Compare severity predictions against expert labels.',
    'Specify what qualifies as a new domain, then report the disagreements that matter most to an inspector.',
    'Cross-domain grading','Question','How well do severity predictions transfer between manufacturing environments?','Method','Hold out an entire site, fix the grading rubric and collect independent expert labels.','Evaluation','Compare ordinal agreement across sites and inspect the highest-cost disagreements.']
];
function stampDay(s,days) {
  const when=new Date(); when.setDate(when.getDate()-days);
  if(days===0)when.setTime(Date.now()-(s.cover?4:75)*60000);
  else when.setHours(13+(s.mode==='Parallel'?0:2),12,0,0);
  s.updated=when.getTime();
  s.messages.forEach((m,i)=>m.time=s.updated-(s.messages.length-1-i)*60000);
  latest(s).time=s.updated;
  return s;
}
export function initialData() {
  const s=blank();
  s.title='Travel planner MVP';
  s.cover=true;
  s.context={brief:'Define the first version of Roam, a travel planner that helps friends agree on a trip.',audience:'Small groups of friends planning a holiday',constraints:'Mobile first. Keep bookings and payments out of the MVP.',format:'Product brief'};
  add(s,'You','I want to build Roam, a travel app that helps friends plan trips together. What should we focus on for the MVP?');
  add(s,'GPT','I’d focus on the hardest part of group travel — **getting everyone to agree.** Start with three features.\n\n- A shared board for trip ideas\n- Voting on dates and destinations\n- A simple day-by-day itinerary',{takeaway:'Keep a shared board, votes on dates and destinations, and a day-by-day itinerary.'});
  add(s,'Claude','I like the voting idea, but asking everyone to sign up first could slow things down. Let friends **vote from a shared link** without creating an account.',{note:'Building on GPT',takeaway:'Let friends vote from a shared link without creating an account.'});
  add(s,'GPT','Good point. I’d make guest voting the default and measure how many groups reach a decision within 24 hours. Bookings and payments can wait.',{note:'Refining with Claude',takeaway:'Track groups reaching a decision in 24 hours. Defer bookings and payments.'});
  snapshot(s,'# Roam — MVP brief\n\n## Overview\nRoam helps groups of friends turn scattered trip ideas into a shared itinerary everyone agrees on.\n\n## Core features\n- Shared board for trip ideas\n- Link-based voting without sign-up\n- Day-by-day group itinerary\n\n## Success metric\nPercentage of groups that agree on a destination within 24 hours.\n\n## Out of scope\nBookings, payments and expense splitting.','Initial synthesis');
  const sessions=[stampDay(s,0),...examples.map(([title,days,first,second,format,idea,a,b,h,h1,p1,h2,p2,h3,p3],index)=>{
    const t=blank();
    Object.assign(t,{title,mode:['Co-create','Handoff','Critique','Parallel','Handoff'][index],roles:{GPT:role(first),Claude:role(second)}});
    Object.assign(t.context,{brief:idea,format});
    add(t,'You',idea);
    add(t,'GPT',a);
    add(t,'Claude',b,{note:t.mode==='Parallel'?'Independent take':t.mode==='Critique'?'Reviewing GPT':'Building on GPT'});
    snapshot(t,`# ${h}\n\n## ${h1}\n${p1}\n\n## ${h2}\n${p2}\n\n## ${h3}\n${p3}`,'Initial synthesis');
    return stampDay(t,days);
  })];
  return {sessions, library:{team:[],roles:{}}, active:s.id, name:'Mustapha Adams',collapsed:false,enter:true};
}
