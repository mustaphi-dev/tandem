// Each companion has its own pose, gaze, and interaction target.
// The book, cast shadows and foreground stay anchored while the characters move.
const fur=(name,colors)=>`<radialGradient id="${name}" cx="44%" cy="26%" r="77%">
  ${colors.map(([offset,color])=>`<stop offset="${offset}" stop-color="${color}"/>`).join('')}
</radialGradient>`;
const eye=(x,y,rx,ry)=>`
 <g transform="translate(${x} ${y})">
   <g class="blink">
     <ellipse rx="${rx}" ry="${ry}" fill="#fffdf1"/>
     <g class="pupil">
       <ellipse rx="${rx*.56}" ry="${ry*.66}" fill="#171725"/>
       <ellipse cx="-3.3" cy="-6.2" rx="2.6" ry="3" fill="#fff"/>
     </g>
   </g>
 </g>`;

const ink=`
 <g class="ink pal">
  <g class="hop">
   <g class="ink-pose">
    <g class="sprout">
     <path d="M143 90Q139 52 116 31M140 63Q148 38 173 29" stroke="#303234" stroke-width="6" stroke-linecap="round" fill="none"/>
     <path d="M130 46Q97 53 82 12Q125 6 130 46" fill="#658428"/>
     <path d="M130 46Q121 19 82 12Q126 1 130 46" fill="#a2be39"/>
     <path d="M153 41Q163 7 202 15Q195 45 153 41" fill="#658831"/>
     <path d="M153 41Q164 8 202 15Q169 23 153 41" fill="#b8ca41"/>
    </g>
    <path d="M56 123C70 94 91 81 115 76L104 67Q121 66 132 71Q148 61 159 61L154 70Q195 65 222 100L223 91Q241 109 244 129L249 122Q261 142 257 167Q270 214 230 248L237 249Q219 265 171 265C91 268 73 262 49 234L49 242Q31 219 34 196L27 199Q26 177 37 158L30 159Q37 136 56 123" fill="url(#ink-fur)" filter="url(#wool)"/>
    <path d="M51 154Q64 121 85 110M79 104L91 98M112 89L124 86" stroke="#fff3db" stroke-width="4" stroke-linecap="round" opacity=".2" fill="none"/>
    <ellipse cx="51" cy="202" rx="22" ry="32" transform="rotate(24 51 202)" fill="url(#ink-fur)"/>
    <path d="M106 176l-4 8m13-9-4 10m13-8-3 7m99-7-3 7m11-9-3 9m11-8-3 7" stroke="#f49b92" stroke-linecap="round" stroke-width="3.4"/>
    ${eye(138,150,19.5,26)}
    ${eye(205,150,18.5,25.5)}
    <path d="M163 179q8 12 18-1" fill="none" stroke="#fff8ea" stroke-width="4.2" stroke-linecap="round"/>
   </g>
   <ellipse cx="117" cy="248" rx="30" ry="37" transform="rotate(-30 117 248)" fill="url(#ink-foot)"/>
   <ellipse cx="192" cy="248" rx="29" ry="35" transform="rotate(17 192 248)" fill="url(#ink-foot)"/>
   <path d="M97 246q-1-8 4-11m6 5q0-8 4-9" stroke="#65647c" stroke-width="3.5" stroke-linecap="round" fill="none"/>
  </g>
 </g>`;
const ember=`
 <g class="ember pal">
  <g class="hop">
   <g class="ember-pose">
    <g class="ears">
     <path d="M440 130C433 95 397 0 439 7C473 12 472 78 475 116" fill="url(#coral-fur)"/>
     <path d="M448 99C436 71 423 22 438 25C456 26 460 79 460 100" fill="#ffad76"/>
     <path d="M480 111C499 44 550 8 569 50C579 73 543 82 512 128" fill="url(#coral-fur)"/>
     <path d="M493 107C512 66 550 45 549 60C546 78 516 88 506 113" fill="#ffb074"/>
    </g>
    <path d="M366 142Q378 113 406 103L399 100Q411 93 434 94Q452 78 466 81L463 88Q490 79 522 106L523 99Q545 108 556 133Q576 148 582 176L576 174Q594 198 577 229L585 226Q574 254 543 261L547 266Q530 271 462 271Q359 274 347 221L343 225Q337 204 345 189L339 191Q338 163 366 142" fill="url(#coral-fur)" filter="url(#wool)"/>
    <path d="M358 172Q368 148 382 135M389 129L398 124" stroke="#ffe28f" stroke-width="5" stroke-linecap="round" fill="none" opacity=".68"/>
    <ellipse cx="375" cy="200" rx="18" ry="9" fill="#da4329" opacity=".55"/>
    <ellipse cx="492" cy="200" rx="19" ry="9.5" fill="#db4329" opacity=".55"/>
    ${eye(397,170,17.5,23.5)}
    ${eye(463,170,18.5,24.5)}
    <path d="M420 198q9 13 20 0" fill="none" stroke="#562630" stroke-width="4.2" stroke-linecap="round"/>
    <g transform="translate(531 117)">
      ${Array.from({length:6},(_,i)=>`<ellipse rx="7.1" ry="12" cy="-11" transform="rotate(${i*60})" fill="#fffbe3"/>`).join('')}
      <circle r="9" fill="#ffc124"/>
    </g>
    <g class="wave">
      <path d="M543 222C562 234 604 202 600 169C596 143 572 151 569 167Q511 202 543 222Z" fill="url(#coral-fur)"/>
      <ellipse cx="585" cy="177" rx="8.7" ry="11" fill="#ffb079" transform="rotate(20 585 177)"/>
    </g>
   </g>
   <ellipse cx="503" cy="254" rx="29" ry="34" transform="rotate(25 503 254)" fill="url(#coral-fur)"/>
   <ellipse cx="502" cy="258" rx="16" ry="18" transform="rotate(25 502 258)" fill="#ffaf77"/>
   <ellipse cx="426" cy="253" rx="26" ry="33" transform="rotate(-25 426 253)" fill="url(#coral-fur)"/>
  </g>
 </g>`;

const notebook=`
 <g stroke-linecap="round" stroke-linejoin="round">
  <path d="M208 249L405 246L449 299L319 316Q310 320 301 316L169 299Z" fill="#49366e" stroke="#48305d" stroke-width="6"/>
  <path d="M176 294L181 285L217 246L398 246L438 286V295L315 311L306 311Z" fill="#d5ae80" stroke="#b28a65" stroke-width="2"/>
  <path d="M180 288L216 242Q260 235 310 253L308 309Q253 293 180 288" fill="#fff8dd"/>
  <path d="M310 253Q354 234 400 242L438 288Q357 292 308 309Z" fill="#fffdf2"/>
  <path d="M301 250L310 253L320 249L310 307L306 307Z" fill="#cfa572" opacity=".4"/>
  <path d="M338 289L345 287L358 311L351 310L346 315Z" fill="#e86446"/>
  <g stroke="#7c80a1" fill="none" stroke-width="2.8" opacity=".8">
   <path d="M222 255Q248 253 266 259m-51 5q43 1 63 7m-69 1q22 0 33 4"/>
   <path class="written" d="M248 277l19 3 16 3"/>
   <path d="M334 265Q354 258 378 258M334 275Q372 266 388 267M333 284L364 278"/>
  </g>
  <ellipse cx="381" cy="238" rx="28" ry="20" transform="rotate(26 381 238)" fill="url(#coral-fur)"/>
  <g class="scribble">
   <g transform="translate(280 272) rotate(14)">
    <path d="M-12-32L0 0L12-32" fill="#e4aa70"/>
    <path d="M-5-13L0 0L5-13" fill="#262438"/>
    <rect x="-12" y="-160" width="24" height="131" fill="#ee8715"/>
    <path d="M-12-159H3V-29L-5-32L-12-29Z" fill="#ffc82f"/>
    <path d="M-12-160H-7V-31H-12Z" fill="#ffe589"/>
    <rect x="-12" y="-173" width="24" height="24" rx="7" fill="#ed6855"/>
    <path d="M-12-165q0-6 7-6" stroke="#ffa28d" fill="none" stroke-width="3"/>
    <rect x="-13" y="-154" width="26" height="14" rx="2" fill="#829299"/>
    <rect x="-9" y="-154" width="9" height="14" rx="1" fill="#dae0d8"/>
    <path d="M-12-151H12M-12-144H12" stroke="#536579" stroke-width="1.5"/>
   </g>
   <path d="M234 219C238 232 266 237 288 225Q309 213 299 195Q294 179 274 184Q222 187 234 219Z" fill="url(#ink-fur)"/>
   <path d="M267 191L275 189" stroke="#ffffff" stroke-width="3.5" opacity=".26"/>
  </g>
 </g>`;

const blades=(cx,cy,scale)=>`<g transform="translate(${cx} ${cy}) scale(${scale})">
 <path d="M0 0Q-13-27-26-23Q-14-20-6 1Q-8-22-3-32L2 0Q8-25 23-25Q12-21 7 1Z" fill="#79912b"/>
 <path d="M-5 2Q-12-9-20-10L-9 3Q-8-15 9-16Q1-10-1 3L13-5L6 3Z" fill="#c5ca3e"/></g>`;

export const companions=`
 <svg class="illustration" viewBox="0 0 630 340" fill="none" aria-hidden="true">
  <defs>
    ${fur('ink-fur',[[0,'#434461'],[.64,'#292a43'],[1,'#16172e']])}
    ${fur('ink-foot',[[0,'#393c58'],[1,'#151528']])}
    ${fur('coral-fur',[[0,'#ff9946'],[.64,'#ff7529'],[1,'#dc441e']])}
    <radialGradient id="ground"><stop stop-color="#58402c" stop-opacity=".77"/><stop offset=".7" stop-color="#64502a" stop-opacity=".43"/><stop offset="1" stop-color="#817423" stop-opacity="0"/></radialGradient>
    <filter id="wool" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence baseFrequency=".22" type="fractalNoise" numOctaves="2" result="noise"/>
      <feDisplacementMap in="SourceGraphic" in2="noise" scale="4" result="silhouette"/>
      <feColorMatrix in="noise" type="saturate" values="0" result="grain"/>
      <feComponentTransfer in="grain" result="soft">
        <feFuncA type="linear" slope=".38"/>
      </feComponentTransfer>
      <feComposite in="soft" in2="silhouette" operator="in" result="coat"/>
      <feBlend mode="soft-light" in="coat" in2="silhouette"/>
    </filter>
  </defs>
  <ellipse cx="321" cy="267" rx="326" ry="51" fill="url(#ground)"/>
  <ellipse cx="311" cy="294" rx="202" ry="38" fill="url(#ground)"/>
  ${ink}${ember}${notebook}
  ${blades(63,268,.98)}${blades(150,286,.6)}${blades(541,283,.95)}${blades(580,263,.7)}
 </svg>
 <button class="pet pet-ink" type="button" aria-label="Play with Ink"></button>
 <button class="pet pet-ember" type="button" aria-label="Play with Ember"></button>
 <output class="speech" aria-live="polite"></output>
`;
