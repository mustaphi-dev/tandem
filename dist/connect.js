// Only a one-time code travels back to the initiating tab, never an API key.
const query=new URLSearchParams(location.search);
history.replaceState(null,'',location.pathname);
const status=document.querySelector('[role=status]');
const state=query.get('state');
if(state&&query.has('code')&&typeof BroadcastChannel!=='undefined'){
  const channel=new BroadcastChannel('tandem-connect-'+state);
  const timer=setTimeout(()=>{
    status.textContent='Connection expired. Return to Tandem and try again.';
    channel.close();
  },8000);
  channel.onmessage=event=>{
    if(event.data!=='received')return;
    clearTimeout(timer);channel.close();
    status.textContent='Return to Tandem to finish connecting.';
    window.close();
  };
  channel.postMessage({state,code:query.get('code')});
}else status.textContent='No account connected. Return to Tandem to try again.';
