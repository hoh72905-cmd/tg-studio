// Danh sách nhà cung cấp AI mà người dùng có thể chọn.
// kind = bộ kết nối dùng để gọi: 'anthropic' (SDK chính thức của Anthropic) hoặc 'openai' (chuẩn Chat Completions,
// dùng cho OpenAI và mọi dịch vụ tương thích: Gemini, Ollama, OpenRouter, LM Studio...).
export const PROVIDERS = [
  {
    id: 'anthropic',
    kind: 'anthropic',
    label: 'Claude (Anthropic)',
    pricing: 'paid',
    needsKey: true,
    keyUrl: 'https://platform.claude.com/settings/keys',
    defaultModel: 'claude-opus-5-5',
    blurb: 'Mua credit trực tiếp từ Anthropic, trả theo lượng dùng. Rất mạnh về viết code game.',
  },
  {
    id: 'openai',
    kind: 'openai',
    label: 'ChatGPT / GPT (OpenAI)',
    pricing: 'paid',
    needsKey: true,
    baseURL: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    blurb: 'Mua credit trực tiếp từ OpenAI, trả theo lượng dùng.',
  },
  {
    id: 'gemini',
    kind: 'openai',
    label: 'Gemini (Google)',
    pricing: 'free-tier',
    needsKey: true,
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    keyUrl: 'https://aistudio.google.com/apikey',
    blurb: 'Google AI Studio cấp API key có hạn mức miễn phí mỗi ngày; dùng nhiều hơn thì trả phí cho Google.',
  },
  {
    id: 'ollama',
    kind: 'openai',
    label: 'Ollama (AI chạy ngay trên máy bạn)',
    pricing: 'local',
    needsKey: false,
    baseURL: 'http://127.0.0.1:11434/v1',
    editableBaseURL: true,
    keyUrl: 'https://ollama.com/download',
    blurb: 'Miễn phí hoàn toàn, chạy bằng GPU/CPU của máy, không cần mạng. Cần cài Ollama và tải một model có hỗ trợ "tools".',
  },
  {
    id: 'openrouter',
    kind: 'openai',
    label: 'OpenRouter (nhiều hãng trong một key)',
    pricing: 'mixed',
    needsKey: true,
    baseURL: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/keys',
    blurb: 'Một key dùng được model của nhiều hãng. Các model có đuôi ":free" là miễn phí (có giới hạn).',
  },
  {
    id: 'custom',
    kind: 'openai',
    label: 'Máy chủ tương thích OpenAI (tuỳ chỉnh)',
    pricing: 'custom',
    needsKey: false,
    optionalKey: true,
    baseURL: '',
    editableBaseURL: true,
    blurb: 'LM Studio, llama.cpp, vLLM hoặc bất kỳ dịch vụ nào theo chuẩn OpenAI Chat Completions.',
  },
];

export const providerDef = (id) => PROVIDERS.find((p) => p.id === id) ?? null;

/** Mức suy luận (effort) cho các model Claude có hỗ trợ. */
export const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh'];
