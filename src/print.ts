/** Opens the print window with only this part of the page, where people can save it as a PDF. */
export async function printPart(part: Element, title: string) {
  const copy = document.createElement('div')
  copy.id = 'print'
  copy.append(...Array.from(part.children, (child) => child.cloneNode(true)))
  if (!copy.querySelector('h1')) {
    const heading = document.createElement('h1')
    heading.textContent = title
    copy.querySelector('.document')?.prepend(heading)
  }
  document.body.append(copy)
  const before = document.title
  try {
    await Promise.all(
      Array.from(copy.querySelectorAll('img'), (img) => {
        img.loading = 'eager'
        return img.decode().catch(() => {})
      }),
    )
    // Browsers suggest the page title as the file name. print() waits until the window closes,
    // except on phones, where the copy must stay until printing ends.
    document.title = title
    const done = new Promise((resolve) => addEventListener('afterprint', resolve, { once: true }))
    window.print()
    await Promise.race([done, new Promise((resolve) => setTimeout(resolve, 60_000))])
  } finally {
    document.title = before
    copy.remove()
  }
}
