import { useState, type MouseEvent } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  Bell,
  FileText,
  GitBranch,
  MessageSquare,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { BUILTIN_AGENTS } from '../../data/templates';
import {
  useKanbanStore,
  type CardDisplay,
} from '../../store/useKanbanStore';
import type { ApprovalGateItem, Card } from '../../types/kanban';
import {
  AI_STATE_META,
  AgentBadge,
  HumanBadge,
  StatePill,
} from '../common/StatePill';

interface KanbanCardProps {
  card: CardDisplay;
  subcards: Card[];
  pendingApprovals: ApprovalGateItem[];
  commentCount: number;
  onOpenCard: (cardId: string) => void;
  onOpenApprovals: () => void;
  onOpenRelay: (cardId: string) => void;
  isOverlay?: boolean;
}

const APPROVAL_SHORT: Record<string, string> = {
  move_to_done: '移入已完成',
  modify_goal: '修改母卡目标',
  external_send: '外发 IM 通知',
  budget_override: '预算覆盖',
  unauthorized_field: '越权字段',
  high_risk: '高风险动作',
};

export function KanbanCard({
  card,
  subcards,
  pendingApprovals,
  commentCount,
  onOpenCard,
  onOpenApprovals,
  onOpenRelay,
  isOverlay = false,
}: KanbanCardProps) {
  const assignExecutor = useKanbanStore((state) => state.assignExecutor);
  const pushToast = useKanbanStore((state) => state.pushToast);
  const [assignOpen, setAssignOpen] = useState(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card.id,
    data: { type: 'card', card },
    disabled: isOverlay,
  });

  const style = isOverlay
    ? { transform: 'rotate(1.2deg)' }
    : {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.38 : 1,
      };

  const aiVisible = card.aiLayerVisible;
  const aiState = card.aiState;
  const accentBar =
    aiVisible && aiState ? AI_STATE_META[aiState].accentBar : undefined;

  const isSubcard = card.cardKind === 'ai_subcard';
  const shortCode = card.id
    .replace(/^card_/, '')
    .replace(/_seed$/, '')
    .slice(0, 8)
    .toUpperCase();

  const priority = card.fields.priority ? String(card.fields.priority) : null;
  const risk = card.fields.risk ? String(card.fields.risk) : null;
  const dueDate = card.fields.due_date ? String(card.fields.due_date) : null;
  const latestSummary = card.fields.latestSummary
    ? String(card.fields.latestSummary)
    : '';
  const progress = Number(card.fields.progress ?? 0);

  const readySubcards = subcards.filter(
    (s) => s.aiState === 'ready_for_review' || Number(s.fields.progress ?? 0) >= 100,
  ).length;

  const firstPending = pendingApprovals[0];

  const handleAssign = (e: MouseEvent, executorId: string | null, label: string) => {
    e.stopPropagation();
    assignExecutor(card.id, executorId);
    setAssignOpen(false);
    pushToast({
      tone: 'info',
      title: executorId ? `已指派执行者：${label}` : '已切回人类自主负责',
      detail: `卡片「${card.title}」租约已同步刷新。`,
    });
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      data-testid={`kanban-card-${card.id}`}
      onClick={() => {
        if (!isOverlay) onOpenCard(card.id);
      }}
      className={`card-v2 group relative cursor-pointer overflow-hidden rounded-[11px] px-3.5 py-3 select-none ${
        isSubcard ? 'ml-3 bg-[#FCFCFE]' : 'bg-white'
      } ${isOverlay ? 'panel-float cursor-grabbing' : ''}`}
    >
      {/* 2.5px soft inner accent bar ONLY for waiting_approval / blocked when AI layer is visible */}
      {accentBar ? (
        <span
          aria-hidden="true"
          className="absolute top-0 bottom-0 left-0 w-[2.5px]"
          style={{ background: accentBar }}
        />
      ) : null}

      {/* Top metadata row */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {isSubcard && aiVisible ? (
            <span className="inline-flex items-center gap-1 rounded bg-[rgba(91,91,214,0.08)] px-1.5 py-0.5 text-[10.5px] font-medium text-[#5B5BD6]">
              <GitBranch size={10.5} strokeWidth={1.5} />
              AI 子卡
            </span>
          ) : (
            <span className="font-mono text-[11px] text-[#8E8E9A]">{shortCode}</span>
          )}
          {priority ? (
            <span
              className={`rounded px-1.5 py-[1px] text-[10.5px] font-semibold ${
                priority === 'P0'
                  ? 'bg-[rgba(225,29,72,0.08)] text-[#BE123C]'
                  : priority === 'P1'
                    ? 'bg-[rgba(217,119,6,0.09)] text-[#B45309]'
                    : 'bg-black/[0.045] text-[#52525B]'
              }`}
            >
              {priority}
            </span>
          ) : null}
        </div>

        {aiVisible && aiState ? <StatePill state={aiState} compact /> : null}
      </div>

      {/* Card Title */}
      <h4 className="text-[13.5px] leading-[1.42] font-semibold tracking-[-0.01em] text-[#18181B]">
        {card.title}
      </h4>

      {/* Low-contrast custom fields */}
      {(dueDate || risk || progress > 0) ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {dueDate ? (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-[#F4F5F7] px-2 py-0.5 text-[11px] text-[#52525B]">
              <span className="text-[#8E8E9A]">目标日期</span>
              <span className="font-medium text-[#18181B]">{dueDate}</span>
            </span>
          ) : null}
          {risk ? (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-[#F4F5F7] px-2 py-0.5 text-[11px] text-[#52525B]">
              <span className="text-[#8E8E9A]">风险</span>
              <span className="font-medium text-[#18181B]">{risk}</span>
              {aiVisible && card.taskContract.writableFields.includes('fields.risk') ? (
                <Sparkles size={10} strokeWidth={1.5} className="text-[#5B5BD6]" />
              ) : null}
            </span>
          ) : null}
          {progress > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-[5px] bg-[#F4F5F7] px-2 py-0.5 text-[11px] text-[#52525B]">
              <span className="text-[#8E8E9A]">进度</span>
              <span className="font-medium text-[#18181B]">{progress}%</span>
              {aiVisible && card.taskContract.writableFields.includes('fields.progress') ? (
                <Sparkles size={10} strokeWidth={1.5} className="text-[#5B5BD6]" />
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}

      {/* Mother card AI subcards progress bar */}
      {aiVisible && subcards.length > 0 ? (
        <div className="mt-2.5">
          <div className="mb-1 flex items-center justify-between text-[11px] text-[#8E8E9A]">
            <span className="inline-flex items-center gap-1">
              <GitBranch size={11.5} strokeWidth={1.5} />
              AI 拆解子卡
            </span>
            <span className="font-medium text-[#52525B]">
              {readySubcards}/{subcards.length} 就绪
            </span>
          </div>
          <div className="h-[3.5px] w-full overflow-hidden rounded-full bg-black/[0.06]">
            <div
              className="h-full rounded-full bg-[#5B5BD6] transition-all duration-300"
              style={{
                width: `${Math.max(12, Math.round((readySubcards / subcards.length) * 100))}%`,
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Latest AI progress summary strip (frameless soft surface) */}
      {aiVisible && latestSummary ? (
        <div
          className={`mt-2.5 flex items-start gap-1.5 rounded-[7px] px-2.5 py-1.5 text-[11.5px] leading-[1.45] ${
            aiState === 'waiting_approval'
              ? 'bg-[rgba(217,119,6,0.075)] text-[#92400E]'
              : aiState === 'blocked'
                ? 'bg-[rgba(225,29,72,0.07)] text-[#9F1239]'
                : 'bg-[rgba(91,91,214,0.055)] text-[#43439C]'
          }`}
        >
          {aiState === 'waiting_approval' || aiState === 'blocked' ? (
            <AlertCircle size={12.5} strokeWidth={1.5} className="mt-0.5 shrink-0" />
          ) : (
            <Sparkles size={12} strokeWidth={1.5} className="mt-0.5 shrink-0" />
          )}
          <span className="line-clamp-2">{latestSummary}</span>
        </div>
      ) : null}

      {/* Footer: Owner / Executor + Artifact & Comment counts */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <HumanBadge memberId={card.ownerId} prefix="责" />

          {aiVisible ? (
            <div className="relative">
              {card.executorId ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAssignOpen((prev) => !prev);
                  }}
                  title="点击切换执行者"
                >
                  <AgentBadge agentId={card.executorId} compact />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setAssignOpen((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-black/[0.04] px-2 py-0.5 text-[11px] text-[#8E8E9A] opacity-80 transition hover:bg-[rgba(91,91,214,0.09)] hover:text-[#5B5BD6] hover:opacity-100"
                  title="快速指派 AI 执行者"
                >
                  <UserPlus size={10.5} strokeWidth={1.5} />
                  <span>指派 AI</span>
                </button>
              )}

              {assignOpen ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="panel-float absolute bottom-7 left-0 z-30 w-[185px] rounded-[10px] bg-white p-1.5"
                >
                  <div className="px-2 py-1 text-[10.5px] font-medium text-[#8E8E9A]">
                    切换执行者
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleAssign(e, null, '人类负责')}
                    className="flex w-full items-center justify-between rounded-[6px] px-2 py-1.5 text-left text-[12px] text-[#52525B] hover:bg-black/[0.045]"
                  >
                    <span>仅人类负责</span>
                    {!card.executorId ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#18181B]" />
                    ) : null}
                  </button>
                  {Object.values(BUILTIN_AGENTS).map((agent) => (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={(e) => handleAssign(e, agent.id, agent.name)}
                      className="flex w-full items-center justify-between rounded-[6px] px-2 py-1.5 text-left text-[12px] text-[#18181B] hover:bg-[rgba(91,91,214,0.075)]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles size={11} strokeWidth={1.5} className="text-[#5B5BD6]" />
                        {agent.name}
                      </span>
                      <span className="text-[10.5px] text-[#8E8E9A]">{agent.role}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-2.5 text-[11px] text-[#8E8E9A]">
          <span className="inline-flex items-center gap-1" title="版本化产物数">
            <FileText size={12} strokeWidth={1.5} />
            {card.artifactVersions.length}
          </span>
          <span className="inline-flex items-center gap-1" title="协作评论数">
            <MessageSquare size={12} strokeWidth={1.5} />
            {commentCount}
          </span>
        </div>
      </div>

      {/* Quick Action Bar for Pending Approvals or Multi-AI Relay */}
      {aiVisible && (firstPending || subcards.length > 0) ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-2" style={{ borderTop: '1px solid var(--hairline)' }}>
          {firstPending ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenApprovals();
              }}
              className="inline-flex items-center gap-1 rounded-[6px] bg-[rgba(217,119,6,0.1)] px-2 py-1 text-[11px] font-medium text-[#B45309] transition hover:bg-[rgba(217,119,6,0.16)]"
            >
              <Bell size={11} strokeWidth={1.5} />
              去拍板 · {APPROVAL_SHORT[firstPending.type] ?? '待确认'}
            </button>
          ) : null}

          {subcards.length > 0 ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenRelay(card.id);
              }}
              className="inline-flex items-center gap-1 rounded-[6px] bg-black/[0.045] px-2 py-1 text-[11px] font-medium text-[#52525B] transition hover:bg-black/[0.08] hover:text-[#18181B]"
            >
              <GitBranch size={11} strokeWidth={1.5} />
              接力链路
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
