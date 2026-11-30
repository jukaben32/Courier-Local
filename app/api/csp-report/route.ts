import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  try {
    const report = await request.json()
    const violation = report['csp-report'] || report
    console.log('[CSP Violation]', {
      timestamp: new Date().toISOString(),
      'document-uri': violation['document-uri'],
      referrer: violation['referrer'],
      'violated-directive': violation['violated-directive'],
      'effective-directive': violation['effective-directive'],
      'original-policy': violation['original-policy'],
      'blocked-uri': violation['blocked-uri'],
      'line-number': violation['line-number'],
      'column-number': violation['column-number'],
      'source-file': violation['source-file'],
      'status-code': violation['status-code'],
      'script-sample': violation['script-sample']?.substring(0, 200),
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('[CSP Report Error]', error)
    return NextResponse.json({ ok: false }, { status: 400 })
  }
}
