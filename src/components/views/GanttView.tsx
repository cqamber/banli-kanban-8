import { useMemo } from 'react';
import { Calendar, ShieldCheck } from 'lucide-react';
import {
  useActiveBoard,
  useBoardCards,
  useCompatibleViewCards,
} from '../../store/hooks';
import { useKanbanStore } from '../../store/useKanbanStore';
import { AI_STATE_META, StatePill } from '../common/StatePill';

interface GanttViewProps {
  onOpenCard: (cardId: string) => void;
}

const TIMELINE_DAYS = Array.from({ length: 15 }, (_, idx) => {
  const date = new Date(Date.UTC(2026, 11, 1 + idx));
  return {
    iso: date.toISOString().slice(0, 10),
    label: `${date.getUTCMonth() + 1}/${date.getUTCDate()}`,
    isWeekend: date.getUTCDay() === 0 || date.getUTCDay() === 6,
  };
});

function dayIndex(iso: string | undefined, fallback: number): number {
  if (!iso) return fallback;
  const idx = TIMELINE_DAYS.findIndex((day) => day.iso === iso);
  if (idx >= 0) return idx;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return fallback;
  const base = Date.UTC(2026, 11, 1);
  const diff = Math.round((parsed - base) / 86400000);
  return Math.max(0, Math.min(TIMELINE_DAYS.length - 1, diff));
}

export function GanttView({ onOpenCard }: GanttViewProps) {
  const activeBoard = useActiveBoard();
  const listsMap = useKanbanStore((state) => state.lists);
  const allCards = useBoardCards();
  // Compatible view selector: excludes ai_subcard to avoid distorting schedule & workload
  const standardCards = useCompatibleViewCards();

  const aiEnabled = activeBoard?.aiConfig.enabled ?? true;
  const hiddenSubcards = allCards.length - standardCards.length;

  const rows = useMemo(
    () =>
      standardCards.map((card, index) => {
        const startIdx = dayIndex(
          card.fields.start_date ? String(card.fields.start_date) : undefined,
          Math.min(index * 2, 8),
        );
        const rawEnd = dayIndex(
          card.fields.due_date ? String(card.fields.due_date) : undefined,
          Math.min(startIdx + 4, TIMELINE_DAYS.length - 1),
        );
        const endIdx = Math.max(startIdx + 1, rawEnd);
        return {
          card,
          list: listsMap[card.listId],
          startIdx,
          span: Math.max(1, endIdx - startIdx + 1),
          progress: Number(card.fields.progress ?? 0),
        };
      }),
    [listsMap, standardCards],
  );

  if (!activeBoard) return null;

  return (
    <div className="h-full flex-1 overflow-y-auto px-6 py-5" data-testid="gantt-view">
      <div className="mx-auto max-w-[1280px] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#18181B]">
            <Calendar size={15} strokeWidth={1.5} className="text-[#5B5BD6]" />
            <span>排期甘特图（2026 年 12 月上旬）</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11.5px] text-[#52525B] pill-shadow">
            <ShieldCheck size={13} strokeWidth={1.5} className="text-[#047857]" />
            <span>已过滤 {hiddenSubcards} 张 AI 子卡，仅统计主任务排期</span>
          </div>
        </div>

        <div className="card-v2 overflow-hidden rounded-[14px] bg-white">
          <div className="overflow-x-auto">
            <div className="min-w-[920px]">
              {/* Header Dates */}
              <div
                className="grid bg-[#FAFAFC]"
                style={{
                  gridTemplateColumns: '280px repeat(15, minmax(42px, 1fr))',
                  borderBottom: '1px solid var(--hairline)',
                }}
              >
                <div className="px-4 py-2.5 text-[11.5px] font-medium text-[#8E8E9A]">
                  主任务 / 列表
                </div>
                {TIMELINE_DAYS.map((day) => (
                  <div
                    key={day.iso}
                    className={`py-2.5 text-center font-mono text-[11px] ${
                      day.iso === '2026-12-05'
                        ? 'bg-[rgba(91,91,214,0.08)] font-semibold text-[#5B5BD6]'
                        : day.isWeekend
                          ? 'bg-black/[0.02] text-[#A1A1AA]'
                          : 'text-[#8E8E9A]'
                    }`}
                  >
                    {day.label}
                  </div>
                ))}
              </div>

              {/* Rows */}
              {rows.map(({ card, list, startIdx, span, progress }) => {
                const barColor =
                  list?.kind === 'done'
                    ? '#059669'
                    : aiEnabled
                      ? AI_STATE_META[card.aiState].dot
                      : '#5B5BD6';
                return (
                  <div
                    key={card.id}
                    onClick={() => onOpenCard(card.id)}
                    className="grid cursor-pointer items-center transition hover:bg-[#F8F9FB]"
                    style={{
                      gridTemplateColumns: '280px repeat(15, minmax(42px, 1fr))',
                      borderBottom: '1px solid var(--hairline)',
                    }}
                  >
                    <div className="px-4 py-3">
                      <div className="truncate text-[12.5px] font-medium text-[#18181B]">
                        {card.title}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="rounded bg-black/[0.045] px-1.5 py-0.5 text-[10.5px] text-[#52525B]">
                          {list?.title ?? '-'}
                        </span>
                        {aiEnabled ? <StatePill state={card.aiState} compact /> : null}
                      </div>
                    </div>

                    <div
                      className="relative col-span-15 grid h-full items-center py-3"
                      style={{ gridTemplateColumns: 'repeat(15, minmax(42px, 1fr))' }}
                    >
                      {/* Background day grid */}
                      {TIMELINE_DAYS.map((day, idx) => (
                        <div
                          key={day.iso}
                          className={`pointer-events-none h-full ${
                            day.iso === '2026-12-05'
                              ? 'bg-[rgba(91,91,214,0.04)]'
                              : day.isWeekend
                                ? 'bg-black/[0.015]'
                                : ''
                          }`}
                          style={{
                            gridColumnStart: idx + 1,
                            gridRowStart: 1,
                            borderLeft: '1px solid rgba(15, 23, 42, 0.035)',
                          }}
                        />
                      ))}

                      {/* Task bar */}
                      <div
                        className="relative z-10 mx-1 flex h-[26px] items-center overflow-hidden rounded-[7px] px-2.5 text-[11px] font-medium text-white shadow-xs"
                        style={{
                          gridColumnStart: startIdx + 1,
                          gridColumnEnd: `span ${span}`,
                          gridRowStart: 1,
                          background: barColor,
                        }}
                      >
                        <span
                          className="absolute top-0 bottom-0 left-0 bg-black/15"
                          style={{ width: `${progress}%` }}
                        />
                        <span className="relative z-10 truncate">
                          {progress}% · {card.title}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
