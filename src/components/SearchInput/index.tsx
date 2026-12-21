import { cn } from '@/lib/utils'
import { SearchIcon, X } from 'lucide-react'
import { ComponentProps, forwardRef, useCallback, useRef } from 'react'

const SearchInput = forwardRef<HTMLInputElement, ComponentProps<'input'>>(
  ({ value, onChange, className, ...props }, ref) => {
    const inputRef = useRef<HTMLInputElement>(null)
    const setRefs = useCallback(
      (el: HTMLInputElement | null) => {
        inputRef.current = el
        if (typeof ref === 'function') ref(el)
        else if (ref) ref.current = el
      },
      [ref]
    )

    return (
      <div
        className={cn(
          'border-input hover:border-ring/50 [&:has(:focus-visible)]:ring-ring flex h-9 w-full items-center rounded-xl border bg-transparent px-2.25 py-1 text-base shadow-xs transition-all duration-200 md:text-sm [&:has(:focus-visible)]:ring-2 [&:has(:focus-visible)]:outline-hidden',
          className
        )}
      >
        <SearchIcon
          className="size-4 shrink-0 opacity-50"
          onClick={() => inputRef.current?.focus()}
        />
        <input
          {...props}
          name="search-input"
          ref={setRefs}
          value={value}
          onChange={onChange}
          className="placeholder:text-muted-foreground mx-2 size-full border-none bg-transparent focus:outline-hidden [&::-webkit-search-cancel-button]:appearance-none"
        />
        {!!value && (
          <button
            type="button"
            aria-label="Zoekopdracht wissen"
            className="bg-foreground/40 hover:bg-foreground flex size-5 shrink-0 flex-col items-center justify-center rounded-full transition-opacity"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange?.({ target: { value: '' } } as any)
              inputRef.current?.focus()
            }}
          >
            <X className="text-background size-3! shrink-0" strokeWidth={4} />
          </button>
        )}
      </div>
    )
  }
)
SearchInput.displayName = 'SearchInput'
export default SearchInput
