// Two tabs or devices can change the same session. These rules put both sets of changes together (ADR-0059).
type Fields = Record<string, any>

const plain = (v: unknown): v is Fields => !!v && typeof v === 'object' && !Array.isArray(v)
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const key = (item: any) => item?.id ?? item?.handle
const listed = (v: unknown): v is any[] => Array.isArray(v) && v.every((item) => key(item) !== undefined)
// Their parts belong together, so one copy is taken whole.
const whole = new Set(['summary', 'draftBase', 'proposal'])

/** What this tab changed since `base`, added to the newer copy. A value changed in both stays as it is here. */
export function combine(base: any, mine: any, theirs: any, name = ''): any {
  if (plain(mine) && plain(theirs) && !whole.has(name)) {
    const all: Fields = {}
    for (const field of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const value = combine(base?.[field], mine[field], theirs[field], field)
      if (value !== undefined) all[field] = value
    }
    return all
  }
  if (same(mine, base)) return theirs
  if (same(theirs, base) || !listed(mine) || !listed(theirs)) return mine
  const at = (list: any, id: unknown) => (listed(list) ? list.find((item) => key(item) === id) : undefined)
  return [
    ...theirs
      .filter((item) => at(mine, key(item)) || !at(base, key(item)))
      .map((item) => {
        const own = at(mine, key(item))
        return own && !same(own, at(base, key(item))) ? own : item
      }),
    ...mine.filter((item) => !at(theirs, key(item)) && !at(base, key(item))),
  ]
}

const take = (to: Fields, from: Fields, fields: string[]) => {
  for (const field of fields)
    if (from[field] === undefined) delete to[field]
    else to[field] = from[field]
}
const union = (a: unknown, b: unknown) => [...new Set([...((a as []) || []), ...((b as []) || [])])]

/**
 * A session's fields from both copies. `chose` means this person picked the models in this tab.
 * `other` is an open draft from the other copy that this one cannot also hold.
 */
export function combineSession(base: Fields, mine: Fields, theirs: Fields, chose: boolean) {
  const all = combine(base, mine, theirs)
  take(all, chose || !theirs.team ? mine : theirs, ['team', 'roles', 'lead', 'target'])
  // Text sent or cleared here does not remove what is being typed elsewhere.
  if (!mine.input && theirs.input && !same(theirs.input, base.input)) all.input = theirs.input
  if (all.updated) all.updated = Math.max(mine.updated || 0, theirs.updated || 0)
  for (const field of ['gone', 'dropped'])
    if (mine[field] || theirs[field]) all[field] = union(theirs[field], mine[field])
  if (!same(all.proposal, mine.proposal)) take(all, theirs, ['proposal', 'decisions'])
  const draft = ['workingDraft', 'draftBase', 'draftCover']
  const changed = !same(theirs.workingDraft, base.workingDraft)
  const mineToo = !same(mine.workingDraft, base.workingDraft)
  const keepsTheirs = changed && (!mineToo || mine.workingDraft === undefined)
  take(all, keepsTheirs ? theirs : mine, draft)
  // A copy saved by an older version can lack a field that every session needs.
  for (const field of ['title', 'mode', 'input', 'context', 'team', 'roles', 'lead', 'target'])
    all[field] ??= mine[field]
  const clash = changed && !keepsTheirs && !same(theirs.workingDraft, mine.workingDraft)
  return { all, other: clash ? (theirs.workingDraft as string | undefined)?.trim() : '' }
}
