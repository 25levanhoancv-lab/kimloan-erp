export function requestOrigin(headers: Headers, publicHost = process.env.KIMLOAN_HTTPS_HOST) {
  const host = headers.get('host') ?? '';
  if (publicHost && host === publicHost && headers.get('x-forwarded-proto') === 'https') {
    return 'https://' + host;
  }
  if (/^(127\.0\.0\.1|localhost):[0-9]{1,5}$/.test(host)) return 'http://' + host;
  return null;
}

export function hasSameOrigin(headers: Headers) {
  const origin = requestOrigin(headers);
  return origin !== null && headers.get('origin') === origin;
}
