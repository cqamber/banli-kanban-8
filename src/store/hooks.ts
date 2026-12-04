import { useMemo } from 'react';
import {
  selectActiveBoard,
  selectBoardCards,
  selectBoardMetrics,
  selectCompatibleViewCards,
  selectPendingApprovals,
  selectVisibleBoardCards,
  useKanbanStore,
} from './useKanbanStore';

export function useActiveBoard() {
  return useKanbanStore(selectActiveBoard);
}

export function useBoardCards() {
  const boards = useKanbanStore((state) => state.boards);
  const cards = useKanbanStore((state) => state.cards);
  const activeBoardId = useKanbanStore((state) => state.activeBoardId);
  return useMemo(
    () => selectBoardCards({ boards, cards, activeBoardId }),
    [boards, cards, activeBoardId],
  );
}

export function useVisibleBoardCards() {
  const boards = useKanbanStore((state) => state.boards);
  const cards = useKanbanStore((state) => state.cards);
  const activeBoardId = useKanbanStore((state) => state.activeBoardId);
  return useMemo(
    () => selectVisibleBoardCards({ boards, cards, activeBoardId }),
    [boards, cards, activeBoardId],
  );
}

export function useCompatibleViewCards() {
  const boards = useKanbanStore((state) => state.boards);
  const cards = useKanbanStore((state) => state.cards);
  const activeBoardId = useKanbanStore((state) => state.activeBoardId);
  return useMemo(
    () => selectCompatibleViewCards({ boards, cards, activeBoardId }),
    [boards, cards, activeBoardId],
  );
}

export function usePendingApprovals() {
  const approvals = useKanbanStore((state) => state.approvals);
  const activeBoardId = useKanbanStore((state) => state.activeBoardId);
  return useMemo(
    () => selectPendingApprovals({ approvals, activeBoardId }),
    [approvals, activeBoardId],
  );
}

export function useBoardMetrics() {
  const boards = useKanbanStore((state) => state.boards);
  const cards = useKanbanStore((state) => state.cards);
  const activeBoardId = useKanbanStore((state) => state.activeBoardId);
  return useMemo(
    () => selectBoardMetrics({ boards, cards, activeBoardId }),
    [boards, cards, activeBoardId],
  );
}
