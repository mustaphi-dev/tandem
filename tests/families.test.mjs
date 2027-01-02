import test from 'node:test'
import assert from 'node:assert/strict'
import { access, accessText, families, familyName } from '../src/families.ts'
import { builtin } from '../core/types.ts'

const model = (family, accountId, provider = family) => ({ family, accountId, provider })
const text = (models, family) => accessText(access(models, family))

test('each AI says how it can be used now', () => {
  const models = [
    model('GPT', builtin.id),
    model('GPT', builtin.id),
    model('GPT', 'a1b2'),
    model('Claude', 'a1b2'),
  ]
  assert.equal(text(models, 'GPT'), 'Ready through OpenRouter')
  assert.equal(text(models.slice(0, 2), 'GPT'), '2 models included')
  // OpenRouter was connected once, for any AI, and brings the others.
  assert.equal(text(models, 'Claude'), 'Ready through OpenRouter')
  assert.equal(text([model('Claude', 'anthropic-1')], 'Claude'), 'Ready through your API key')
  assert.equal(
    text([...models, model('Claude', 'anthropic-1')], 'Claude'),
    'Ready through OpenRouter and your API key',
  )
  assert.equal(text(models, 'Llama'), 'Not connected')
})

test('an AI that Tandem does not list shows once, under its maker’s name', () => {
  const extra = families([model('AI-acme', 'a1b2', 'Acme'), model('AI-acme', 'a1b2', 'Acme')]).filter(
    (f) => f.family === 'AI-acme',
  )
  assert.deepEqual(extra.map(familyName), ['Acme'])
  assert.equal(families([])[0].family, 'GPT')
})
