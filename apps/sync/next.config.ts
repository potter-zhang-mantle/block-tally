import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Telemetry ingest is the only surface for now; keep the bundle small.
  reactStrictMode: true,
}

export default nextConfig
