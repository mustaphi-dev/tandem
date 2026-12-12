import GPT from '@lobehub/icons-static-svg/icons/openai.svg'
import Claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import Gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'
import Grok from '@lobehub/icons-static-svg/icons/grok.svg'
import DeepSeek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import Llama from '@lobehub/icons-static-svg/icons/meta-color.svg'
import Mistral from '@lobehub/icons-static-svg/icons/mistral-color.svg'
import Qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg'
import Sonar from '@lobehub/icons-static-svg/icons/perplexity-color.svg'
import Kimi from '@lobehub/icons-static-svg/icons/kimi-color.svg'
import Command from '@lobehub/icons-static-svg/icons/cohere-color.svg'
import GLM from '@lobehub/icons-static-svg/icons/zai.svg'
import MiniMax from '@lobehub/icons-static-svg/icons/minimax-color.svg'
import Nova from '@lobehub/icons-static-svg/icons/nova-color.svg'
import Gemma from '@lobehub/icons-static-svg/icons/gemma-color.svg'
import Phi from '@lobehub/icons-static-svg/icons/microsoft-color.svg'
import Copilot from '@lobehub/icons-static-svg/icons/copilot-color.svg'
import Codex from '@lobehub/icons-static-svg/icons/codex-color.svg'
import OpenRouter from '@lobehub/icons-static-svg/icons/openrouter.svg'
const marks: Record<string, string> = {
  GPT,
  Claude,
  Gemini,
  Grok,
  DeepSeek,
  Llama,
  Mistral,
  Qwen,
  Sonar,
  Kimi,
  Command,
  GLM,
  MiniMax,
  Nova,
  Gemma,
  Phi,
  Copilot,
  Codex,
  OpenRouter,
}

export function Avatar({ family, name }: { family: string; name?: string }) {
  const user = family === 'You'
  return (
    <span aria-hidden="true" className={'avatar ' + (user ? 'You' : 'vendor mark')}>
      {user ? (
        (name || 'You')
          .split(' ')
          .map((n) => n[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
      ) : (
        <img src={Object.hasOwn(marks, family) ? marks[family] : OpenRouter} alt="" />
      )}
    </span>
  )
}
