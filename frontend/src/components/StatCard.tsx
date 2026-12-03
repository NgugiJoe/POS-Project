import type { LucideIcon } from 'lucide-react'

interface StatCardProps {
  title: string
  value: string
  description: string
  icon: LucideIcon
  variant?: 'green' | 'blue' | 'orange' | 'purple'
}

const variants = {
  green: 'bg-emerald-100 text-emerald-700',
  blue: 'bg-blue-100 text-blue-700',
  orange: 'bg-orange-100 text-orange-700',
  purple: 'bg-violet-100 text-violet-700',
}

export default function StatCard({
  title,
  value,
  description,
  icon: Icon,
  variant = 'green',
}: StatCardProps) {
  return (
    <article
      className="rounded-xl border border-slate-200
                 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center justify-between">
        <p
          className="text-sm font-medium
                     text-slate-500"
        >
          {title}
        </p>

        <div
          className={`rounded-lg p-2.5
                      ${variants[variant]}`}
        >
          <Icon size={21} />
        </div>
      </div>

      <h3
        className="mt-4 text-xl font-bold
                   tracking-tight text-slate-900
                   sm:text-2xl"
      >
        {value}
      </h3>

      <p className="mt-2 text-xs text-slate-500">
        {description}
      </p>
    </article>
  )
}