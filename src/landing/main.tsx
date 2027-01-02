import './landing.css'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Grain } from './Bot'
import { Hero } from './Hero'
import { PageThread } from './PageThread'

// While the sections are being built each one loads on its own: ?only=Ask shows just that one.
const files = import.meta.glob<{ default: React.ComponentType }>('./sections/*.tsx')
const order = ['Ask', 'Modes', 'Document', 'Yours', 'Close']
const only = new URLSearchParams(location.search).get('only')
const sections = (only ? [only] : order).flatMap((name) => {
  const load = files['./sections/' + name + '.tsx']
  return load ? [[name, lazy(load)] as const] : []
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Grain />
    <div className="page">
      <PageThread />
      {!only && <Hero />}
      <main>
        {sections.map(([name, Section]) => (
          <Suspense key={name} fallback={null}>
            <Section />
          </Suspense>
        ))}
      </main>
    </div>
  </StrictMode>,
)
