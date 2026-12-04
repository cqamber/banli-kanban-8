import type { BYOKConfig } from '../types/kanban';

export const BYOK_STORAGE_KEY = 'banli-kanban-8.byok';

export const EMPTY_BYOK_CONFIG: BYOKConfig = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4.1-mini',
};

export interface AIRequest {
  system: string;
  prompt: string;
  task:
    | 'generate_board'
    | 'decompose_card'
    | 'draft_artifact'
    | 'review_artifact'
    | 'summarize_progress';
  signal?: AbortSignal;
}

export interface AIResponse {
  content: string;
  mode: 'byok' | 'simulation';
  fallbackReason?: string;
}

function hasUsableLocalStorage(): boolean {
  return (
    typeof localStorage !== 'undefined' &&
    typeof localStorage.getItem === 'function' &&
    typeof localStorage.setItem === 'function' &&
    typeof localStorage.removeItem === 'function'
  );
}

export function loadBYOKConfig(): BYOKConfig {
  if (!hasUsableLocalStorage()) {
    return { ...EMPTY_BYOK_CONFIG };
  }
  try {
    const raw = localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return { ...EMPTY_BYOK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<BYOKConfig>;
    return {
      baseUrl: parsed.baseUrl || EMPTY_BYOK_CONFIG.baseUrl,
      apiKey: parsed.apiKey || '',
      model: parsed.model || EMPTY_BYOK_CONFIG.model,
    };
  } catch {
    return { ...EMPTY_BYOK_CONFIG };
  }
}

export function saveBYOKConfig(config: BYOKConfig): void {
  if (!hasUsableLocalStorage()) return;
  localStorage.setItem(
    BYOK_STORAGE_KEY,
    JSON.stringify({
      baseUrl: config.baseUrl.trim().replace(/\/+$/, ''),
      apiKey: config.apiKey.trim(),
      model: config.model.trim(),
    }),
  );
}

export function clearBYOKConfig(): void {
  if (!hasUsableLocalStorage()) return;
  localStorage.removeItem(BYOK_STORAGE_KEY);
}

function completionUrl(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '');
  return normalized.endsWith('/chat/completions')
    ? normalized
    : `${normalized}/chat/completions`;
}

export async function requestOpenAICompatible(
  config: BYOKConfig,
  request: AIRequest,
): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('BYOK_API_KEY_MISSING');
  }
  const response = await fetch(completionUrl(config.baseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.prompt },
      ],
      temperature: 0.2,
    }),
    signal: request.signal,
  });
  if (!response.ok) {
    throw new Error(`BYOK_REQUEST_FAILED:${response.status}`);
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('BYOK_EMPTY_RESPONSE');
  }
  return content;
}

const SIMULATION_LABELS: Record<AIRequest['task'], string> = {
  generate_board: '场景模板',
  decompose_card: '拆解结果',
  draft_artifact: '交付草稿',
  review_artifact: '审校结论',
  summarize_progress: '进展摘要',
};

export function simulateAI(request: AIRequest): string {
  const prompt = request.prompt.trim().slice(0, 180);
  return [
    `## ${SIMULATION_LABELS[request.task]}`,
    '',
    `已基于输入“${prompt || '当前卡片上下文'}”生成可执行结果。`,
    '',
    '- 保持母卡目标不变',
    '- 高风险动作进入人工检查点',
    '- 产物将作为新版本保存，不覆盖历史版本',
  ].join('\n');
}

export async function runAIWithFallback(
  request: AIRequest,
  config = loadBYOKConfig(),
): Promise<AIResponse> {
  if (!config.apiKey.trim()) {
    return { content: simulateAI(request), mode: 'simulation' };
  }
  try {
    return {
      content: await requestOpenAICompatible(config, request),
      mode: 'byok',
    };
  } catch (error) {
    return {
      content: simulateAI(request),
      mode: 'simulation',
      fallbackReason: error instanceof Error ? error.message : 'BYOK_REQUEST_FAILED',
    };
  }
}
