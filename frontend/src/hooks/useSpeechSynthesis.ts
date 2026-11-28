import { useCallback, useEffect, useRef, useState } from 'react';
import { formatForSpeech } from '../utils/speechText';

/**
 * Select the best available British male / natural English voice on the system
 * to evoke a calm, sophisticated JARVIS-like delivery.
 */
export function pickJarvisVoice(voices: SpeechSynthesisVoice[], preferredName?: string): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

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
  const optsRef = useRef<SpeakOptions>({});
  const pendingGreetingRef = useRef<{ text: string; opts?: SpeakOptions } | null>(null);

  useEffect(() => {
    if (!supported) return;
    const loadVoices = () => setVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [supported]);

  const stopSpeaking = useCallback(() => {
    queueRef.current = [];
    activeRef.current = false;
    if (supported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [supported]);

  const processNext = useCallback(() => {
    if (!supported) return;
    if (queueRef.current.length === 0) {
      activeRef.current = false;
      setIsSpeaking(false);
      const doneCb = optsRef.current.onAllDone;
      optsRef.current.onAllDone = undefined;
      doneCb?.();
      return;
    }

    const nextText = queueRef.current.shift()!;
    const clean = formatForSpeech(nextText);
    if (!clean) {
      processNext();
      return;
    }

    const { voiceName, rate = 1.0, volume = 1.0, muted = false } = optsRef.current;
    if (muted || volume <= 0) {
      processNext();
      return;
    }

    activeRef.current = true;
    setIsSpeaking(true);

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = Math.min(2.0, Math.max(0.5, rate));
    utterance.volume = Math.min(1.0, Math.max(0.0, volume));
    utterance.pitch = 0.9; // Calm, slightly deeper register

    const chosen = pickJarvisVoice(voices, voiceName);
    if (chosen) utterance.voice = chosen;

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
      optsRef.current = options || {};
      if (options?.muted) return;

      queueRef.current = [text];
      processNext();
    },
    [processNext, stopSpeaking, supported]
  );

  /**
   * Attempt automatic startup greeting; if browser autoplay policy prevents speaking
   * before user interaction, mark autoplayBlocked so the UI can show a 1-click button.
   */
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

      // Detect silent autoplay block if onstart hasn't fired within 700ms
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
    enqueueChunk,
    speakFull,
    speakGreeting,
    unlockAndPlayGreeting,
    stopSpeaking,
    setLastSpokenText,
    setOnAllDone: (cb?: () => void) => {
      optsRef.current.onAllDone = cb;
    },
  };
}
