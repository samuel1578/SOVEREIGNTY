import {deployGuardError} from './lib/env-guard.mjs'

// PLAN.md Sprint 0.2 / F-04 — DEPLOY_TARGET is required, and production must never ship review mode or mocks.
// This file also loads on `next start`, so the running environment is checked too.
const guardError=deployGuardError(process.env)
if(guardError)throw new Error(guardError)

// D10 — security headers (SRS SEC-11). The CSP is report-only first: statically prerendered pages can't
// carry per-request nonces, so scripts need 'unsafe-inline' until routes move to a nonce-based policy.
// TODO(backend): add the real R2 public endpoint, Supabase project URL and analytics origin.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://js.stripe.com https://app.cal.com",
  "style-src 'self' 'unsafe-inline'",
  // Uploaded images are same-origin (/img). Unsplash and Pexels: the placeholder defaults (lib/home-media.ts) until the
  // owner's own photos replace them (PLAN.md 5.7 "remove the placeholder hosts").
  "img-src 'self' data: blob: https://images.unsplash.com https://images.pexels.com",
  "font-src 'self'",
  "media-src 'self' blob: https://*.r2.cloudflarestorage.com",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://app.cal.com https://*.r2.cloudflarestorage.com",
  "frame-src https://app.cal.com https://cal.com https://js.stripe.com https://checkout.stripe.com",
  "frame-ancestors 'none'",
  "form-action 'self' https://checkout.stripe.com",
  "base-uri 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join('; ')

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  // F-04 — inlined at build time, also when unset, so a runtime variable can never switch review mode or mocks on.
  env: {
    RTS_BUILD_TARGET: process.env.DEPLOY_TARGET,
    NEXT_PUBLIC_USE_MOCKS: process.env.NEXT_PUBLIC_USE_MOCKS ?? '',
    NEXT_PUBLIC_REVIEW: process.env.NEXT_PUBLIC_REVIEW ?? '',
  },
  // F-06 — same limit as MAX_IMAGE_PIXELS (lib/image-upload.ts), enforced by sharp on the real pixels.
  experimental: { imgOptMaxInputPixels: 50_000_000 },
  // D7 — 'use cache' + cacheTag for public reads.
  cacheComponents: true,
  // Cache invalidation (PLAN.md, D50) — the bounded lifetime of database-backed public content: an edit that no tag
  // reaches (no admin action, no trigger) is shown within the hour, and nothing is kept more than a day.
  cacheLife: {
    content: { stale: 300, revalidate: 3600, expire: 86400 },
  },
  partialPrefetching: true,
  poweredByHeader: false,
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy-Report-Only', value: csp },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com"), usb=(), interest-cohort=()' },
      ],
    }, {
      // D1 — the hero film and its stills. Requested with ?v=<VERSION> (components/hero-film.tsx): replacing a file
      // under the same name means bumping VERSION, or browsers keep the old one for a year.
      source: '/video/hero/:path*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }, {
      // The owner's admin guide (app/guide): public, but never indexed.
      source: '/guide',
      headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
    }]
  },
  // PLAN.md Sprint 5.7 — a custom loader instead of Next's optimiser: uploaded images already have sharp-made WebP
  // variants on R2, served by /img (lib/image-loader.ts). No remote host is fetched by the server any more, so there
  // are no remotePatterns. The placeholder defaults (Unsplash, Pexels) load straight from their CDNs until her own
  // photos replace them; img-src in the CSP keeps those two hosts until then.
  images: { loader: 'custom', loaderFile: './lib/image-loader.ts' },
}

export default nextConfig
