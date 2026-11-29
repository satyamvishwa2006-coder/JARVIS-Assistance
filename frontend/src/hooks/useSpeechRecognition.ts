import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

export function useSpeechRecognition(
  onFinalTranscript: (text: string, sttMs: number | null) => void,
  options?: {
    wakeWordEnabled?: boolean;
    isSpeaking?: boolean;
    preferredLanguage?: 'auto_detect' | 'english' | 'hindi' | 'hinglish';
  }
) {
  const getCtor = (): SpeechRecognitionCtor | null => {
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    return w.SpeechRecognition || w.webkitSpeechRecognition || null;
  };

  const supported = typeof window !== 'undefined' && getCtor() !== null;
  const [isListening, setIsListening] = useState(false);
  const [wakeActive, setWakeActive] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [micPermission, setMicPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const wakeRef = useRef<SpeechRecognitionInstance | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;
  const lastTranscriptRef = useRef<{ text: string; ts: number }>({ text: '', ts: 0 });
  const listenStartRef = useRef<number | null>(null);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const abortListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) {
      setError('Web Speech API is not supported in this browser. Use Chrome/Edge or type below.');
      return;
    }

    // Stop wake-word listener temporarily to avoid mic conflict
    if (wakeRef.current) {
      try {
        wakeRef.current.abort();
      } catch {
        // ignore
      }
      wakeRef.current = null;
      setWakeActive(false);
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    setError(null);
    setInterimText('');

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang =
        options?.preferredLanguage === 'hindi'
          ? 'hi-IN'
          : options?.preferredLanguage === 'english'
          ? 'en-GB'
          : 'en-IN';

      recognition.onstart = () => {
        listenStartRef.current = performance.now();
        setIsListening(true);
        setMicPermission('granted');
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalTranscript += res[0].transcript;
          } else {
            interim += res[0].transcript;
          }
        }
        setInterimText(interim);
        const clean = finalTranscript.trim();
        if (clean) {
          const now = Date.now();
          if (lastTranscriptRef.current.text === clean && now - lastTranscriptRef.current.ts < 1200) {
            return;
          }
          lastTranscriptRef.current = { text: clean, ts: now };
          const sttMs =
            listenStartRef.current !== null ? Math.round(performance.now() - listenStartRef.current) : null;
          listenStartRef.current = null;
          setInterimText('');
          onFinalRef.current(clean, sttMs);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicPermission('denied');
          setError('Microphone permission denied. Allow microphone access in browser settings.');
        } else if (event.error === 'no-speech') {
          setError('No speech detected. Click the microphone to retry.');
        } else if (event.error === 'network') {
          setError('Speech recognition network error. Check your internet connection.');
        } else if (event.error !== 'aborted') {
          setError(`Voice recognition error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      setIsListening(false);
      setError(err instanceof Error ? err.message : 'Unable to start voice recognition.');
    }
  }, [options?.preferredLanguage]);

  // Optional real Web Speech wake-word listener ("Hey Jarvis" / "Jarvis")
  // Disabled by default; pauses while actively listening or while JARVIS is speaking.
  useEffect(() => {
    const wakeEnabled = Boolean(options?.wakeWordEnabled);
    const shouldRun = supported && wakeEnabled && !isListening && !options?.isSpeaking && micPermission !== 'denied';

    if (!shouldRun) {
      if (wakeRef.current) {
        try {
          wakeRef.current.abort();
        } catch {
          // ignore
        }
        wakeRef.current = null;
      }
      setWakeActive(false);
      return;
    }

    const Ctor = getCtor();
    if (!Ctor) return;

    let cancelled = false;
    const wakeRec = new Ctor();
    wakeRec.continuous = true;
    wakeRec.interimResults = true;
    wakeRec.lang = 'en-US';

    wakeRec.onstart = () => {
      if (!cancelled) setWakeActive(true);
    };

    wakeRec.onresult = (event: SpeechRecognitionEventLike) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript.toLowerCase();
        if (/\b(hey\s+jarvis|jarvis)\b/.test(transcript)) {
          const afterWake = transcript.replace(/^.*?\b(hey\s+jarvis|jarvis)\b[,:\s]*/i, '').trim();
          try {
            wakeRec.abort();
          } catch {
            // ignore
          }
          if (event.results[i].isFinal && afterWake.length > 2) {
            onFinalRef.current(afterWake, null);
          } else {
            startListening();
          }
          break;
        }
      }
    };

    wakeRec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (event.error === 'not-allowed') {
        setMicPermission('denied');
      }
      setWakeActive(false);
    };

    wakeRec.onend = () => {
      setWakeActive(false);
    };

    wakeRef.current = wakeRec;
    try {
      wakeRec.start();
    } catch {
      setWakeActive(false);
    }

    return () => {
      cancelled = true;
      try {
        wakeRec.abort();
      } catch {
        // ignore
      }
      wakeRef.current = null;
      setWakeActive(false);
    };
  }, [supported, options?.wakeWordEnabled, options?.isSpeaking, isListening, micPermission, startListening]);

  useEffect(() => {
    return () => {
      abortListening();
    };
  }, [abortListening]);

  return {
    supported,
    isListening,
    wakeActive,
    interimText,
    error,
    micPermission,
    startListening,
    stopListening,
    abortListening,
    clearError: () => setError(null),
  };
}
