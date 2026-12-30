/**
 * The browser compresses what it sends, because the firewall in front of the app takes code in a message for
 * an attack and refuses it (ADR-0057). Callers limit the size while they read: a small body can unpack to a
 * huge one. The length that was sent is dropped, because it is not the length of what comes out.
 */
export function unpack(request: Request) {
  if (!request.body || request.headers.get('Content-Type') !== 'application/gzip') return request
  const headers = new Headers(request.headers)
  headers.set('Content-Type', 'application/json')
  headers.delete('Content-Length')
  const body = request.body.pipeThrough(new DecompressionStream('gzip'))
  // Made from its parts: the server's own request object is not one that `new Request` can always copy.
  const { url, method, signal } = request
  return new Request(url, { method, headers, body, signal, duplex: 'half' } as RequestInit)
}
