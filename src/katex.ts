import katex from 'katex'

// `trust` stays off, so an equation cannot add links, images or styles. The limits stop one from filling the page.
export const renderMaths = (tex: string, displayMode: boolean, output: 'mathml' | 'htmlAndMathml') =>
  katex.renderToString(tex, {
    displayMode,
    output,
    trust: false,
    strict: 'ignore',
    maxSize: 20,
    maxExpand: 500,
  })
