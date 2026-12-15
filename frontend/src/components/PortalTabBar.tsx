import type { LucideIcon } from 'lucide-react';

export interface PortalTabItem {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Optional count badge shown next to the label */
  count?: number | string | null;
  /** Soft accent when count is attention-worthy */
  attention?: boolean;
}

interface PortalTabBarProps {
  tabs: readonly PortalTabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

/**
 * Shared unslopped portal navigation — quiet track with a clear white active pill.
 * Scrolls horizontally on narrow viewports instead of wrapping into a tall stack.
 */
export function PortalTabBar({ tabs, activeId, onChange, className = '' }: PortalTabBarProps) {
  return (
    <div
      className={`flex flex-nowrap items-center justify-between gap-1.5 p-1.5 rounded-[12px] bg-[#eceff4] border border-[rgba(17,24,39,0.08)] w-full max-w-full overflow-x-auto mn-scroll-hide ${className}`}
      role="tablist"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeId === tab.id;
        const showCount = tab.count !== undefined && tab.count !== null && tab.count !== '';
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 h-9 px-3 sm:px-3.5 lg:flex-1 text-[12px] sm:text-[13px] rounded-[8px] whitespace-nowrap shrink-0 transition-all ${
              active
                ? 'bg-[#0f766e] text-white font-semibold shadow-sm'
                : 'text-[#1f2937] font-medium hover:text-[#0f766e] hover:bg-white'
            }`}
          >
            <Icon
              className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#0f766e]'}`}
              strokeWidth={1.75}
            />
            <span>{tab.label}</span>
            {showCount && (
              <span
                className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded-full ${
                  active
                    ? 'bg-white/20 text-white'
                    : tab.attention
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-white/80 text-[#4b5565]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
