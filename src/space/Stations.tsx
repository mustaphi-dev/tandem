import { Agent } from './Agents'
import { Board, Cube, Laptop } from './Furniture'

function Plant({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse rx="20" ry="3" fill="#E8E6F3" />
      <path d="M1-14Q-2-44-25-46Q-26-26 1-14" fill="#28B49A" />
      <path d="M1-16C-18-40 0-65 5-61Q15-51 1-16" fill="#8CDB9C" />
      <path d="M1-16Q3-43 22-42Q24-22 1-16" fill="#43C488" />
      <path d="M-15-23H15L11-4Q10 0 6 0H-6Q-10 0-11-4Z" fill="#BDB6E7" />
      <path d="M-15-22H6L3 0H-6Q-10 0-11-4Z" fill="#D9D4F8" />
    </g>
  )
}
function Books({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(-6)`}>
      {['#FFC456', '#8567EF', '#FF9362'].map((fill, i) => (
        <g key={fill} transform={`translate(${i === 1 ? 4 : -2} ${-i * 9})`}>
          <rect x="-22" y="-9" width="44" height="10" rx="2" fill={fill} />
          <path d="M-10-6H22V-2H-10Q-13-4-10-6Z" fill="#FFF" />
        </g>
      ))}
    </g>
  )
}
function Mug({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="5.5" cx="10" cy="-11" fill="none" stroke="#A29BCB" strokeWidth="3" />
      <path fill="#9790C6" d="M-11-20H11L9-3Q9 0 5 0H-5Q-9 0-9-3Z" />
      <ellipse cy="-20" rx="11" ry="3" fill="#E7E3FF" />
      <ellipse cy="-20" rx="8.4" ry="1.8" fill="#604348" />
      <path
        data-steam=""
        d="M-2-25C4-30-7-33 0-39"
        stroke="#C3BBE8"
        strokeWidth="2.5"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  )
}

function Planning() {
  return (
    <>
      <Board />
      <Agent shape="bun" job="present" x={-87} y={29} look={0.85} tilt={-3} />
      <Agent shape="clover" job="note" x={90} y={24} look={-0.68} size={0.96} tilt={4} />
    </>
  )
}
function Focus() {
  return (
    <>
      <Cube x={0} y={-5} edge={86} lavender />
      <Books x={-73} y={88} />
      <Plant x={83} y={89} />
      <Mug x={38} y={2} />
      <Agent shape="ghost" job="type" x={-10} y={-33} size={1.05} seated look={-0.32} />
      <g data-music="" fill="#8061F5" transform="translate(44 -55)">
        <path d="M0 0v-15l15-3V-3h-3v-10l-9 2V0Z" />
        <ellipse rx="5" ry="3.6" cx="-2" />
        <ellipse rx="5" ry="3.6" cx="10" cy="-3" />
      </g>
    </>
  )
}
function Library() {
  return (
    <>
      <Cube x={-54} y={-2} edge={91} lavender />
      <Cube x={57} y={22} edge={73} />
      <Mug x={-99} y={-3} />
      <Agent shape="orb" job="type" seated x={-48} y={-31} size={1.12} look={0.45} tilt={4} />
      <Agent shape="orange" job="read" seated x={59} y={-4} size={1.03} look={-0.45} tilt={-4} />
      <Plant x={-123} y={99} />
      <Books x={-11} y={112} />
    </>
  )
}
function Meeting() {
  return (
    <>
      <g transform="translate(-9 -61)">
        <g data-bubble="">
          <path fill="#EBE7FF" d="M-13-15H13C29-15 29 8 13 8H-5L-14 15L-13 8C-30 7-30-15-13-15Z" />
          {[-9, 0, 9].map((x) => (
            <circle key={x} cx={x} cy="-3" r="2.8" fill="#8762F6" />
          ))}
        </g>
      </g>
      <Agent shape="square" job="talk" seated x={-71} y={-16} look={0.76} tilt={-5} />
      <Agent shape="pill" job="listen" seated x={24} y={-17} look={-0.78} tilt={6} />
      <g transform="translate(-19 28)">
        <ellipse cy="43" rx="93" ry="10" fill="#F5F4FA" />
        <path d="M-78 5V38M0 6V50M76 8V38" stroke="#B7B3D5" strokeWidth="9" strokeLinecap="round" />
        <ellipse rx="110" ry="24" cy="5" fill="#D5D3EA" />
        <ellipse rx="110" ry="24" fill="#F1EFFB" />
        <path d="M26-1L65 5L54 15L17 9Z" fill="#FFF" stroke="#C2BEE6" strokeWidth="1.4" />
        <path d="M30 4L50 7M27 7L42 9" stroke="#B0A9D2" strokeWidth="1.4" />
        <path d="M60 15L70 6" stroke="#FF9036" strokeWidth="3.5" strokeLinecap="round" />
        <Mug x={-92} y={4} />
        <Laptop x={-40} y={9} scale={0.89} />
      </g>
      <Agent shape="heart" job="wave" x={115} y={33} look={-0.75} size={0.91} tilt={7} />
    </>
  )
}

export const stations = {
  planning: <Planning />,
  focus: <Focus />,
  library: <Library />,
  meeting: <Meeting />,
  courier: <Agent shape="drop" job="carry" y={-4} size={0.88} />,
  editor: <Agent shape="ghost" job="deliver" y={-3} size={0.85} />,
  reader: <Agent shape="sky" job="carry" y={-4} size={0.88} />,
  reviewer: <Agent shape="bloom" job="mail" y={-4} size={0.89} />,
}

export function Portrait() {
  return (
    <g>
      <Cube x={125} y={110} edge={112} lavender />
      <Cube x={260} y={153} edge={85} />
      <Plant x={31} y={245} />
      <Agent shape="ghost" job="type" seated x={126} y={73} size={1.39} look={0.33} />
      <Agent shape="bun" job="read" seated x={263} y={122} size={1.23} look={0.39} />
      <Books x={242} y={274} />
      <Agent shape="orb" job="wave" x={144} y={209} size={1.43} look={0.55} tilt={-6} />
    </g>
  )
}

// Both hands grip the same cable. Keep the plug anchored while the agents look around.
function Cable({ plug }: { plug: boolean }) {
  return (
    <g transform={plug ? 'translate(92 72)' : 'translate(268 72) scale(-1 1)'}>
      <g strokeLinecap="round" fill="none">
        <path d="M-35 6Q-53 21-30 27M32 16Q45 41 53 16" stroke="#201e2b" strokeWidth="5" />
        <path
          d="M-37 61C-56 61-84 66-84 51C-84 38-62 40-66 53C-52 49-52 26-30 27S6 40 47 12"
          stroke="#5534C2"
          strokeWidth="6"
        />
        {plug && <path d="M67 6h11M67 17h11" stroke="#746D91" strokeWidth="4.5" />}
      </g>
      <rect x="43" y="5" width="15" height="13" rx="4" fill="#5131BB" />
      <path d="M69 0H58A11.5 11.5 0 0 0 58 23H69Z" fill="#8061F5" />
      <rect x="65" y="-2" width="6" height="27" rx="3" fill="#593ACB" />
      <g fill="#201e2b">
        <circle cx="-30" cy="27" r="6.5" />
        <circle cx="51" cy="16" r="6.5" />
      </g>
    </g>
  )
}

export function Disconnected() {
  return (
    <>
      <Agent shape="orb" job="connect" x={92} y={72} look={0.86} size={1.2} tilt={5} />
      <Agent shape="bun" job="connect" x={268} y={72} look={-0.86} size={1.2} tilt={-5} />
      <Cable plug />
      <Cable plug={false} />
      <path
        d="M168 51l-8-9m23 4V31m15 20 8-9"
        fill="none"
        stroke="#F7AD21"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </>
  )
}
