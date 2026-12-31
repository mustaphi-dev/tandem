// Seats and books share one view: the front faces the viewer and depth goes up to the right.
// The outline has the colour of its face, which rounds the corners and closes the seams.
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
      <ellipse cx="4" cy="114" rx="78" ry="6" fill="#EDECF6" />
      <g strokeWidth="5" strokeLinejoin="round">
        <path fill={side} stroke={side} d="M49 18L65-8V88L49 113Z" />
        <path fill={top} stroke={top} d="M-65 18L-49-8H65L49 18Z" />
        <path fill={front} stroke={front} d="M-65 18H49V113H-65Z" />
      </g>
    </g>
  )
}

// Seen from behind. The centre of the hinge is the mounting point on the table or lap.
export function Laptop({ x = 0, y, scale = 1 }: { x?: number; y: number; scale?: number }) {
  return (
    <g data-laptop="" transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cy="2.3" rx="36" ry="3.1" fill="#342551" opacity=".11" />
      <rect x="-32" y="-36" width="64" height="37" rx="4.5" fill="#9F9EBD" />
      <rect x="-30.7" y="-34.8" width="61.4" height="35" rx="3.6" fill="#E4E4F1" />
      <rect x="-30.7" y="-33.5" width="61.4" height="34" rx="3.4" fill="#CACADF" />
      <image x="-7" y="-24.5" width="14" height="14" href="/assets/mark.svg?v=3" />
      {/* The viewer is behind it: the hinge, the thin back edge of the base and its feet. */}
      <path d="M-25 2.8H-18M18 2.8H25" stroke="#595971" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="-31" y=".6" width="62" height="2.2" rx="1.1" fill="#8786A6" />
      <rect x="-25" y="-1.2" width="50" height="2.2" rx="1.1" fill="#595971" />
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
