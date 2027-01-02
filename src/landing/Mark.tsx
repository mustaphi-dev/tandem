/** The Tandem mark (public/assets/mark.svg) in shades of white, or of black on a light page. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 3 40 34" aria-hidden="true">
      <path
        fill="var(--mark-back)"
        d="M3.5 36.5C1.5 36.5 .2 35 .6 33L4 15.5C5.4 8.5 11.2 3.5 18.2 3.5C24.2 3.5 27.8 7.5 26 15.5L21 36.5Z"
      />
      <path
        fill="var(--mark-middle)"
        d="M4.6 36.5L9 19.5C10.8 12.5 16.7 7.5 23.7 7.5C30.7 7.5 34.5 12 32.5 19.5L28 36.5Z"
      />
      <g>
        <path
          fill="currentColor"
          d="M9.8 36.5L14 23.5C16.25 16.5 22.2 11.5 29.2 11.5C36.2 11.5 40.6 16.9 39 23.5L36.6 33.4Q35.85 36.5 32.6 36.5Z"
        />
        <g fill="var(--mark-eyes)" transform="skewX(-7)">
          <rect x="24.5" y="21" width="3.5" height="7" rx="1.75" />
          <rect x="32.5" y="21" width="3.5" height="7" rx="1.75" />
        </g>
      </g>
    </svg>
  )
}
