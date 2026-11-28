import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts'
import Money from './Money'

function ChartTooltip({ active, payload, hidden, total }) {
  if (!active || !payload?.length) return null
  const { name, value } = payload[0]
  return (
    <div className="rounded-xl border border-white/10 bg-surface px-3 py-2 text-sm shadow-xl">
      <p className="font-medium text-text">{name}</p>
      <p className="text-text-muted">{hidden ? `${Math.round((value / total) * 100)}%` : <Money value={value} />}</p>
    </div>
  )
}

// Se carga bajo demanda (recharts pesa bastante) cuando el usuario abre el gráfico.
export default function SpendingChart({ data, hidden, total }) {
  return (
    <>
      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} cx="50%" cy="50%" innerRadius={55} outerRadius={78} paddingAngle={4} dataKey="value" stroke="none">
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.fill} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip hidden={hidden} total={total} />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap justify-center gap-2">
        {data.map((entry) => (
          <li key={entry.name} className="flex items-center rounded-full bg-white/5 px-2 py-1 text-xs text-text-muted">
            <span className="mr-2 h-2 w-2 rounded-full" style={{ backgroundColor: entry.fill }} aria-hidden="true" />
            {entry.name}: {Math.round((entry.value / total) * 100)}%
          </li>
        ))}
      </ul>
    </>
  )
}
