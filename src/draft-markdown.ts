// The editor shows images, while the saved draft keeps the short images/<id> form.
export function displayMarkdown(
  markdown: string,
  resolve: (id: string) => string | undefined,
  urls: Map<string, string>,
) {
  return markdown.replace(/!\[([^\]]*)\]\(images\/([a-f0-9]{16})\)/g, (full, alt, id) => {
    const src = resolve(id)
    if (!src) return full
    urls.set(src, id)
    return `![${alt}](${src})`
  })
}

export function storedMarkdown(markdown: string, urls: Map<string, string>) {
  let out = markdown
  for (const [src, id] of [...urls.entries()].sort((a, b) => b[0].length - a[0].length))
    out = out.split(src).join('images/' + id)
  return out
}
