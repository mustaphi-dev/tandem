import { offered } from './models.ts'
import { builtin } from '../core/types.ts'
import { providerOf } from '../core/providers.ts'

/** An AI as people know it, such as Claude. Its exact models come from the accounts that have it. */
export type Family = { family: string; provider: string }
type Source = Family & { accountId: string }

const known = new Set(offered.map((x) => x.family))
/** An AI that Tandem doesn't know by name goes by its maker's. */
export const familyName = ({ family, provider }: Family) => (known.has(family) ? family : provider || family)

/** Every AI to choose from: the ones Tandem lists, then any other that a connected account has. */
export function families(models: Source[]): Family[] {
  const rest = new Map<string, Family>()
  for (const { family, provider } of models) if (!known.has(family)) rest.set(family, { family, provider })
  return [...offered, ...[...rest.values()].sort((a, b) => familyName(a).localeCompare(familyName(b)))]
}

/** How the person can use this AI now. */
export function access(models: Source[], family: string) {
  const ids = models.filter((m) => m.family === family).map((m) => m.accountId)
  return {
    included: ids.filter((id) => id === builtin.id).length,
    openRouter: ids.some((id) => id !== builtin.id && !providerOf(id)),
    key: ids.some((id) => !!providerOf(id)),
  }
}
export function accessText({ included, openRouter, key }: ReturnType<typeof access>) {
  if (openRouter || key)
    return (
      'Ready through ' + [openRouter && 'OpenRouter', key && 'your API key'].filter(Boolean).join(' and ')
    )
  if (included) return included + (included === 1 ? ' model' : ' models') + ' included'
  return 'Not connected'
}
