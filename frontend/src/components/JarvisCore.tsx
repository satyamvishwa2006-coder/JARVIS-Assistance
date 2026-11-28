import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Mic, MicOff, Volume2, VolumeX, RotateCcw, Hand, Repeat } from 'lucide-react';
import { coreOrbVariants, stateAccentColor, stateDisplayLabel } from '../animations/coreVariants';
import type { CoreState } from '../types/jarvis';

interface JarvisCoreProps {
  coreState: CoreState;
  isListening: boolean;
  isSpeaking: boolean;
  isProcessing: boolean;
  speechSupported: boolean;
  interimText: string;
  speechError: string | null;
  muted: boolean;
  wakeActive: boolean;
  autoplayBlocked: boolean;
  hasLastReply: boolean;
  onToggleListen: () => void;
  onInterrupt: () => void;
  onToggleMute: () => void;
  onReplayLast: () => void;
  onUnlockAudio: () => void;
  onRetryListen: () => void;
}

export function JarvisCore({
  coreState,
  isListening,
  isSpeaking,
  isProcessing,
  speechSupported,
  interimText,
  speechError,
  muted,
  wakeActive,
  autoplayBlocked,
  hasLastReply,
  onToggleListen,
  onInterrupt,
  onToggleMute,
  onReplayLast,
  onUnlockAudio,
  onRetryListen,
}: JarvisCoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const accent = stateAccentColor[coreState];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const particles = Array.from({ length: 40 }, (_, i) => ({
      angle: (i / 40) * Math.PI * 2,
      radius: 78 + (i % 5) * 18,
      speed: (i % 2 === 0 ? 1 : -1) * (0.003 + (i % 4) * 0.0014),
      size: 1.1 + (i % 3) * 0.7,
    }));

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;

      const speedMul =
        coreState === 'PROCESSING'
          ? 2.8
          : coreState === 'LISTENING'
          ? 2.0
          : coreState === 'SPEAKING'
          ? 1.6
          : coreState === 'OFFLINE'
          ? 0.2
          : 1;

      for (const p of particles) {
        p.angle += p.speed * speedMul;
        const x = cx + Math.cos(p.angle) * p.radius;
        const y = cy + Math.sin(p.angle) * p.radius;
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fillStyle =
          coreState === 'PROCESSING'
            ? 'rgba(249, 115, 22, 0.55)'
            : coreState === 'ERROR'
            ? 'rgba(239, 68, 68, 0.6)'
            : 'rgba(0, 240, 255, 0.45)';
        ctx.fill();
      }
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [coreState]);

  return (
    <div className="hud-panel p-5 flex flex-col items-center justify-center relative overflow-hidden">
      <div className="w-full flex items-center justify-between mb-2 z-10">
        <span className="font-hud text-xs tracking-[0.2em] text-cyan-400/90 uppercase">
          AI CORE // MK-VIII
        </span>
        <span
          className={`font-mono text-[11px] px-2.5 py-0.5 rounded-full border ${
            coreState === 'OFFLINE'
              ? 'border-slate-600 text-slate-400 bg-slate-900/60'
              : coreState === 'PROCESSING'
              ? 'border-orange-500/50 text-orange-300 bg-orange-950/40'
              : coreState === 'ERROR'
              ? 'border-red-500/50 text-red-300 bg-red-950/40'
              : 'border-cyan-400/50 text-cyan-300 bg-cyan-950/40'
          }`}
        >
          {stateDisplayLabel[coreState]}
        </span>
      </div>

      {/* Browser Autoplay Unlock Pill */}
      {autoplayBlocked && (
        <button
          type="button"
          onClick={onUnlockAudio}
          className="mb-2 z-10 px-4 py-1.5 rounded-full bg-cyan-500/20 border border-cyan-400 text-cyan-200 font-hud text-[11px] tracking-widest animate-pulse hover:bg-cyan-500/30 transition"
        >
          ACTIVATE JARVIS AUDIO
        </button>
      )}

      {/* Central Concentric HUD Core */}
      <div className="relative w-64 h-64 flex items-center justify-center my-1">
        <canvas ref={canvasRef} width={256} height={256} className="absolute inset-0 pointer-events-none" />

        {/* Outer technical dashed ring */}
        <motion.div
          animate={{ rotate: coreState === 'OFFLINE' ? 0 : 360 }}
          transition={{ duration: coreState === 'PROCESSING' ? 3.5 : 18, repeat: Infinity, ease: 'linear' }}
          className="absolute w-56 h-56 rounded-full border border-dashed border-cyan-400/35"
        />

        {/* Counter-rotating orbital ring */}
        <motion.div
          animate={{ rotate: coreState === 'OFFLINE' ? 0 : -360 }}
          transition={{ duration: coreState === 'PROCESSING' ? 2.2 : 12, repeat: Infinity, ease: 'linear' }}
          className="absolute w-48 h-48 rounded-full border border-cyan-500/25 border-t-cyan-300/80 border-b-orange-400/50"
        />

        {/* Listening expanding sonar waves */}
        {coreState === 'LISTENING' && (
          <>
            <motion.div
              initial={{ scale: 0.75, opacity: 0.85 }}
              animate={{ scale: 1.4, opacity: 0 }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
              className="absolute w-44 h-44 rounded-full border-2 border-cyan-400/75"
            />
            <motion.div
              initial={{ scale: 0.75, opacity: 0.7 }}
              animate={{ scale: 1.4, opacity: 0 }}
              transition={{ duration: 1.2, delay: 0.6, repeat: Infinity, ease: 'easeOut' }}
              className="absolute w-44 h-44 rounded-full border border-sky-300/60"
            />
          </>
        )}

        {/* Inner Core Orb */}
        <motion.button
          type="button"
          onClick={isSpeaking || isProcessing ? onInterrupt : onToggleListen}
          disabled={!speechSupported && !isListening && !isSpeaking && !isProcessing}
          variants={coreOrbVariants}
          animate={coreState}
          aria-label={
            isSpeaking || isProcessing
              ? 'Interrupt JARVIS and listen'
              : isListening
              ? 'Stop listening'
              : 'Start voice command'
          }
          style={{
            boxShadow: `0 0 42px ${accent}48, inset 0 0 30px ${accent}38`,
          }}
          className="relative z-10 w-32 h-32 rounded-full bg-gradient-to-br from-slate-900 via-cyan-950/85 to-slate-950 border-2 border-cyan-400/75 flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:border-cyan-300 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isSpeaking || isProcessing ? (
            <Hand className="w-7 h-7 text-orange-300 animate-pulse" />
          ) : isListening ? (
            <Mic className="w-8 h-8 text-cyan-300 animate-pulse" />
          ) : speechSupported ? (
            <Mic className="w-8 h-8 text-cyan-400" />
          ) : (
            <MicOff className="w-7 h-7 text-slate-400" />
          )}
          <span className="font-hud text-[9px] tracking-widest text-cyan-200 text-center px-2">
            {isSpeaking || isProcessing
              ? 'TAP TO INTERRUPT'
              : isListening
              ? 'LISTENING'
              : wakeActive
              ? 'WAKE READY'
              : 'PUSH TO TALK'}
          </span>
        </motion.button>
      </div>

      {/* Audio Visualizer Bars */}
      <div className="h-7 flex items-end justify-center gap-1 my-1">
        {Array.from({ length: 18 }).map((_, idx) => {
          const active = coreState === 'SPEAKING' || coreState === 'LISTENING';
          return (
            <motion.span
              key={idx}
              animate={
                active
                  ? {
                      height: [6, 10 + ((idx * 7) % 18), 6],
                      opacity: [0.5, 1, 0.5],
                    }
                  : { height: 4, opacity: 0.25 }
              }
              transition={
                active
                  ? {
                      duration: 0.42 + (idx % 4) * 0.11,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }
                  : { duration: 0.3 }
              }
              className={`w-1 rounded-full ${coreState === 'PROCESSING' ? 'bg-orange-400' : 'bg-cyan-400'}`}
            />
          );
        })}
      </div>

      {/* Voice Controls */}
      <div className="w-full mt-2 flex flex-wrap items-center justify-center gap-1.5 z-10">
        <button
          type="button"
          onClick={onToggleListen}
          disabled={!speechSupported}
          className={`px-3 py-1.5 rounded-lg font-mono text-xs flex items-center gap-1.5 border transition ${
            isListening
              ? 'bg-red-500/20 border-red-400/60 text-red-200 hover:bg-red-500/30'
              : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40'
          }`}
        >
          {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          {isListening ? 'Stop' : 'Speak'}
        </button>

        {(isSpeaking || isProcessing) && (
          <button
            type="button"
            onClick={onInterrupt}
            className="px-3 py-1.5 rounded-lg font-mono text-xs flex items-center gap-1.5 bg-orange-500/20 border border-orange-400/60 text-orange-200 hover:bg-orange-500/30 transition"
          >
            <Hand className="w-3.5 h-3.5" />
            Interrupt
          </button>
        )}

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute JARVIS' : 'Mute JARVIS'}
          className={`px-2.5 py-1.5 rounded-lg font-mono text-xs flex items-center gap-1 border transition ${
            muted
              ? 'bg-red-500/15 border-red-400/40 text-red-200'
              : 'bg-slate-900/70 border-cyan-500/30 text-slate-300 hover:border-cyan-400/60'
          }`}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          {muted ? 'Muted' : 'Audio'}
        </button>

        {hasLastReply && (
          <button
            type="button"
            onClick={onReplayLast}
            aria-label="Replay last response"
            className="px-2.5 py-1.5 rounded-lg font-mono text-xs flex items-center gap-1 bg-slate-900/70 border border-cyan-500/30 text-slate-300 hover:text-cyan-200 transition"
          >
            <Repeat className="w-3.5 h-3.5" />
            Replay
          </button>
        )}

        {speechError && speechSupported && (
          <button
            type="button"
            onClick={onRetryListen}
            className="px-2.5 py-1.5 rounded-lg font-mono text-xs flex items-center gap-1 bg-slate-800/80 border border-cyan-500/30 text-cyan-300 hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry
          </button>
        )}
      </div>

      {interimText && (
        <p className="mt-2 text-xs font-mono text-cyan-300/90 text-center px-3">“{interimText}”</p>
      )}

      {!speechSupported && (
        <p className="mt-2 text-[11px] font-mono text-amber-300/90 text-center px-3">
          Voice recognition is not supported in this browser. Use Chrome/Edge or type below.
        </p>
      )}

      {speechError && <p className="mt-2 text-[11px] font-mono text-red-300 text-center px-3">{speechError}</p>}
    </div>
  );
}
