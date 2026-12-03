import { Construction } from 'lucide-react'

interface PlaceholderProps {
  title: string
  description: string
}

export default function Placeholder({
  title,
  description,
}: PlaceholderProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {title}
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          {description}
        </p>
      </div>

      <div
        className="flex min-h-80 flex-col
                   items-center justify-center
                   rounded-xl border border-dashed
                   border-slate-300 bg-white p-6"
      >
        <Construction
          size={48}
          className="text-brand-600"
        />

        <h2 className="mt-5 text-lg font-semibold">
          Module under development
        </h2>

        <p
          className="mt-2 max-w-md
                     text-center text-sm text-slate-500"
        >
          This module will be available after
          implementation is complete.
        </p>
      </div>
    </div>
  )
}