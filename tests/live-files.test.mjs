import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPrompt } from '../core/prompt.ts'
import {
  files,
  linkedNow,
  linkTarget,
  listPaths,
  liveLinks,
  parseChoice,
  readLinks,
  toolLink,
  withFiles,
} from '../src/live-files.ts'

const page = '2f1c0a52-7b3e-4c1d-9a68-0d5e4b7c1a2f'
const you = (text, extra) => ({ id: text, author: 'You', text, time: 1, ...extra })
const agent = { handle: 'GPT', family: 'gpt', accountId: 'tandem', modelId: 'x' }
const session = (messages, extra) => ({
  id: 's',
  title: 'T',
  mode: 'Co-create',
  team: [agent],
  roles: {},
  messages,
  versions: [],
  context: { brief: '', audience: '', constraints: '', format: '' },
  ...extra,
})
const repo = toolLink('github', 'ada/planner', 'planner')
const notion = toolLink('notion', page, 'Trip notes')
const options = { agent, signal: new AbortController().signal }

test('a repository and a page are links that keep no content', () => {
  assert.deepEqual(linkTarget(repo), { tool: 'github', id: 'ada/planner', name: 'ada/planner' })
  assert.equal(linkTarget(notion).id, page)
  assert.equal(
    linkTarget({ kind: 'link', id: '1', name: 'x', url: 'https://github.com/a/b/pull/1' }),
    undefined,
  )
  assert.equal(
    linkTarget({ kind: 'link', id: '1', name: 'x', url: 'https://github.com.evil.io/a/b' }),
    undefined,
  )
})

test('only the person’s own links are read, for later messages too', () => {
  const later = [you('look', { attachments: [repo] }), you('and the tests?')]
  assert.equal(liveLinks(session(later), 'ada').length, 1)
  const theirs = [you('look', { byId: 'eve', attachments: [repo] }), you('hi', { byId: 'ada' })]
  assert.equal(liveLinks(session(theirs), 'ada').length, 0)
  // Without an author, the message is from the owner, who is someone else for a guest.
  assert.equal(liveLinks(session(later, { guest: { owner: 'o', role: 'edit' } }), 'ada').length, 0)
  assert.equal(liveLinks(session([you('x', { manual: true, attachments: [repo] })]), 'ada').length, 0)
})

test('only listed paths are opened, and an unclear answer opens the README', () => {
  const paths = ['README.md', '.github/ci.yml', 'src/a b.ts', '1.md']
  assert.deepEqual(
    parseChoice('- `src/a b.ts`\n2. .github/ci.yml\n../secret\n1.md\nsrc/a b.ts', paths),
    ['src/a b.ts', '.github/ci.yml', '1.md'],
  )
  assert.deepEqual(parseChoice('NONE', paths), [])
  assert.deepEqual(parseChoice('', paths), ['README.md'])
  const listed = listPaths(
    ['a/b/c.ts', 'package-lock.json', 'logo.png', 'server/locks.ts'],
    'How do locks work?',
  )
  assert.deepEqual(listed, ['server/locks.ts', 'a/b/c.ts'])
  assert.ok(listPaths(Array(5000).fill('some/long/path.ts'), '').join('\n').length <= 24000)
})

test('models get the files as they are now, and the session keeps none of the text', async () => {
  const opened = []
  const view = session([you('What does it do?', { attachments: [repo, notion] })])
  const items = await readLinks(view, options, {
    list: async () => ({
      items: ['README.md', 'src/a.ts'].map((path) => ({ id: 'ada/planner/' + path, name: path })),
      partial: true,
    }),
    ask: async (prompt) => (
      assert.match(prompt, /What does it do\?/),
      'src/a.ts\nREADME.md\netc/passwd'
    ),
    open: async (tool, id) => {
      opened.push(id)
      if (id.endsWith('README.md')) throw Error('gone')
      return {
        item: { kind: 'file', id: '1', name: 'a', text: tool === 'notion' ? 'PAGE NOW' : 'CODE NOW' },
      }
    },
  })
  assert.deepEqual(opened.sort(), [page, 'ada/planner/README.md', 'ada/planner/src/a.ts'])
  const prompt = buildPrompt(withFiles(view, items), agent)
  assert.match(prompt, /CODE NOW/)
  assert.match(prompt, /PAGE NOW/)
  assert.match(prompt, /opened these files just now, for this message: src\/a\.ts\./)
  assert.match(prompt, /Files in the repository \(2, but it has more than this list shows\)/)
  assert.doesNotMatch(JSON.stringify(view), /CODE NOW|PAGE NOW/)
})

test('a repository that will not open is said to be unread, and small talk opens nothing', async () => {
  const view = session([you('Explain it', { attachments: [repo] })])
  const fail = async () => {
    throw Error('Connect GitHub again.')
  }
  const items = await readLinks(view, options, { list: fail, open: fail, ask: fail })
  assert.match(items[0].text, /The reason: Connect GitHub again\. Tell/)
  const bare = await readLinks(view, options, { list: async () => ({ items: [] }), open: fail, ask: fail })
  assert.match(bare[0].text, /no text or code files/)
  const list = async () => ({ items: [{ id: 'ada/planner/README.md', name: 'README.md' }] })
  assert.deepEqual(await readLinks(view, options, { list, open: fail, ask: async () => 'NONE' }), [])
})

test('the box shows what the next message reads, until the person removes it', () => {
  const view = session([you('look', { attachments: [repo] })], { attachments: [notion] })
  const names = (s) => linkedNow(s, 'ada').map((link) => link.name)
  assert.deepEqual(names(view), ['ada/planner', 'Trip notes'])
  view.unlinked = { [repo.url]: 5 }
  assert.deepEqual(names(view), ['Trip notes'])
  assert.equal(liveLinks(view, 'ada').length, 0)
  // Choosing it again turns it back on.
  assert.deepEqual(names({ ...view, attachments: [notion, repo] }), ['Trip notes', 'ada/planner'])
  assert.deepEqual(files([repo, { kind: 'file', id: '1', name: 'a.txt', text: 'x' }]).length, 1)
})

test('models are told when only part of a long list fits', async () => {
  const names = Array.from({ length: 400 }, (_, i) => 'src/component-' + i + '.ts')
  const [index] = await readLinks(session([you('What does it do?', { attachments: [repo] })]), options, {
    list: async () => ({ items: names.map((path) => ({ id: 'ada/planner/' + path, name: path })) }),
    ask: async () => names[0],
    open: async () => ({ item: { kind: 'file', id: '1', name: 'a', text: 'CODE' } }),
  })
  assert.match(index.text, /\(400, but it has more than this list shows\)/)
})
