import { Component, ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}
interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error("[ErrorBoundary caught an error]:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: undefined });
  };

  handleGoDashboard = () => {
    const role = sessionStorage.getItem("wmd_user_role") || localStorage.getItem("wmd_role");
    const isDistributor = !!localStorage.getItem("wmd_dist_token") || role === "distributor";
    const isAdmin = role === "admin" || window.location.pathname.startsWith("/admin");
    const target = isAdmin
      ? "/admin/dashboard"
      : isDistributor
      ? "/distributor/dashboard"
      : "/user/dashboard";
    window.location.href = target;
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 gap-4 bg-[#f8fbff] text-slate-800">
        <div className="text-5xl">⚠️</div>
        <h1 className="text-xl font-bold">Something went wrong</h1>
        <p className="text-slate-500 text-sm text-center max-w-md">
          An unexpected error occurred while loading this page. You can refresh, retry, or navigate back to your dashboard.
        </p>
        {this.state.error && (
          <details className="text-left text-xs bg-red-50 border border-red-200 text-red-900 p-4 rounded-lg mt-2 max-w-xl overflow-auto w-full cursor-pointer">
            <summary className="font-semibold text-red-700 select-none">Technical Details (Click to expand)</summary>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
              {this.state.error.message}
              {"\n"}
              {this.state.error.stack}
            </pre>
          </details>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm"
          >
            Refresh Page
          </button>
          <button
            type="button"
            onClick={this.handleReset}
            className="px-5 py-2.5 bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-sm font-semibold hover:bg-slate-200 transition-colors"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={this.handleGoDashboard}
            className="px-5 py-2.5 bg-slate-800 text-white rounded-lg text-sm font-semibold hover:bg-slate-900 transition-colors"
          >
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }
}

