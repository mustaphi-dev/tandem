import { Agent, Laptop } from './Agents'

function Cube({
  x,
  y,
  width,
  height,
  lavender = false,
}: {
  x: number
  y: number
  width: number
  height: number
  lavender?: boolean
}) {
  const edge = width * 0.17
  return (
    <g transform={`translate(${x} ${y})`} strokeLinejoin="round" strokeWidth="5">
      <path
        d={`M${-width * 0.52} 0l${width * 0.68} ${edge}v${height}l${-width * 0.68} ${-edge}Z`}
        stroke={lavender ? '#DDD5FF' : '#F1F0FA'}
        fill={lavender ? '#DDD5FF' : '#F1F0FA'}
      />
      <path
        d={`M${width * 0.16} ${edge}l${width * 0.32} ${-edge}v${height}l${-width * 0.32} ${edge}Z`}
        stroke={lavender ? '#C0AFFD' : '#DBDAEE'}
        fill={lavender ? '#C0AFFD' : '#DBDAEE'}
      />
      <path
        d={`M${-width * 0.52} 0l${width * 0.32} ${-edge}l${width * 0.68} ${edge}l${-width * 0.32} ${edge}Z`}
        stroke={lavender ? '#F1ECFF' : '#FAF9FF'}
        fill={lavender ? '#F1ECFF' : '#FAF9FF'}
      />
    </g>
  )
}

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

function Board() {
  return (
    <g transform="rotate(-4 0 0)">
      <path d="M-40 9L-51 53M40 9L50 53" stroke="#A39DBE" strokeWidth="5.5" strokeLinecap="round" />
      <rect x="-71" y="-69" width="142" height="90" rx="7" fill="#C6C3DB" />
      <rect
        x="-71"
        y="-73"
        width="142"
        height="90"
        rx="7"
        fill="#F8F8FF"
        stroke="#D3CFE7"
        strokeWidth="3"
      />
      <g
        fill="none"
        stroke="#757390"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M-30-34C-20-37-30-52-15-52l-5-4M-15-52l-5 5M-29-34C-18-31-29-9-16-9l-4-5M-16-9l-5 5" />
        <path d="M14-51C36-51 19-31 33-31l-5-5M33-31l-6 4M15-8Q41-8 44-14" />
      </g>
      {(
        [
          [-45, -34, '#FFCF63', -5],
          [0, -51, '#AA90FF', 5],
          [0, -9, '#FFA5B5', -7],
          [47, -31, '#6DE1C1', 7],
        ] as const
      ).map(([x, y, fill, angle]) => (
        <g key={y} transform={`translate(${x} ${y}) rotate(${angle})`}>
          <rect x="-11" y="-10" width="22" height="21" rx="2" fill={fill} />
          <path
            d="M-6-3H6M-6 2H2"
            stroke="#302951"
            strokeOpacity=".48"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      ))}
      <path d="M-50 17H53" stroke="#B1ABCD" strokeWidth="5" strokeLinecap="round" />
      <path d="M27 13H45" stroke="#5C3AC7" strokeWidth="4" strokeLinecap="round" />
    </g>
  )
}

function Planning() {
  return (
    <>
      <Board />
      <Agent shape="bun" job="present" x={-87} y={24} look={0.85} tilt={-6} />
      <Agent shape="clover" job="note" x={89} y={15} look={-0.68} size={0.9} tilt={6} />
    </>
  )
}
function Focus() {
  return (
    <>
      <Cube x={0} y={10} width={115} height={63} lavender />
      <Books x={-76} y={74} />
      <Plant x={86} y={72} />
      <Mug x={39} y={9} />
      <Agent shape="ghost" job="type" x={-9} y={-24} size={1.05} seated look={-0.32} />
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
      <Cube x={-53} y={4} width={120} height={79} lavender />
      <Cube x={60} y={30} width={99} height={47} />
      <Mug x={-92} y={-1} />
      <Agent shape="orb" job="type" seated x={-45} y={-28} size={1.16} look={0.45} tilt={7} />
      <Agent shape="orange" job="read" seated x={68} y={3} size={1.06} look={-0.45} tilt={-4} />
      <Plant x={-123} y={89} />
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
      <Agent shape="pill" job="listen" seated x={32} y={-17} look={-0.78} tilt={6} />
      <g transform="translate(-19 28)">
        <ellipse cy="43" rx="93" ry="10" fill="#F5F4FA" />
        <path d="M-78 5V38M0 6V50M76 8V38" stroke="#B7B3D5" strokeWidth="9" strokeLinecap="round" />
        <ellipse rx="110" ry="24" cy="5" fill="#D5D3EA" />
        <ellipse rx="110" ry="24" fill="#F1EFFB" />
        <path d="M26-1L65 5L54 15L17 9Z" fill="#FFF" stroke="#C2BEE6" strokeWidth="1.4" />
        <path d="M30 4L50 7M27 7L42 9" stroke="#B0A9D2" strokeWidth="1.4" />
        <path d="M60 15L70 6" stroke="#FF9036" strokeWidth="3.5" strokeLinecap="round" />
        <Mug x={-84} y={-1} />
        <Laptop x={-29} y={-24} scale={0.95} />
      </g>
      <Agent shape="heart" job="wave" x={112} y={32} look={-0.75} size={0.91} tilt={7} />
    </>
  )
}

export const stations = {
  planning: <Planning />,
  focus: <Focus />,
  library: <Library />,
  meeting: <Meeting />,
  courier: <Agent shape="drop" job="carry" y={-4} size={0.88} />,
  editor: <Agent shape="ghost" job="note" y={-3} size={0.85} />,
  reader: <Agent shape="sky" job="carry" y={-4} size={0.88} />,
  reviewer: <Agent shape="bloom" job="mail" y={-4} size={0.89} />,
}

export function Portrait() {
  return (
    <g>
      <Cube x={134} y={117} width={155} height={104} lavender />
      <Cube x={263} y={163} width={111} height={69} />
      <Plant x={31} y={245} />
      <Agent shape="ghost" job="type" seated x={138} y={74} size={1.39} look={0.33} />
      <Agent shape="bun" job="read" seated x={264} y={132} size={1.23} look={0.39} />
      <Books x={242} y={274} />
      <Agent shape="orb" job="wave" x={144} y={209} size={1.43} look={0.55} tilt={-6} />
    </g>
  )
}
