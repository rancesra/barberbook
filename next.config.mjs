/** @type {import('next').NextConfig} */
const SLUG = 'artist-studio'

const nextConfig = {
  experimental: {
    // Al cambiar de pestaña en el panel, Next.js reusaba la página de hace
    // hasta 30 segundos. Con 0 siempre trae los números de ese momento.
    staleTimes: { dynamic: 0 },
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
  async rewrites() {
    return [
      { source: '/agendar',           destination: `/barberia/${SLUG}/agendar` },
      { source: '/mi-suscripcion',    destination: `/barberia/${SLUG}/mi-suscripcion` },
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options',         value: 'DENY' },
          { key: 'X-Content-Type-Options',   value: 'nosniff' },
          { key: 'X-XSS-Protection',         value: '1; mode=block' },
          { key: 'Referrer-Policy',          value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy',       value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default nextConfig
