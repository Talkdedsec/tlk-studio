/** API ile eklenebilen bilinen servisler: ad, adres, anahtarın genelde durduğu ortam değişkenleri. */
export const APIS: { name: string; url: string; env?: string[]; local?: boolean }[] = [
  { name: 'Ollama', url: 'http://localhost:11434/v1', local: true },
  { name: 'LM Studio', url: 'http://localhost:1234/v1', local: true },
  { name: 'OpenAI', url: 'https://api.openai.com/v1', env: ['OPENAI_API_KEY'] },
  { name: 'Anthropic', url: 'https://api.anthropic.com/v1', env: ['ANTHROPIC_API_KEY'] },
  { name: 'Gemini API', url: 'https://generativelanguage.googleapis.com/v1beta/openai', env: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'] },
  { name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', env: ['OPENROUTER_API_KEY'] },
  { name: 'Grok (xAI)', url: 'https://api.x.ai/v1', env: ['XAI_API_KEY'] },
  { name: 'DeepSeek', url: 'https://api.deepseek.com/v1', env: ['DEEPSEEK_API_KEY'] },
  { name: 'Mistral', url: 'https://api.mistral.ai/v1', env: ['MISTRAL_API_KEY'] },
  { name: 'Groq', url: 'https://api.groq.com/openai/v1', env: ['GROQ_API_KEY'] },
  { name: 'Kimi (Moonshot)', url: 'https://api.moonshot.ai/v1', env: ['MOONSHOT_API_KEY'] },
  { name: 'Qwen', url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', env: ['DASHSCOPE_API_KEY'] },
  { name: 'GLM (Z.ai)', url: 'https://api.z.ai/api/paas/v4', env: ['ZAI_API_KEY', 'ZHIPU_API_KEY'] },
  { name: 'Together', url: 'https://api.together.xyz/v1', env: ['TOGETHER_API_KEY'] },
  { name: 'Fireworks', url: 'https://api.fireworks.ai/inference/v1', env: ['FIREWORKS_API_KEY'] },
  { name: 'Cerebras', url: 'https://api.cerebras.ai/v1', env: ['CEREBRAS_API_KEY'] },
  { name: 'Hugging Face', url: 'https://router.huggingface.co/v1', env: ['HF_TOKEN', 'HUGGINGFACE_API_KEY'] },
  { name: 'NVIDIA', url: 'https://integrate.api.nvidia.com/v1', env: ['NVIDIA_API_KEY'] }
]
