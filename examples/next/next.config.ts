import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  webpack(config) {
    // The local file: dependency can change without a package version bump.
    // Track its files even when it is installed as a copy under node_modules.
    config.snapshot.unmanagedPaths = [
      ...(config.snapshot.unmanagedPaths ?? []),
      /[\\/]node_modules[\\/]liquid-glass-elements[\\/]/,
    ]
    return config
  },
}
export default nextConfig
