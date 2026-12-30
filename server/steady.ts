// Amplify ends every request after 60 seconds, and one that sends nothing after about 28 (measured on
// preview, 30 December 2026). The end looks normal, so nothing says why a reply stopped.
/** Tandem stops a reply itself just before that, so its tokens are still counted. The browser then asks for the rest. */
export const longestReply = 55_000
const comment = new TextEncoder().encode(': still working\n\n')

/** Sends a comment while a model thinks or searches, and logs a reply that ends early, never its text. */
export function steady(body: ReadableStream<Uint8Array>, name: string, beat = 10_000) {
  const started = Date.now()
  const reader = body.getReader()
  let timer: NodeJS.Timeout
  // A comment inside a half-sent line would break it.
  let whole = true
  return new ReadableStream<Uint8Array>({
    start(controller) {
      timer = setInterval(() => whole && controller.enqueue(comment), beat)
      // A reply nobody reads must not keep the server running.
      timer.unref()
    },
    async pull(controller) {
      try {
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          if (!value.length) continue
          whole = value.at(-1) === 10
          return controller.enqueue(value)
        }
      } catch (error) {
        console.error('Reply ended early:', name, (error as Error)?.name, Math.round((Date.now() - started) / 1000) + 's')
      }
      clearInterval(timer)
      controller.close()
    },
    cancel(reason) {
      clearInterval(timer)
      return reader.cancel(reason)
    },
  })
}
