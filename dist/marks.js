import {esc} from './markup.js';

const marks={
 Gemini:'<path fill="#468af6" d="M20 0C19 12 12 19 0 20q18 1.5 20 20Q21 22 40 20 22 19 20 0"/><path fill="#9468ef" d="M20 0C19 12 12 19 0 20q15 4 20-20"/><path fill="#7b56dc" d="M0 20q18 1.5 20 20Q18 23 0 20"/>',
 Grok:'<path fill="#15151c" d="M3 35 34 4l-12 21-8 1zm34-30L24 27l-6 4z"/><path d="M23 6A15 15 0 0 0 6 25M17 34a15 15 0 0 0 17-18" fill="none" stroke="#15151c" stroke-width="4"/>',
 DeepSeek:'<path fill="#4679f6" d="M3 14q5-3 14 4 7-6 13-1-2-9 8-10l-2 6 4 2q-2 6-7 5c0 11-13 17-23 9Q3 25 3 14m8 3q5 4 9 11 4 3 7 1z"/><circle cx="9" cy="20" r="1.35" fill="white"/>',
 Llama:'<path fill="none" stroke="#1674ed" stroke-width="4.9" stroke-linecap="round" d="M20 17C11 2 4 12 3 23c-1 10 7 11 12 3l10-14c7-8 13 6 12 14-1 7-8 6-12-1z"/>',
 Mistral:'<path fill="#ffcc00" d="M2 5h8v6H2zm28 0h8v6h-8z"/><path fill="#ff991e" d="M2 11h15v6H2zm21 0h15v6H23z"/><path fill="#ff7000" d="M2 17h36v6H2z"/><path fill="#ff4a00" d="M2 23h8v6H2zm14 0h8v6h-8zm14 0h8v6h-8z"/><path fill="#ed2f04" d="M2 29h8v6H2zm28 0h8v6h-8z"/>',
 Qwen:Array.from({length:3},(_,i)=>'<path transform="rotate('+i*120+' 20 20)" d="M7 18 16 3q3-4 6 0l9 14h-8L19 9l-5 9Z" fill="#7459ef"/>').join(''),
 Sonar:'<path d="M20 2v36M5 12h30L5 12l15-9v34L9 27V24H3V12m32 0L20 3v34l11-10v-3h6V12M9 27v-5l11-10 11 10v5M20 37 9 28v-6" stroke="#21848c" stroke-width="2.2" fill="none" stroke-linejoin="round"/>',
 Kimi:'<path d="M5 5h7v14L26 5h7L20 20l15 15H25L12 22v13H5z" fill="#121212"/><circle cx="33" cy="7" r="5.5" fill="#2476ff"/>',
 Command:'<rect x="3" y="5" width="34" height="15" rx="7" fill="#466858"/><circle cx="28" cy="28" r="9" fill="#fe785f"/><circle cx="10" cy="28" r="7" fill="#bcafff"/>',
 GLM:'<path d="M3 6h34l-5 7H3zm21 10h7L16 31H9zM3 34l5-6h29v6z" fill="#2556f3"/>',
 MiniMax:'<path d="M3 25Q3 15 6 15T10 25T14 23T17 8T21 21T25 23T29 13T32 24T37 20" fill="none" stroke="#ff3357" stroke-width="3.6" stroke-linecap="round"/>',
 Nova:'<path d="M5 25 17 5h7l11 20h-7l-8-14-8 14z" fill="#213455"/><path d="M3 29q16 14 34 0l-2 5m2-5-6 1" fill="none" stroke="#ff8f00" stroke-width="2.8"/>',
 Gemma:'<path d="M1 10 20 1v31L1 21z" fill="#4189f6"/><path d="M20 1l19 9-19 29z" fill="#27b2f1"/><path d="M1 10l19 15v14L1 21z" fill="#2156cb"/>',
 Phi:'<path fill="#f25022" d="M3 3h16v16H3z"/><path fill="#7fba00" d="M21 3h16v16H21z"/><path fill="#00a4ef" d="M3 21h16v16H3z"/><path fill="#ffb900" d="M21 21h16v16H21z"/>',
 Copilot:'<path fill="#0395ec" d="M5 13Q6 3 12 3h12l-9 29H7q-7 0-4-9z"/><path fill="#40b982" d="M12 3h11q5 0 7 9H16z"/><path fill="#ffab03" d="M8 27h22l-5 10H14z"/><path fill="#cf5bcb" d="M23 9h10q7 0 4 10l-4 14q-1 4-7 4H14z"/>',
 Codex:'<path d="M14 10 3 20l11 10m12-20 11 10-11 10M23 5l-6 30" stroke="#111a23" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
};
export function brand(family){
  const glyph=Object.hasOwn(marks,family)?marks[family]:null;
  return '<span class="avatar vendor" aria-hidden="true">'+(glyph?'<svg viewBox="0 0 40 40">'+glyph+'</svg>':esc(family.replace(/^AI-/,'').slice(0,2).toUpperCase()))+'</span>';
}
