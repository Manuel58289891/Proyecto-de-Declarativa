import type { ReactNode } from 'react'

export type IconName =
  | 'route'
  | 'play'
  | 'stop'
  | 'refresh'
  | 'dice'
  | 'copy'
  | 'download'
  | 'check'
  | 'alert'
  | 'close'
  | 'clock'
  | 'package'
  | 'truck'
  | 'map'
  | 'code'
  | 'chart'
  | 'chevronDown'
  | 'chevronRight'
  | 'sparkles'
  | 'trash'
  | 'external'
  | 'arrowRight'
  | 'arrowUpRight'
  | 'arrowDownLeft'
  | 'search'
  | 'settings'
  | 'zap'
  | 'info'
  | 'plus'
  | 'server'
  | 'wifi'
  | 'wifiOff'
  | 'pin'
  | 'home'
  | 'scale'
  | 'gauge'
  | 'timer'
  | 'flag'
  | 'inbox'
  | 'bike'
  | 'flame'
  | 'layers'
  | 'list'
  | 'cube'
  | 'target'
  | 'undo'
  | 'sliders'
  | 'database'
  | 'beaker'
  | 'compass'
  | 'send'
  | 'leaf'
  | 'weight'

const paths: Record<IconName, ReactNode> = {
  route: (
    <>
      <circle cx="6" cy="19" r="2.2" />
      <circle cx="18" cy="5" r="2.2" />
      <path d="M8.2 19H13a4 4 0 0 0 4-4V7.2" />
      <path d="M15 9.5 17 7.2l2 2.3" />
    </>
  ),
  play: <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" stroke="none" />,
  stop: <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 6.3" />
      <path d="M20 4.5V11h-6.5" />
    </>
  ),
  dice: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <circle cx="8" cy="8" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="8" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="16" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="16" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M5 20h14" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  alert: (
    <>
      <path d="M12 3.5 21 20H3l9-16.5Z" />
      <path d="M12 9v5" />
      <circle cx="12" cy="17.3" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12" />
      <path d="m18 6-12 12" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  package: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="m4 7.5 8 4.5 8-4.5" />
      <path d="M12 12v9" />
    </>
  ),
  truck: (
    <>
      <path d="M3 6h11v10H3V6Z" />
      <path d="M14 10h4l3 3v3h-7" />
      <circle cx="7" cy="18" r="2" />
      <circle cx="17.5" cy="18" r="2" />
    </>
  ),
  map: (
    <>
      <path d="m3 6 6-2.5L15 6l6-2.5V18l-6 2.5L9 18l-6 2.5V6Z" />
      <path d="M9 3.5V18" />
      <path d="M15 6v14.5" />
    </>
  ),
  code: (
    <>
      <path d="m8.5 7.5-5 4.5 5 4.5" />
      <path d="m15.5 7.5 5 4.5-5 4.5" />
      <path d="m13.5 4-3 16" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V4" />
      <path d="M4 20h16" />
      <path d="M8 17v-5" />
      <path d="M12.5 17V8" />
      <path d="M17 17v-7" />
    </>
  ),
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  sparkles: (
    <>
      <path d="M12 3.5 13.8 9l5.5 1.8-5.5 1.8L12 18l-1.8-5.4L4.7 10.8 10.2 9 12 3.5Z" />
      <path d="M19 16.5 19.7 18.6 21.8 19.3l-2.1.8L19 22l-.7-1.9-2.1-.8 2.1-.7.7-2.1Z" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9 7V4.5h6V7" />
      <path d="m6 7 1 13h10l1-13" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
  external: (
    <>
      <path d="M14 4h6v6" />
      <path d="M20 4 11 13" />
      <path d="M18 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
    </>
  ),
  arrowRight: (
    <>
      <path d="M4 12h16" />
      <path d="m15 7 5 5-5 5" />
    </>
  ),
  arrowUpRight: (
    <>
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </>
  ),
  arrowDownLeft: (
    <>
      <path d="M17 7 7 17" />
      <path d="M16 17H7V8" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
    </>
  ),
  zap: <path d="M13.5 2.5 5 13.5h5.5L10 21.5l9-11h-6l.5-8Z" />,
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" />
      <circle cx="12" cy="7.8" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  server: (
    <>
      <rect x="3" y="4" width="18" height="6" rx="2" />
      <rect x="3" y="14" width="18" height="6" rx="2" />
      <path d="M7 7h.01M7 17h.01" />
    </>
  ),
  wifi: (
    <>
      <path d="M3.5 9a13 13 0 0 1 17 0" />
      <path d="M6.5 12.3a8.5 8.5 0 0 1 11 0" />
      <path d="M9.5 15.6a4 4 0 0 1 5 0" />
      <circle cx="12" cy="19" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  wifiOff: (
    <>
      <path d="M3.5 9a13 13 0 0 1 7-3.4" />
      <path d="M14 5.8A13 13 0 0 1 20.5 9" />
      <path d="M6.5 12.3a8.5 8.5 0 0 1 4.3-2.1" />
      <path d="M14.4 11a8.5 8.5 0 0 1 3.1 1.3" />
      <path d="M9.6 15.6a4 4 0 0 1 4.8 0" />
      <circle cx="12" cy="19" r=".9" fill="currentColor" stroke="none" />
      <path d="m3 3 18 18" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  home: (
    <>
      <path d="m3.5 10.5 8.5-7 8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  scale: (
    <>
      <path d="M12 3v18" />
      <path d="M5 7h14" />
      <path d="M5 7 2.5 14h5L5 7Z" />
      <path d="M19 7l-2.5 7h5L19 7Z" />
      <path d="M8 21h8" />
    </>
  ),
  gauge: (
    <>
      <path d="M4 18a9 9 0 1 1 16 0" />
      <path d="m12 14 4-4" />
      <circle cx="12" cy="15" r="1.5" />
    </>
  ),
  timer: (
    <>
      <circle cx="12" cy="13.5" r="7.5" />
      <path d="M12 9.5v4l2.5 1.6" />
      <path d="M9 2.5h6" />
      <path d="M12 2.5V6" />
    </>
  ),
  flag: (
    <>
      <path d="M5 21V3" />
      <path d="M5 4h11l-2 3.5L16 11H5" />
    </>
  ),
  inbox: (
    <>
      <path d="m3 13 3-8h12l3 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z" />
      <path d="M3 13h5l1.5 3h5L16 13h5" />
    </>
  ),
  bike: (
    <>
      <circle cx="5.5" cy="17.5" r="3.2" />
      <circle cx="18.5" cy="17.5" r="3.2" />
      <path d="m5.5 17.5 4-7h5l4 7" />
      <path d="M9.5 10.5 12 6h2" />
      <path d="M13.5 10.5h5" />
    </>
  ),
  flame: (
    <>
      <path d="M12 21c4 0 7-2.7 7-6.5 0-3-2-5.5-4.5-8.5-.6 2.4-1.7 3.6-3 4.5.3-3.5-1-6.2-3.3-8.5.3 4.8-3.2 6.8-3.2 11.2C5 18 8 21 12 21Z" />
      <path d="M12 21c-2 0-3.5-1.4-3.5-3.3 0-1.5 1-2.7 2.3-4.2.4 1.3 1 2 1.7 2.5.1-1.6.5-2.9 1.4-4.1.2 2.7 1.6 3.6 1.6 5.8 0 1.9-1.5 3.3-3.5 3.3Z" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5" />
      <path d="m3 16 9 5 9-5" />
    </>
  ),
  list: (
    <>
      <path d="M9 6h12M9 12h12M9 18h12" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  cube: (
    <>
      <path d="m12 2.5 8.5 4.7v9.6L12 21.5l-8.5-4.7V7.2L12 2.5Z" />
      <path d="m3.5 7.2 8.5 4.7 8.5-4.7" />
      <path d="M12 11.9v9.6" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  undo: (
    <>
      <path d="M4 8h9a6 6 0 0 1 0 12h-4" />
      <path d="M7.5 4.5 4 8l3.5 3.5" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5.5" rx="8" ry="3" />
      <path d="M4 5.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
      <path d="M4 11.5v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    </>
  ),
  beaker: (
    <>
      <path d="M9 3h6" />
      <path d="M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
      <path d="M7.5 15h9" />
    </>
  ),
  compass: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
    </>
  ),
  send: (
    <>
      <path d="m21 3-9 18-2.5-7.5L2 11l19-8Z" />
      <path d="m9.5 13.5 4-4" />
    </>
  ),
  leaf: (
    <>
      <path d="M20 4C11 4 5 8 5 15c0 2 1 5 1 5s3-1 4-1c7 0 10-6 10-15Z" />
      <path d="M4 21c2-6 6-10 12-13" />
    </>
  ),
  weight: (
    <>
      <path d="M6 7h12l2 13H4L6 7Z" />
      <path d="M9 7a3 3 0 1 1 6 0" />
    </>
  ),
}

interface IconProps {
  name: IconName
  size?: number
  className?: string
  strokeWidth?: number
}

export function Icon({ name, size = 18, className, strokeWidth = 1.8 }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  )
}
