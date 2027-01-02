import { remember } from './remember.ts';
// Split preferences are independent from a session's content.
export function splitController({divider,panel,panes,onResize}){
  const key='tandem.split.v1';
  let preferences={};
  try{preferences=JSON.parse(localStorage.getItem(key))||{};}catch{}
  const save=()=>remember(key,JSON.stringify(preferences));
  const min=326;
  const max=width=>Math.min(width-390,width*.66);
  let drag=null;
  function paint(){
    const total=panes.clientWidth;
    if(total<=820)return;
    const preferred=Number(preferences.ratio);
    if(preferred>0){
      const width=Math.max(min,Math.min(max(total),total*preferred));
      panel.style.setProperty('--split-width',Math.round(width)+'px');
    }else panel.style.removeProperty('--split-width');
    sync();
    onResize();
  }
  function sync(){
    const total=panes.clientWidth;
    if(!divider.offsetHeight||!total)return;
    const width=panel.offsetWidth;
    divider.setAttribute('aria-valuemin',min);
    divider.setAttribute('aria-valuemax',Math.floor(max(total)));
    divider.setAttribute('aria-valuenow',width);
    divider.setAttribute('aria-valuetext',Math.round(100*width/total)+'% of the workspace');
  }
  function setWidth(width){
    const total=panes.clientWidth;
    preferences.ratio=Math.max(min,Math.min(max(total),width))/total;
    preferences.previous=null;
    paint();
  }
  function toggleWidth(){
    if(panel.offsetWidth/panes.clientWidth>=.48){
      preferences.ratio=preferences.previous||0;
      preferences.previous=null;
    }else{
      preferences.previous=preferences.ratio||0;
      preferences.ratio=.56;
    }
    paint();save();
  }
  divider.addEventListener('pointerdown',event=>{
    if(event.button!==0||!event.isPrimary)return;
    drag={start:event.clientX,width:panel.offsetWidth,id:event.pointerId};
    divider.setPointerCapture(event.pointerId);
    panes.classList.add('resizing');
  });
  divider.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id)return;
    const delta=drag.start-event.clientX;
    if(Math.abs(delta)>2||drag.moved){
      drag.moved=true;
      setWidth(drag.width+delta);
    }
  });
  divider.addEventListener('lostpointercapture',()=>{
    if(drag?.moved)save();
    drag=null;panes.classList.remove('resizing');
  });
  divider.addEventListener('dblclick',toggleWidth);
  divider.addEventListener('keydown',event=>{
    const step=event.shiftKey?64:20;
    const widths={ArrowLeft:panel.offsetWidth+step,ArrowRight:panel.offsetWidth-step,Home:min,End:max(panes.clientWidth)};
    if(event.key==='Enter'){event.preventDefault();toggleWidth();return;}
    if(!Object.hasOwn(widths,event.key))return;
    event.preventDefault();setWidth(widths[event.key]);save();
  });
  new ResizeObserver(paint).observe(panes);
  new ResizeObserver(sync).observe(panel);
  return {sync,paint,get hidden(){return preferences.hidden===true;},
    set hidden(value){preferences.hidden=value;save();}};
}
