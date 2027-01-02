/**
 * Companies a person can connect with their own API key (ADR-0071). The ID starts the account's ID, as in
 * "openai-1b2c…", so it is always known whose key an account holds. OpenRouter's accounts have no such start.
 */
export const providers = [
  {
    id: 'openai',
    name: 'OpenAI',
    family: 'GPT',
    plan: 'ChatGPT',
    keys: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    family: 'Claude',
    plan: 'Claude',
    keys: 'https://platform.claude.com/keys/api-keys',
  },
  {
    id: 'google',
    name: 'Google',
    family: 'Gemini',
    plan: 'Google AI',
    keys: 'https://aistudio.google.com/apikey',
  },
  {
    id: 'xai',
    name: 'xAI',
    family: 'Grok',
    plan: 'SuperGrok or X Premium',
    keys: 'https://console.x.ai/team/default/api-keys',
  },
] as const
export type Provider = (typeof providers)[number]
export const providerOf = (account = ''): Provider | undefined =>
  providers.find((p) => account.startsWith(p.id + '-'))
