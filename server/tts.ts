import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';

const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TTS_VOICE_NAME = 'Puck';
const TTS_STYLE_DIRECTIVE =
  'Jovial, upbeat, warm, and natural young Brazilian Portuguese narrator reading an editorial article clearly with friendly energy and smooth phrasing';

export const MAX_TTS_TEXT_LENGTH = 1600;

interface AudioCacheEntry {
  buffer: Buffer;
  mimeType: string;
  expiresAt: number;
}

const audioCache = new Map<string, AudioCacheEntry>();
const MAX_AUDIO_CACHE_ENTRIES = 48;
const AUDIO_CACHE_TTL_MS = 15 * 60 * 1000;

let cachedTtsClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getTtsClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new TtsServiceError(
      'Serviço de narração indisponível: a chave GEMINI_API_KEY não está configurada no servidor.',
      503
    );
  }

  if (!cachedTtsClient || cachedApiKey !== apiKey) {
    // speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
    cachedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }

  return cachedTtsClient;
}

export class TtsServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'TtsServiceError';
    this.status = status;
  }
}

function getCachedAudio(key: string): AudioCacheEntry | null {
  const entry = audioCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    audioCache.delete(key);
    return null;
  }
  return entry;
}

function setCachedAudio(key: string, buffer: Buffer, mimeType: string): void {
  if (audioCache.size >= MAX_AUDIO_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey) audioCache.delete(oldestKey);
  }
  audioCache.set(key, {
    buffer,
    mimeType,
    expiresAt: Date.now() + AUDIO_CACHE_TTL_MS,
  });
}

function extractUpstreamErrorMessage(err: unknown): { message: string; status: number } {
  if (err instanceof TtsServiceError) {
    return { message: err.message, status: err.status };
  }

  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch =
    (err as { status?: number; code?: number })?.status ??
    (err as { status?: number; code?: number })?.code;

  if (
    raw.includes('API_KEY_INVALID') ||
    raw.includes('API key not valid') ||
    raw.includes('PERMISSION_DENIED') ||
    statusMatch === 401 ||
    statusMatch === 403
  ) {
    return {
      message:
        'A chave da API de voz foi recusada. Verifique a configuração de GEMINI_API_KEY em Settings > Secrets.',
      status: 502,
    };
  }

  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429') || statusMatch === 429) {
    return {
      message: 'Muitas solicitações de áudio ao mesmo tempo. Aguarde alguns instantes e tente novamente.',
      status: 429,
    };
  }

  return {
    message: 'Não foi possível gerar o áudio da narração neste momento. Tente novamente em instantes.',
    status: 502,
  };
}

export async function synthesizeJovialPtBrSpeech(rawText: string): Promise<{
  buffer: Buffer;
  mimeType: string;
}> {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    throw new TtsServiceError('Texto vazio para narração.', 400);
  }
  if (normalized.length > MAX_TTS_TEXT_LENGTH) {
    throw new TtsServiceError(
      `Trecho excede o limite máximo de ${MAX_TTS_TEXT_LENGTH} caracteres.`,
      400
    );
  }

  const cacheKey = crypto
    .createHash('sha256')
    .update(`${TTS_MODEL}:${TTS_VOICE_NAME}:${TTS_STYLE_DIRECTIVE}:${normalized}`)
    .digest('hex');

  const cached = getCachedAudio(cacheKey);
  if (cached) {
    return { buffer: cached.buffer, mimeType: cached.mimeType };
  }

  const ttsAi = getTtsClient();

  try {
    const response = await ttsAi.models.generateContent({
      model: TTS_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: normalized,
              speechMetadata: {
                style: TTS_STYLE_DIRECTIVE,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: TTS_VOICE_NAME,
            },
          },
        },
      },
    });

    const audioPart = response.candidates?.[0]?.content?.parts?.find(
      (part) => Boolean(part.inlineData?.data)
    );
    const base64Audio = audioPart?.inlineData?.data;

    if (!base64Audio) {
      throw new TtsServiceError('O serviço de voz não retornou dados de áudio.', 502);
    }

    // Unary gemini-3.8-flash-lite-tts returns a complete WAV file (RIFF header, 24kHz mono 16-bit).
    const wavBuffer = Buffer.from(base64Audio, 'base64');
    const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';

    setCachedAudio(cacheKey, wavBuffer, mimeType);
    return { buffer: wavBuffer, mimeType };
  } catch (err) {
    console.error('Gemini TTS synthesis error:', err);
    const { message, status } = extractUpstreamErrorMessage(err);
    throw new TtsServiceError(message, status);
  }
}
