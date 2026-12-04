import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { BUILTIN_AGENTS, generateBoardFromIntent, instantiateScenario } from '../data/templates';
import { createSeedData, type SeedData } from '../data/seedBoard';
import { runAIWithFallback } from '../engine/llmAdapter';
import {
  buildTakeoverSnapshot,
  requestApprovalGate,
  resolveApprovalGate,
  safeUpdateCardField,
  type ResolveApprovalInput,
} from '../engine/protocol';
import type {
  AIRunState,
  AgentRole,
  ApprovalGateItem,
  ArtifactVersion,
  Board,
  Card,
  List,
  TakeoverSnapshot,
  TraceStep,
} from '../types/kanban';
import { hybridPersistStorage } from './persistence';

export interface HumanMember {
  id: string;
  name: string;
  role: string;
  initials: string;
  color: string;
}

export const HUMAN_MEMBERS: HumanMember[] = [
  { id: 'human_owner', name: '林清', role: '产品负责人', initials: '林', color: '#0f766e' },
  { id: 'human_dev', name: '周明', role: '技术负责人', initials: '周', color: '#2563eb' },
  { id: 'human_ops', name: '陈悦', role: '客户成功', initials: '陈', color: '#b45309' },
];

export interface CardComment {
  id: string;
  cardId: string;
  authorId: string;
  authorName: string;
  authorType: 'human' | 'agent' | 'system';
  role?: AgentRole;
  content: string;
  mode?: 'byok' | 'simulation';
  createdAt: string;
}

export interface UIToast {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}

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
  if (path.startsWith('taskContract.')) {
    const key = path.slice('taskContract.'.length);
    (card.taskContract as unknown as Record<string, unknown>)[key] = value;
    return;
  }
  (card as unknown as Record<string, unknown>)[path] = value;
}

const INITIAL_COMMENTS: Record<string, CardComment[]> = {
  card_ai_parent_seed: [
    {
      id: 'cmt_seed_1',
      cardId: 'card_ai_parent_seed',
      authorId: 'human_owner',
      authorName: '林清',
      authorType: 'human',
      content: '@Coordinator 请先按灰度开启、老看板零退化、紧急回滚三个模块拆分子卡并行推进。',
      createdAt: '2026-12-04T08:45:00.000Z',
    },
    {
      id: 'cmt_seed_2',
      cardId: 'card_ai_parent_seed',
      authorId: BUILTIN_AGENTS.Coordinator.id,
      authorName: '项目协调官',
      authorType: 'agent',
      role: 'Coordinator',
      content: '已拆解出 Planner 与 Creator 两张 AI 子卡并分配互斥写入白名单。待汇总后将申请外发飞书评审预告。',
      mode: 'simulation',
      createdAt: '2026-12-04T09:02:00.000Z',
    },
  ],
  card_approval_seed: [
    {
      id: 'cmt_seed_3',
      cardId: 'card_approval_seed',
      authorId: BUILTIN_AGENTS.Reviewer.id,
      authorName: '质量审校官',
      authorType: 'agent',
      role: 'Reviewer',
      content: '只读审校通过：12 条 FAQ 均已核对老看板兼容与 6 态契约口径，已提请人类拍板移入「已完成」。',
      mode: 'simulation',
      createdAt: '2026-12-04T09:18:00.000Z',
    },
  ],
  card_review_seed: [
    {
      id: 'cmt_seed_4',
      cardId: 'card_review_seed',
      authorId: BUILTIN_AGENTS.Creator.id,
      authorName: '内容协作者',
      authorType: 'agent',
      role: 'Creator',
      content: '已按审校建议生成 v2 版本，补充了关闭 8.0 AI 协作层与兼容视图隔离说明，待验收。',
      mode: 'simulation',
      createdAt: '2026-12-04T09:22:00.000Z',
    },
  ],
};

export interface KanbanStore extends SeedData {
  activeBoardId: string;
  persistenceReady: boolean;
  comments: Record<string, CardComment[]>;
  takeoverSnapshots: Record<string, TakeoverSnapshot>;
  toasts: UIToast[];
  setPersistenceReady: (ready: boolean) => void;
  setActiveBoard: (boardId: string) => void;
  setAIEnabled: (enabled: boolean) => void;
  setShowAiSubcards: (show: boolean) => void;
  pushToast: (toast: Omit<UIToast, 'id'>) => void;
  dismissToast: (id: string) => void;
  createIntentBoard: (intent: string, customTitle?: string, templateOverrideId?: string) => string;
  instantiateTemplate: (templateId: string) => string;
  createList: (title: string) => string;
  createCard: (listId: string, title: string, executorId?: string | null) => string;
  moveCard: (cardId: string, listId: string) => void;
  reorderCard: (cardId: string, targetListId: string, overCardId?: string | null) => void;
  assignExecutor: (cardId: string, executorId: string | null) => void;
  assignOwner: (cardId: string, ownerId: string) => void;
  humanEditField: (cardId: string, field: string, value: unknown) => void;
  updateCard: (cardId: string, patch: Partial<Card>) => void;
  acceptCardToDone: (cardId: string, reviewerId?: string) => Promise<void>;
  rejectCardArtifact: (cardId: string, reason: string) => void;
  takeoverCard: (cardId: string, nextStep?: string) => TakeoverSnapshot | null;
  triggerHighRiskRequest: (
    cardId: string,
    type: ApprovalGateItem['type'],
    reason: string,
    proposedAction: Record<string, unknown>,
  ) => Promise<ApprovalGateItem | null>;
  simulateStaleAIWrite: (cardId: string) => Promise<void>;
  addCommentAndMention: (
    cardId: string,
    content: string,
    authorId?: string,
  ) => Promise<void>;
  resolveApproval: (
    approvalId: string,
    decision: ResolveApprovalInput['decision'],
    reviewerId: string,
    comment?: string,
  ) => Promise<boolean>;
  resetDemoData: () => void;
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

function detectMentionedRole(text: string): AgentRole | null {
  if (/@Coordinator|@项目协调官/i.test(text)) return 'Coordinator';
  if (/@Planner|@需求拆解师/i.test(text)) return 'Planner';
  if (/@Creator|@内容协作者/i.test(text)) return 'Creator';
  if (/@Reviewer|@质量审校官/i.test(text)) return 'Reviewer';
  return null;
}

export const useKanbanStore = create<KanbanStore>()(
  persist(
    (set, get) => ({
      ...initialData,
      activeBoardId: 'board_seed',
      persistenceReady: false,
      comments: structuredClone(INITIAL_COMMENTS),
      takeoverSnapshots: {},
      toasts: [],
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
      pushToast: (toast) => {
        const id = newId('toast');
        set((state) => ({
          toasts: [...state.toasts.slice(-1), { ...toast, id }],
        }));
      },
      dismissToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((item) => item.id !== id),
        })),
      createIntentBoard: (intent, customTitle, templateOverrideId) => {
        const result = templateOverrideId
          ? (() => {
              const inst = instantiateScenario(templateOverrideId);
              inst.board.title = customTitle?.trim() || intent.trim().slice(0, 48) || inst.board.title;
              inst.board.description = intent.trim()
                ? `由意图生成：${intent.trim()}`
                : inst.board.description;
              return inst;
            })()
          : generateBoardFromIntent(intent);
        if (customTitle?.trim()) {
          result.board.title = customTitle.trim();
        }
        // Enrich starter cards with dates for Gantt & Table sync
        const today = new Date('2026-12-05T00:00:00Z');
        result.cards.forEach((card, idx) => {
          const start = new Date(today.getTime() + idx * 2 * 86400000);
          const due = new Date(start.getTime() + (3 + idx) * 86400000);
          card.fields.start_date = start.toISOString().slice(0, 10);
          card.fields.due_date = due.toISOString().slice(0, 10);
          card.fields.story_points = 3 + idx * 2;
        });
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
      createCard: (listId, title, executorId = null) => {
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
          executorId,
          aiState: executorId ? 'running' : 'idle',
          leaseEpoch: 0,
          revision: 1,
          activeRunId: executorId ? newId('run') : null,
          humanTakeover: false,
          taskContract: {
            objective: title.trim() || '新任务',
            doneCriteria: ['交付结果满足验收标准'],
            writableFields: ['fields.progress', 'fields.latestSummary', 'fields.risk'],
            humanLockedFields: ['fields.sprint_goal', 'fields.due_date'],
            listMapping: {
              inProgressListId: listId,
              reviewListId: board.listIds.find(
                (id) => state.lists[id]?.kind === 'review',
              ),
              doneListId: doneList,
            },
            riskLevel: 'L2',
            mayDelegate: executorId === BUILTIN_AGENTS.Coordinator.id,
            maxDepth: 2,
          },
          fields: {
            priority: 'P1',
            progress: 0,
            latestSummary: executorId ? '已指派智能体，准备进入执行' : '',
            risk: '低',
            story_points: 3,
            start_date: '2026-12-05',
            due_date: '2026-12-12',
          },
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
      reorderCard: (cardId, targetListId, overCardId = null) => {
        const state = get();
        const card = state.cards[cardId];
        const board = state.boards[state.activeBoardId];
        if (!card || !board || !state.lists[targetListId]) return;

        const wasAIRunning = card.activeRunId !== null && card.aiState === 'running';
        const nextLeaseEpoch = card.leaseEpoch + 1;
        const listChanged = card.listId !== targetListId;

        const nextCardIds = board.cardIds.filter((id) => id !== cardId);
        if (overCardId && overCardId !== cardId) {
          const overIndex = nextCardIds.indexOf(overCardId);
          if (overIndex >= 0) {
            nextCardIds.splice(overIndex, 0, cardId);
          } else {
            nextCardIds.push(cardId);
          }
        } else {
          nextCardIds.push(cardId);
        }

        const updatedCard: Card = {
          ...card,
          listId: targetListId,
          leaseEpoch: nextLeaseEpoch,
          revision: card.revision + 1,
          activeRunId: null,
          humanTakeover: true,
          aiState: state.lists[targetListId]?.kind === 'done' ? 'ready_for_review' : card.aiState,
          updatedAt: now(),
        };

        set({
          cards: { ...state.cards, [cardId]: updatedCard },
          boards: {
            ...state.boards,
            [board.id]: {
              ...board,
              cardIds: nextCardIds,
              updatedAt: now(),
            },
          },
        });

        if (wasAIRunning || listChanged) {
          get().pushToast({
            tone: wasAIRunning ? 'warning' : 'info',
            title: wasAIRunning
              ? `单写锁冲突保护：leaseEpoch 递增至 ${nextLeaseEpoch}`
              : `已移动卡片至「${state.lists[targetListId]?.title}」`,
            detail: wasAIRunning
              ? '人类拖拽已抢占租约，原 AI Run 的延迟回写将被 STALE_LEASE_EPOCH 拦截。'
              : `租约版本号 leaseEpoch=${nextLeaseEpoch}`,
          });
        }
      },
      assignExecutor: (cardId, executorId) =>
        set((state) => {
          const card = state.cards[cardId];
          if (!card) return state;
          const nextEpoch = card.leaseEpoch + 1;
          return {
            cards: {
              ...state.cards,
              [cardId]: {
                ...card,
                executorId,
                leaseEpoch: nextEpoch,
                revision: card.revision + 1,
                activeRunId: executorId ? newId('run') : null,
                humanTakeover: executorId === null,
                aiState: executorId ? 'running' : 'idle',
                updatedAt: now(),
              },
            },
          };
        }),
      assignOwner: (cardId, ownerId) =>
        set((state) => {
          const card = state.cards[cardId];
          if (!card) return state;
          return {
            cards: {
              ...state.cards,
              [cardId]: {
                ...card,
                ownerId,
                revision: card.revision + 1,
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
      acceptCardToDone: async (cardId, reviewerId = 'human_owner') => {
        const state = get();
        const card = state.cards[cardId];
        const board = card ? state.boards[card.boardId] : undefined;
        if (!card || !board) return;
        const doneListId =
          card.taskContract.listMapping.doneListId ??
          board.listIds.find((id) => state.lists[id]?.kind === 'done');
        if (!doneListId) return;

        // Resolve any pending move_to_done approval on this card cleanly
        const pendingMove = Object.values(state.approvals).find(
          (item) => item.cardId === cardId && item.status === 'pending' && item.type === 'move_to_done',
        );
        if (pendingMove) {
          await get().resolveApproval(pendingMove.id, 'approve', reviewerId, '产物区人工验收通过');
        }

        const latestCard = get().cards[cardId];
        if (!latestCard) return;

        const timestamp = now();
        set((s) => ({
          cards: {
            ...s.cards,
            [cardId]: {
              ...latestCard,
              listId: doneListId,
              leaseEpoch: latestCard.leaseEpoch + 1,
              revision: latestCard.revision + 1,
              activeRunId: null,
              humanTakeover: true,
              aiState: 'ready_for_review',
              fields: {
                ...latestCard.fields,
                progress: 100,
                latestSummary: '已由人类验收确认并移入「已完成」。',
              },
              updatedAt: timestamp,
            },
          },
        }));
        get().pushToast({
          tone: 'success',
          title: '人工验收通过，已移入「已完成」',
          detail: `卡片「${card.title}」由人类完成终局流转。`,
        });
      },
      rejectCardArtifact: (cardId, reason) => {
        const state = get();
        const card = state.cards[cardId];
        if (!card) return;
        const timestamp = now();
        const runId = newId('run');
        const traceStep: TraceStep = {
          id: newId('trace'),
          traceId: card.traceSteps[0]?.traceId ?? newId('trace'),
          cardId,
          runId,
          agentId: card.executorId ?? BUILTIN_AGENTS.Creator.id,
          leaseEpoch: card.leaseEpoch + 1,
          action: 'artifact.rework_requested',
          toolName: 'human.reject_artifact',
          summary: `人类打回重做：${reason || '请按验收标准补充细节后重新提交产物'}`,
          status: 'started',
          permissionDecision: 'allowed',
          credits: 0,
          inputArtifactIds: card.artifactVersions.slice(-1).map((a) => a.id),
          outputArtifactIds: [],
          createdAt: timestamp,
        };
        const comment: CardComment = {
          id: newId('cmt'),
          cardId,
          authorId: 'human_owner',
          authorName: '林清',
          authorType: 'human',
          content: `打回重试：${reason || '请按验收标准补充细节后重新提交版本产物。'}`,
          createdAt: timestamp,
        };
        set((s) => ({
          cards: {
            ...s.cards,
            [cardId]: {
              ...card,
              aiState: 'running',
              leaseEpoch: card.leaseEpoch + 1,
              revision: card.revision + 1,
              activeRunId: runId,
              humanTakeover: false,
              fields: {
                ...card.fields,
                latestSummary: `已打回重试：${reason || '按审校意见修订'}`,
              },
              traceSteps: [...card.traceSteps, traceStep],
              updatedAt: timestamp,
            },
          },
          comments: {
            ...s.comments,
            [cardId]: [...(s.comments[cardId] ?? []), comment],
          },
        }));
        get().pushToast({
          tone: 'info',
          title: '已打回智能体重新修订',
          detail: '卡片运行态已切回「执行中」，等待新版本产物提交。',
        });
      },
      takeoverCard: (cardId, nextStep) => {
        const state = get();
        const card = state.cards[cardId];
        if (!card) return null;
        const spentCredits = card.traceSteps.reduce((sum, step) => sum + step.credits, 0);
        const snapshot = buildTakeoverSnapshot(
          card,
          spentCredits,
          nextStep ?? '检查最新产物版本与未决风险，确认后继续手工编辑或重新指派智能体。',
        );
        const timestamp = now();
        set((s) => ({
          cards: {
            ...s.cards,
            [cardId]: {
              ...card,
              leaseEpoch: snapshot.frozenLeaseEpoch,
              revision: card.revision + 1,
              activeRunId: null,
              humanTakeover: true,
              aiState: 'waiting_input',
              updatedAt: timestamp,
            },
          },
          takeoverSnapshots: {
            ...s.takeoverSnapshots,
            [cardId]: snapshot,
          },
        }));
        get().pushToast({
          tone: 'warning',
          title: `已人工接管 · leaseEpoch 冻结至 ${snapshot.frozenLeaseEpoch}`,
          detail: '已生成结构化交接快照，所有原 AI 租约已失效。',
        });
        return snapshot;
      },
      triggerHighRiskRequest: async (cardId, type, reason, proposedAction) => {
        const state = get();
        const card = state.cards[cardId];
        if (!card) return null;
        const approval = await requestApprovalGate({
          card,
          runId: card.activeRunId ?? newId('run'),
          requestedBy: card.executorId ?? BUILTIN_AGENTS.Coordinator.id,
          type,
          reason,
          proposedAction,
        });
        set((s) => ({
          approvals: { ...s.approvals, [approval.id]: approval },
          cards: {
            ...s.cards,
            [cardId]: {
              ...card,
              aiState: 'waiting_approval',
              revision: card.revision + 1,
              approvalGateIds: [...card.approvalGateIds, approval.id],
              updatedAt: now(),
            },
          },
        }));
        get().pushToast({
          tone: 'warning',
          title: '高风险动作已拦截，已提交「待我拍板」',
          detail: reason,
        });
        return approval;
      },
      simulateStaleAIWrite: async (cardId) => {
        const card = get().cards[cardId];
        if (!card) return;
        const staleEpoch = Math.max(0, card.leaseEpoch - 1);
        const res = await safeUpdateCardField({
          card,
          actor: 'agent',
          runId: card.activeRunId ?? 'stale_run',
          leaseEpoch: staleEpoch === card.leaseEpoch ? card.leaseEpoch + 99 : staleEpoch,
          actorId: card.executorId ?? BUILTIN_AGENTS.Creator.id,
          updates: [{ field: 'fields.progress', value: 99 }],
        });
        if (!res.ok && res.error) {
          get().pushToast({
            tone: 'error',
            title: `护栏拦截：${res.error.code}`,
            detail: res.error.message,
          });
        }
      },
      addCommentAndMention: async (cardId, content, authorId = 'human_owner') => {
        const trimmed = content.trim();
        if (!trimmed) return;
        const state = get();
        const card = state.cards[cardId];
        if (!card) return;
        const human = HUMAN_MEMBERS.find((m) => m.id === authorId) ?? HUMAN_MEMBERS[0]!;
        const timestamp = now();
        const humanComment: CardComment = {
          id: newId('cmt'),
          cardId,
          authorId: human.id,
          authorName: human.name,
          authorType: 'human',
          content: trimmed,
          createdAt: timestamp,
        };

        set((s) => ({
          comments: {
            ...s.comments,
            [cardId]: [...(s.comments[cardId] ?? []), humanComment],
          },
        }));

        const mentionedRole = detectMentionedRole(trimmed);
        if (!mentionedRole) return;

        const agent = BUILTIN_AGENTS[mentionedRole];
        const taskMap: Record<AgentRole, 'decompose_card' | 'draft_artifact' | 'review_artifact' | 'summarize_progress'> = {
          Coordinator: 'summarize_progress',
          Planner: 'decompose_card',
          Creator: 'draft_artifact',
          Reviewer: 'review_artifact',
        };

        const runId = newId('run');
        set((s) => {
          const current = s.cards[cardId];
          if (!current) return s;
          return {
            cards: {
              ...s.cards,
              [cardId]: {
                ...current,
                executorId: agent.id,
                aiState: 'running',
                activeRunId: runId,
                humanTakeover: false,
                updatedAt: now(),
              },
            },
          };
        });

        const aiResponse = await runAIWithFallback({
          system: `你是板栗看板 8.0 内置智能体 ${agent.name} (${agent.role})。严禁将卡片标记为完成态，请用简洁中文回复可执行结果。`,
          prompt: `卡片「${card.title}」目标：${card.taskContract.objective}。用户指令：${trimmed}`,
          task: taskMap[mentionedRole],
        });

        const latest = get().cards[cardId];
        if (!latest) return;

        const aiTimestamp = now();
        const nextVersion = latest.artifactVersions.length + 1;
        const shouldCreateArtifact = mentionedRole === 'Creator' || mentionedRole === 'Planner';
        const newArtifact: ArtifactVersion | null = shouldCreateArtifact
          ? {
              id: newId('artifact'),
              artifactId: `${cardId}_deliverable`,
              cardId,
              version: nextVersion,
              title: `${latest.title} · v${nextVersion}`,
              format: 'markdown',
              content: aiResponse.content,
              summary: `${agent.name} 响应 @提及 生成的新版本产物（${aiResponse.mode === 'byok' ? 'BYOK 真实模型' : '内置仿真引擎'}）。`,
              sourceRefs: [cardId],
              createdBy: agent.id,
              createdAt: aiTimestamp,
            }
          : null;

        const safeRes = await safeUpdateCardField({
          card: latest,
          actor: 'agent',
          runId: latest.activeRunId ?? runId,
          leaseEpoch: latest.leaseEpoch,
          actorId: agent.id,
          updates: [
            {
              field: 'fields.latestSummary',
              value: `${agent.name} 已响应评论并推进任务（${aiResponse.mode === 'byok' ? 'BYOK' : '仿真'}）。`,
            },
            {
              field: 'fields.progress',
              value: Math.min(95, Number(latest.fields.progress ?? 0) + 15),
            },
          ],
        });

        const updatedCard = safeRes.ok && safeRes.card ? safeRes.card : structuredClone(latest);
        if (newArtifact) {
          updatedCard.artifactVersions = [...updatedCard.artifactVersions, newArtifact];
        }
        updatedCard.aiState = mentionedRole === 'Reviewer' || shouldCreateArtifact ? 'ready_for_review' : 'running';
        updatedCard.traceSteps = [
          ...updatedCard.traceSteps,
          {
            id: newId('trace'),
            traceId: latest.traceSteps[0]?.traceId ?? newId('trace'),
            cardId,
            runId,
            agentId: agent.id,
            leaseEpoch: updatedCard.leaseEpoch,
            action: shouldCreateArtifact ? 'artifact.publish' : 'comment.respond',
            toolName: aiResponse.mode === 'byok' ? 'llm.byok_completion' : 'engine.simulate_ai',
            summary: `${agent.name} 处理评论指令${aiResponse.fallbackReason ? `（BYOK 降级：${aiResponse.fallbackReason}）` : ''}。`,
            status: 'succeeded',
            permissionDecision: 'allowed',
            credits: 10,
            inputArtifactIds: [],
            outputArtifactIds: newArtifact ? [newArtifact.id] : [],
            createdAt: aiTimestamp,
          },
        ];

        const replyComment: CardComment = {
          id: newId('cmt'),
          cardId,
          authorId: agent.id,
          authorName: agent.name,
          authorType: 'agent',
          role: mentionedRole,
          content: aiResponse.content,
          mode: aiResponse.mode,
          createdAt: aiTimestamp,
        };

        set((s) => ({
          cards: { ...s.cards, [cardId]: updatedCard },
          comments: {
            ...s.comments,
            [cardId]: [...(s.comments[cardId] ?? []), replyComment],
          },
        }));

        get().pushToast({
          tone: 'success',
          title: `${agent.name} 已完成响应`,
          detail:
            aiResponse.mode === 'byok'
              ? '已通过 BYOK 自定义模型执行并沉淀版本记录。'
              : newArtifact
                ? `已生成新产物 v${newArtifact.version}，进入「待验收」。`
                : '已通过内置仿真引擎更新进展摘要与执行轨迹。',
        });
      },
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
        if (!result.ok || !result.approval || !result.card) {
          if (result.error) {
            get().pushToast({
              tone: 'error',
              title: `审批校验未通过：${result.error.code}`,
              detail: result.error.message,
            });
          }
          return false;
        }

        const nextCard = structuredClone(result.card);
        // Apply approved side-effect cleanly when decision === 'approve'
        if (decision === 'approve') {
          if (approval.type === 'move_to_done') {
            const targetListId =
              (approval.proposedAction.listId as string | undefined) ??
              nextCard.taskContract.listMapping.doneListId;
            if (targetListId && state.lists[targetListId]) {
              nextCard.listId = targetListId;
              nextCard.aiState = 'ready_for_review';
              nextCard.activeRunId = null;
              nextCard.fields.progress = 100;
              nextCard.fields.latestSummary = '人类已批准终局移入「已完成」。';
            }
          } else if (approval.type === 'modify_goal') {
            const nextObjective = approval.proposedAction.nextObjective as string | undefined;
            if (nextObjective) {
              nextCard.taskContract.objective = nextObjective;
              nextCard.fields.latestSummary = '人类已批准目标扩展，AI 继续执行。';
            }
          } else if (approval.type === 'external_send') {
            nextCard.fields.latestSummary = '人类已批准外发飞书通知，消息已通过 Outbox 投递。';
          }
        }

        const nextSnapshots = { ...state.takeoverSnapshots };
        if (decision === 'takeover' && result.approval.takeoverSnapshot) {
          nextSnapshots[card.id] = result.approval.takeoverSnapshot;
        }

        set({
          approvals: {
            ...state.approvals,
            [approvalId]: result.approval,
          },
          cards: {
            ...state.cards,
            [card.id]: nextCard,
          },
          takeoverSnapshots: nextSnapshots,
        });

        get().pushToast({
          tone: decision === 'approve' ? 'success' : decision === 'takeover' ? 'warning' : 'info',
          title:
            decision === 'approve'
              ? '审批已批准并执行'
              : decision === 'takeover'
                ? '已冻结 AI 租约并生成交接快照'
                : '已驳回并附带修改意见',
          detail: `卡片「${card.title}」状态已同步更新。`,
        });
        return true;
      },
      resetDemoData: () => {
        const fresh = createSeedData();
        set({
          ...fresh,
          activeBoardId: 'board_seed',
          comments: structuredClone(INITIAL_COMMENTS),
          takeoverSnapshots: {},
        });
      },
    }),
    {
      name: 'kanban-store-v1',
      storage: createJSONStorage(() => hybridPersistStorage),
      version: 1,
      partialize: (state) => ({
        boards: state.boards,
        lists: state.lists,
        cards: state.cards,
        approvals: state.approvals,
        activeBoardId: state.activeBoardId,
        comments: state.comments,
        takeoverSnapshots: state.takeoverSnapshots,
      }),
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
