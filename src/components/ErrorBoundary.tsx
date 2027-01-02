import React from 'react';

const isChunkLoadError = (error: Error | null) =>
  !!error &&
  (error.name === 'ChunkLoadError' ||
    /chunk|loading.*failed|dynamically imported module|importing a module script failed|failed to fetch/i.test(error.message || ''));

/** Catches render and lazy-chunk load errors so one broken route or tool does not blank the app. */
export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode; moduleName?: string },
  { error: Error | null; resetKey: number; retryCount: number }
> {
  state = { error: null as Error | null, resetKey: 0, retryCount: 0 };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('App error:', error); }

  handleReloadModule = () => {
    if (isChunkLoadError(this.state.error) || this.state.retryCount >= 1) {
      window.location.reload();
      return;
    }
    this.setState((s) => ({ error: null, resetKey: s.resetKey + 1, retryCount: s.retryCount + 1 }));
  };

  render() {
    if (!this.state.error) {
      return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
    }
    return (
      <div role="alert" data-testid="error-boundary" className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="display text-4xl sm:text-5xl">Something broke{this.props.moduleName ? ` in ${this.props.moduleName}` : ''}.</h1>
        <p className="mt-4 text-sm text-muted-foreground">Your data is safe in this browser. The error was: <code className="break-words">{this.state.error.message}</code></p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            data-testid="reload-module"
            className="min-h-11 cursor-pointer rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
            onClick={this.handleReloadModule}
          >
            Reload Module
          </button>
          <button
            type="button"
            className="min-h-11 cursor-pointer rounded-full border border-border px-5 py-2 text-sm"
            onClick={() => { this.setState({ error: null }); window.location.reload(); }}
          >
            Reload Page
          </button>
          <a className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border px-5 py-2 text-sm" href="/">Back to Home</a>
          <a className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-border px-5 py-2 text-sm" href="/feedback">Report it</a>
        </div>
      </div>
    );
  }
}
