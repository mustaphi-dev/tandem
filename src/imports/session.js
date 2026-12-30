import {referenceText} from '../../core/attachments.ts';

export function exportTranscript(s){
  return JSON.stringify({format:'tandem-transcript-v1',title:s.title,
    messages:s.messages.map(m=>({
      author:m.author,content:[m.text,...(m.attachments||[]).map(referenceText)].filter(Boolean).join('\n\n'),model:m.originalModel||undefined,
      timestamp:m.hasOriginalTime===false?null:m.time,simulated:m.author!=='You'&&!m.live&&(!m.manual||!!m.simulated)
    }))},null,2);
}
