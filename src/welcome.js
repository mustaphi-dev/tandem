import { modelMark } from './marks.ts'

// The landing page and workspace share the same live session, even on Back.
export function mountWelcome({ open, begin, home, title, signedOut = false }) {
  const page = document.getElementById('welcome')
  const workspace = document.getElementById('workspace')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  const motionKey = 'tandem.motion'
  let paused = false
  try {
    paused = localStorage.getItem(motionKey) === 'off'
  } catch {}
  const $ = (query) => page.querySelector(query)
  page.innerHTML = `
    <div class="welcome-inner">
      <header class="welcome-nav">
        <div class="wordmark"><img src="./assets/mark.svg" width="35" height="35" alt="">Tandem</div>
        <button type="button" id="resume">${signedOut ? 'Sign in' : 'Open workspace'}</button>
      </header>
      <div class="welcome-copy">
        <h1 id="greeting">Think in <em>Tandem.</em></h1>
        <form class="idea-box">
          <textarea aria-label="Your idea" rows="2" maxlength="25000" placeholder="What should we work on together?"></textarea>
          <div class="idea-controls">
            <span class="partners" aria-label="Available model families" role="group"></span>
            <button class="start-session" type="submit">Start session</button>
          </div>
        </form>
      </div>
      <div class="scene" aria-hidden="true"></div>
      <button type="button" class="motion"></button>
    </div>`
  for (const family of ['GPT', 'Claude', 'Gemini']) {
    const logo = new Image(34, 34)
    logo.src = modelMark(family)
    logo.alt = family
    logo.title = family
    logo.dataset.family = family
    $('.partners').append(logo)
  }
  const idea = $('textarea'),
    form = $('form')
  const motion = $('.motion')
  const prompts = [
    idea.placeholder,
    'Have two models review my pitch.',
    'Turn my meeting notes into a project brief.',
    'Ask one model to draft and another to critique.',
    'Compare approaches and agree on a plan.',
    'Combine the best ideas into one document.',
  ]
  let prompt = 0,
    rotation,
    fade
  function rotate() {
    clearTimeout(rotation)
    clearTimeout(fade)
    idea.classList.remove('switching')
    if (
      paused ||
      reduced.matches ||
      page.hidden ||
      document.hidden ||
      idea.value ||
      idea.matches(':focus')
    )
      return
    rotation = setTimeout(() => {
      idea.classList.add('switching')
      fade = setTimeout(() => {
        prompt = (prompt + 1) % prompts.length
        idea.placeholder = prompts[prompt]
        rotate()
      }, 220)
    }, 4300)
  }
  for (const event of ['input', 'focus', 'blur']) idea.addEventListener(event, rotate)
  document.addEventListener('visibilitychange', rotate)
  // Avoid loading the 3D engine for links directly into the workspace.
  let studio
  let animate
  function loadScene() {
    if (studio) return
    studio = import('./space/stage.ts')
      .then(async ({ mountStudio }) => {
        animate = await mountStudio($('.scene'), $('.welcome-copy'), $('.welcome-nav'))
        syncMotion()
      })
      .catch((error) => {
        console.error('Unable to start the landing scene', error)
        motion.hidden = true
      })
  }
  function syncMotion() {
    rotate()
    animate?.(!paused && !reduced.matches && !page.hidden)
    const label = paused ? 'Play animation' : 'Pause animation'
    motion.setAttribute('aria-label', label)
    motion.title = label
    motion.hidden = !animate || reduced.matches
    motion.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">${paused ? '<path d="M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z"/>' : '<rect x="5" y="4" width="5" height="16" rx="1.7"/><rect x="14" y="4" width="5" height="16" rx="1.7"/>'}</svg>`
  }
  reduced.addEventListener('change', syncMotion)
  motion.onclick = () => {
    paused = !paused
    try {
      localStorage.setItem(motionKey, paused ? 'off' : 'on')
    } catch {}
    syncMotion()
  }

  const inside = () => ['#workspace', '#integrations', '#settings', '#accounts'].includes(location.hash)
  function render() {
    const active = inside()
    page.hidden = active
    if (!active) loadScene()
    syncMotion()
    workspace.inert = !active
    document.title = active ? title() : 'Tandem — AI workspace'
    if (active) {
      open()
    } else {
      home()
      page.scrollTop = 0
    }
  }
  function goToWorkspace() {
    if (location.hash !== '#workspace') history.pushState(null, '', '#workspace')
    render()
  }
  function goHome() {
    if (inside()) history.pushState(null, '', location.pathname + location.search)
    render()
    $('#resume').focus({ preventScroll: true })
  }
  window.addEventListener('hashchange', render)
  $('#resume').onclick = goToWorkspace
  form.onsubmit = (event) => {
    event.preventDefault()
    const text = idea.value.trim()
    goToWorkspace()
    begin(text)
    idea.value = ''
  }
  idea.onkeydown = (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    form.requestSubmit()
  }
  render()
  return { goHome, goToWorkspace }
}
