export default function Logo({ className }: { className?: string }) {
  return <svg viewBox="0 24 454 128" role="img" aria-label="Tori" className={className}>
    <path fill="currentColor" fillRule="evenodd" d="M13 26H127V50H83V148H56V50H13Z M249.8929 136.2636A64 63 0 1 1 272.1775 101.9275L246.8950 95.8577A38 37 0 1 0 233.5281 116.0548Z M298 26H354C384 26 401 42 401 66C401 85 390 99 372 103L403 148H371L344 107H325V148H298ZM325 49V83H352C366 83 374 77 374 66C374 55 366 49 352 49Z M427 26H454V148H427Z" />
    <circle cx="252.897767" cy="114.066475" r="13" fill="var(--tori-node, #518000)" />
  </svg>
}
