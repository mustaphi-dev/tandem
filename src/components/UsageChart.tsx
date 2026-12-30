import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ReactNode } from 'react'
import type { AccountDay, Part, UsageDay } from './Usage'

function formatTokens(value: number) {
  const n = Number(value)
  if (n >= 1000) return Math.round(n / 1000) + 'k'
  return String(n)
}
function formatDay(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
const colours = ['var(--accent)', 'var(--live)', 'var(--warn-text)']
export default function UsageChart({
  days,
  accounts,
  parts,
}: {
  days: UsageDay[]
  accounts: AccountDay[]
  parts: Part[]
}): ReactNode {
  // One colour per account, as in the bar above. Accounts since disconnected share one more.
  const series = parts.map((part, i) => ({
    name: part.name,
    colour: colours[Math.min(i, 2)],
    on: (day: UsageDay) =>
      i ? (accounts.find((a) => a.account === part.id && a.day === day.day)?.tokens ?? 0) : day.tokens,
  }))
  const gone = accounts.filter((a) => !parts.some((part) => part.id === a.account))
  if (gone.length)
    series.push({
      name: 'Disconnected accounts',
      colour: 'var(--muted)',
      on: (day) => gone.reduce((sum, a) => sum + (a.day === day.day ? a.tokens : 0), 0),
    })
  const data = days.map((day) => ({
    label: formatDay(day.day),
    ...Object.fromEntries(series.map((item, i) => ['s' + i, item.on(day)])),
  }))
  return (
    <figure className="usage-chart">
      <figcaption>Tokens, last 30 days</figcaption>
      <div className="usage-plot">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--chart-line)" />
            <XAxis
              dataKey="label"
              interval={4}
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              width={44}
              tickFormatter={formatTokens}
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: 'var(--hover)' }}
              contentStyle={{
                background: 'var(--raised)',
                border: 0,
                borderRadius: 8,
                boxShadow: 'var(--shadow-menu)',
                color: 'var(--ink)',
              }}
              formatter={(value, name) => [Number(value).toLocaleString(), name]}
            />
            {series.map((item, i) => (
              <Bar
                key={item.name + i}
                stackId="day"
                dataKey={'s' + i}
                name={item.name}
                fill={item.colour}
                stroke="var(--paper)"
                strokeWidth={series.length > 1 ? 1 : 0}
                maxBarSize={14}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
