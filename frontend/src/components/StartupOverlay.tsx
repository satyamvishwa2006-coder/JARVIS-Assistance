import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface StartupOverlayProps {
  visible: boolean;
  onComplete: () => void;
}

const BOOT_LINES = [
  'INITIALIZING JARVIS SYSTEM...',
  'LOADING AI CORE...',
  'CONNECTING NEURAL NETWORK...',
  'INITIALIZING VOICE MODULE...',
  'CHECKING SYSTEM STATUS...',
  'ALL SYSTEMS OPERATIONAL.',
];

export function StartupOverlay({ visible, onComplete }: StartupOverlayProps) {
  const [lineCount, setLineCount] = useState(0);
  const [phase, setPhase] = useState<'scan' | 'boot' | 'ready'>('scan');

  useEffect(() => {
    if (!visible) return;
    setLineCount(0);
    setPhase('scan');

    const tScan = setTimeout(() => setPhase('boot'), 450);
    const timers: ReturnType<typeof setTimeout>[] = [tScan];

    BOOT_LINES.forEach((_, idx) => {
      timers.push(
        setTimeout(() => {
          setLineCount(idx + 1);
        }, 550 + idx * 420)
      );
    });

    timers.push(setTimeout(() => setPhase('ready'), 3200));
    timers.push(setTimeout(() => onComplete(), 3900));

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [visible, onComplete]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.55 } }}
          className="fixed inset-0 z-[100] bg-[#02050d] flex flex-col items-center justify-center p-6 overflow-hidden"
        >
          {/* Subtle cyan scanning line */}
          <motion.div
            initial={{ top: '0%' }}
            animate={{ top: ['0%', '100%'] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
            className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent shadow-[0_0_20px_#00f0ff]"
          />

          {/* Central Boot Core Ring */}
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: phase === 'ready' ? 1.08 : 1, opacity: 1 }}
            transition={{ duration: 0.7 }}
            className="relative w-44 h-44 flex items-center justify-center mb-8"
          >
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-0 rounded-full border-2 border-dashed border-cyan-400/50"
            />
            <motion.div
              animate={{ rotate: -360 }}
              transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-4 rounded-full border border-cyan-300/70 border-t-transparent"
            />
            <div className="w-24 h-24 rounded-full bg-cyan-500/15 border border-cyan-400/80 shadow-[0_0_45px_rgba(0,240,255,0.45)] flex items-center justify-center">
              <span className="font-hud text-sm tracking-[0.24em] text-cyan-200">JARVIS</span>
            </div>
          </motion.div>

          {/* Boot Sequence Readouts */}
          <div className="w-full max-w-md space-y-1.5 font-mono text-xs">
            {BOOT_LINES.slice(0, lineCount).map((line, i) => (
              <motion.div
                key={line}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className={`flex items-center gap-2 ${
                  i === BOOT_LINES.length - 1 ? 'text-emerald-300 font-semibold' : 'text-cyan-300/90'
                }`}
              >
                <span className="text-cyan-500">&gt;</span>
                <span>{line}</span>
              </motion.div>
            ))}
          </div>

          {phase === 'ready' && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 text-center"
            >
              <p className="font-hud text-lg tracking-[0.28em] text-cyan-300">JARVIS ONLINE</p>
              <p className="font-mono text-xs text-cyan-400/80 tracking-widest mt-1">ALL SYSTEMS READY</p>
            </motion.div>
          )}

          <button
            type="button"
            onClick={onComplete}
            className="mt-8 text-[11px] font-mono text-slate-500 hover:text-cyan-300 transition"
          >
            [SKIP BOOT SEQUENCE]
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
