// A small stage in SVG units. The artwork stays in local coordinates so a
// hand, a tool, a pair of eyes and the whole character can move independently.
const colors = {
  iris: ['c8b5ff', 'a689ff', '8661fa', '6941df', '8662f4'],
  melon: ['ffdd93', 'ffad4d', 'ff8536', 'f35e19', 'ff9450'],
  sun: ['fff4a3', 'ffdf61', 'ffc239', 'f09a17', 'ffc551'],
  rose: ['ffbcde', 'ff91c2', 'ff63a7', 'dc3482', 'ff7db6'],
  aqua: ['acf6f0', '67e0cf', '38c5b3', '1a9e99', '52d4c4'],
  mint: ['d1ffc3', '96eb9a', '68d780', '3fba6a', '8ae49c'],
  blue: ['a5d9ff', '75b9ff', '458aff', '2e62dc', '6ea6ff'],
  pearl: ['ffffff', 'f5f3ff', 'e6e1ff', 'b9aee9', 'd5cbfc'],
  steel: ['ffffff', 'f2f2fb', 'e0e0ee', 'b2b3c7', 'dedfeb'],
}
const fill = (key) => `url(#studio-${key})`
const group = (x, y, body, angle = 0, scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${body}</g>`
const oval = (x, y, a, b, color, opacity = 1) =>
  `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${fill(color)}" opacity="${opacity}"/>`
const shadow = (x, y, w, h, opacity = 0.35) => oval(x, y, w, h, 'shade', opacity)
const ground = (x, y, w, h) => shadow(x + 8, y, w * 1.55, h * 1.4, 0.16) + shadow(x, y, w, h, 0.36)

const ramp = (name, from, to) => `<linearGradient id="studio-${name}" x2=".35" y2="1">
 <stop stop-color="#${from}"/><stop offset="1" stop-color="#${to}"/></linearGradient>`
const materials = `<defs>
  ${Object.entries(colors)
    .map(
      ([name, stops]) => `<radialGradient id="studio-${name}" cx=".32" cy=".17" r=".95">
  ${stops.map((hex, i) => `<stop offset="${[0, 0.32, 0.65, 0.92, 1][i]}" stop-color="#${hex}"/>`).join('')}
  </radialGradient>
  <linearGradient id="studio-${name}Limb" gradientUnits="userSpaceOnUse" x1="0" y1="22" x2="0" y2="55">
    <stop stop-color="#${stops[3]}"/><stop offset="1" stop-color="#${stops[2]}"/>
  </linearGradient>`,
    )
    .join('')}
  <radialGradient id="studio-shade"><stop stop-color="#393058"/>
    <stop offset=".52" stop-color="#393058" stop-opacity=".37"/>
    <stop offset="1" stop-color="#555075" stop-opacity="0"/></radialGradient>
  ${ramp('plastic', 'ffffff', 'ecedf6')}${ramp('screen', 'ebeaf6', 'afafc5')}
  ${ramp('leg', 'b8b8cb', 'e2e2ee')}${ramp('paper', 'ffffff', 'f1f1fe')}
  ${ramp('top', 'fcfcff', 'f4f4fc')}${ramp('left', 'eff0fa', 'e3e4ef')}${ramp('right', 'dcdded', 'ced0e5')}
  ${ramp('lilacTop', 'f6f3ff', 'eee8ff')}${ramp('lilacLeft', 'e6dfff', 'd8cefa')}${ramp('lilacRight', 'd0c4fb', 'b7a7ec')}
  ${ramp('ink', '39364f', '171525')}${ramp('foil', 'a19db8', '6a6783')}
  ${ramp('cover', '9c88ff', '6947e9')}${ramp('folder', 'ffde75', 'ffac27')}
  ${ramp('leaf', '98e6ad', '35aa80')}
</defs>`

// A laptop viewed from behind, with the two linked strokes of the wordmark.
const laptop = `
  ${shadow(0, 1, 41, 10, 0.38)}
  <path d="m-29 -4 17 -5 39 3 5 6 -14 5 -44 -3q-4 0-3-6" fill="#9798b1"/>
  <path d="m-30 -5 18 -6 40 4 4 5 -15 5 -46 -3z" fill="#d1d2e1"/>
  <g transform="matrix(1 .058 .19 1 5 2)">
    <rect x="-24" y="-33" width="51" height="33" rx="3" fill="#9596ac"/>
    <rect x="-23" y="-34" width="51" height="33" rx="3" fill="${fill('screen')}" stroke="#f8f9ff" stroke-width="1"/>
    <g transform="translate(3 -17) rotate(30)" fill="none" stroke="#fff" stroke-width="2.2">
      <rect x="-5" y="-4" width="6.2" height="10" rx="3"/><rect x="-.5" y="-7" width="6.2" height="10" rx="3"/>
    </g>
  </g>`
const folder = `
  <path d="M-24 0l-2-33q0-3 3-3h13l4 4h26q3 0 3 3l1 29z" fill="#e29823"/>
  <rect x="-22" y="-30" width="43" height="29" fill="#fff" rx="2" transform="rotate(-6)"/>
  <path d="M-23 1l-1-26q0-3 3-3h44q3 0 3 3l-2 25q0 2-3 2h-40q-4 0-4-1" fill="${fill('folder')}"/>
  <path d="M-17 -21h12" stroke="#fff4c4" stroke-width="3.5" stroke-linecap="round"/>`
const clipboard = `
  <rect x="-16" y="-44" width="34" height="45" rx="3" fill="#534298"/>
  <rect x="-17" y="-45" width="34" height="45" rx="3.5" fill="${fill('cover')}"/>
  <rect x="-14" y="-40" width="28" height="36" rx="1.5" fill="#fff"/>
  <rect x="-7" y="-47" width="14" height="7" rx="2" fill="${fill('foil')}"/>
  <path d="M-3 -31h12M-3 -24h10M-3 -17h12M-3 -10h7" stroke="#bfbed6" stroke-width="2" stroke-linecap="round"/>
  <path d="m-11-32 2 2 3-4m-5 9 2 2 3-4m-5 9 2 2 3-4" stroke="#7761e3" stroke-width="1.7" fill="none"/>`
const folio = `
  <path d="M0-24Q-9-32-29-33L-25-4 0 3 25-4 29-32Q9-31 0-24" fill="#e6e4fa"/>
  <path d="M0-22Q-13-31-32-30l6 26L0 3l25-7 6-25Q14-30 0-22" fill="white"/>
  <path d="M0-20Q-12-27-33-27l6 26L0 5Z" fill="#8968ee"/>
  <path d="M0-20Q15-26 32-26L27 0 0 5Z" fill="#6240c9"/>
  <path d="M-23-19l13 3" stroke="#e5dcff" stroke-width="3" stroke-linecap="round"/>`
const phones = `
  <path d="M-41 3C-44-63 42-65 41 2" stroke="#39364f" stroke-width="6" fill="none"/>
  <path d="M-41 0C-44-65 42-67 41-1" stroke="#77738a" stroke-width="2.5" fill="none"/>
  ${oval(39, 2, 8, 15, 'ink')}${oval(-39, 2, 9, 16, 'ink')}
  ${oval(-43, 2, 7.5, 14, 'foil')}${oval(-45, 2, 4, 10, 'ink')}`

// Symmetric pairs of curves keep the silhouettes readable at phone scale.
// The rim of the bun is almost flat. The ghost's flared hem floats freely.
const silhouettes = {
  orb: 'M-40 0 A40 40 0 1 0 40 0 A40 40 0 1 0 -40 0Z',
  bun: 'M-44 24 C-44 -10 -27 -35 0 -35 C27 -35 44 -10 44 24 Q44 31 37 32 Q0 35 -37 32 Q-44 31 -44 24Z',
  bean: 'M-34 -10 A34 34 0 0 1 34 -10 V9 A34 34 0 0 1 -34 9Z',
  square: 'M0 -39 C32 -39 39 -32 39 0 S32 39 0 39 S-39 32 -39 0 S-32 -39 0 -39Z',
  drop: 'M-9 -44 C-4 -46 2 -41 8 -36 C25 -23 39 -12 39 5 C39 26 22 41 0 41 C-22 41 -39 26 -39 5 C-39 -10 -21 -41 -9 -44Z',
  heart:
    'M-3 -24 Q0 -20 3 -24 C21 -48 46 -32 44 -10 C43 7 23 24 5 37 Q0 41 -5 37 C-23 24 -43 7 -44 -10 C-46 -32 -21 -48 -3 -24Z',
  clover:
    'M-3 -32 Q0 -29 3 -32 C24 -52 52 -24 32 -3 Q29 0 32 3 C52 24 24 52 3 32 Q0 29 -3 32 C-24 52 -52 24 -32 3 Q-29 0 -32 -3 C-52 -24 -24 -52 -3 -32Z',
  ghost:
    'M0 -44 C23 -44 31 -29 34 -9 C36 4 39 11 46 18 C52 25 48 31 38 30 Q33 30 32 35 C30 44 20 45 13 40 Q8 37 4 41 C-2 47 -13 46 -17 40 Q-20 36 -24 39 C-30 43 -36 40 -36 33 Q-36 29 -40 29 C-49 29 -51 24 -46 18 C-39 10 -36 4 -34 -9 C-31 -29 -23 -44 0 -44Z',
}

// Soles are drawn at local y=0. Each leg starts inside the body and ends
// inside its own heel. The shoe can pitch without pulling on the hip.
function legs(color, seated) {
  const sole = seated ? 64 : 47
  const hip = seated ? 26 : 7
  return [-1, 1]
    .map((side) => {
      const x = side * 16
      return `<g data-leg="${side}" transform="translate(${x} 0)">
      ${seated ? '' : `<g data-contact transform="translate(0 ${sole})">${shadow(1, 0, 15, 3.7, 0.62)}</g>`}
      <path data-shin d="M0 ${hip} V${sole - 7}" stroke="${fill(color + 'Limb')}" stroke-width="10.5" stroke-linecap="round" fill="none"/>
      <g data-foot transform="translate(0 ${sole})">
        <path d="M-8 -6 C-8 -11 -5 -14 0 -14 C5 -14 11 -10 11 -5 Q11 0 5 0 H-3 Q-8 0 -8 -6Z" fill="${fill(color)}"/>
      </g>
    </g>`
    })
    .join('')
}

function arms(job, c) {
  const palm = (x, y, angle = 0) => group(x, y, oval(0, 0, 7, 10, c), angle)
  switch (job) {
    case 'type':
      return `<g data-tap>${palm(-24, 19, -45)}${palm(22, 23, 48)}</g>` + group(10, 41, laptop, -3, 0.94)
    case 'read':
      return `<g data-tool>${group(4, 36, folio, -4, 0.94)}${palm(-23, 23, -17)}${palm(29, 19, 22)}</g>`
    case 'folder':
      return `<g data-tool>${group(12, 35, folder, -8, 0.84)}${palm(-8, 26, -32)}${palm(31, 19, 35)}</g>`
    case 'check':
      return `<g data-tool>${group(21, 37, clipboard, 13, 0.68)}${palm(34, 23, 32)}
        ${group(3, 19, '<path d="M-10-8L10 3" stroke="#3a3955" stroke-width="4" stroke-linecap="round"/><path d="M10 3l5 3-6-1" fill="#83839a"/>')}
        ${palm(1, 22, -47)}</g>`
    case 'point':
      return `${palm(-33, 17, -26)}<g data-tool transform="rotate(-8)">
        <path d="M43 9l6-27" stroke="#343048" stroke-width="5" stroke-linecap="round"/>
        <path d="M49-18l1-5" stroke="#8965ff" stroke-width="4" stroke-linecap="round"/>${palm(41, 1, 56)}</g>`
    case 'wave':
      return `${palm(-27, 11, -36)}<g data-tool>${palm(43, 2, 36)}</g>`
    case 'meet':
      return `${palm(-32, 15, -24)}<g data-tool>${palm(38, 4, 38)}</g>`
    default:
      return ''
  }
}

// The fixed origin of each actor is its face. The foot contacts stay planted
// when the upper body turns to a coworker or leans over a document.
function actor(x, y, size, shape, c, job, direction = 1, options = '') {
  const ghost = shape === 'ghost'
  const sitting = options.includes('sit')
  const tilt = job === 'read' ? 3 : job === 'check' ? 2 : job === 'point' ? -2 : 0
  const eyeline =
    job === 'point' ? -1 : job === 'meet' || job === 'wave' ? -6 : shape === 'bun' ? -8 : -11
  const gaze = job === 'point' ? 17 : job === 'meet' || job === 'wave' ? 11 : job === 'check' ? 6 : 7
  const pose = ghost ? 'float' : sitting ? 'sit' : job === 'meet' ? 'behind-desk' : 'stand'
  const hasLegs = pose === 'stand' || pose === 'sit'
  return group(
    x,
    y,
    `
    <g data-actor="${job}" data-shape="${shape}" data-pose="${pose}" data-direction="${direction}">
      ${sitting ? shadow(1, 35, 54, 12, 0.56) : ground(0, ghost ? 51 : 47, ghost ? 37 : 44, 9)}
      <g data-facing transform="scale(${direction} 1)">
        ${hasLegs ? legs(c, sitting) : ''}
        <g data-body>
          <g transform="rotate(${tilt})">
            <path d="${silhouettes[shape]}" fill="${fill(c)}" stroke="${ghost ? '#dad5f8' : 'none'}" stroke-width="1.2"/>
            <g transform="translate(${gaze} ${eyeline})">
              <g data-eyes>
                <rect x="-13" y="-9" width="9" height="18" rx="4.5" fill="#1e1c2a"/>
                <rect x="5" y="-9" width="8.3" height="18" rx="4.2" fill="#1e1c2a"/>
              </g>
            </g>
            ${options.includes('phones') ? phones : ''}
          </g>
          ${arms(job, c)}
        </g>
      </g>
    </g>`,
    0,
    size,
  )
}

// Furniture is drawn in a shallow three-quarter view. Shadow ellipses give
// the set soft contact with the white page without per-frame blur filters.
function cube(x, y, w, h, lilac = false) {
  const left = fill(lilac ? 'lilacLeft' : 'left'),
    right = fill(lilac ? 'lilacRight' : 'right')
  const top = fill(lilac ? 'lilacTop' : 'top')
  const a = w / 2,
    b = w * 0.12,
    d = w * 0.2,
    k = w * 0.04
  return group(
    x,
    y,
    `
    ${ground(4, h + 4, w * 0.77, w * 0.25)}
    <path d="M${-a} ${k}L${a} ${-k}V${h - k - 6}Q${a} ${h - k} ${a - 6} ${h - k + 2}L${-b + 5} ${h + d - 1}Q${-b} ${h + d + 1} ${-b - 5} ${h + d - 1}L${-a + 5} ${h + k + 2}Q${-a} ${h + k} ${-a} ${h + k - 5}Z" fill="${left}"/>
    <path d="M${-b} ${d - 2}L${a} ${-k}V${h - k - 6}Q${a} ${h - k} ${a - 6} ${h - k + 2}L${-b + 5} ${h + d - 1}Q${-b} ${h + d} ${-b} ${h + d}Z" fill="${right}"/>
    <path d="M${-a} ${k}Q${-a} ${k - 4} ${-a + 6} ${k - 6}L${b - 6} ${-d - 2}Q${b} ${-d - 4} ${b + 6} ${-d - 2}L${a - 6} ${-k - 6}Q${a} ${-k - 4} ${a} ${-k}Q${a} ${-k + 2} ${a - 6} ${-k + 4}L${-b + 7} ${d}Q${-b} ${d + 2} ${-b - 7} ${d}L${-a + 6} ${k + 4}Q${-a} ${k + 2} ${-a} ${k}Z" fill="${top}" stroke="#e8e8f3" stroke-width=".8"/>
  `,
  )
}
const mug = `${shadow(0, 1, 15, 4, 0.46)}
  <path d="M7-14Q20-16 14-6Q12-3 7-5" fill="none" stroke="#d1d0df" stroke-width="3.5"/>
  <path d="M-9-17L-8-3Q-8 3 0 3T8-3L9-17Z" fill="${fill('steel')}"/>
  <ellipse cy="-17" rx="9" ry="3.6" fill="white"/><ellipse cy="-16.5" rx="7" ry="2.4" fill="#705149"/>`
const plant = `
  ${ground(0, 1, 23, 6)}
  ${[-54, -22, 5, 30, 60]
    .map((a, i) =>
      group(
        0,
        -17,
        `<path d="M0 0Q-17-15-3-34Q12-18 0 0" fill="${fill('leaf')}"/>
     <path d="M0 0L-2-26" stroke="#459a77" fill="none"/>`,
        a,
        [0.9, 1, 1.34, 1, 0.82][i],
      ),
    )
    .join('')}
  <path d="M-15-20H15L12-2Q0 5-12-2Z" fill="${fill('steel')}"/>
  <path d="M-15-20Q0-16 15-20" stroke="white" stroke-width="2" fill="none"/>`
const book = (color, tilt) => `<g transform="skewY(${tilt})">
  <rect x="-20" y="-8" width="40" height="8" rx="2" fill="${fill(color)}"/>
  <path d="M-16-6h36v4h-36z" fill="#fffcf7"/>
  <path d="M-19-8l12-8h33l-6 8Z" fill="${fill(color)}"/></g>`
const books =
  ground(2, 1, 29, 7) +
  book('cover', 4) +
  group(0, -8, book('folder', -2)) +
  group(1, -16, book('plastic', 6))

const note = (x, y, color, angle) =>
  group(
    x,
    y,
    `
  <rect width="21" height="20" y="2" rx="1.5" fill="#585172" opacity=".13"/>
  <rect width="21" height="20" rx="1" fill="${fill(color)}"/>
  <path d="M4 7H16M4 11H12" stroke="#352f61" stroke-opacity=".18" stroke-width="1.6" stroke-linecap="round"/>`,
    angle,
  )

const board = `
  ${shadow(3, 70, 120, 21, 0.18)}
  ${[-66, 55]
    .map(
      (
        x,
      ) => `<path d="M${x + 3} 22l-6 59m6-59 22 43" stroke="${fill('leg')}" stroke-width="5.5" stroke-linecap="round"/>
    ${shadow(x - 4, 81, 15, 5, 0.52)}${shadow(x + 25, 65, 14, 4)}`,
    )
    .join('')}
  <rect x="-81" y="-63" width="160" height="108" rx="6" fill="#c2c2d4"/>
  <rect x="-78" y="-64" width="160" height="108" rx="6" fill="white" stroke="#dfdfeb" stroke-width="3"/>
  <rect x="-74" y="-60" width="152" height="100" rx="4" fill="${fill('plastic')}"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="#9694b2" stroke-width="1.9">
    <path d="M-43-32H-26Q-9-32-9-17V-6m-5-6 5 6 5-6M-43 11H-29l-4-4m1 8 4-4"/>
    <path d="M14 6H45V-13m-4 5 4-5 4 5M13-34H27l-5-4m0 8 5-4"/>
  </g>
  ${note(-62, -46, 'folder', -4)}${note(-61, 0, 'aqua', 5)}${note(-15, -44, 'iris', 4)}
  ${note(-18, -1, 'rose', -4)}${note(34, -44, 'blue', 8)}${note(33, 3, 'sun', -5)}
  <path d="M-72 40H76l6 3H-66Z" fill="#babacf"/>
  <rect x="-67" y="42" width="148" height="4.5" rx="2" fill="#e3e3ed"/>
  <path d="M-28 39h17m6 0H10" stroke="#49455e" stroke-width="4" stroke-linecap="round"/>
  <path d="M-12 39h3" stroke="#8962ff" stroke-width="4"/>`

const planning = `
  <g transform="translate(2 -9) skewY(-9)">${board}</g>
  ${actor(-91, 38, 0.91, 'bun', 'sun', 'point')}
  ${actor(96, 22, 0.82, 'clover', 'aqua', 'check', -1)}
`
const focus = `
  ${cube(0, 0, 146, 68)}
  ${group(47, -8, mug, 0, 1.08)}
  ${actor(-9, -35, 1.04, 'ghost', 'pearl', 'type', -1, 'sit phones')}
  ${group(86, 72, plant, 0, 1.14)}
  ${group(-75, 81, books, 0, 0.94)}
`
const library = `
  ${cube(-56, -18, 161, 92, true)}
  ${group(-106, -12, mug)}
  ${actor(-51, -35, 1.08, 'orb', 'iris', 'type', 1, 'sit')}
  ${cube(67, 22, 133, 66)}
  ${actor(62, 6, 0.97, 'bun', 'melon', 'read', -1, 'sit')}
  ${group(-125, 98, plant, 0, 1.14)}
  ${group(-12, 114, books, 0, 1.03)}
`
const desk = `
  ${ground(0, 80, 125, 27)}
  ${[-72, 72]
    .map(
      (x) => `<rect x="${x - 7}" y="27" width="14" height="57" rx="6" fill="${fill('leg')}"/>
  ${shadow(x, 84, 22, 6, 0.45)}`,
    )
    .join('')}
  <ellipse cy="33" rx="115" ry="34" fill="#d4d4e4"/>
  <ellipse cy="28" rx="115" ry="34" fill="${fill('top')}" stroke="#e9e9f3"/>
  ${group(-47, 38, laptop, -3, 0.97)}
  <g transform="translate(34 40) skewX(-39) rotate(9) scale(1 .51)">
    <rect width="35" height="41" x="-17" y="-23" fill="#e0def4"/>
    <rect width="35" height="41" x="-18" y="-26" fill="#fff" stroke="#e0def4"/>
    <path d="M-9-10H7M-9-4H1M-9 3H9" stroke="#b4b2c8" stroke-width="2.4" stroke-linecap="round"/>
  </g>
  <path d="M38 51l27-9" stroke="#59488d" stroke-width="3" stroke-linecap="round"/>
  ${group(75, 30, mug)}
`
const meeting = `
  ${actor(-48, -22, 0.96, 'square', 'blue', 'meet')}
  ${actor(45, -25, 0.93, 'bean', 'mint', 'meet', -1)}
  ${desk}
  ${actor(113, 47, 0.9, 'heart', 'rose', 'wave', -1)}
`

const stations = {
  planning,
  focus,
  library,
  meeting,
  courier: actor(0, 0, 0.84, 'drop', 'melon', 'folder', -1),
  editor: actor(0, 0, 0.86, 'ghost', 'pearl', 'check', 1),
  reader: actor(0, 0, 0.8, 'orb', 'blue', 'folder', 1),
  reviewer: actor(0, 0, 0.9, 'clover', 'rose', 'check', -1),
}
export const companions = `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="100%" height="100%">
  ${materials}
  ${Object.entries(stations)
    .map(([name, svg]) => `<g data-station="${name}">${svg}</g>`)
    .join('')}
</svg>`
