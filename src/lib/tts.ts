import type { ArticleDetail, InlineNode } from '../types/editorial';

// Minimal valid 44-byte WAV header + 2 silent PCM samples to unlock mobile HTMLAudioElement on tap
export const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function flattenInlineNodes(nodes: InlineNode[]): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      out += node.text;
    } else if (node.type === 'break') {
      out += ' ';
    } else if (node.type === 'strong' || node.type === 'em' || node.type === 'link') {
      out += flattenInlineNodes(node.children);
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function ensureSentenceEnd(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return /[.!?…:]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function splitLongParagraph(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];

  const sentences = text.match(/[^.!?…]+[.!?…]+(?:\s+|$)|[^.!?…]+$/g) ?? [text];
  const pieces: string[] = [];
  let current = '';

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;

    if (sentence.length > maxChars) {
      if (current) {
        pieces.push(current);
        current = '';
      }
      // Hard wrap by word boundary if a single sentence is unusually long
      const words = sentence.split(/\s+/);
      let line = '';
      for (const word of words) {
        if (!line) {
          line = word;
        } else if (line.length + 1 + word.length <= maxChars) {
          line += ` ${word}`;
        } else {
          pieces.push(line);
          line = word;
        }
      }
      if (line) pieces.push(line);
      continue;
    }

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChars) {
      current += ` ${sentence}`;
    } else {
      pieces.push(current);
      current = sentence;
    }
  }

  if (current) pieces.push(current);
  return pieces;
}

export function buildArticleSpeechChunks(article: ArticleDetail): string[] {
  const segments: string[] = [];

  const headerParts: string[] = [ensureSentenceEnd(article.title)];
  if (article.authorName && article.authorName.trim()) {
    headerParts.push(`Por ${article.authorName.trim()}.`);
  }
  segments.push(headerParts.join(' '));

  for (const block of article.blocks) {
    if (block.type === 'paragraph') {
      if (block.isSmall) continue;
      const text = flattenInlineNodes(block.children);
      if (text) segments.push(ensureSentenceEnd(text));
    } else if (block.type === 'heading') {
      const text = block.text.trim();
      if (text) segments.push(ensureSentenceEnd(text));
    } else if (block.type === 'blockquote') {
      const quoteText = block.paragraphs
        .map((p) => flattenInlineNodes(p))
        .filter(Boolean)
        .map(ensureSentenceEnd)
        .join(' ');
      if (quoteText) segments.push(quoteText);
    } else if (block.type === 'list') {
      for (const item of block.items) {
        const text = flattenInlineNodes(item);
        if (text) segments.push(ensureSentenceEnd(text));
      }
    }
  }

  if (segments.length <= 1 && article.plainText.trim()) {
    segments.push(article.plainText.trim());
  }

  // Keep the first chunk brisk (~420 chars) for fast time-to-first-audio,
  // and subsequent chunks comfortably paced (~780 chars).
  const chunks: string[] = [];
  let current = '';

  const pushSegment = (segment: string) => {
    const targetLimit = chunks.length === 0 ? 420 : 780;
    const hardLimit = chunks.length === 0 ? 520 : 980;
    const parts = splitLongParagraph(segment, hardLimit);

    for (const part of parts) {
      if (!current) {
        current = part;
      } else if (current.length + 1 + part.length <= targetLimit) {
        current = `${current} ${part}`;
      } else {
        chunks.push(current);
        current = part;
      }
    }
  };

  for (const seg of segments) {
    pushSegment(seg);
  }
  if (current) chunks.push(current);

  return chunks;
}

export async function fetchTtsAudioBlob(text: string, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
    signal,
  });

  if (!res.ok) {
    let message = 'Não foi possível gerar o áudio da narração.';
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // Keep default message
    }
    throw new Error(message);
  }

  const blob = await res.blob();
  if (blob.size === 0) {
    throw new Error('O áudio recebido estava vazio. Tente novamente.');
  }
  return blob;
}
