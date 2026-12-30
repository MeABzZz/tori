import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MouseEventHandler } from 'react'

export default function BottomNavigationBarItem({
  children,
  label,
  active = false,
  onClick,
  onPointerDown,
  onPointerUp
}: {
  children: React.ReactNode
  label?: string
  active?: boolean
  onClick?: MouseEventHandler
  onPointerDown?: MouseEventHandler
  onPointerUp?: MouseEventHandler
}) {
  return (
    <Button
      className={cn(
        'tori-nav-item hover:text-primary m-0 flex h-12 w-full flex-col items-center justify-center gap-1 rounded-lg bg-transparent px-0 py-1 shadow-none [&_svg]:size-5',
        active ? 'text-primary' : 'text-muted-foreground'
      )}
      variant="ghost"
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      {children}
      {label && <span className="text-[10px] leading-none font-semibold">{label}</span>}
    </Button>
  )
}
