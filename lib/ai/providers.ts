import type { AiProvider } from '@prisma/client';
import {
  AI_MODE_SETTING,
  ANTHROPIC_ONLY_LINEUP,
  readAiMode,
} from './lineup';
import { loadImages } from './images';

export interface AiCredentials {
  /** Место участника (цвет и парта в классе, поле provider в БД) */
  provider: AiProvider;
  /** Через API какой компании идёт запрос */
  api: AiProvider;
  displayName: string;
  model: string;
  apiKey: string;
  /** output_config.effort для моделей Anthropic */
  effort?: 'low' | 'medium' | 'high';
}

export interface AiRequest {
  /** Системная инструкция */
  system: string;
  /** Текст вопроса с вариантами ответа */
  prompt: string;
  /** Абсолютные URL картинок (вопрос + варианты) */
  imageUrls: string[];
}

/** Сколько токенов ушло на запрос (по данным самого API) */
export interface AiUsage {
  /** Входные токены: инструкция, вопрос, картинки */
  inputTokens: number;
  /** Выходные токены, включая рассуждение модели */
  outputTokens: number;
}

export interface AiReply {
  text: string;
  latencyMs: number;
  /** null — API не прислал данные о токенах */
  usage: AiUsage | null;
}

interface ProviderResult {
  text: string;
  usage: AiUsage | null;
}

function toCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * Ключи настроек в таблице settings для каждого провайдера.
 * fallbackModel — флагманская модель провайдера (проверено по официальной
 * документации, декабрь 2026). В настройках модель можно переопределить.
 */
export const PROVIDER_SETTINGS: Record<
  AiProvider,
  { keyPrefix: string; fallbackName: string; fallbackModel: string }
> = {
  OPENAI: {
    keyPrefix: 'openai',
    fallbackName: 'ChatGPT',
    fallbackModel: 'gpt-6.3-astra',
  },
  ANTHROPIC: {
    keyPrefix: 'anthropic',
    fallbackName: 'Claude',
    fallbackModel: 'claude-fable-5-2',
  },
  GOOGLE: {
    keyPrefix: 'google',
    fallbackName: 'Gemini',
    fallbackModel: 'gemini-4-argon',
  },
  DEEPSEEK: {
    keyPrefix: 'deepseek',
    fallbackName: 'DeepSeek',
    fallbackModel: 'deepseek-v4-pro',
  },
};

export const PROVIDER_ORDER: AiProvider[] = [
  'OPENAI',
  'ANTHROPIC',
  'GOOGLE',
  'DEEPSEEK',
];

/**
 * Собирает список участников из настроек.
 * В режиме anthropic_only все места идут через ключ Anthropic с моделями из
 * ANTHROPIC_ONLY_LINEUP; в режиме per_provider у каждой компании свой ключ,
 * имя и модель из настроек.
 */
export function buildCredentials(
  settings: Record<string, string>
): AiCredentials[] {
  const mode = readAiMode(settings[AI_MODE_SETTING]);

  if (mode === 'anthropic_only') {
    const apiKey = (settings['anthropic_api_key'] ?? '').trim();
    return PROVIDER_ORDER.map((provider) => {
      const seat = ANTHROPIC_ONLY_LINEUP[provider];
      return {
        provider,
        api: 'ANTHROPIC' as AiProvider,
        displayName: seat.name,
        model: seat.model,
        apiKey,
        effort: seat.effort,
      };
    });
  }

  return PROVIDER_ORDER.map((provider) => {
    const meta = PROVIDER_SETTINGS[provider];
    const apiKey = (settings[`${meta.keyPrefix}_api_key`] ?? '').trim();
    return {
      provider,
      api: provider,
      displayName:
        (settings[`${meta.keyPrefix}_name`] ?? '').trim() || meta.fallbackName,
      model:
        (settings[`${meta.keyPrefix}_model`] ?? '').trim() || meta.fallbackModel,
      apiKey,
    };
  });
}

export class AiProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiProviderError';
  }
}

// Флагманские модели по умолчанию «думают» перед ответом, поэтому даем им больше времени
const REQUEST_TIMEOUT_MS = 240_000;

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await response.text();

    if (!response.ok) {
      throw new AiProviderError(
        `HTTP ${response.status}: ${text.slice(0, 500)}`
      );
    }

    try {
      return JSON.parse(text);
    } catch {
      throw new AiProviderError(`Invalid JSON response: ${text.slice(0, 300)}`);
    }
  } catch (error) {
    if (error instanceof AiProviderError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AiProviderError('Request timed out');
    }
    throw new AiProviderError(
      error instanceof Error ? error.message : 'Unknown network error'
    );
  } finally {
    clearTimeout(timer);
  }
}

/** OpenAI и совместимые с ним API (DeepSeek) */
async function callOpenAiCompatible(
  baseUrl: string,
  credentials: AiCredentials,
  request: AiRequest,
  supportsImages: boolean
): Promise<ProviderResult> {
  const content: unknown[] = [{ type: 'text', text: request.prompt }];

  if (supportsImages) {
    // Картинки отправляем внутри запроса, чтобы API не ходил за ними сам
    for (const image of await loadImagesOrFail(request.imageUrls)) {
      content.push({
        type: 'image_url',
        image_url: { url: `data:${image.mediaType};base64,${image.data}` },
      });
    }
  }

  const data = (await postJson(
    `${baseUrl}/chat/completions`,
    { Authorization: `Bearer ${credentials.apiKey}` },
    {
      model: credentials.model,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: supportsImages ? content : request.prompt },
      ],
    }
  )) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text.trim()) {
    throw new AiProviderError('Empty response from model');
  }
  return {
    text,
    usage: data.usage
      ? {
          inputTokens: toCount(data.usage.prompt_tokens),
          outputTokens: toCount(data.usage.completion_tokens),
        }
      : null,
  };
}

async function callAnthropic(
  credentials: AiCredentials,
  request: AiRequest
): Promise<ProviderResult> {
  // Скачиваем картинки сами: если API Anthropic качает их по ссылке,
  // медленный хостинг дает 400 «timed out while trying to download the file»
  const images = await loadImagesOrFail(request.imageUrls);
  const content: unknown[] = images.map((image) => ({
    type: 'image',
    source: { type: 'base64', media_type: image.mediaType, data: image.data },
  }));
  content.push({ type: 'text', text: request.prompt });

  const data = (await postJson(
    'https://api.anthropic.com/v1/messages',
    {
      'x-api-key': credentials.apiKey,
      'anthropic-version': '2023-06-01',
    },
    {
      model: credentials.model,
      // У новых моделей Claude рассуждение включено всегда и тратит часть лимита
      max_tokens: 16000,
      system: request.system,
      messages: [{ role: 'user', content }],
      ...(credentials.effort
        ? { output_config: { effort: credentials.effort } }
        : {}),
    }
  )) as {
    content?: { type: string; text?: string }[];
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      cache_creation_input_tokens?: number;
      cache_read_input_tokens?: number;
    };
  };

  const text = (data.content ?? [])
    .filter((part) => part.type === 'text')
    .map((part) => part.text ?? '')
    .join('\n');

  if (!text.trim()) {
    throw new AiProviderError('Empty response from model');
  }
  const usage = data.usage;
  return {
    text,
    usage: usage
      ? {
          // Кэш промптов мы не включаем, но если он появится — тоже входные токены
          inputTokens:
            toCount(usage.input_tokens) +
            toCount(usage.cache_creation_input_tokens) +
            toCount(usage.cache_read_input_tokens),
          outputTokens: toCount(usage.output_tokens),
        }
      : null,
  };
}

/** Картинки вопроса или понятная ошибка, если какую-то не удалось скачать */
async function loadImagesOrFail(urls: string[]) {
  try {
    return await loadImages(urls);
  } catch (error) {
    throw new AiProviderError(
      error instanceof Error ? error.message : 'Сүрөттү жүктөө мүмкүн болгон жок'
    );
  }
}

async function callGoogle(
  credentials: AiCredentials,
  request: AiRequest
): Promise<ProviderResult> {
  const parts: unknown[] = [{ text: request.prompt }];

  for (const image of await loadImagesOrFail(request.imageUrls)) {
    parts.push({
      inline_data: { mime_type: image.mediaType, data: image.data },
    });
  }

  const data = (await postJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      credentials.model
    )}:generateContent`,
    { 'x-goog-api-key': credentials.apiKey },
    {
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: 'user', parts }],
    }
  )) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      thoughtsTokenCount?: number;
    };
  };

  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? '')
    .join('\n');

  if (!text.trim()) {
    throw new AiProviderError('Empty response from model');
  }
  const meta = data.usageMetadata;
  return {
    text,
    usage: meta
      ? {
          inputTokens: toCount(meta.promptTokenCount),
          // Рассуждение Gemini считается отдельно, но оплачивается как выход
          outputTokens: toCount(meta.candidatesTokenCount) + toCount(meta.thoughtsTokenCount),
        }
      : null,
  };
}

/** Единая точка вызова любого провайдера */
export async function askAi(
  credentials: AiCredentials,
  request: AiRequest
): Promise<AiReply> {
  if (!credentials.apiKey) {
    throw new AiProviderError('API ачкычы жок (API key is not configured)');
  }

  const startedAt = Date.now();
  let result: ProviderResult;

  switch (credentials.api) {
    case 'OPENAI':
      result = await callOpenAiCompatible(
        'https://api.openai.com/v1',
        credentials,
        request,
        true
      );
      break;
    case 'DEEPSEEK':
      // DeepSeek API совместим с OpenAI; флагман deepseek-v4-pro картинки не принимает
      result = await callOpenAiCompatible(
        'https://api.deepseek.com',
        credentials,
        request,
        false
      );
      break;
    case 'ANTHROPIC':
      result = await callAnthropic(credentials, request);
      break;
    case 'GOOGLE':
      result = await callGoogle(credentials, request);
      break;
    default:
      throw new AiProviderError(`Unsupported provider: ${credentials.api}`);
  }

  return { text: result.text, usage: result.usage, latencyMs: Date.now() - startedAt };
}
