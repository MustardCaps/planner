import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

interface Props {
  children: ReactNode;
}
interface State {
  failed: boolean;
}

class Boundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  // Console only: no telemetry, and never a stack trace on screen.
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="rounded border border-red-200 bg-red-50 p-6">
        <h1 className="text-lg font-semibold text-red-900">Something went wrong on this page</h1>
        <p className="mt-1 text-red-800">Your saved work is safe. Reloading usually fixes it.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-3 rounded bg-red-700 px-3 py-2 text-white"
        >
          Reload
        </button>
      </div>
    );
  }
}

/** Catches a crash in any page and shows a message instead of a blank screen. Resets when the route changes. */
export function ErrorBoundary({ children }: Props) {
  const { pathname } = useLocation();
  return <Boundary key={pathname}>{children}</Boundary>;
}
