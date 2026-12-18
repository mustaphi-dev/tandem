// All seats use the same projection. One unit of height is the same
// length as a side of the top square before it is projected.
export function Cube({
  x,
  y,
  edge,
  lavender = false,
}: {
  x: number
  y: number
  edge: number
  lavender?: boolean
}) {
  const [top, front, side] = lavender
    ? ['#F2EFFF', '#DFD7FF', '#C0B1F7']
    : ['#F8F8FF', '#E9E9F6', '#D3D3E9']
  return (
    <g data-cube="" transform={`translate(${x} ${y}) scale(${edge / 100})`}>
      {/* Shared corners keep neighbouring faces flush at fractional sizes. */}
      <path fill="#625694" opacity=".075" d="M-70 88L-22 71 77 103 25 121Z" />
      <path
        fill={front}
        d="M-67-5Q-67-8-64-9L-26-21Q-23-22-20-21L64 7Q67 8 67 11V99Q67 102 64 103L26 115Q23 116 20 115L-64 87Q-67 86-67 83Z"
      />
      <path fill={side} d="M23 21L67 8.7V99Q67 102 64 103L26 115Q24.5 115.5 23 115.5Z" />
      <path
        fill={top}
        d="M-65-9L-26-21Q-23-22-20-21L65 7Q69 8.5 65 10L26 22Q23 23 20 22L-65-6Q-69-7.5-65-9Z"
      />
      <path
        d="M-64-6L20 22Q23 23 26 22L64 10"
        stroke="#FFF"
        strokeOpacity=".65"
        strokeWidth="1.35"
        fill="none"
      />
    </g>
  )
}

// The centre of the hinge is the mounting point on the table or lap.
export function Laptop({ x = 0, y, scale = 1 }: { x?: number; y: number; scale?: number }) {
  return (
    <g data-laptop="" transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cy="2.3" rx="36" ry="3.1" fill="#342551" opacity=".11" />
      <path fill="#9F9EBD" d="M-31 0L-32-31Q-32-36-27-36H27Q32-36 32-31L31 0Z" />
      <path
        fill="#E4E4F1"
        d="M-29.7 0L-30.7-31Q-30.7-34.8-26.6-34.8H26.6Q30.7-34.8 30.7-31L29.7 0Z"
      />
      <path
        fill="#CACADF"
        d="M-29.7 0L-30.7-30Q-30.7-33.5-26.6-33.5H26.6Q30.7-33.5 30.7-30L29.7 0Z"
      />
      <image x="-7" y="-24.5" width="14" height="14" href="/assets/mark.svg?v=3" />
      <path fill="#8786A6" d="M-35-1H35V.1Q34 3 29 3H-29Q-34 3-35 .1Z" />
      <rect x="-23" y="-1.2" width="46" height="2.1" rx="1" fill="#595971" />
    </g>
  )
}

function Arrow({ x }: { x: number }) {
  return (
    <path
      transform={`translate(${x} 0)`}
      d="M-7 0H7M2-5L7 0L2 5"
      stroke="#656180"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  )
}

export function Board() {
  return (
    <g data-board="">
      <ellipse cy="62" rx="68" ry="4" fill="#F2F1F9" />
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path fill="#AFABC9" d="M28 6H35L48 62H41Z" />
          <path fill="#716B91" d="M39 56H48L49 62H40Z" />
        </g>
      ))}
      <rect x="-82" y="-77" width="164" height="94" rx="8" fill="#AAA7C7" />
      <rect x="-82" y="-80" width="164" height="94" rx="8" fill="#CFCEE3" />
      <rect x="-78" y="-76" width="156" height="86" rx="5" fill="#FBFBFF" />
      {/* Idea, draft, done. All centres and arrow tips share one baseline. */}
      <g transform="translate(0 -37)">
        <g transform="translate(-54 0)">
          <path d="M-5 8C-5 3-11 3-11-5A11 11 0 1 1 11-5C11 3 5 3 5 8Z" fill="#FFBC27" />
          <path d="M-5 8V5L0 1 5 5V8" fill="#FFA324" />
          <path d="M-5 10H5V12A5 5 0 0 1-5 12Z" fill="#6D6787" />
          <path
            d="M-6-6Q-5-10-1-11"
            fill="none"
            stroke="#FFF4BD"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M-15-6L-18-7M15-6L18-7M-11-16L-14-19M11-16L14-19M0-21V-24"
            stroke="#EF9D16"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </g>
        <Arrow x={-26} />
        <path d="M-10-17H4L13-8V14Q13 17 10 17H-10Q-13 17-13 14V-14Q-13-17-10-17Z" fill="#8961EE" />
        <path d="M4-17V-11Q4-8 7-8H13Z" fill="#D9CCFF" />
        <path d="M-6.5-2H6.5M-6.5 5H3" stroke="#FFF" strokeWidth="2.8" strokeLinecap="round" />
        <Arrow x={26} />
        <circle cx="54" r="15.5" fill="#20B993" />
        <path
          d="M46.5 0L52 5.5L62-5.5"
          fill="none"
          stroke="white"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <rect x="-56" y="8" width="112" height="6" rx="2" fill="#918EAE" />
      <path d="M-54 8H54" stroke="#ABA8C9" strokeWidth="2" strokeLinecap="round" />
      <rect x="24" y="3" width="23" height="4.5" rx="2" fill="#B1AEC9" />
      <path d="M41 5H47" stroke="#6842D8" strokeWidth="4.5" strokeLinecap="round" />
    </g>
  )
}
