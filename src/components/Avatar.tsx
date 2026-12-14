import { modelMark } from '../marks.ts'

export function Avatar({ family, name }: { family: string; name?: string }) {
  const user = family === 'You'
  return (
    <span aria-hidden="true" className={'avatar ' + (user ? 'You' : 'vendor mark ' + family)}>
      {user ? (
        (name || 'You')
          .split(' ')
          .map((n) => n[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
      ) : (
        <img src={modelMark(family)} alt="" />
      )}
    </span>
  )
}
