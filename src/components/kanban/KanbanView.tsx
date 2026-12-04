import { useMemo, useState, type FormEvent } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus, X } from 'lucide-react';
import {
  useActiveBoard,
  useBoardCards,
  usePendingApprovals,
  useVisibleBoardCards,
} from '../../store/hooks';
import {
  useKanbanStore,
  type CardDisplay,
} from '../../store/useKanbanStore';
import type { AIRunState, ApprovalGateItem, List } from '../../types/kanban';
import { KanbanCard } from './KanbanCard';
import { KanbanColumn } from './KanbanColumn';

interface KanbanViewProps {
  stateFilter: AIRunState | 'all';
  searchQuery: string;
  onOpenCard: (cardId: string) => void;
  onOpenApprovals: () => void;
  onOpenRelay: (cardId: string) => void;
}

export function KanbanView({
  stateFilter,
  searchQuery,
  onOpenCard,
  onOpenApprovals,
  onOpenRelay,
}: KanbanViewProps) {
  const activeBoard = useActiveBoard();
  const listsMap = useKanbanStore((state) => state.lists);
  const allBoardCards = useBoardCards();
  const visibleCards = useVisibleBoardCards();
  const pendingApprovals = usePendingApprovals();
  const comments = useKanbanStore((state) => state.comments);
  const reorderCard = useKanbanStore((state) => state.reorderCard);
  const createList = useKanbanStore((state) => state.createList);
  const pushToast = useKanbanStore((state) => state.pushToast);

  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [addingList, setAddingList] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const boardLists = useMemo<List[]>(() => {
    if (!activeBoard) return [];
    return activeBoard.listIds
      .map((id) => listsMap[id])
      .filter((item): item is List => Boolean(item));
  }, [activeBoard, listsMap]);

  const filteredCards = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return visibleCards.filter((card) => {
      if (activeBoard?.aiConfig.enabled && stateFilter !== 'all' && card.aiState !== stateFilter) {
        return false;
      }
      if (query) {
        const haystack = `${card.title} ${card.description} ${String(card.fields.latestSummary ?? '')}`.toLowerCase();
        return haystack.includes(query);
      }
      return true;
    });
  }, [activeBoard?.aiConfig.enabled, searchQuery, stateFilter, visibleCards]);

  const pendingApprovalsByCard = useMemo(() => {
    const grouped: Record<string, ApprovalGateItem[]> = {};
    for (const item of pendingApprovals) {
      grouped[item.cardId] = [...(grouped[item.cardId] ?? []), item];
    }
    return grouped;
  }, [pendingApprovals]);

  const activeDragCard = useMemo<CardDisplay | null>(() => {
    if (!activeDragId) return null;
    return visibleCards.find((card) => card.id === activeDragId) ?? null;
  }, [activeDragId, visibleCards]);

  if (!activeBoard) return null;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    if (!over) return;

    const draggedCardId = String(active.id);
    const overId = String(over.id);

    if (overId.startsWith('list-drop-')) {
      const targetListId = overId.replace('list-drop-', '');
      reorderCard(draggedCardId, targetListId, null);
      return;
    }

    const overCard = visibleCards.find((card) => card.id === overId);
    if (overCard) {
      reorderCard(draggedCardId, overCard.listId, overCard.id);
    }
  };

  const handleCreateList = (e: FormEvent) => {
    e.preventDefault();
    if (!newListTitle.trim()) return;
    createList(newListTitle.trim());
    pushToast({
      tone: 'success',
      title: `已新增列表「${newListTitle.trim()}」`,
    });
    setNewListTitle('');
    setAddingList(false);
  };

  return (
    <div className="flex h-full flex-1 overflow-x-auto overflow-y-hidden px-5 py-4">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex h-full items-start gap-3.5">
          {boardLists.map((list) => {
            const listCards = filteredCards.filter((card) => card.listId === list.id);
            return (
              <KanbanColumn
                key={list.id}
                list={list}
                cards={listCards}
                allBoardCards={allBoardCards}
                pendingApprovalsByCard={pendingApprovalsByCard}
                aiEnabled={activeBoard.aiConfig.enabled}
                onOpenCard={onOpenCard}
                onOpenApprovals={onOpenApprovals}
                onOpenRelay={onOpenRelay}
              />
            );
          })}

          {/* Add new list column */}
          <div className="w-[260px] shrink-0">
            {addingList ? (
              <form
                onSubmit={handleCreateList}
                className="card-v2 rounded-[14px] bg-white p-3"
              >
                <input
                  type="text"
                  autoFocus
                  value={newListTitle}
                  onChange={(e) => setNewListTitle(e.target.value)}
                  placeholder="输入新列表名称..."
                  className="w-full rounded-[8px] bg-[#F6F7F9] px-3 py-2 text-[12.5px] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#5B5BD6]/30"
                />
                <div className="mt-2.5 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAddingList(false);
                      setNewListTitle('');
                    }}
                    className="rounded-[7px] p-1.5 text-[#8E8E9A] hover:bg-black/[0.05]"
                    aria-label="取消新建列表"
                  >
                    <X size={13} strokeWidth={1.5} />
                  </button>
                  <button
                    type="submit"
                    className="rounded-[7px] bg-[#1F2329] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#323741]"
                  >
                    新建列表
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                data-testid="add-list-btn"
                onClick={() => setAddingList(true)}
                className="flex w-full items-center gap-2 rounded-[14px] bg-black/[0.032] px-4 py-3 text-[12.5px] font-medium text-[#71717A] transition hover:bg-black/[0.06] hover:text-[#18181B]"
              >
                <Plus size={14} strokeWidth={1.5} />
                <span>新建列表</span>
              </button>
            )}
          </div>
        </div>

        <DragOverlay>
          {activeDragCard ? (
            <div className="w-[286px]">
              <KanbanCard
                card={activeDragCard}
                subcards={allBoardCards.filter(
                  (item) =>
                    item.cardKind === 'ai_subcard' &&
                    item.parentCardId === activeDragCard.id,
                )}
                pendingApprovals={pendingApprovalsByCard[activeDragCard.id] ?? []}
                commentCount={(comments[activeDragCard.id] ?? []).length}
                onOpenCard={() => {}}
                onOpenApprovals={() => {}}
                onOpenRelay={() => {}}
                isOverlay
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
