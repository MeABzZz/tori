import { X } from 'lucide-react'

export default function SearchHistory({
  history,
  onSelect,
  onRemove,
  onClear
}: {
  history: string[]
  onSelect: (text: string) => void
  onRemove: (index: number) => void
  onClear: () => void
}) {
  if (history.length === 0) return null

  return (
    <div className="border-b px-4 py-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="font-semibold">Recente zoekopdrachten</div>
        <button className="text-muted-foreground hover:text-foreground text-sm" onClick={onClear}>
          Alles wissen
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {history.map((text, index) => (
          <div
            key={index}
            className="group bg-muted text-muted-foreground flex max-w-48 items-center rounded-full text-sm"
          >
            <button
              type="button"
              className="hover:bg-accent hover:text-accent-foreground min-h-11 min-w-0 truncate rounded-full py-1 ps-3 pe-2 text-start"
              dir="auto"
              onClick={() => onSelect(text)}
            >
              {text}
            </button>
            <button
              type="button"
              className="hover:bg-background/60 grid size-11 shrink-0 place-items-center rounded-full"
              aria-label={`Verwijder zoekopdracht ${text}`}
              onClick={() => onRemove(index)}
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
