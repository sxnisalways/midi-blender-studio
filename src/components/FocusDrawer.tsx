import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Drum,
  FolderOpen,
  Library,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';

export type FocusDrawerTab = 'drums' | 'dna' | 'stems' | 'projects' | 'fx';

interface FocusDrawerProps {
  activeTab: FocusDrawerTab;
  collapsed: boolean;
  stemCount: number;
  projectCount: number;
  onChangeTab: (tab: FocusDrawerTab) => void;
  onToggleCollapsed: () => void;
  drumsPanel: ReactNode;
  dnaPanel: ReactNode;
  stemsPanel: ReactNode;
  projectsPanel: ReactNode;
  fxPanel: ReactNode;
}

const TAB_ITEMS: {
  id: FocusDrawerTab;
  label: string;
  accentClass: string;
  icon: typeof Drum;
}[] = [
  { id: 'drums', label: 'Drum Editor', accentClass: 'text-[#F59E0B]', icon: Drum },
  { id: 'dna', label: 'Chords & DNA', accentClass: 'text-[#A855F7]', icon: Sparkles },
  { id: 'stems', label: 'Stems', accentClass: 'text-[#22C55E]', icon: Library },
  { id: 'projects', label: 'Projects', accentClass: 'text-[#38BDF8]', icon: FolderOpen },
  { id: 'fx', label: 'FX / SF2', accentClass: 'text-[#38BDF8]', icon: SlidersHorizontal },
];

export function FocusDrawer({
  activeTab,
  collapsed,
  stemCount,
  projectCount,
  onChangeTab,
  onToggleCollapsed,
  drumsPanel,
  dnaPanel,
  stemsPanel,
  projectsPanel,
  fxPanel,
}: FocusDrawerProps) {
  const tabRefs = useRef<Partial<Record<FocusDrawerTab, HTMLButtonElement | null>>>({});

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = TAB_ITEMS.findIndex((t) => t.id === activeTab);
    if (idx < 0) return;

    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TAB_ITEMS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TAB_ITEMS.length) % TAB_ITEMS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TAB_ITEMS.length - 1;
    else return;

    e.preventDefault();
    const nextTab = TAB_ITEMS[nextIdx].id;
    onChangeTab(nextTab);
    const btn = tabRefs.current[nextTab];
    btn?.focus();
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const panels: { id: FocusDrawerTab; content: ReactNode }[] = [
    { id: 'drums', content: drumsPanel },
    { id: 'dna', content: dnaPanel },
    { id: 'stems', content: stemsPanel },
    { id: 'projects', content: projectsPanel },
    { id: 'fx', content: fxPanel },
  ];

  return (
    <section
      aria-label="Track editor focus drawer"
      className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#1C1C1E]"
    >
      {/* Single-Row Scrollable Tab Header + Collapse Control Outside Tablist */}
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.09] bg-[#232326] px-2">
        <div
          role="tablist"
          aria-label="Focus drawer tabs"
          onKeyDown={handleTabKeyDown}
          className="studio-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
        >
          {TAB_ITEMS.map((item) => {
            const Icon = item.icon;
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabRefs.current[item.id] = el;
                }}
                type="button"
                role="tab"
                id={`drawer-tab-${item.id}`}
                data-testid={`drawer-tab-${item.id}`}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={(e) => {
                  onChangeTab(item.id);
                  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                }}
                className={`focus-tab inline-flex min-h-[46px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white ${
                  selected
                    ? `${item.accentClass} bg-[#1C1C1E]`
                    : 'text-[#A1A1AA] hover:text-[#F8FAFC]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.id === 'stems' && stemCount > 0 && (
                  <span className="font-lcd rounded-full bg-[#22C55E]/20 px-1.5 py-0 text-[10px] font-bold text-[#22C55E]">
                    {stemCount}
                  </span>
                )}
                {item.id === 'projects' && projectCount > 0 && (
                  <span className="font-lcd rounded-full bg-[#38BDF8]/20 px-1.5 py-0 text-[10px] font-bold text-[#38BDF8]">
                    {projectCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="drawer-collapse-btn"
          aria-label={collapsed ? 'Expand focus drawer' : 'Collapse focus drawer'}
          aria-expanded={!collapsed}
          onClick={onToggleCollapsed}
          className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/[0.09] bg-[#111214] text-[#A1A1AA] transition hover:text-white active:scale-95"
        >
          {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {/* Tab Panels — inner padding placed on child wrapper per modern tabs guidance */}
      {!collapsed && (
        <div>
          {panels.map((p) => (
            <div
              key={p.id}
              role="tabpanel"
              aria-labelledby={`drawer-tab-${p.id}`}
              hidden={activeTab !== p.id}
            >
              <div className="p-3 sm:p-4">{p.content}</div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
