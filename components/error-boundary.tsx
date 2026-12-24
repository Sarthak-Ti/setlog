import { Component, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
/** A crash shows a way back instead of a blank page. Saved data is not touched. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="app">
        <div className="empty" role="alert">
          <h2>Setlog hit a problem</h2>
          <p>Your saved workouts are still on this device. Reload to pick up where you left off.</p>
          <Button className="mt-6" onClick={() => location.reload()}>
            Reload
          </Button>
        </div>
      </main>
    ) : (
      this.props.children
    );
  }
}
