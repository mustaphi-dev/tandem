import type { ReactNode } from 'react'

const ink = '#201e2b'
const violet = '#7045ef'

// Every silhouette shares a face origin, with the ground 49 units below it.
const shapes = {
  bun: (
    <path fill="#FFBF32" d="M-39 15C-38-13-21-30 1-30S39-10 39 16Q39 27 28 27H-28Q-40 27-39 15Z" />
  ),
  clover: (
    <path
      fill="#28C3A3"
      d="M0-27C-27-48-51-17-29 1C-50 26-19 49 1 29C23 50 49 23 29 0C48-25 20-48 0-27Z"
    />
  ),
  ghost: (
    <path
      fill="#DAD4FF"
      d="M-41 24C-27 3-39-37-2-37C31-37 26-8 35 9C43 23 37 30 27 27Q19 24 15 30Q8 40-3 32Q-9 27-16 33Q-28 43-30 31Q-49 37-41 24Z"
    />
  ),
  orb: <circle r="36.5" fill="#9061F8" />,
  orange: (
    <path
      fill="#FF8245"
      d="M-38 13C-32-13-10-40 8-32C30-22 40 7 37 21C35 31 24 31 3 31H-21Q-43 31-38 13Z"
    />
  ),
  drop: (
    <path
      fill="#FF762F"
      d="M-35 4C-33-11-24-23-13-37C-7-45 3-42 12-35C30-21 41-5 35 14C25 46-39 47-35 4Z"
    />
  ),
  sky: <circle r="36" fill="#4886FF" />,
  square: <rect x="-35" y="-35" width="70" height="70" rx="23" fill="#5687FF" />,
  pill: <rect x="-30" y="-40" width="60" height="78" rx="30" fill="#60D58C" />,
  heart: (
    <path
      fill="#FF6191"
      d="M0-23C-21-46-51-23-37 3C-30 16-9 35 0 35C8 35 31 13 37 0C50-27 18-44 0-23Z"
    />
  ),
  bloom: (
    <path
      fill="#FF74AE"
      d="M0-27C-24-48-50-18-31 2C-51 25-19 49 0 28C21 49 50 24 30 0C49-24 20-48 0-27Z"
    />
  ),
}
type Job = 'present' | 'note' | 'type' | 'read' | 'carry' | 'mail' | 'wave' | 'talk' | 'listen'
type Shape = keyof typeof shapes

function Arm({ d, children }: { d: string; children?: ReactNode }) {
  return (
    <g>
      <path d={d} fill="none" stroke={ink} strokeWidth="3.7" strokeLinecap="round" />
      {children}
    </g>
  )
}

export function Laptop({ x = 0, y = 10, scale = 1 }: { x?: number; y?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path fill="#777492" d="M-29 29H32Q33 34 29 34H-32Q-38 34-38 31V29Z" />
      <g transform="skewX(-8)">
        <rect x="-23" y="-2" rx="3.5" width="57" height="33" fill="#9999BF" />
        <rect x="-21" y="-2" rx="3.5" width="56" height="32" fill="#C5C6E4" />
        <image x="-1" y="7" width="16" height="16" href="/assets/mark.svg?v=3" />
      </g>
    </g>
  )
}

function Gear({ job }: { job: Job }) {
  switch (job) {
    case 'carry':
      return (
        <g transform="translate(7 22) rotate(-9)">
          <path fill="#ED881C" d="M-25-14Q-25-17-21-17H-9L-5-12H23Q26-12 26-9V15H-25Z" />
          <rect x="-21" y="-13" width="43" height="23" rx="1.5" fill="#FFF" transform="rotate(5)" />
          <path
            fill="#FFCE54"
            d="M-24-8H25Q28-8 27-4L24 14Q24 17 20 17H-20Q-23 17-24 13L-27-4Q-28-8-24-8Z"
          />
          <rect x="-18" y="-3" width="13" height="4" rx="1" fill="#FFFAE5" />
        </g>
      )
    case 'mail':
      return (
        <g transform="translate(4 24) rotate(9)">
          <rect
            x="-25"
            y="-14"
            width="50"
            height="31"
            rx="4"
            fill="#FFFDF7"
            stroke="#BFB8ED"
            strokeWidth="1.5"
          />
          <path d="M-23-11L-4 3Q0 6 4 3L23-11" stroke="#BFB8ED" strokeWidth="2" fill="none" />
          <circle r="4.4" cy="3" fill={violet} />
        </g>
      )
    case 'note':
      return (
        <g transform="translate(-8 23) rotate(12)">
          <rect x="-17" y="-18" width="34" height="39" rx="4" fill="#6253AD" />
          <rect x="-14" y="-14" width="28" height="32" rx="2" fill="#FFF" />
          <rect x="-7" y="-20" width="14" height="9" rx="2" fill="#373456" />
          <path
            d="M-8-4H8M-8 2H8M-8 8H2"
            fill="none"
            stroke="#BEB4F5"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <g data-pencil="">
            <path d="M5 7L20-13" stroke="#FFAE23" strokeWidth="4" />
            <path d="M5 7L3 10" stroke={ink} strokeWidth="2" />
          </g>
        </g>
      )
    case 'read':
      return (
        <g transform="translate(-2 22) rotate(4)">
          <path d="M-32-14Q-12-17 0-10Q12-17 32-14V13L0 17L-32 13Z" fill="#FFF" />
          <path d="M-34-11Q-16-14 0-6V21Q-12 13-33 15Z" fill="#5635BA" />
          <path d="M34-11Q16-14 0-6V21Q12 13 33 15Z" fill="#7851F6" />
          <path d="M7-3L23-6" stroke="#BBA9FF" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M-24-10V1L-20-1L-17 2V-10Z" fill="#FFC940" />
        </g>
      )
    default:
      return null
  }
}

function Headphones() {
  return (
    <g fill={ink}>
      <path d="M-34 0C-38-56 32-58 31-1" stroke={ink} fill="none" strokeWidth="6" />
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${side * 33 - 2} -3) rotate(${-side * 7})`}>
          <rect x="-8" y="-14" width="16" height="29" rx="7" />
          <rect x={side < 0 ? -12 : 5} y="-9" width="7" height="19" rx="3.5" fill="#645E82" />
        </g>
      ))}
    </g>
  )
}

function Gesture({ job }: { job: Job }) {
  if (job === 'present')
    return (
      <>
        <Arm d="M-31 7Q-49 9-43 24">
          <circle cx="-43" cy="24" r="4" />
        </Arm>
        <g data-gesture="">
          <Arm d="M29 6Q48 6 54-9">
            <path d="M50-1L74-49" stroke={ink} strokeWidth="2.7" strokeLinecap="round" />
            <circle cx="74" cy="-49" r="3.5" fill={violet} />
            <circle cx="54" cy="-9" r="5" />
          </Arm>
        </g>
      </>
    )
  if (job === 'wave' || job === 'talk')
    return (
      <>
        <g data-gesture="">
          <Arm d="M-30 8Q-48 9-48-12">
            <circle r="5" cx="-48" cy="-12" />
            <path
              d="M-51-12l-4-5M-48-13l-1-7M-46-12l3-6"
              stroke={ink}
              strokeWidth="3.6"
              strokeLinecap="round"
            />
          </Arm>
        </g>
        <Arm d="M30 5Q43 12 36 22">
          <circle cx="36" cy="22" r="4" />
        </Arm>
      </>
    )
  if (job === 'listen') return <Arm d="M22 6Q39 4 38 21" />
  return null
}

function Legs({ seated }: { seated: boolean }) {
  return (
    <>
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${side * (seated ? 16 : 13)} 0)`}>
          <g data-foot={side}>
            <path
              d={seated ? 'M0 23Q-4 29 0 47' : 'M0 21V46'}
              stroke={ink}
              strokeWidth="4.6"
              strokeLinecap="round"
              fill="none"
            />
            <path
              transform={`scale(${side} 1)`}
              d="M-3 46Q-3 41 2 41C9 41 14 46 12 49Q11 51 6 51H1Q-3 51-3 46Z"
            />
          </g>
        </g>
      ))}
    </>
  )
}

type Props = {
  shape: Shape
  job: Job
  x?: number
  y?: number
  size?: number
  look?: number
  tilt?: number
  seated?: boolean
}

export function Agent({
  shape,
  job,
  x = 0,
  y = 0,
  size = 1,
  look = 0,
  tilt = 0,
  seated = false,
}: Props) {
  const floating = shape === 'ghost'
  const hands =
    job === 'note'
      ? [-23, 9]
      : job === 'read'
        ? [-33, 29]
        : job === 'carry'
          ? [-17, 31]
          : job === 'mail'
            ? [-19, 27]
            : null
  const eyeY = job === 'type' || job === 'note' ? -10 : hands ? -8 : 0
  return (
    <g
      data-agent={shape}
      data-job={job}
      data-look={look}
      data-x={x}
      data-y={y}
      data-size={size}
      transform={`translate(${x} ${y}) scale(${size})`}
      fill={ink}
    >
      {!seated && (
        <ellipse data-shadow="" cx="0" cy="51" rx={floating ? 26 : 31} ry="4.3" fill="#EDECF6" />
      )}
      {!floating && <Legs seated={seated} />}
      <g data-body="">
        <g transform={`rotate(${tilt})`}>
          <Gesture job={job} />
          {shapes[shape]}
          {shape === 'ghost' && job === 'type' && <Headphones />}
          <g transform={`translate(0 ${eyeY})`}>
            <g data-face="">
              {[-1, 1].map((side) => (
                <rect
                  data-eye={side}
                  key={side}
                  x={side * 10 - 4.2}
                  y="-9"
                  width="8.4"
                  height="18"
                  rx="4.2"
                />
              ))}
            </g>
          </g>
        </g>
        {hands && (
          <g data-grip="">
            {hands.map((hand, i) => (
              <Arm key={i} d={`M${i ? 29 : -29} 10Q${i ? 41 : -41} 23 ${hand} 25`} />
            ))}
            <Gear job={job} />
            {hands.map((hand, i) => (
              <ellipse
                key={i}
                cx={hand}
                cy={i === 1 && job === 'note' ? 23 : 26}
                rx="5.5"
                ry="5.1"
              />
            ))}
          </g>
        )}
      </g>
      {job === 'type' && <Laptop x={look * 6} y={11} scale={0.95} />}
    </g>
  )
}
