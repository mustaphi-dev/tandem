import {readSource} from './sources.js';

// Exports can be 64 MB, so they are read off the UI thread.
self.onmessage=async ({data})=>{
  try{self.postMessage({chats:(await readSource(data)).chats});}
  catch(error){self.postMessage({error:error.message||'Unable to read this conversation.'});}
};
