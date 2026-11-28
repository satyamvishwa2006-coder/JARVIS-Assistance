import { useCallback, useEffect, useRef, useState } from 'react';
import { detectTextLanguage, formatForSpeech } from '../utils/speechText';

export function pickJarvisVoice(
  voices: SpeechSynthesisVoice[],
  preferredName?: string,
  textLang: 'hindi' | 'hinglish' | 'english' = 'english'
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  if (textLang === 'hindi') {
    const hiVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('hi') && /natural|google|swara|madhur/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
    if (hiVoice) return hiVoice;
  }

  if (textLang === 'hinglish') {
    const inVoice =
      voices.find((v) => v.lang.toLowerCase() === 'en-in' && /natural|google|prabhat|neerja/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
      voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
    if (inVoice) return inVoice;
  }

  if (preferredName) {
    const exact = voices.find((v) => v.name === preferredName);
    if (exact) return exact;
  }

  const priorities: Array<(v: SpeechSynthesisVoice) => boolean> = [
    (v) => v.lang.startsWith('en-GB') && /ryan|george|daniel|arthur|oliver|alfie|male|natural/i.test(v.name),
    (v) => v.lang.startsWith('en-GB') && /google uk english male/i.test(v.name),
    (v) => v.lang.startsWith('en-GB'),
    (v) => v.lang.startsWith('en') && /natural|online/i.test(v.name) && /guy|brian|andrew|christopher|david|daniel/i.test(v.name),
    (v) => v.lang.startsWith('en') && /david|daniel|alex|google us/i.test(v.name),
    (v) => v.lang.startsWith('en'),
  ];

  for (const test of priorities) {
    const found = voices.find(test);
    if (found) return found;
  }
  return voices[0];
}

export interface SpeakOptions {
  voiceName?: string;
  rate?: number;
  volume?: number;
  muted?: boolean;
  laughterEnabled?: boolean;
  onFirstAudioStart?: () => void;
  onAllDone?: () => void;
}

export function useSpeechSynthesis() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastSpokenText, setLastSpokenText] = useState('');
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const queueRef = useRef<string[]>([]);
  const activeRef = useRef(false);
  const firstAudioFiredRef = useRef(false);
  const cachedVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const optsRef = useRef<SpeakOptions>({});
  const pendingGreetingRef = useRef<{ text: string; opts?: SpeakOptions } | null>(null);

  useEffect(() => {
    if (!supported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      cachedVoiceRef.current = pickJarvisVoice(list, optsRef.current.voiceName);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [supported]);

  const stopSpeaking = useCallback(() => {
    queueRef.current = [];
    activeRef.current = false;
    firstAudioFiredRef.current = false;
    if (supported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [supported]);

  const processNext = useCallback(() => {
    if (!supported) return;
    if (queueRef.current.length === 0) {
      activeRef.current = false;
      firstAudioFiredRef.current = false;
      setIsSpeaking(false);
      const doneCb = optsRef.current.onAllDone;
      optsRef.current.onAllDone = undefined;
      doneCb?.();
      return;
    }

    const nextText = queueRef.current.shift()!;
    const { voiceName, rate = 1.0, volume = 1.0, muted = false, laughterEnabled = true } = optsRef.current;
    const textLang = detectTextLanguage(nextText);
    const clean = formatForSpeech(nextText, false, laughterEnabled);
    if (!clean) {
      processNext();
      return;
    }

    if (muted || volume <= 0) {
      processNext();
      return;
    }

    activeRef.current = true;
    setIsSpeaking(true);

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = Math.min(2.0, Math.max(0.5, rate));
    utterance.volume = Math.min(1.0, Math.max(0.0, volume));
    utterance.pitch = 0.9;
    utterance.lang = textLang === 'hindi' ? 'hi-IN' : textLang === 'hinglish' ? 'en-IN' : 'en-GB';

    const chosen =
      textLang !== 'english'
        ? pickJarvisVoice(voices, voiceName, textLang)
        : voiceName
        ? pickJarvisVoice(voices, voiceName, 'english')
        : cachedVoiceRef.current || pickJarvisVoice(voices, undefined, 'english');
    if (chosen) utterance.voice = chosen;

    utterance.onstart = () => {
      if (!firstAudioFiredRef.current) {
        firstAudioFiredRef.current = true;
        optsRef.current.onFirstAudioStart?.();
      }
    };
    utterance.onend = () => {
      if (activeRef.current) {
        processNext();
      }
    };
    utterance.onerror = () => {
      if (activeRef.current) {
        processNext();
      }
    };

    window.speechSynthesis.speak(utterance);
  }, [supported, voices]);

  const beginTurnSpeech = useCallback((options?: SpeakOptions) => {
    stopSpeaking();
    firstAudioFiredRef.current = false;
    optsRef.current = options || {};
  }, [stopSpeaking]);

  const enqueueChunk = useCallback(
    (chunkText: string, options?: SpeakOptions) => {
      if (!supported || !chunkText.trim()) return;
      if (options) {
        optsRef.current = { ...optsRef.current, ...options };
      }
      if (optsRef.current.muted) return;

      queueRef.current.push(chunkText);
      if (!activeRef.current) {
        processNext();
      }
    },
    [processNext, supported]
  );

  const speakFull = useCallback(
    (text: string, options?: SpeakOptions) => {
      if (!supported || !text.trim()) return;
      stopSpeaking();
      setLastSpokenText(text);
      firstAudioFiredRef.current = false;
      optsRef.current = options || {};
      if (options?.muted) return;

      queueRef.current = [text];
      processNext();
    },
    [processNext, stopSpeaking, supported]
  );

  const speakGreeting = useCallback(
    (text: string, options?: SpeakOptions) => {
      if (!supported || !text.trim() || options?.muted) return;
      stopSpeaking();
      setLastSpokenText(text);
      optsRef.current = options || {};

      const clean = formatForSpeech(text);
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.rate = options?.rate ?? 1.0;
      utterance.volume = options?.volume ?? 1.0;
      utterance.pitch = 0.9;
      const chosen = pickJarvisVoice(voices, options?.voiceName);
      if (chosen) utterance.voice = chosen;

      let started = false;
      utterance.onstart = () => {
        started = true;
        setAutoplayBlocked(false);
        setIsSpeaking(true);
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        options?.onAllDone?.();
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        if (!started) {
          pendingGreetingRef.current = { text, opts: options };
          setAutoplayBlocked(true);
        }
      };

      window.speechSynthesis.speak(utterance);

      setTimeout(() => {
        if (!started && !window.speechSynthesis.speaking) {
          pendingGreetingRef.current = { text, opts: options };
          setAutoplayBlocked(true);
        }
      }, 700);
    },
    [stopSpeaking, supported, voices]
  );

  const unlockAndPlayGreeting = useCallback(() => {
    setAutoplayBlocked(false);
    const pending = pendingGreetingRef.current;
    pendingGreetingRef.current = null;
    if (pending) {
      speakFull(pending.text, pending.opts);
    }
  }, [speakFull]);

  return {
    supported,
    voices,
    isSpeaking,
    lastSpokenText,
    autoplayBlocked,
    beginTurnSpeech,
    enqueueChunk,
    speakFull,
    speakGreeting,
    unlockAndPlayGreeting,
    stopSpeaking,
    setLastSpokenText,
  };
}
