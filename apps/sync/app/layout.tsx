import type { ReactNode } from 'react'

/** Minimal shell — this app is API-only; the page exists for health checks in a browser. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
