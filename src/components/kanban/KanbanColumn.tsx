import { useState, type FormEvent } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, Sparkles, X } from 'lucide-react';
import { BUILTIN_AGENTS } from '../../data/templates';
import {
  useKanbanStore,
  type CardDisplay,
} from '../../store/useKanbanStore';
import type { ApprovalGateItem, Card, List } from '../../types/kanban';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { KanbanCard } from './KanbanCard';

interface KanbanColumnProps {
  list: List;
  cards: CardDisplay[];
  allBoardCards: Card[];
  pendingApprovalsByCard: Record<string, ApprovalGateItem[]>;
  aiEnabled: boolean;
  onOpenCard: (cardId: string) => void;
  onOpenApprovals: () => void;
  onOpenRelay: (cardId: string) => void;
}

const LIST_DOT_COLOR: Record<List['kind'], string> = {
  intake: '#94A3B8',
  standard: '#3B82F6',
  review: '#7C3AED',
  done: '#059669',
};

const LIST_KIND_TAG: Record<List['kind'], string> = {
  intake: 'intake',
  standard: 'active',
  review: 'review',
  done: 'done',
};

export function KanbanColumn({
  list,
  cards,
  allBoardCards,
  pendingApprovalsByCard,
  aiEnabled,
  onOpenCard,
  onOpenApprovals,
  onOpenRelay,
}: KanbanColumnProps) {
  const createCard = useKanbanStore((state) => state.createCard);
  const comments = useKanbanStore((state) => state.comments);
  const pushToast = useKanbanStore((state) => state.pushToast);

  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [executorId, setExecutorId] = useState<string>('');

  const { setNodeRef, isOver } = useDroppable({
    id: `list-drop-${list.id}`,
    data: { type: 'list', listId: list.id },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    createCard(list.id, newTitle.trim(), executorId || null);
    pushToast({
      tone: 'success',
      title: `已创建卡片「${newTitle.trim()}」`,
      detail: executorId ? '已指派内置智能体进入执行队列。' : `已加入列表「${list.title}」。`,
    });
    setNewTitle('');
    setExecutorId('');
    setAdding(false);
  };

  return (
    <section
      ref={setNodeRef}
      data-testid={`kanban-column-${list.id}`}
      className={`flex h-full w-[268px] shrink-0 flex-col rounded-[14px] px-2.5 pt-3 pb-2.5 transition-colors ${
        isOver ? 'bg-[#E5E8F5]' : 'bg-[#ECEEF2]'
      }`}
    >
      {/* Frameless column header */}
      <div className="mb-2.5 flex items-center justify-between px-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ background: LIST_DOT_COLOR[list.kind] }}
          />
          <h3 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#18181B]">
            {list.title}
          </h3>
          <span className="text-[12px] font-medium text-[#8E8E9A]">{cards.length}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10.5px] text-[#A1A1AA]">
            {LIST_KIND_TAG[list.kind]}
          </span>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="rounded-md p-1 text-[#8E8E9A] transition hover:bg-black/[0.06] hover:text-[#18181B]"
            title="新建卡片"
            aria-label={`在 ${list.title} 新建卡片`}
          >
            <Plus size={14} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Cards list */}
      <div className="flex min-h-[120px] flex-1 flex-col gap-2.5 overflow-y-auto px-0.5 pb-1">
        <SortableContext
          items={cards.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-[11px] py-10 text-[12px] text-[#A1A1AA]">
              <span>拖拽卡片至此</span>
            </div>
          ) : (
            cards.map((card) => {
              const childSubcards = allBoardCards.filter(
                (item) => item.cardKind === 'ai_subcard' && item.parentCardId === card.id,
              );
              return (
                <ErrorBoundary key={card.id} scope={card.title} compact>
                  <KanbanCard
                    card={card}
                    subcards={childSubcards}
                    pendingApprovals={pendingApprovalsByCard[card.id] ?? []}
                    commentCount={(comments[card.id] ?? []).length}
                    onOpenCard={onOpenCard}
                    onOpenApprovals={onOpenApprovals}
                    onOpenRelay={onOpenRelay}
                  />
                </ErrorBoundary>
              );
            })
          )}
        </SortableContext>
      </div>

      {/* Inline quick card creator */}
      <div className="mt-2 px-0.5">
        {adding ? (
          <form
            onSubmit={handleSubmit}
            className="card-v2 rounded-[11px] bg-white p-2.5"
          >
            <input
              type="text"
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="输入卡片标题..."
              className="w-full rounded-[7px] bg-[#F6F7F9] px-2.5 py-1.5 text-[12.5px] text-[#18181B] placeholder:text-[#A1A1AA] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#5B5BD6]/30"
            />
            {aiEnabled ? (
              <div className="mt-2 flex items-center gap-1.5">
                <Sparkles size={12} strokeWidth={1.5} className="text-[#5B5BD6]" />
                <select
                  aria-label="选择执行者"
                  value={executorId}
                  onChange={(e) => setExecutorId(e.target.value)}
                  className="flex-1 rounded-[6px] bg-[#F6F7F9] px-2 py-1 text-[11.5px] text-[#52525B] focus:outline-none"
                >
                  <option value="">人类自主执行</option>
                  {Object.values(BUILTIN_AGENTS).map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      AI · {agent.name} ({agent.role})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="mt-2.5 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAdding(false);
                  setNewTitle('');
                }}
                className="rounded-[7px] p-1.5 text-[#8E8E9A] hover:bg-black/[0.05]"
                aria-label="取消"
              >
                <X size={13} strokeWidth={1.5} />
              </button>
              <button
                type="submit"
                className="rounded-[7px] bg-[#1F2329] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#323741]"
              >
                添加卡片
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex w-full items-center gap-1.5 rounded-[9px] px-2 py-1.5 text-[12px] font-medium text-[#71717A] transition hover:bg-black/[0.05] hover:text-[#18181B]"
          >
            <Plus size={13.5} strokeWidth={1.5} />
            <span>新建卡片</span>
          </button>
        )}
      </div>
    </section>
  );
}
