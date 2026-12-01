import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const CONFIG = {
  n8nDomain: 'localhost:5678',
  supabaseUrl: 'https://TU-REF.supabase.co',
  stripeApi: 'https://api.stripe.com',
  stripeJs: 'https://js.stripe.com',
  graphFacebook: 'https://graph.facebook.com',
  graphInstagram: 'https://graph.instagram.com',
  connectFacebook: 'https://connect.facebook.net',
  fontsGstatic: 'https://fonts.gstatic.com',
  fontsGoogleapis: 'https://fonts.googleapis.com',
} as const

function generateNonce(): string {
  const array = new Uint8Array(16)
  crypto.getRandomValues(array)
  return Buffer.from(array).toString('base64')
}

function buildCSP(nonce: string): string {
  return [
    "default-src 'self'",
    \script-src 'self' 'nonce-\' 'strict-dynamic' \ \\,
    \style-src 'self' 'nonce-\' \\,
    "img-src 'self' data: https: blob:",
    \ont-src 'self' data: \\,
    \connect-src 'self' \ \ \ \ http://\ https://\\,
    \rame-src 'self' \\,
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "report-uri /api/csp-report",
  ].join('; ')
}

export function middleware(request: NextRequest) {
  if (process.env.NODE_ENV === 'development') { return NextResponse.next() }
  const nonce = generateNonce()
  const csp = buildCSP(nonce)
  const response = NextResponse.next()
  response.headers.set('Content-Security-Policy-Report-Only', csp)
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  response.headers.set('x-nonce', nonce)
  return response
}

export const config = {
  matcher: [ '/:path*', '/((?!_next/static|_next/image|favicon.ico|api/csp-report).*)' ],
}

