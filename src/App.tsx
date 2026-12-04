import { useState } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ToastStack } from './components/common/ToastStack';
import { CardDetailDrawer } from './components/drawer/CardDetailDrawer';
import { KanbanView } from './components/kanban/KanbanView';
import { TopNav } from './components/layout/TopNav';
import { WorkspaceToolbar } from './components/layout/WorkspaceToolbar';
import { ApprovalInboxDrawer } from './components/modals/ApprovalInboxDrawer';
import { BYOKSettingsModal } from './components/modals/BYOKSettingsModal';
import { IntentBoardModal } from './components/modals/IntentBoardModal';
import { RelayView } from './components/relay/RelayView';
import { GanttView } from './components/views/GanttView';
import { StatsView } from './components/views/StatsView';
import { TableView } from './components/views/TableView';
import type { AIRunState, BoardView } from './types/kanban';

export default function App() {
  const [activeView, setActiveView] = useState<BoardView>('kanban');
  const [stateFilter, setStateFilter] = useState<AIRunState | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [relaySourceCardId, setRelaySourceCardId] = useState<string | null>(null);
  const [approvalsOpen, setApprovalsOpen] = useState(false);
  const [intentModalOpen, setIntentModalOpen] = useState(false);
  const [byokModalOpen, setByokModalOpen] = useState(false);
  const [byokVersion, setByokVersion] = useState(0);

  const handleOpenRelay = (cardId: string) => {
    setRelaySourceCardId(cardId);
    setActiveView('relay');
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F6F7F9] text-[#18181B]">
      <TopNav
        activeView={activeView}
        onChangeView={setActiveView}
        onOpenApprovals={() => setApprovalsOpen(true)}
        onOpenIntentModal={() => setIntentModalOpen(true)}
        onOpenBYOKModal={() => setByokModalOpen(true)}
        byokVersion={byokVersion}
      />

      <WorkspaceToolbar
        stateFilter={stateFilter}
        onChangeStateFilter={setStateFilter}
        searchQuery={searchQuery}
        onChangeSearchQuery={setSearchQuery}
      />

      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeView === 'kanban' ? (
          <ErrorBoundary scope="看板主视图">
            <KanbanView
              stateFilter={stateFilter}
              searchQuery={searchQuery}
              onOpenCard={(cardId) => setSelectedCardId(cardId)}
              onOpenApprovals={() => setApprovalsOpen(true)}
              onOpenRelay={handleOpenRelay}
            />
          </ErrorBoundary>
        ) : null}

        {activeView === 'relay' ? (
          <ErrorBoundary scope="AI 协作链路视图">
            <RelayView
              initialSourceCardId={relaySourceCardId}
              onOpenCard={(cardId) => setSelectedCardId(cardId)}
            />
          </ErrorBoundary>
        ) : null}

        {activeView === 'table' ? (
          <ErrorBoundary scope="表格视图">
            <TableView
              stateFilter={stateFilter}
              searchQuery={searchQuery}
              onOpenCard={(cardId) => setSelectedCardId(cardId)}
            />
          </ErrorBoundary>
        ) : null}

        {activeView === 'gantt' ? (
          <ErrorBoundary scope="甘特视图">
            <GanttView onOpenCard={(cardId) => setSelectedCardId(cardId)} />
          </ErrorBoundary>
        ) : null}

        {activeView === 'stats' ? (
          <ErrorBoundary scope="统计视图">
            <StatsView />
          </ErrorBoundary>
        ) : null}
      </main>

      {/* Card Detail Drawer (Esc to close) */}
      <ErrorBoundary scope="卡片详情抽屉">
        <CardDetailDrawer
          cardId={selectedCardId}
          onClose={() => setSelectedCardId(null)}
          onOpenCard={(cardId) => setSelectedCardId(cardId)}
          onOpenRelay={handleOpenRelay}
        />
      </ErrorBoundary>

      {/* Human Checkpoint Approval Inbox */}
      <ErrorBoundary scope="待我拍板收件箱">
        <ApprovalInboxDrawer
          open={approvalsOpen}
          onClose={() => setApprovalsOpen(false)}
          onOpenCard={(cardId) => setSelectedCardId(cardId)}
        />
      </ErrorBoundary>

      {/* Intent-to-Board Modal */}
      <ErrorBoundary scope="意图建板弹窗">
        <IntentBoardModal
          open={intentModalOpen}
          onClose={() => setIntentModalOpen(false)}
          onCreated={() => setActiveView('kanban')}
        />
      </ErrorBoundary>

      {/* BYOK Model Settings Modal */}
      <ErrorBoundary scope="BYOK 模型设置">
        <BYOKSettingsModal
          open={byokModalOpen}
          onClose={() => setByokModalOpen(false)}
          onUpdated={() => setByokVersion((v) => v + 1)}
        />
      </ErrorBoundary>

      <ToastStack />
    </div>
  );
}
