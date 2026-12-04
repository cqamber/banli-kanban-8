import { describe, expect, it } from 'vitest';
import { createSeedData } from '../../data/seedBoard';
import { SCENARIO_TEMPLATES, generateBoardFromIntent } from '../../data/templates';
import {
  guardPingPong,
  createRelayExecution,
  consumeBudget,
  requestApprovalGate,
  resolveApprovalGate,
  runRelayDemo,
  safeUpdateCardField,
} from '../protocol';
import type {
  AIRunState,
  BudgetLedger,
  Card,
  DelegationAttempt,
} from '../../types/kanban';
import {
  selectCompatibleViewCards,
  selectVisibleBoardCards,
  type KanbanStore,
} from '../../store/useKanbanStore';
import { BUILTIN_AGENTS } from '../../data/templates';

function seedState() {
  const data = createSeedData();
  return {
    ...data,
    activeBoardId: 'board_seed',
  } as Pick<KanbanStore, 'boards' | 'cards' | 'approvals' | 'activeBoardId'>;
}

function activeCard(): Card {
  return structuredClone(createSeedData().cards.card_ai_parent_seed!);
}

describe('fencing token and human takeover', () => {
  it('rejects a late AI write with a structured STALE_LEASE_EPOCH error', async () => {
    const card = activeCard();
    const result = await safeUpdateCardField({
      card,
      actor: 'agent',
      runId: card.activeRunId ?? undefined,
      leaseEpoch: card.leaseEpoch - 1,
      actorId: BUILTIN_AGENTS.Creator.id,
      updates: [{ field: 'fields.progress', value: 80 }],
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('STALE_LEASE_EPOCH');
  });

  it('increments leaseEpoch immediately when a human edits', async () => {
    const card = activeCard();
    const result = await safeUpdateCardField({
      card,
      actor: 'human',
      leaseEpoch: card.leaseEpoch,
      actorId: 'human_owner',
      updates: [{ field: 'fields.latestSummary', value: '人类接管并修改摘要' }],
    });

    expect(result.ok).toBe(true);
    expect(result.card?.leaseEpoch).toBe(card.leaseEpoch + 1);
    expect(result.card?.activeRunId).toBeNull();
    expect(result.card?.humanTakeover).toBe(true);
  });
});

describe('tool gateway guardrails', () => {
  it('blocks a field outside the writable whitelist and creates a high-risk approval', async () => {
    const card = activeCard();
    const result = await safeUpdateCardField({
      card,
      actor: 'agent',
      runId: card.activeRunId ?? undefined,
      leaseEpoch: card.leaseEpoch,
      actorId: BUILTIN_AGENTS.Creator.id,
      updates: [{ field: 'fields.priority', value: 'P2' }],
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('FIELD_NOT_WRITABLE');
    expect(result.card?.aiState).toBe('waiting_approval');
    expect(result.approval).toMatchObject({
      type: 'unauthorized_field',
      risk: 'high',
      status: 'pending',
    });
  });

  it('forbids AI from self-terminating a card as done', async () => {
    const card = activeCard();
    const result = await safeUpdateCardField({
      card,
      actor: 'agent',
      runId: card.activeRunId ?? undefined,
      leaseEpoch: card.leaseEpoch,
      actorId: BUILTIN_AGENTS.Coordinator.id,
      updates: [{ field: 'aiState', value: 'done' as AIRunState }],
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('AI_TERMINAL_TRANSITION_FORBIDDEN');
    expect(result.card?.aiState).toBe('waiting_approval');
    expect(result.card?.listId).not.toBe('list_done_seed');
  });

  it('forbids AI from moving a card directly into the configured done list', async () => {
    const card = activeCard();
    const result = await safeUpdateCardField({
      card,
      actor: 'agent',
      runId: card.activeRunId ?? undefined,
      leaseEpoch: card.leaseEpoch,
      actorId: BUILTIN_AGENTS.Coordinator.id,
      updates: [{ field: 'listId', value: 'list_done_seed' }],
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('AI_TERMINAL_TRANSITION_FORBIDDEN');
    expect(result.approval?.type).toBe('move_to_done');
  });
});

describe('approval gate', () => {
  it('only approves when the payload digest still matches', async () => {
    const card = activeCard();
    const approval = await requestApprovalGate({
      card,
      runId: card.activeRunId ?? 'run',
      requestedBy: BUILTIN_AGENTS.Creator.id,
      type: 'move_to_done',
      reason: '请求移入完成',
      proposedAction: { cardId: card.id, target: 'list_done_seed' },
    });

    const mismatch = await resolveApprovalGate({
      card,
      approval,
      decision: 'approve',
      reviewerId: 'human_owner',
      currentPayload: { cardId: card.id, target: 'different_list' },
    });
    expect(mismatch.ok).toBe(false);
    expect(mismatch.error?.code).toBe('APPROVAL_DIGEST_MISMATCH');

    const approved = await resolveApprovalGate({
      card,
      approval,
      decision: 'approve',
      reviewerId: 'human_owner',
      currentPayload: approval.proposedAction,
    });
    expect(approved.ok).toBe(true);
    expect(approved.approval?.status).toBe('approved');
  });

  it('freezes the AI lease and generates a structured takeover snapshot', async () => {
    const card = activeCard();
    const approval = await requestApprovalGate({
      card,
      runId: card.activeRunId ?? 'run',
      requestedBy: BUILTIN_AGENTS.Creator.id,
      type: 'high_risk',
      reason: '需要人工确认',
      proposedAction: { action: 'continue' },
    });
    const result = await resolveApprovalGate({
      card,
      approval,
      decision: 'takeover',
      reviewerId: 'human_owner',
    });

    expect(result.ok).toBe(true);
    expect(result.card?.activeRunId).toBeNull();
    expect(result.card?.leaseEpoch).toBe(card.leaseEpoch + 1);
    expect(result.approval?.status).toBe('taken_over');
    expect(result.approval?.takeoverSnapshot).toMatchObject({
      cardId: card.id,
      previousRunId: card.activeRunId,
      frozenLeaseEpoch: card.leaseEpoch + 1,
    });
    expect(result.approval?.takeoverSnapshot?.objective).toBeTruthy();
  });

  it('rejects with reviewer feedback and returns the card to running', async () => {
    const card = activeCard();
    const approval = await requestApprovalGate({
      card,
      runId: card.activeRunId ?? 'run',
      requestedBy: BUILTIN_AGENTS.Creator.id,
      type: 'high_risk',
      reason: '需要人工确认',
      proposedAction: { action: 'continue' },
    });
    const result = await resolveApprovalGate({
      card,
      approval,
      decision: 'reject',
      reviewerId: 'human_owner',
      comment: '补充引用后再执行',
    });

    expect(result.ok).toBe(true);
    expect(result.card?.aiState).toBe('running');
    expect(result.approval?.status).toBe('rejected');
    expect(result.approval?.resolutionComment).toBe('补充引用后再执行');
  });
});

describe('circuit breakers', () => {
  it('hard-stops when card or board Credits would exceed the limit', () => {
    const card = activeCard();
    const ledgers: BudgetLedger[] = [
      {
        id: 'card-budget',
        scope: 'card',
        scopeId: card.id,
        creditsLimit: 10,
        creditsSpent: 8,
        runCount: 1,
        maxRuns: 4,
      },
    ];
    const result = consumeBudget({
      card,
      ledgers,
      runId: card.activeRunId ?? 'run',
      addCredits: 3,
      addRun: true,
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('BUDGET_EXCEEDED');
    expect(result.card?.aiState).toBe('blocked');
  });

  it('opens PING_PONG_CIRCUIT_OPEN after more than two bounces between the same pair', () => {
    const card = activeCard();
    const earlier: DelegationAttempt[] = [
      {
        id: 'd1',
        traceId: 'trace',
        fromAgentId: 'agent_a',
        toAgentId: 'agent_b',
        createdAt: '2026-12-04T09:00:00Z',
      },
      {
        id: 'd2',
        traceId: 'trace',
        fromAgentId: 'agent_b',
        toAgentId: 'agent_a',
        createdAt: '2026-12-04T09:01:00Z',
      },
    ];
    const result = guardPingPong({
      card,
      attempts: earlier,
      fromAgentId: 'agent_a',
      toAgentId: 'agent_b',
    });

    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe('PING_PONG_CIRCUIT_OPEN');
    expect(result.card?.aiState).toBe('blocked');
  });
});

describe('normalized view selectors', () => {
  it('excludes ai_subcard records from compatible table/gantt/stats views', () => {
    const state = seedState();
    const compatible = selectCompatibleViewCards(state);
    expect(compatible.some((card) => card.cardKind === 'ai_subcard')).toBe(false);
    expect(compatible.length).toBe(5);
  });

  it('hides AI subcards and AI state when the old-board AI layer is disabled', () => {
    const state = seedState();
    const board = state.boards.board_seed!;
    board.aiConfig = { ...board.aiConfig, enabled: false };

    const visible = selectVisibleBoardCards(state);
    expect(visible.some((card) => card.cardKind === 'ai_subcard')).toBe(false);
    expect(visible.every((card) => card.aiState === null)).toBe(true);
    expect(visible.every((card) => card.aiLayerVisible === false)).toBe(true);
  });
});

describe('relay executor and scenario templates', () => {
  it('runs Coordinator → Planner → Creator → Reviewer and ends at ready_for_review', () => {
    const source = structuredClone(createSeedData().cards.card_human_seed!);
    const relay = runRelayDemo({
      relay: createRelayExecution(source),
      agents: BUILTIN_AGENTS,
      plannerListId: 'list_running_seed',
      creatorListId: 'list_running_seed',
      reviewerListId: 'list_review_seed',
    });

    expect(relay.stage).toBe('ready_for_review');
    expect(relay.resultCard.aiState).toBe('ready_for_review');
    expect(relay.resultCard.listId).not.toBe('list_done_seed');
    expect(relay.subcards).toHaveLength(3);
    expect(relay.artifacts.length).toBeGreaterThanOrEqual(4);
    expect(relay.traceSteps.length).toBeGreaterThanOrEqual(5);
  });

  it('ships four scenario packs and turns natural-language intent into a board', () => {
    expect(SCENARIO_TEMPLATES).toHaveLength(4);
    const generated = generateBoardFromIntent('帮我建立一个小红书内容审稿和发布排期看板');
    expect(generated.matchedTemplate.id).toBe('content-editorial');
    expect(generated.lists.length).toBeGreaterThan(3);
    expect(generated.cards.length).toBeGreaterThan(0);
    expect(generated.board.aiConfig.enabled).toBe(true);
  });
});
