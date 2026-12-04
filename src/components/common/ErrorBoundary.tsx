import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  scope?: string;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || '组件渲染发生异常',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep silent in console.error for graceful boundary recovery while exposing state in UI
    void error;
    void info;
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.compact) {
        return (
          <div className="card-v2 rounded-[11px] p-3 text-[12px] text-[#52525B]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[#BE123C] font-medium">
                <AlertTriangle size={13} strokeWidth={1.5} />
                {this.props.scope ?? '卡片'}渲染异常
              </span>
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-1 rounded-md bg-black/[0.045] px-2 py-0.5 text-[11px] hover:bg-black/[0.08]"
              >
                <RotateCcw size={11} strokeWidth={1.5} />
                重试
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[#8E8E9A] truncate">{this.state.message}</p>
          </div>
        );
      }

      return (
        <div className="flex h-full min-h-[280px] items-center justify-center p-8">
          <div className="card-v2 max-w-md rounded-[16px] p-6 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[rgba(225,29,72,0.09)] text-[#BE123C]">
              <AlertTriangle size={18} strokeWidth={1.5} />
            </div>
            <h3 className="text-[15px] font-semibold text-[#18181B]">
              {this.props.scope ?? '当前视图'}已触发 ErrorBoundary 保护
            </h3>
            <p className="mt-1.5 text-[12.5px] text-[#52525B]">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-4 inline-flex items-center gap-1.5 rounded-[8px] bg-[#1F2329] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#323741]"
            >
              <RotateCcw size={13} strokeWidth={1.5} />
              恢复视图
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
