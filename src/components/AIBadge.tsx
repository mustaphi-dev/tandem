// AI Act Art 50(1): handles can be any name, so every model reply says it is AI in text.
export function AIBadge() {
  return (
    <span className="ai-badge">
      <span aria-hidden="true">AI</span>
      <span className="sr-only">, AI model</span>
    </span>
  )
}
