import { maxImageBytes, maxText, textTypes } from '../core/attachments.ts'
import type { Database } from './database.ts'
import { LinkError, readCapped } from './drive.ts'
import {
  codeChallenge,
  loadKey,
  newVerifier,
  recall,
  remember,
  saveKey,
  SignInError,
  unlink,
  unseal,
  usableSecret,
} from './oauth.ts'

// Accounts people link to bring files in. In Google Drive, Tandem can open only the files the person
// picked in Google's own window, so their IDs are kept with the token (ADR-0045).
export const toolIds = ['notion', 'github', 'drive'] as const
export type ToolId = (typeof toolIds)[number]
type Token = {
  access: string
  refresh?: string
  expires?: number
  // When a request began to renew it. Others wait for that one.
  renewing?: number
  name?: string
  // Drive: every file picked so far, newest first, and how many of them came from the last pick.
  files?: string[]
  latest?: number
}
const maxPicked = 20
export type Item = { id: string; name: string; hint?: string }
/** `partial` when there are more than the list holds. */
export type Items = { items: Item[]; partial?: true }
type File = { name: string; mime: string; data: Uint8Array }
type Link = { db: Database; owner: string; secret: string; signal: AbortSignal }

const names = { notion: 'Notion', github: 'GitHub', drive: 'Google Drive' }
const setting = (name: string) => process.env['TANDEM_' + name]?.trim() || ''
const prefixes = { notion: 'NOTION', github: 'GITHUB', drive: 'GOOGLE' }
/** Settings that are missing or empty while another of the same tool is saved. Names only, for the log. */
export const missingSettings = () =>
  Object.values(prefixes).flatMap((prefix) => {
    const all = [prefix + '_ID', prefix + '_SECRET', ...(prefix === 'GITHUB' ? ['GITHUB_APP'] : [])]
    const missing = all.filter((name) => !setting(name))
    return missing.length < all.length ? missing.map((name) => 'TANDEM_' + name) : []
  })
const client = (tool: ToolId) => {
  const prefix = prefixes[tool]
  return { id: setting(prefix + '_ID'), secret: setting(prefix + '_SECRET') }
}
const row = (tool: ToolId) => 'tool:' + tool
export const ready = (tool: ToolId, secret: string) =>
  !!client(tool).id && !!client(tool).secret && usableSecret(secret)
const basic = (tool: ToolId) => 'Basic ' + btoa(client(tool).id + ':' + client(tool).secret)
const json = { 'Content-Type': 'application/json', Accept: 'application/json' }
const notionHeaders = { ...json, 'Notion-Version': '2026-12-01' }

// What Drive's picker offers. Everything here can be read below or by the person's own browser.
const document = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const exported: Record<string, [string, string]> = {
  'application/vnd.google-apps.document': ['text/markdown', '.md'],
  'application/vnd.google-apps.spreadsheet': ['text/csv', '.csv'],
  'application/vnd.google-apps.presentation': ['text/plain', '.txt'],
}
const pictures = ['image/png', 'image/jpeg', 'image/webp']
const picked = [
  ...Object.keys(exported),
  ...pictures,
  'application/pdf',
  document,
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
]

/** The page where the person approves. `origin` is the public address they return to. */
export async function startTool(db: Database, owner: string, tool: ToolId, origin: string) {
  const callback = origin + '/api/tools/callback'
  const verifier = newVerifier()
  const state = await remember(db, owner, row(tool), verifier + ' ' + callback)
  const page = {
    notion: 'https://api.notion.com/v1/oauth/authorize',
    github: 'https://github.com/login/oauth/authorize',
    drive: 'https://accounts.google.com/o/oauth2/v2/auth',
  }[tool]
  const proof = { code_challenge: await codeChallenge(verifier), code_challenge_method: 'S256' }
  const extra: Record<string, string> = {
    notion: { response_type: 'code', owner: 'user' },
    github: proof,
    drive: {
      ...proof,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/drive.file',
      prompt: 'consent',
      access_type: 'offline',
      trigger_onepick: 'true',
      allow_multiple: 'true',
      mimetypes: picked.join(','),
    },
  }[tool]
  return (
    page +
    '?' +
    new URLSearchParams({ client_id: client(tool).id, redirect_uri: callback, state, ...extra })
  )
}

async function exchange(tool: ToolId, grant: Record<string, string>): Promise<Token> {
  const { id, secret } = client(tool)
  const url = {
    notion: 'https://api.notion.com/v1/oauth/token',
    github: 'https://github.com/login/oauth/access_token',
    drive: 'https://oauth2.googleapis.com/token',
  }[tool]
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    ...(tool === 'notion'
      ? { headers: { ...notionHeaders, Authorization: basic(tool) }, body: JSON.stringify(grant) }
      : {
          headers: { Accept: 'application/json' },
          body: new URLSearchParams({ ...grant, client_id: id, client_secret: secret }),
        }),
  })
  // An outage is not a refusal, so the account stays linked.
  if (response.status === 429 || response.status >= 500) throw Error(names[tool] + ' ' + response.status)
  const data = await response.json().catch(() => null)
  // GitHub answers 200 with an error inside.
  if (!response.ok || typeof data?.access_token !== 'string')
    // Only a short code like incorrect_client_credentials, never the service's own words.
    throw new SignInError(
      `${names[tool]} exchange failed ${response.status} ${/^[a-z_]{1,60}$/.exec(data?.error)?.[0] || 'no reason'}`,
    )
  return {
    access: data.access_token,
    ...(data.refresh_token && { refresh: String(data.refresh_token) }),
    ...(data.expires_in > 0 && { expires: Date.now() + data.expires_in * 1000 }),
    ...(data.workspace_name && { name: String(data.workspace_name).slice(0, 100) }),
  }
}

const save = (
  { db, owner, secret }: Omit<Link, 'signal'>,
  tool: ToolId,
  token: Token,
  old?: string,
) => saveKey(db, owner, row(tool), secret, JSON.stringify(token), old)

/** Finishes any tool's sign-in. The remembered state says which tool it was. */
export async function finishTool(link: Omit<Link, 'signal'>, query: Record<string, string>) {
  const { code, state, picked_file_ids: files } = query
  if (!state) throw new SignInError('No state')
  const known = await recall(link.db, link.owner, state, true)
  const tool = known.account.slice(5) as ToolId
  if (!code) throw new SignInError('Not approved')
  const [verifier, callback] = known.verifier.split(' ')
  const before = (await load(link, tool).catch(() => undefined))?.token
  const token = await exchange(tool, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: callback,
    ...(tool !== 'notion' && { code_verifier: verifier }),
  })
  try {
    if (tool === 'github') {
      // Only a label, so the tool is linked without it.
      const user = await fetch('https://api.github.com/user', {
        headers: githubHeaders(token.access),
        signal: AbortSignal.timeout(20000),
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
      if (user?.login) token.name = String(user.login).slice(0, 100)
    }
    if (tool === 'drive') {
      const picks = (files || '')
        .split(',')
        .filter((id) => /^[\w-]{10,200}$/.test(id))
        .slice(0, 10)
      if (!picks.length) throw new SignInError('No files picked')
      token.files = [...new Set([...picks, ...(before?.files || [])])].slice(0, maxPicked)
      token.latest = new Set(picks).size
    }
    if (!(await save(link, tool, token))) throw new SignInError('Account deleted')
  } catch (error) {
    // Approved there but not linked here. Cancelling would also end a link that works, so not when
    // there is one now, or when that is unknown.
    const linked = await load(link, tool).then(Boolean, () => true)
    if (!linked) await cancel(tool, token)
    throw error
  }
  return tool
}

const load = async ({ db, owner, secret }: Omit<Link, 'signal'>, tool: ToolId) => {
  const key = await loadKey(db, owner, row(tool), secret)
  return key && { token: JSON.parse(key.value) as Token, sealed: key.sealed }
}

export async function toolStatus(link: Omit<Link, 'signal'>) {
  const entries = toolIds.map(async (tool) => {
    if (!ready(tool, link.secret)) return
    const linked = await load(link, tool).catch(() => undefined)
    // Where a person chooses which repositories the app may read.
    const app = tool === 'github' && setting('GITHUB_APP')
    return [
      tool,
      {
        connected: !!linked,
        name: linked?.token.name || '',
        ...(app &&
          /^[a-z\d-]+$/i.test(app) && {
            manage: 'https://github.com/apps/' + app + '/installations/new',
          }),
      },
    ] as const
  })
  return Object.fromEntries((await Promise.all(entries)).filter((e) => !!e))
}

/** Asks the other side to cancel the access. GitHub and Google then cancel all of the person's access. */
async function cancel(tool: ToolId, token: Token) {
  const auth = { ...notionHeaders, Authorization: basic(tool) }
  const signal = AbortSignal.timeout(8000)
  const request = {
    notion: () =>
      fetch('https://api.notion.com/v1/oauth/revoke', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({ token: token.access }),
        signal,
      }),
    github: () =>
      fetch('https://api.github.com/applications/' + encodeURIComponent(client(tool).id) + '/grant', {
        method: 'DELETE',
        headers: { ...githubHeaders(''), Authorization: basic(tool) },
        body: JSON.stringify({ access_token: token.access }),
        signal,
      }),
    drive: () =>
      fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        // The lasting token: an access token has often expired by now, and Google would refuse it.
        body: new URLSearchParams({ token: token.refresh || token.access }),
        signal,
      }),
  }[tool]
  const done = await request().catch(() => undefined)
  if (!done?.ok)
    console.error('Tandem could not cancel access at', names[tool], done?.status ?? 'unreachable')
}
/** Forgets the account here, and at the other side too. */
export async function disconnectTool(link: Omit<Link, 'signal'>, tool: ToolId) {
  // The access that was removed, not one read before: it may have been renewed in between.
  const sealed = await unlink(link.db, link.owner, row(tool))
  if (!sealed || !ready(tool, link.secret)) return
  const value = await unseal(link.owner, row(tool), link.secret, sealed).catch(() => undefined)
  if (value) await cancel(tool, JSON.parse(value))
}

const githubHeaders = (access: string) => ({
  Accept: 'application/vnd.github+json',
  Authorization: 'Bearer ' + access,
  'X-GitHub-Api-Version': '2026-03-10',
  'User-Agent': 'Tandem',
})

// One call to a linked account. An expired token is renewed once; a refused one is forgotten.
async function call(link: Link, tool: ToolId, url: string, init: RequestInit = {}) {
  const again = new LinkError('Connect ' + names[tool] + ' again.')
  let saved = await load(link, tool)
  if (!saved) throw again
  // A renewal token works once, so one request renews and the others wait for it. That request marks
  // the row first, so only it or the person can remove the row, and it can tell which happened.
  const renew = async () => {
    const old = saved!.token
    let waited = false
    for (;;) {
      const now = await load(link, tool)
      if (!now) throw again
      const { renewing, ...token } = now.token
      if (renewing && Date.now() - renewing < 25000) {
        await new Promise((resolve) => setTimeout(resolve, 200))
        link.signal.throwIfAborted()
        waited = true
        continue
      }
      if (token.access !== old.access) return void (saved = now)
      // The request it waited for met an outage, so asking again now would only add to the wait.
      if (waited && !renewing) throw Error(names[tool] + ' could not renew')
      const claim = await save(link, tool, { ...token, renewing: Date.now() }, now.sealed)
      if (!claim) continue
      let keep = token
      try {
        if (!token.refresh) throw new SignInError('Nothing to renew with')
        const grant = { grant_type: 'refresh_token', refresh_token: token.refresh }
        const next = { ...token, ...(await exchange(tool, grant)) }
        // The old renewal token is used up now, so a failed save must not put it back.
        keep = next
        let sealed = await save(link, tool, next, claim)
        let other
        // If another request took over, it has the used-up token, so this access goes over it.
        while (!sealed && (other = await load(link, tool))?.token.access === token.access)
          sealed = await save(link, tool, next, other!.sealed)
        if (sealed) return void (saved = { token: next, sealed })
        // Connected again while this ran.
        if (other) continue
        // Disconnected while this ran, so the new access must not outlive it.
        await cancel(tool, next)
        throw again
      } catch (error) {
        if (error instanceof SignInError) {
          // Nothing to remove: another request renewed it, or the person connected again.
          if (!(await unlink(link.db, link.owner, row(tool), claim))) continue
          throw again
        }
        // An outage. The next request may try again.
        if (error !== again) await save(link, tool, keep, claim)
        throw error
      }
    }
  }
  const send = () =>
    fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.any([link.signal, AbortSignal.timeout(20000)]),
      headers: {
        ...(tool === 'notion' ? notionHeaders : tool === 'github' ? githubHeaders('') : {}),
        ...init.headers,
        Authorization: 'Bearer ' + saved!.token.access,
      },
    })
  const stale = (saved.token.expires ?? Infinity) < Date.now() + 60000
  if (stale) await renew()
  let response = await send()
  if (response.status === 401) {
    if (stale) throw again
    await response.body?.cancel()
    await renew()
    response = await send()
  }
  if (response.ok) return response
  await response.body?.cancel()
  if (response.status === 429) throw new LinkError(names[tool] + ' is busy. Try again later.')
  // GitHub's answer for a repository without a single commit.
  if (tool === 'github' && response.status === 409) throw new LinkError('This repository is empty.')
  if (response.status === 403 || response.status === 404)
    throw new LinkError('Tandem can’t open this in ' + names[tool] + '.')
  throw Error(names[tool] + ' ' + response.status)
}

const uuid = /^[\da-f]{8}-?([\da-f]{4}-?){3}[\da-f]{12}$/i
const notionTitle = (page: any) =>
  (Object.values(page?.properties || {}) as any[])
    .find((p) => p?.type === 'title')
    ?.title?.map((t: any) => t?.plain_text || '')
    .join('')
    .trim()
    .slice(0, 200) || 'Untitled'
const clean = (name: string) => name.replace(/[\/\\\p{C}]/gu, ' ').trim()
const isText = (name: string) => textTypes.split(',').some((ext) => name.toLowerCase().endsWith(ext))
const imageType = (name: string) =>
  ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' })[
    /\.(\w+)$/.exec(name.toLowerCase())?.[1] || ''
  ]

// "owner/name", then a path. Built into a GitHub address part by part, never pasted in.
function repoPath(value: string) {
  const [owner, repo, ...path] = value.split('/')
  if (
    !/^[a-z\d_-]{1,39}$/i.test(owner || '') ||
    !/^(?!\.{1,2}$)[\w.-]{1,100}$/.test(repo || '') ||
    path.some((part) => !part || part === '.' || part === '..')
  )
    throw new LinkError('Choose a file from the list.')
  return { base: 'https://api.github.com/repos/' + owner + '/' + repo, path }
}

/** What a person can choose from: Notion pages, GitHub repositories or one's files, or the files picked in Drive (`inside` = 'latest' for the last pick only). */
export async function toolItems(link: Link, tool: ToolId, query: string, inside = ''): Promise<Items> {
  const words = query.toLowerCase()
  if (tool === 'notion') {
    const response = await call(link, tool, 'https://api.notion.com/v1/search', {
      method: 'POST',
      body: JSON.stringify({
        ...(query && { query }),
        filter: { property: 'object', value: 'page' },
        sort: { timestamp: 'last_edited_time', direction: 'descending' },
        page_size: 50,
      }),
    })
    const { results = [] } = (await response.json()) as { results?: any[] }
    return { items: results.map((page) => ({ id: String(page.id), name: notionTitle(page) })) }
  }
  if (tool === 'drive') {
    const { files = [], latest } = (await load(link, tool))?.token || {}
    const [first, ...rest] = inside === 'latest' ? files.slice(0, latest) : files
    // A file deleted since, or picked with another Google account, is left out.
    const read = (id: string) =>
      driveInfo(link, id).then(
        ({ name }) => [{ id, name }],
        (error) => {
          if (error instanceof LinkError && /can’t open/.test(error.message)) return []
          throw error
        },
      )
    // One goes first, so an expired token is renewed once and not once per file.
    if (!first) return { items: [] }
    return { items: [...(await read(first)), ...(await Promise.all(rest.map(read))).flat()] }
  }
  if (inside) {
    const { base } = repoPath(inside)
    const response = await call(link, tool, base + '/git/trees/HEAD?recursive=1')
    const message =
      'This repository is too large to list. If it’s public, paste the file’s link in your message.'
    const { tree = [], truncated } = JSON.parse(
      new TextDecoder().decode(await readCapped(response, 8 * 1024 * 1024, message)),
    ) as { tree?: { path: string; type: string }[]; truncated?: boolean }
    const files = tree
      .filter(({ path, type }) => type === 'blob' && (isText(path) || imageType(path)))
      .filter(({ path }) => path.toLowerCase().includes(words))
    // ponytail: a longer list is cut and marked. Read it folder by folder if larger repositories matter.
    const items = files.slice(0, 10000).map(({ path }) => ({
      id: inside + '/' + path,
      name: path.split('/').at(-1)!,
      hint: path.split('/').slice(0, -1).join('/'),
    }))
    return { items, ...((truncated || files.length > items.length) && { partial: true }) }
  }
  const { installations = [] } = (await (
    await call(link, tool, 'https://api.github.com/user/installations?per_page=100')
  ).json()) as { installations?: { id: number }[] }
  // ponytail: the first 100 repositories of 10 accounts. Page through them if someone has more.
  const lists = await Promise.all(
    installations.slice(0, 10).map(async ({ id }) => {
      const url =
        'https://api.github.com/user/installations/' + Number(id) + '/repositories?per_page=100'
      return (
        ((await (await call(link, tool, url)).json()) as { repositories?: any[] }).repositories || []
      )
    }),
  )
  const items = lists
    .flat()
    .filter((repo) => String(repo.full_name).toLowerCase().includes(words))
    .map((repo) => ({
      id: String(repo.full_name),
      name: String(repo.name),
      hint: String(repo.owner?.login),
    }))
  return { items }
}

const driveFile = 'https://www.googleapis.com/drive/v3/files/'
async function driveInfo(link: Link, id: string) {
  const url = driveFile + encodeURIComponent(id) + '?fields=name,mimeType&supportsAllDrives=true'
  const { name, mimeType } = (await (await call(link, 'drive', url)).json()) as Record<string, string>
  return { name: clean(name || '') || 'Drive file', mime: String(mimeType) }
}

/** One chosen file or page, in the form an uploaded file has. */
export async function openTool(link: Link, tool: ToolId, id: string): Promise<File> {
  if (tool === 'notion') {
    if (!uuid.test(id)) throw new LinkError('Choose a page from the list.')
    const url = 'https://api.notion.com/v1/pages/' + id
    const page = notionTitle(await (await call(link, tool, url)).json())
    const { markdown = '', truncated } = (await (
      await call(link, tool, url + '/markdown?markdown_version=v2')
    ).json()) as { markdown?: string; truncated?: boolean }
    // File links in a page carry a temporary signature that opens them. Models must not get it.
    const text = markdown
      .replace(/https:\/\/[^\s)"']+/g, (url) => {
        const at = url.indexOf('?')
        return at > 0 && url.includes('X-Amz-', at) ? url.slice(0, at) : url
      })
      .trim()
    if (!text) throw new LinkError('This page is empty.')
    const cut = truncated || text.length > maxText
    return {
      name: (cut ? 'Start of ' : '') + clean(page) + '.md',
      mime: 'text/plain',
      data: new TextEncoder().encode(text.slice(0, maxText)),
    }
  }
  if (tool === 'github') {
    const { base, path } = repoPath(id)
    const name = path.at(-1) || ''
    const image = imageType(name)
    if (!image && !isText(name)) throw new LinkError('Choose a text or code file, or an image.')
    const response = await call(
      link,
      tool,
      base + '/contents/' + path.map(encodeURIComponent).join('/'),
      {
        headers: { Accept: 'application/vnd.github.raw+json' },
      },
    )
    return {
      name: clean(name),
      mime: image || 'text/plain',
      data: await readCapped(
        response,
        image ? maxImageBytes : maxText * 4,
        image ? 'Choose an image under 15 MB.' : 'Choose a shorter file.',
      ),
    }
  }
  if (!(await load(link, tool))?.token.files?.includes(id)) throw new LinkError('Choose the file again.')
  const { name, mime } = await driveInfo(link, id)
  const [type, extension] = exported[mime] || []
  if (!type && !picked.includes(mime) && !isText(name))
    throw new LinkError('Tandem can’t read ' + name + '.')
  const url = driveFile + encodeURIComponent(id)
  const response = await call(
    link,
    tool,
    type
      ? url + '/export?mimeType=' + encodeURIComponent(type)
      : url + '?alt=media&supportsAllDrives=true',
  )
  const whole = pictures.includes(mime) || mime === 'application/pdf' || mime === document
  return {
    name: extension && !name.toLowerCase().endsWith(extension) ? name + extension : name,
    mime: whole ? mime : 'text/plain',
    data: await readCapped(
      response,
      whole ? maxImageBytes : maxText * 4,
      whole ? 'Choose a file under 15 MB.' : 'Choose a shorter file or sheet.',
    ),
  }
}

/** Saves a synthesis as a new page inside `parent`, and returns its address. */
/** Notion's permission for this would also allow rewriting a page. Only "insert at the end" is ever sent. */
export async function addToNotion(link: Link, page: string, markdown: string) {
  if (!uuid.test(page)) throw new LinkError('Choose a page from the list.')
  const response = await call(link, 'notion', 'https://api.notion.com/v1/pages/' + page + '/markdown', {
    method: 'PATCH',
    body: JSON.stringify({
      type: 'insert_content',
      insert_content: { content: markdown, position: { type: 'end' } },
      markdown_version: 'v2',
    }),
  }).catch((error) => {
    if (error instanceof LinkError && /can’t open/.test(error.message))
      throw new LinkError('Notion didn’t let Tandem add to this page.')
    throw error
  })
  await response.body?.cancel()
  return 'https://www.notion.so/' + page.replaceAll('-', '')
}
export async function saveToNotion(link: Link, parent: string, title: string, markdown: string) {
  if (!uuid.test(parent)) throw new LinkError('Choose a page from the list.')
  const response = await call(link, 'notion', 'https://api.notion.com/v1/pages', {
    method: 'POST',
    body: JSON.stringify({
      parent: { page_id: parent },
      properties: { title: { title: [{ text: { content: title } }] } },
      markdown_version: 'v2',
      markdown,
    }),
  })
  const { url } = (await response.json()) as { url?: string }
  return typeof url === 'string' && /^https:\/\/([\w-]+\.)*notion\.(so|com)\//.test(url) ? url : ''
}
