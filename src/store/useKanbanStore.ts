import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { generateBoardFromIntent, instantiateScenario } from '../data/templates';
import { createSeedData, type SeedData } from '../data/seedBoard';
import {
  resolveApprovalGate,
  type ResolveApprovalInput,
} from '../engine/protocol';
import type {
  AIRunState,
  ApprovalGateItem,
  Board,
  Card,
  List,
} from '../types/kanban';
import { hybridPersistStorage } from './persistence';

function now(): string {
  return new Date().toISOString();
}

function newId(prefix: string): string {
  const randomId =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${prefix}_${randomId}`;
}

function setCardPath(card: Card, path: string, value: unknown): void {
  if (path.startsWith('fields.')) {
    card.fields[path.slice('fields.'.length)] = value;
    return;
  }
  (card as unknown as Record<string, unknown>)[path] = value;
}

export interface KanbanStore extends SeedData {
  activeBoardId: string;
  persistenceReady: boolean;
  setPersistenceReady: (ready: boolean) => void;
  setActiveBoard: (boardId: string) => void;
  setAIEnabled: (enabled: boolean) => void;
  setShowAiSubcards: (show: boolean) => void;
  createIntentBoard: (intent: string) => string;
  instantiateTemplate: (templateId: string) => string;
  createList: (title: string) => string;
  createCard: (listId: string, title: string) => string;
  moveCard: (cardId: string, listId: string) => void;
  humanEditField: (cardId: string, field: string, value: unknown) => void;
  updateCard: (cardId: string, patch: Partial<Card>) => void;
  resolveApproval: (
    approvalId: string,
    decision: ResolveApprovalInput['decision'],
    reviewerId: string,
    comment?: string,
  ) => Promise<boolean>;
}

const initialData = createSeedData();

function addBoardSnapshot(
  current: Pick<KanbanStore, 'boards' | 'lists' | 'cards'>,
  board: Board,
  lists: List[],
  cards: Card[],
): Pick<KanbanStore, 'boards' | 'lists' | 'cards'> {
  return {
    boards: { ...current.boards, [board.id]: board },
    lists: {
      ...current.lists,
      ...Object.fromEntries(lists.map((list) => [list.id, list])),
    },
    cards: {
      ...current.cards,
      ...Object.fromEntries(cards.map((card) => [card.id, card])),
    },
  };
}

export const useKanbanStore = create<KanbanStore>()(
  persist(
    (set, get) => ({
      ...initialData,
      activeBoardId: 'board_seed',
      persistenceReady: false,
      setPersistenceReady: (persistenceReady) => set({ persistenceReady }),
      setActiveBoard: (activeBoardId) =>
        set((state) =>
          state.boards[activeBoardId] ? { activeBoardId } : state,
        ),
      setAIEnabled: (enabled) =>
        set((state) => {
          const board = state.boards[state.activeBoardId];
          if (!board) return state;
          return {
            boards: {
              ...state.boards,
              [board.id]: {
                ...board,
                aiConfig: { ...board.aiConfig, enabled },
                updatedAt: now(),
              },
            },
          };
        }),
      setShowAiSubcards: (showAiSubcards) =>
        set((state) => {
          const board = state.boards[state.activeBoardId];
          if (!board) return state;
          return {
            boards: {
              ...state.boards,
              [board.id]: {
                ...board,
                aiConfig: { ...board.aiConfig, showAiSubcards },
                updatedAt: now(),
              },
            },
          };
        }),
      createIntentBoard: (intent) => {
        const result = generateBoardFromIntent(intent);
        set((state) => ({
          ...addBoardSnapshot(state, result.board, result.lists, result.cards),
          activeBoardId: result.board.id,
        }));
        return result.board.id;
      },
      instantiateTemplate: (templateId) => {
        const instantiated = instantiateScenario(templateId);
        set((state) => ({
          ...addBoardSnapshot(
            state,
            instantiated.board,
            instantiated.lists,
            instantiated.cards,
          ),
          activeBoardId: instantiated.board.id,
        }));
        return instantiated.board.id;
      },
      createList: (title) => {
        const state = get();
        const board = state.boards[state.activeBoardId];
        if (!board) throw new Error('Active board not found.');
        const list: List = {
          id: newId('list'),
          boardId: board.id,
          title: title.trim() || '新列表',
          position: board.listIds.length,
          kind: 'standard',
        };
        set({
          lists: { ...state.lists, [list.id]: list },
          boards: {
            ...state.boards,
            [board.id]: {
              ...board,
              listIds: [...board.listIds, list.id],
              updatedAt: now(),
            },
          },
        });
        return list.id;
      },
      createCard: (listId, title) => {
        const state = get();
        const board = state.boards[state.activeBoardId];
        const list = state.lists[listId];
        if (!board || !list) throw new Error('Board or list not found.');
        const timestamp = now();
        const cardId = newId('card');
        const doneList = board.listIds.find((id) => state.lists[id]?.kind === 'done');
        const card: Card = {
          id: cardId,
          boardId: board.id,
          listId,
          title: title.trim() || '新任务',
          description: '',
          cardKind: 'standard',
          parentCardId: null,
          ownerId: board.ownerId,
          executorId: null,
          aiState: 'idle',
          leaseEpoch: 0,
          revision: 1,
          activeRunId: null,
          humanTakeover: false,
          taskContract: {
            objective: title.trim() || '新任务',
            doneCriteria: ['交付结果满足验收标准'],
            writableFields: ['fields.progress', 'fields.latestSummary', 'fields.risk'],
            humanLockedFields: [],
            listMapping: {
              inProgressListId: listId,
              reviewListId: board.listIds.find(
                (id) => state.lists[id]?.kind === 'review',
              ),
              doneListId: doneList,
            },
            riskLevel: 'L2',
            mayDelegate: false,
            maxDepth: 2,
          },
          fields: { progress: 0, latestSummary: '', risk: '低' },
          fieldVersions: {},
          artifactVersions: [],
          traceSteps: [],
          approvalGateIds: [],
          contextPacket: null,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        set({
          cards: { ...state.cards, [card.id]: card },
          boards: {
            ...state.boards,
            [board.id]: {
              ...board,
              cardIds: [...board.cardIds, card.id],
              updatedAt: timestamp,
            },
          },
        });
        return card.id;
      },
      moveCard: (cardId, listId) =>
        set((state) => {
          const card = state.cards[cardId];
          if (!card || !state.lists[listId]) return state;
          return {
            cards: {
              ...state.cards,
              [cardId]: {
                ...card,
                listId,
                leaseEpoch: card.leaseEpoch + 1,
                revision: card.revision + 1,
                activeRunId: null,
                humanTakeover: true,
                aiState: state.lists[listId]?.kind === 'done' ? 'ready_for_review' : card.aiState,
                updatedAt: now(),
              },
            },
          };
        }),
      humanEditField: (cardId, field, value) =>
        set((state) => {
          const existing = state.cards[cardId];
          if (!existing) return state;
          const card = structuredClone(existing);
          setCardPath(card, field, value);
          card.fieldVersions[field] = (card.fieldVersions[field] ?? 0) + 1;
          card.leaseEpoch += 1;
          card.revision += 1;
          card.activeRunId = null;
          card.humanTakeover = true;
          card.aiState = 'waiting_input';
          card.updatedAt = now();
          return { cards: { ...state.cards, [cardId]: card } };
        }),
      updateCard: (cardId, patch) =>
        set((state) => {
          const card = state.cards[cardId];
          if (!card) return state;
          return {
            cards: {
              ...state.cards,
              [cardId]: { ...card, ...patch, updatedAt: now() },
            },
          };
        }),
      resolveApproval: async (approvalId, decision, reviewerId, comment) => {
        const state = get();
        const approval = state.approvals[approvalId];
        if (!approval) return false;
        const card = state.cards[approval.cardId];
        if (!card) return false;
        const result = await resolveApprovalGate({
          card,
          approval,
          decision,
          reviewerId,
          comment,
          currentPayload: approval.proposedAction,
          currentFieldVersions: card.fieldVersions,
        });
        if (!result.ok || !result.approval || !result.card) return false;
        set({
          approvals: {
            ...state.approvals,
            [approvalId]: result.approval,
          },
          cards: {
            ...state.cards,
            [card.id]: result.card,
          },
        });
        return true;
      },
    }),
    {
      name: 'kanban-store-v1',
      storage: createJSONStorage(() => hybridPersistStorage),
      version: 1,
      onRehydrateStorage: () => (state) => {
        state?.setPersistenceReady(true);
      },
    },
  ),
);

export interface CardDisplay extends Omit<Card, 'aiState'> {
  aiState: AIRunState | null;
  aiLayerVisible: boolean;
}

export function selectActiveBoard(
  state: Pick<KanbanStore, 'boards' | 'activeBoardId'>,
): Board | undefined {
  return state.boards[state.activeBoardId];
}

export function selectBoardCards(
  state: Pick<KanbanStore, 'boards' | 'cards' | 'activeBoardId'>,
  boardId = state.activeBoardId,
): Card[] {
  const board = state.boards[boardId];
  if (!board) return [];
  return board.cardIds.map((id) => state.cards[id]).filter((card): card is Card => Boolean(card));
}

export function selectVisibleBoardCards(
  state: Pick<KanbanStore, 'boards' | 'cards' | 'activeBoardId'>,
): CardDisplay[] {
  const board = selectActiveBoard(state);
  if (!board) return [];
  return selectBoardCards(state, board.id)
    .filter(
      (card) =>
        board.aiConfig.enabled &&
        board.aiConfig.showAiSubcards
          ? true
          : card.cardKind !== 'ai_subcard',
    )
    .map((card) => ({
      ...card,
      aiState: board.aiConfig.enabled ? card.aiState : null,
      aiLayerVisible: board.aiConfig.enabled,
    }));
}

export function selectCompatibleViewCards(
  state: Pick<KanbanStore, 'boards' | 'cards' | 'activeBoardId'>,
): Card[] {
  return selectBoardCards(state).filter((card) => card.cardKind !== 'ai_subcard');
}

export function selectAiSubcards(
  state: Pick<KanbanStore, 'boards' | 'cards' | 'activeBoardId'>,
): Card[] {
  const board = selectActiveBoard(state);
  if (!board?.aiConfig.enabled || !board.aiConfig.showAiSubcards) return [];
  return selectBoardCards(state).filter((card) => card.cardKind === 'ai_subcard');
}

export function selectPendingApprovals(
  state: Pick<KanbanStore, 'approvals' | 'activeBoardId'>,
): ApprovalGateItem[] {
  return Object.values(state.approvals)
    .filter(
      (approval) =>
        approval.boardId === state.activeBoardId && approval.status === 'pending',
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface BoardMetrics {
  total: number;
  running: number;
  waitingApproval: number;
  readyForReview: number;
  blocked: number;
}

export function selectBoardMetrics(
  state: Pick<KanbanStore, 'boards' | 'cards' | 'activeBoardId'>,
): BoardMetrics {
  const cards = selectCompatibleViewCards(state);
  return {
    total: cards.length,
    running: cards.filter((card) => card.aiState === 'running').length,
    waitingApproval: cards.filter((card) => card.aiState === 'waiting_approval').length,
    readyForReview: cards.filter((card) => card.aiState === 'ready_for_review').length,
    blocked: cards.filter((card) => card.aiState === 'blocked').length,
  };
}
