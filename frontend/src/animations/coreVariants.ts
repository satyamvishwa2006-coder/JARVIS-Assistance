import type { Variants } from 'framer-motion';
import type { CoreState } from '../types/jarvis';

export const coreOrbVariants: Variants = {
  IDLE: {
    scale: [1, 1.04, 1],
    opacity: [0.88, 1, 0.88],
    transition: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
  },
  LISTENING: {
    scale: [1, 1.14, 1],
    opacity: 1,
    transition: { duration: 0.9, repeat: Infinity, ease: 'easeInOut' },
  },
  PROCESSING: {
    scale: [0.96, 1.06, 0.96],
    rotate: [0, 360],
    transition: {
      scale: { duration: 1.1, repeat: Infinity, ease: 'easeInOut' },
      rotate: { duration: 2.6, repeat: Infinity, ease: 'linear' },
    },
  },
  SPEAKING: {
    scale: [1, 1.11, 0.98, 1.08, 1],
    opacity: 1,
    transition: { duration: 0.7, repeat: Infinity, ease: 'easeInOut' },
  },
  INTERRUPTED: {
    scale: [1.15, 0.95, 1.05],
    opacity: [1, 0.7, 1],
    transition: { duration: 0.35, ease: 'easeOut' },
  },
  ERROR: {
    scale: [1, 1.04, 1],
    opacity: [0.9, 0.6, 0.9],
    transition: { duration: 0.8, repeat: Infinity },
  },
  OFFLINE: {
    scale: 0.94,
    opacity: 0.35,
    transition: { duration: 0.6 },
  },
};

export const stateAccentColor: Record<CoreState, string> = {
  IDLE: '#00f0ff',
  LISTENING: '#38bdf8',
  PROCESSING: '#f97316',
  SPEAKING: '#00f0ff',
  INTERRUPTED: '#f59e0b',
  ERROR: '#ef4444',
  OFFLINE: '#64748b',
};

export const stateDisplayLabel: Record<CoreState, string> = {
  IDLE: 'READY',
  LISTENING: 'JARVIS IS LISTENING',
  PROCESSING: 'THINKING',
  SPEAKING: 'SPEAKING',
  INTERRUPTED: 'INTERRUPTED',
  ERROR: 'SYSTEM ALERT',
  OFFLINE: 'OFFLINE',
};
