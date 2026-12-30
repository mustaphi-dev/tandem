import { gunzipSync } from 'node:zlib'
/** What the browser code sent, unpacked (ADR-0057). */
export const sentText = (init) =>
  typeof init.body === 'string' ? init.body : gunzipSync(init.body).toString()
export const sentBody = (init) => JSON.parse(sentText(init))
