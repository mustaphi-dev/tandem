import {parseTranscript} from './parse.ts';

const MiB=1024*1024;
const maxSize=64*MiB;
const rawHosts=new Set(['gist.githubusercontent.com','raw.githubusercontent.com']);
const allowedHosts=new Map([['chatgpt.com','GPT'],['chat.openai.com','GPT'],['claude.ai','Claude']]);
export function linkInfo(input){
  let url;
  try{url=new URL(input.trim());}catch{throw new Error('Enter a full HTTPS link to a public chat or transcript file.');}
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  if(url.protocol!=='https:'||url.username||url.password||url.port||!host.includes('.')||
    /(?:^|\.)(?:internal|local|localhost|invalid|home|test|onion|lan|arpa)$|\.\d+$/i.test(host)){
    throw new Error('Use a public HTTPS link without account details or a custom port.');
  }
  const provider=allowedHosts.get(host);
  if(provider){
    if(!/^\/share\/[a-z0-9_-]{6,140}\/?$/i.test(url.pathname)){
      throw new Error('That looks like a private chat or an invalid share link. Paste its text or select a downloaded file instead.');
    }
    return {kind:'share',provider,url:url.origin+url.pathname,host};
  }
  if(!/\.(?:txt|md|markdown|json)$/i.test(url.pathname)&&!rawHosts.has(host)){
    throw new Error('Use a ChatGPT or Claude share link or a direct .md, .txt or .json file link. For other websites, copy the conversation into Paste.');
  }
  url.hash='';
  return {kind:'file',url:url.href,host};
}
const shareNames={GPT:'ChatGPT',Claude:'Claude'};
// Share pages are never fetched: the providers' terms forbid automated access.
// `ready` gates Review messages until real text, not just a link, is pasted.
export function shareGuide(info,text=''){
  const name=shareNames[info.provider]||info.provider,pasted=text.trim();
  return {name,
    lead:`${name} doesn't let other apps read shared chats, so copy the messages yourself.`,
    privacy:"Tandem doesn't open this link. Selected messages are saved to your workspace.",
    ready:!!pasted&&!/^https?:\/\/\S+$/i.test(pasted)};
}
async function readLimited(stream,limit){
  const reader=stream.getReader(),blocks=[];
  let total=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.length;
      if(total>limit){
        await reader.cancel();
        throw new Error('The conversation data exceeds the size limit. Try a smaller JSON file or paste a selection.');
      }
      blocks.push(value);
    }
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);
  let offset=0;
  for(const b of blocks){bytes.set(b,offset);offset+=b.length;}
  return bytes;
}
function decode(bytes){
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
  catch{throw new Error('Use a UTF-8 text file or an original JSON export.');}
}
export async function readLink(input,request=fetch){
  const info=linkInfo(input);
  if(info.kind!=='file')throw new Error('Open the shared chat and paste its contents to continue.');
  let response;
  try{
    response=await request(info.url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
      mode:'cors',cache:'no-store',signal:AbortSignal.timeout(15000)});
  }catch{
    throw new Error('This host did not allow a direct browser download, or the link timed out. Download the file and choose File instead.');
  }
  if(!response.ok||!response.body)throw new Error('The file could not be read. Check its sharing permissions or upload a local copy.');
  if(/html|^image\/|pdf/i.test(response.headers.get('content-type')||''))throw new Error('This link opened a webpage. Use a raw transcript URL or paste the conversation.');
  if(Number(response.headers.get('content-length'))>maxSize)throw new Error('The file exceeds 64 MB. Choose a smaller export.');
  const content=decode(await readLimited(response.body,maxSize));
  return parseTranscript(content,new URL(info.url).pathname);
}

// ZIP32 central directory. Read only conversation JSON entries. Never extract
// paths, images or account metadata onto the device.
async function bytesAt(blob,start,length){
  if(start<0||length<0||start+length>blob.size)throw new Error('Truncated ZIP. Download the export again.');
  return new DataView(await blob.slice(start,start+length).arrayBuffer());
}
async function directory(blob){
  const footer=await bytesAt(blob,Math.max(0,blob.size-65557),Math.min(blob.size,65557));
  for(let at=footer.byteLength-22;at>=0;at--){
    if(footer.getUint32(at,true)!==0x06054b50||at+22+footer.getUint16(at+20,true)!==footer.byteLength)continue;
    const size=footer.getUint32(at+12,true),offset=footer.getUint32(at+16,true);
    if(size>16*MiB||offset===0xffffffff||footer.getUint16(at+4,true)!==0)break;
    const dir=await bytesAt(blob,offset,size),files=[];
    let total=0;
    for(let i=0;i<size;){
      if(i+46>size||dir.getUint32(i,true)!==0x02014b50)throw new Error('Damaged ZIP index. Choose the extracted conversations JSON.');
      const length=dir.getUint16(i+28,true);
      const end=i+46+length+dir.getUint16(i+30,true)+dir.getUint16(i+32,true);
      if(end>size)throw new Error('Invalid ZIP entry.');
      const path=new TextDecoder().decode(new Uint8Array(dir.buffer,i+46,length));
      if(/(?:^|\/)conversations?(?:[-_](?:part[-_]?)?\d+)?\.json$/i.test(path)&&!path.startsWith('__MACOSX/')){
        const method=dir.getUint16(i+10,true),length=dir.getUint32(i+24,true),packed=dir.getUint32(i+20,true);
        if(![0,8].includes(method)||dir.getUint16(i+8,true)&1)throw new Error('Unzip this archive first, then select the conversation JSON.');
        total+=length;
        if(total>maxSize||packed>maxSize||files.length>=128)throw new Error('Conversation data exceeds 64 MB. Unzip the export and select one smaller conversation file.');
        files.push({offset:dir.getUint32(i+42,true),method,length,packed,crc:dir.getUint32(i+16,true)});
      }
      i=end;
    }
    if(!files.length)throw new Error('No conversations.json found in this ZIP. Choose the individual .json, .md or .txt file.');
    return files;
  }
  throw new Error('This archive is damaged or uses an unsupported ZIP format. Choose an extracted JSON file.');
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let bit=0;bit<8;bit++) i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
});
function crc32(bytes){
  let value=0xffffffff;
  for(const byte of bytes)value=(value>>>8)^crcTable[(value^byte)&255];
  return (value^0xffffffff)>>>0;
}
async function readArchive(blob){
  const entries=await directory(blob);
  const result={chats:[],skipped:0};
  for(const file of entries){
    const head=await bytesAt(blob,file.offset,30);
    if(head.getUint32(0,true)!==0x04034b50)throw new Error('Invalid archive. Try the unzipped conversation file.');
    const start=file.offset+30+head.getUint16(26,true)+head.getUint16(28,true);
    let stream=blob.slice(start,start+file.packed).stream();
    let bytes;
    try{
      if(file.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
      bytes=await readLimited(stream,file.length);
    }catch{throw new Error('Could not decompress the conversations. Unzip the archive and select the JSON file.');}
    if(bytes.length!==file.length||crc32(bytes)!==file.crc)throw new Error('The conversation file is corrupted. Download the original export again.');
    const part=parseTranscript(decode(bytes),'conversations.json');
    for(const chat of part.chats)result.chats.push(chat);
    result.skipped+=part.skipped;
  }
  return result;
}
export async function readSource({type,text,file,url}){
  if(type==='link')return readLink(url);
  if(type==='paste')return parseTranscript(text);
  if(!file||!/\.(md|markdown|txt|json|zip)$/i.test(file.name))throw new Error('Choose a Markdown, text, JSON or ZIP file.');
  if(/\.zip$/i.test(file.name))return readArchive(file);
  if(file.size>maxSize)throw new Error('Choose a file with less than 64 MB of conversation text.');
  return parseTranscript(decode(await file.arrayBuffer()),file.name);
}
