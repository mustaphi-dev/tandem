import { sql } from 'drizzle-orm'
import type { Database } from './database.ts'
import { notDeleted } from './tombstone.ts'

/** What connected accounts used on each of the last 30 days. Days without use have no row. */
export async function accountHistory(db: Database, owner: string) {
  const [rows] = await db.atomic([
    sql`select account, to_char(day, 'YYYY-MM-DD') as day, tokens from tandem.account_usage
        where owner=${owner} and day > current_date - 30 order by day, account`,
  ])
  return (rows as { account: string; day: string; tokens: number }[]).map((row) => ({
    account: String(row.account),
    day: String(row.day),
    tokens: Number(row.tokens),
  }))
}
export async function recordAccount(db: Database, owner: string, account: string, tokens: number) {
  await db.atomic([
    sql`insert into tandem.account_usage(owner,account,day,tokens) select ${owner}::text,${account}::text,current_date,${Math.ceil(tokens)}::bigint where ${notDeleted(owner)} on conflict (owner,day,account) do update set tokens=tandem.account_usage.tokens+excluded.tokens`,
  ])
}
/**
 * Passes an OpenRouter reply through unchanged and reports its total, which arrives in the last event
 * before [DONE]. A reply that is stopped early has no total and is not counted.
 */
export function countTokens(
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  onUsage: (tokens: number) => Promise<void>,
) {
  const decoder = new TextDecoder()
  let buffer = ''
  let counted = false
  return body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      async transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          if (counted || !line.startsWith('data:') || !line.includes('"usage"')) continue
          try {
            const total = JSON.parse(line.slice(5)).usage?.total_tokens
            if (!Number.isFinite(total) || total <= 0) continue
            counted = true
            // Saved before the reply ends, while the server is still running.
            await onUsage(total)
          } catch (error) {
            // The reply matters more than the chart.
            console.error('Account usage not saved:', (error as Error)?.name)
          }
        }
        controller.enqueue(chunk)
      },
    }),
  )
}
