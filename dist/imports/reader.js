import {readSource} from './sources.js';

// Keep account exports off the UI thread. Only send the chosen thread back.
let threads=[];
self.onmessage=async ({data})=>{
  try{
    if(data.type==='choose'){
      const chat=threads[data.index];
      if(!chat)throw new Error('Select a conversation from the list.');
      self.postMessage({chat});return;
    }
    const result=await readSource(data);
    threads=result.chats;
    if(threads.length===1)self.postMessage({chat:threads[0],skipped:result.skipped});
    else self.postMessage({skipped:result.skipped,choices:threads.map(({title,type,messages},index)=>({
      index,type,title:title||messages[0].text.slice(0,85),count:messages.length,time:messages.at(-1).time
    }))});
  }catch(error){
    self.postMessage({error:error.message||'Unable to read this conversation. Try another source.'});
  }
};
