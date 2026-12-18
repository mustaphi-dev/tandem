// Reference the same paths as the static favicon and workspace icon.
export function BrandMark() {
  const mark = '/assets/mark.svg?v=3'
  return (
    <svg className="brand-mark" aria-hidden="true" width={35} height={35} viewBox="0 0 40 40">
      <use href={mark + '#back'} />
      <use href={mark + '#middle'} />
      <use href={mark + '#front'} />
    </svg>
  )
}
