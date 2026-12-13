import {modelMark} from './marks.ts';
import {companions} from './companions.js';

// The landing page and workspace share the same live session, even on Back.
export function mountWelcome({enter,open,begin,home,title}){
  const page=document.getElementById('welcome');
  const workspace=document.getElementById('workspace');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionKey='tandem.motion';
  let paused=false;
  try{paused=localStorage.getItem(motionKey)==='off';}catch{}
  const $=query=>page.querySelector(query);
  page.innerHTML=`
    <div class="welcome-inner">
      <div class="landscape" aria-hidden="true"></div>
      <header class="welcome-nav">
        <div class="wordmark"><img src="./assets/mark.svg" width="35" height="35" alt="">Tandem</div>
        <button type="button" id="resume">Open workspace</button>
      </header>
      <div class="welcome-copy">
        <h1 id="greeting">Think in <em>Tandem.</em></h1>
        <form class="idea-box">
          <textarea aria-label="Your idea" rows="2" maxlength="25000" placeholder="What should we work on together?"></textarea>
          <div class="idea-controls">
            <span class="partners" aria-label="Available model families" role="group"></span>
            <button class="start-session" type="submit">Start session</button>
          </div>
        </form>
      </div>
      <div class="scene">${companions}</div>
      <button type="button" class="motion"></button>
    </div>`;
  for(const family of ['GPT','Claude','Gemini']){
    const logo = new Image(34,34);
    logo.src=modelMark(family);
    logo.alt=family;
    logo.title=family;
    $('.partners').append(logo);
  }
  const idea=$('textarea'),form=$('form'),scene=$('.scene'),speech=$('.speech');
  const motion=$('.motion');
  const eyes=[...scene.querySelectorAll('.pal')];
  let frame=0,bubbleTimer;
  function syncMotion(){
    page.classList.toggle('still',paused||reduced.matches);
    const label=paused?'Play animation':'Pause animation';
    motion.setAttribute('aria-label',label);
    motion.title=label;
    motion.hidden=reduced.matches;
    motion.innerHTML=`<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">${paused?'<path d="M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z"/>':'<rect x="5" y="4" width="5" height="16" rx="1.7"/><rect x="14" y="4" width="5" height="16" rx="1.7"/>'}</svg>`;
  }
  syncMotion();
  reduced.addEventListener('change',syncMotion);
  motion.onclick=()=>{
    paused=!paused;
    try{localStorage.setItem(motionKey,paused?'off':'on');}catch{}
    syncMotion();
  };

  function lookAt(x,y){
    if(paused||reduced.matches||frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      if(page.hidden)return;
      for(const pal of eyes){
        const bounds=pal.getBoundingClientRect();
        const dx=x-(bounds.left+bounds.width/2),dy=y-(bounds.top+bounds.height/2);
        const distance=Math.max(55,Math.hypot(dx,dy));
        pal.style.setProperty('--look-x',dx/distance*6+'px');
        pal.style.setProperty('--look-y',dy/distance*6+'px');
      }
    });
  }
  page.onpointermove=e=>lookAt(e.clientX,e.clientY);
  idea.oninput=()=>{
    const rect=idea.getBoundingClientRect();
    lookAt(rect.left+Math.min(rect.width,(idea.value.length%50)*10),rect.bottom);
    scene.classList.toggle('writing',!!idea.value.trim());
  };
  function settle(){
    clearTimeout(bubbleTimer);
    scene.classList.remove('play-ink','play-ember');
    speech.textContent='';
  }
  function play(name,line){
    settle();
    speech.textContent=line;
    scene.classList.add('play-'+name);
    bubbleTimer=setTimeout(settle,2700);
  }
  $('.pet-ink').onclick=()=>play('ink','I’ll start the draft.');
  $('.pet-ember').onclick=()=>play('ember','I’ll give it a second look.');

  const inside=()=>['#workspace','#integrations','#settings','#accounts'].includes(location.hash);
  function render(){
    const active=inside();
    page.hidden=active;
    workspace.inert=!active;
    document.title=active?title():'Tandem — AI workspace';
    if(active){
      settle();
      open();
    }else{
      home();
      page.scrollTop=0;
    }
  }
  function goToWorkspace(){
    if(location.hash!=='#workspace')history.pushState(null,'','#workspace');
    render();
  }
  function goHome(){
    if(inside())history.pushState(null,'',location.pathname+location.search);
    render();
    $('#resume').focus({preventScroll:true});
  }
  window.addEventListener('hashchange',render);
  $('#resume').onclick=goToWorkspace;
  form.onsubmit=event=>{
    event.preventDefault();
    const text=idea.value.trim();
    goToWorkspace();
    begin(text);
    idea.value='';
    scene.classList.remove('writing');
  };
  idea.onkeydown=event=>{
    if(event.key!=='Enter'||event.shiftKey||event.isComposing)return;
    if(enter()||event.metaKey||event.ctrlKey){
      event.preventDefault();
      form.requestSubmit();
    }
  };
  render();
  return {goHome,goToWorkspace};
}
