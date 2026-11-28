import { motion, AnimatePresence } from 'framer-motion';
import { Power } from 'lucide-react';

interface ShutdownOverlayProps {
  visible: boolean;
  onRestart: () => void;
}

export function ShutdownOverlay({ visible, onRestart }: ShutdownOverlayProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] bg-[#02040a]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center"
        >
          <motion.div
            initial={{ scale: 1.1, opacity: 1 }}
            animate={{ scale: 0.75, opacity: 0.45 }}
            transition={{ duration: 1.2 }}
            className="w-28 h-28 rounded-full border border-cyan-500/40 flex items-center justify-center mb-6"
          >
            <Power className="w-10 h-10 text-cyan-400/70" />
          </motion.div>
          <h2 className="font-hud text-xl tracking-[0.25em] text-cyan-300 mb-2">SYSTEMS STANDBY</h2>
          <p className="font-mono text-xs text-slate-400 mb-6">
            “Shutting down, Sir. Until next time.”
          </p>
          <button
            type="button"
            onClick={onRestart}
            className="px-5 py-2.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 font-hud text-xs tracking-widest text-cyan-200 hover:bg-cyan-500/30 transition"
          >
            RE-INITIALIZE JARVIS
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
