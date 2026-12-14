export default function Icon({ className }: { className?: string }) {
  return <svg viewBox="0 0 160 160" aria-hidden="true" className={className}>
    <rect width="160" height="160" rx="35" fill="#151519"/>
    <g transform="translate(4 9) scale(.9) translate(-128 -10)">
      <path fill="#FCFBF5" d="M243 112L261 130C250 143 233 150 210 150C172 150 146 126 146 87C146 49 172 24 210 24C248 24 274 49 274 87C274 96 273 103 271 110L245 105C247 99 248 94 248 87C248 65 233 50 210 50C187 50 172 65 172 87C172 110 187 125 210 125C225 125 236 120 243 112Z"/>
      <circle fill="#C6F94A" cx="264" cy="117" r="8"/>
    </g>
  </svg>
}
