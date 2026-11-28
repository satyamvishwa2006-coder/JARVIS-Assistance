import {
  Calculator,
  CloudSun,
  FolderOpen,
  GraduationCap,
  Search,
  StickyNote,
  Timer,
  Youtube,
  Zap,
} from 'lucide-react';

interface QuickActionsProps {
  studentMode: boolean;
  onGoogleSearch: () => void;
  onOpenYouTube: () => void;
  onOpenCalculator: () => void;
  onToggleStudentMode: () => void;
  onFocusNotes: () => void;
  onQuickTimer: () => void;
  onFocusWeather: () => void;
  onOpenFolder: () => void;
}

export function QuickActions({
  studentMode,
  onGoogleSearch,
  onOpenYouTube,
  onOpenCalculator,
  onToggleStudentMode,
  onFocusNotes,
  onQuickTimer,
  onFocusWeather,
  onOpenFolder,
}: QuickActionsProps) {
  const buttons = [
    { label: 'Google Search', icon: Search, onClick: onGoogleSearch },
    { label: 'YouTube', icon: Youtube, onClick: onOpenYouTube },
    { label: 'Calculator', icon: Calculator, onClick: onOpenCalculator },
    { label: studentMode ? 'Student: ON' : 'Student Mode', icon: GraduationCap, onClick: onToggleStudentMode, active: studentMode },
    { label: 'Notes', icon: StickyNote, onClick: onFocusNotes },
    { label: '5m Timer', icon: Timer, onClick: onQuickTimer },
    { label: 'Weather', icon: CloudSun, onClick: onFocusWeather },
    { label: 'Open Folder', icon: FolderOpen, onClick: onOpenFolder },
  ];

  return (
    <div className="hud-panel p-4">
      <div className="flex items-center gap-2 mb-3">
        <Zap className="w-4 h-4 text-cyan-400" />
        <h2 className="font-hud text-xs tracking-[0.16em] text-cyan-300 uppercase">Quick Actions</h2>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {buttons.map((b) => {
          const Icon = b.icon;
          return (
            <button
              key={b.label}
              type="button"
              onClick={b.onClick}
              className={`px-2.5 py-2 rounded-lg border text-xs font-mono flex items-center gap-2 transition ${
                b.active
                  ? 'bg-orange-500/20 border-orange-400/60 text-orange-200'
                  : 'bg-slate-900/70 border-cyan-500/25 text-slate-200 hover:border-cyan-400/60 hover:bg-cyan-500/10'
              }`}
            >
              <Icon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">{b.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

