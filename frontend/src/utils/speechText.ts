/**
 * Clean text for natural, human-like JARVIS Text-to-Speech.
 * Removes Markdown syntax, skips fenced code blocks, replaces URLs,
 * and smooths technical abbreviations so speech sounds natural.
 */
export function detectTextLanguage(text: string): 'hindi' | 'hinglish' | 'english' {
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hindi';
  }
  const lower = text.toLowerCase();
  const cues =
    /\b(kya|hai|hain|kaise|kaisa|samjhao|batao|bhai|yaar|karo|nahi|nhi|haan|han|mujhe|mera|meri|accha|achha|theek|thik|kyun|matlab|bilkul|mausam|subah|baje|yaad|dila|laga|sunao|raha|hoon)\b/;
  if (cues.test(lower)) {
    return 'hinglish';
  }
  return 'english';
}

export function formatForSpeech(rawText: string, readCode = false, laughterEnabled = true): string {
  let text = rawText;

  if (!laughterEnabled) {
    text = text.replace(/\b(heh|haha|hehe|chuckles?)\b[,!]?\s*/gi, '');
  }

  // Replace fenced code blocks unless explicitly requested
  if (!readCode) {
    text = text.replace(/```[\s\S]*?```/g, ' I have displayed the code on your screen. ');
  } else {
    text = text.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, '');
  }

  // Replace URLs so TTS never reads https://... character-by-character
  text = text.replace(/https?:\/\/[^\s)]+/gi, 'the link on screen');

  // Remove inline code backticks & markdown formatting
  text = text
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~#>]+/g, ' ')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\[Demo Mode[^\]]*\]/gi, '');

  // Smooth common abbreviations for natural pronunciation
  text = text
    .replace(/\bDBMS\b/g, 'D B M S')
    .replace(/\bOS\b/g, 'operating system')
    .replace(/\bCPU\b/g, 'C P U')
    .replace(/\bRAM\b/g, 'ram')
    .replace(/\bUI\b/g, 'U I')
    .replace(/\bAPI\b/g, 'A P I')
    .replace(/\be\.g\./gi, 'for example')
    .replace(/\bi\.e\./gi, 'that is');

  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Extract complete sentences (or early long clauses) from a streaming text buffer
 * so TTS can begin speaking as soon as the first natural phrase is ready.
 */
export function extractSpeakableSentences(buffer: string): {
  ready: string[];
  remainder: string;
} {
  const ready: string[] = [];
  let rest = buffer;

  // Match sentence endings (. ! ?) or early clause breaks (, ; :) after 32+ chars
  const sentenceRegex = /^([\s\S]*?[.!?])(?:\s+|$)/;
  const clauseRegex = /^([\s\S]{32,}?[,;:])(?:\s+|$)/;

  while (true) {
    const match = rest.match(sentenceRegex) || (ready.length === 0 ? rest.match(clauseRegex) : null);
    if (!match) break;
    const chunk = match[1].trim();
    if (chunk.length < 14 && rest.length > chunk.length + 1) {
      break;
    }
    ready.push(chunk);
    rest = rest.slice(match[0].length);
  }

  return { ready, remainder: rest };
}
