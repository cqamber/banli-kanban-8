import { beforeEach, describe, expect, it } from 'vitest';
import {
  selectActiveBoard,
  selectCompatibleViewCards,
  selectPendingApprovals,
  useKanbanStore,
} from '../useKanbanStore';

describe('kanban store Stage 2 interactions', () => {
  beforeEach(() => {
    useKanbanStore.getState().resetDemoData();
  });

  it('validates all 3 seed pending approvals and moves card to done on move_to_done approval', async () => {
    const pending = selectPendingApprovals(useKanbanStore.getState());
    expect(pending.length).toBe(3);

    const ok = await useKanbanStore
      .getState()
      .resolveApproval('approval_seed', 'approve', 'human_owner');
    expect(ok).toBe(true);
    expect(useKanbanStore.getState().cards.card_approval_seed?.listId).toBe(
      'list_done_seed',
    );
    expect(selectPendingApprovals(useKanbanStore.getState()).length).toBe(2);
  });

  it('reorders cards and increments leaseEpoch while preempting running AI', () => {
    const before = useKanbanStore.getState().cards.card_ai_parent_seed!;
    useKanbanStore
      .getState()
      .reorderCard('card_ai_parent_seed', 'list_review_seed', null);
    const after = useKanbanStore.getState().cards.card_ai_parent_seed!;
    expect(after.listId).toBe('list_review_seed');
    expect(after.leaseEpoch).toBe(before.leaseEpoch + 1);
    expect(after.activeRunId).toBeNull();
    expect(after.humanTakeover).toBe(true);
  });

  it('generates structured takeover snapshot when human takes over a card', () => {
    const before = useKanbanStore.getState().cards.card_ai_parent_seed!;
    const snapshot = useKanbanStore.getState().takeoverCard('card_ai_parent_seed');
    expect(snapshot).not.toBeNull();
    expect(snapshot?.frozenLeaseEpoch).toBe(before.leaseEpoch + 1);
    expect(useKanbanStore.getState().cards.card_ai_parent_seed?.aiState).toBe(
      'waiting_input',
    );
  });

  it('handles @Creator mention via simulation engine and appends a new versioned artifact', async () => {
    const beforeCount =
      useKanbanStore.getState().cards.card_review_seed!.artifactVersions.length;
    await useKanbanStore
      .getState()
      .addCommentAndMention('card_review_seed', '@Creator 请补充客户灰度回滚步骤');
    const after = useKanbanStore.getState().cards.card_review_seed!;
    expect(after.artifactVersions.length).toBe(beforeCount + 1);
    expect(after.aiState).toBe('ready_for_review');
  });

  it('creates an intent board and switches activeBoard while keeping compatible views clean', () => {
    const boardId = useKanbanStore
      .getState()
      .createIntentBoard('搭建小红书双十二内容审稿与发布排期看板');
    const active = selectActiveBoard(useKanbanStore.getState());
    expect(active?.id).toBe(boardId);
    expect(selectCompatibleViewCards(useKanbanStore.getState()).length).toBeGreaterThan(0);
  });
});
