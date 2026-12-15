/**
 * Картинки вопросов для ИИ.
 *
 * Раньше Claude получал картинку ссылкой, и серверы Anthropic сами шли за ней
 * на i.ibb.co. Если хостинг отвечал медленно, API возвращал 400
 * «The request timed out while trying to download the file». Теперь мы сами
 * скачиваем картинку на нашем сервере (с повторами), проверяем формат и размер
 * и отправляем ее внутри запроса в base64. Если картинку скачать не удалось,
 * вопрос не уходит к ИИ без нее, а возвращается понятная ошибка.
 */

export interface InlineImage {
  /** image/jpeg | image/png | image/gif | image/webp */
  mediaType: SupportedMediaType;
  /** Данные в base64 */
  data: string;
}

type SupportedMediaType = 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp';

/** Предел Anthropic на одну картинку — 5 МБ */
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ATTEMPTS = 3;
const TIMEOUT_MS = 15_000;

export class ImageFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageFetchError';
  }
}

/** Формат по первым байтам файла: заголовку хостинга не всегда можно верить */
function sniffMediaType(bytes: Uint8Array): SupportedMediaType | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

async function downloadOnce(url: string): Promise<InlineImage> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) {
    throw new ImageFetchError(`HTTP ${response.status}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new ImageFetchError('бош файл (empty file)');
  }
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new ImageFetchError(
      `сүрөт өтө чоң: ${(bytes.byteLength / 1024 / 1024).toFixed(1)} МБ, эң көп 5 МБ (image is larger than 5 MB)`
    );
  }
  const mediaType = sniffMediaType(bytes);
  if (!mediaType) {
    throw new ImageFetchError('JPEG, PNG, GIF же WebP эмес (unsupported image format)');
  }
  return { mediaType, data: Buffer.from(bytes).toString('base64') };
}

/**
 * Один и тот же вопрос одновременно решают четыре агента, поэтому
 * картинку скачиваем один раз и держим недолго в памяти.
 */
const cache = new Map<string, { image: Promise<InlineImage>; at: number }>();
const CACHE_MS = 10 * 60_000;
const CACHE_LIMIT = 64;

async function downloadWithRetry(url: string): Promise<InlineImage> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      return await downloadOnce(url);
    } catch (error) {
      lastError = error;
      // Неверный формат или размер не исправится повтором
      if (
        error instanceof ImageFetchError &&
        !error.message.startsWith('HTTP 5') &&
        !error.message.startsWith('HTTP 429')
      ) {
        break;
      }
      if (attempt < ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
      }
    }
  }
  const reason =
    lastError instanceof Error
      ? lastError.name === 'TimeoutError' || lastError.name === 'AbortError'
        ? 'убакыт бүттү (timed out)'
        : lastError.message
      : 'белгисиз ката';
  throw new ImageFetchError(`Сүрөттү жүктөө мүмкүн болгон жок (${url}): ${reason}`);
}

export function loadImage(url: string): Promise<InlineImage> {
  const now = Date.now();
  const cached = cache.get(url);
  if (cached && now - cached.at < CACHE_MS) return cached.image;

  const image = downloadWithRetry(url);
  cache.set(url, { image, at: now });
  // Неудачную загрузку не запоминаем: следующий агент попробует снова
  image.catch(() => {
    if (cache.get(url)?.image === image) cache.delete(url);
  });

  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return image;
}

/** Все картинки вопроса; если хоть одна не скачалась — ошибка */
export function loadImages(urls: string[]): Promise<InlineImage[]> {
  return Promise.all(urls.map(loadImage));
}
