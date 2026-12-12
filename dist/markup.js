export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function inline(t){return esc(t).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>');}
export function prose(text){
 let html='',list=false,fence='',code=[];
 for(const raw of text.trim().split(/\n/)){
  const line=raw.trim(),bullet=/^[-*•]\s/.test(line);
  if(list&&!bullet){html+='</ul>';list=false;}
  const marker=line.match(/^(`{3,}|~{3,})/)?.[1];
  if(fence){
   if(marker&&marker[0]===fence[0]&&marker.length>=fence.length&&marker===line){
    html+='<pre><code>'+esc(code.join('\n'))+'</code></pre>';
    fence='';code=[];
   }else code.push(raw);
   continue;
  }
  if(marker){fence=marker;continue;}
  if(!line)continue;
  if(bullet){
   if(!list){html+='<ul>';list=true;}
   html+='<li>'+inline(line.slice(2))+'</li>';
  }else if(/^#{1,4}\s/.test(line))html+='<h3>'+inline(line.replace(/^#+\s*/,''))+'</h3>';
  else html+='<p>'+inline(line)+'</p>';
 }
 if(fence)html+='<pre><code>'+esc(code.join('\n'))+'</code></pre>';
 return html+(list?'</ul>':'');
}

export function coverMarkup(session){
 return session.cover?'<img class="cover" alt="Purple mountains and a lake at sunset" src="./assets/roam.webp">':'';
}

// Both views use this renderer. The editor supplies the unsaved textarea value.
export function renderDocument(text,session,action=''){
 const [first,...lines]=text.trim().split('\n');
 const hasTitle=first.startsWith('# ');
 const title=hasTitle?first.slice(2):session.title;
 const body=hasTitle?lines.join('\n'):text;
 const cover=coverMarkup(session);
 return `${cover}<div class="doc-title"><h1>${inline(title)}</h1>${action}</div>
 <div class="prose document">${prose(body)}</div>`;
}
