import { useCallback, useEffect, useState } from 'react';

export interface ActiveTimer {
  id: string;
  label: string;
  remainingSeconds: number;
  totalSeconds: number;
}

export function useTimers(onTimerFinish: (label: string) => void) {
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const [stopwatchSeconds, setStopwatchSeconds] = useState(0);

  const startTimer = useCallback((seconds: number, label?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTimers((prev) => [
      ...prev,
      {
        id,
        label: label || `${seconds}s Timer`,
        remainingSeconds: seconds,
        totalSeconds: seconds,
      },
    ]);
  }, []);

  const removeTimer = useCallback((id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (timers.length === 0) return;
    const interval = setInterval(() => {
      setTimers((prev) => {
        const next: ActiveTimer[] = [];
        for (const t of prev) {
          if (t.remainingSeconds <= 1) {
            onTimerFinish(t.label);
          } else {
            next.push({ ...t, remainingSeconds: t.remainingSeconds - 1 });
          }
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timers.length, onTimerFinish]);

  useEffect(() => {
    if (!stopwatchRunning) return;
    const interval = setInterval(() => {
      setStopwatchSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [stopwatchRunning]);

  return {
    timers,
    startTimer,
    removeTimer,
    stopwatchRunning,
    stopwatchSeconds,
    startStopwatch: () => setStopwatchRunning(true),
    pauseStopwatch: () => setStopwatchRunning(false),
    resetStopwatch: () => {
      setStopwatchRunning(false);
      setStopwatchSeconds(0);
    },
  };
}

