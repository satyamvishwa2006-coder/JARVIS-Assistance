/**
 * Clean text for natural, human-like JARVIS Text-to-Speech.
 * Removes Markdown syntax, skips fenced code blocks, replaces URLs,
 * and smooths technical abbreviations so speech sounds natural.
 */
export function formatForSpeech(rawText: string, readCode = false): string {
  let text = rawText;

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
 * Extract complete sentences from a streaming text buffer so TTS can begin
 * speaking before the entire response finishes generating.
 */
export function extractSpeakableSentences(buffer: string): {
  ready: string[];
  remainder: string;
} {
  const ready: string[] = [];
  let rest = buffer;

  // Match sentence endings (. ! ? \n) followed by whitespace
  const regex = /^([\s\S]*?[.!?])(?:\s+|$)/;
  while (true) {
    const match = rest.match(regex);
    if (!match) break;
    const sentence = match[1].trim();
    // Avoid splitting on tiny fragments like "1." or "Dr."
    if (sentence.length < 18 && rest.length > sentence.length + 1) {
      break;
    }
    ready.push(sentence);
    rest = rest.slice(match[0].length);
  }

  return { ready, remainder: rest };
}
