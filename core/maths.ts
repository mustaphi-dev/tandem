// Code comes first so that maths inside it is left alone. Then the ways models write LaTeX:
// $$…$$, \[…\], \(…\), a bare \begin{align}…\end{align}, and $…$ on one line.
// Some models put spaces inside the last kind, which counts only when it holds a LaTeX command.
// An opening sign ends the search for the one before it, so that text full of them is read only once.
// The [ in \\[4pt], a taller line break, is not one.
const spans =
  /(`{3,}|~{3,})[\s\S]*?(?:\1|$)|(`+)(?!`)[^\n]*?[^`\n]\2(?!`)|\$\$([\s\S]+?)\$\$|(?<!\\)\\\[((?:(?!(?<!\\)\\\[)[\s\S])+?)\\\]|(?<!\\)\\\(((?:(?!(?<!\\)\\\()[\s\S])+?)\\\)|(\\begin\{(equation|align|aligned|gather|cases|[bpvBV]?matrix)\*?\}(?:(?!\\begin\{\7\*?\})[\s\S])+?\\end\{\7\*?\})|(?<![\\\w$])\$(?![\s$])((?:\\.|[^$\\\n])+?)(?<!\s)\$(?![\d$])|(?<![\\\w$])\$ (?=[^$\n]*\\[a-zA-Z])([^$\n]+) \$(?![\d$])/g
const operator = /[\\^_=+<>{}*/]/

/** Replaces each equation in Markdown. Prices, code and escaped brackets such as \[1\] stay as they are. */
export function replaceMaths(markdown: string, to: (tex: string, display: boolean) => string) {
  if (!/[$\\]/.test(markdown)) return markdown
  return markdown.replace(
    spans,
    (
      raw,
      _fence,
      _tick,
      dollars,
      square,
      round,
      block,
      _name,
      tight,
      loose,
      at: number,
      all: string,
    ) => {
      const single: string | undefined = tight ?? loose
      const body: string | undefined = dollars ?? square ?? round ?? block ?? single
      // A blank line means the opening sign was not maths, or its end has not arrived yet.
      if (!body?.trim() || /\n\s*\n/.test(body) || body.includes('`')) return raw
      if ((square || round) && !operator.test(body) && !/^\s*[a-z]\w{0,2}\s*$/i.test(body)) return raw
      // "$5 to B$" has spaces and no operator, so it is money.
      if (single && /\s/.test(body) && !operator.test(body)) return raw
      const quoted = /(^|\n)[ \t]*>[^\n]*$/.test(all.slice(Math.max(0, at - 200), at))
      const lines = quoted ? body.replace(/\n[ \t]*>/g, '\n') : body
      const tex = lines.split('\n').map((line) => line.trim()).filter(Boolean).join(' ')
      // A | would end a table cell. In an array's column list it is a line, so it stays.
      const safe = tex.includes('{array}')
        ? tex
        : tex.replace(/\\\|/g, '\\Vert ').replace(/\|/g, '\\vert ')
      return to(safe.trim(), !round && !single)
    },
  )
}

// Markdown would eat LaTeX's backslashes, so an equation travels through the parser as code with a mark in front.
const marks = ['\uE000', '\uE001']
export const mathsToCode = (markdown: string) =>
  replaceMaths(markdown, (tex, display) => '`' + marks[+display] + tex + '`')
/** The equation inside such code, if it is one. */
export function codeMaths(code: string) {
  const kind = marks.indexOf(code[0])
  return kind < 0 ? undefined : { tex: code.slice(1), display: kind === 1 }
}

/** Notion shows an equation block only when each $$ has its own line. */
export const notionMaths = (markdown: string) =>
  replaceMaths(markdown, (tex, display) => (display ? '\n$$\n' + tex + '\n$$\n' : '$' + tex + '$'))
