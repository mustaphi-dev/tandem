import './landing.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Grain } from './Bot'
import { Hero } from './Hero'
import { PageThread } from './PageThread'
import Ask from './sections/Ask'
import Modes from './sections/Modes'
import Document from './sections/Document'
import Yours from './sections/Yours'
import Close from './sections/Close'
import { Cookies } from '../components/Cookies'

document.documentElement.classList.add('tandem')
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Grain />
    <div className="page">
      <PageThread />
      <Hero />
      <main>
        <Ask />
        <Modes />
        <Document />
        <Yours />
        <Close />
      </main>
    </div>
    <Cookies />
  </StrictMode>,
)
