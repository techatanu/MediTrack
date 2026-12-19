import { Component } from 'react';
import { reportError } from '../utils/reportError';

/** Shows a way out if a screen crashes, instead of a blank page. */
class ErrorBoundary extends Component {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(error) {
    reportError(error);
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main className="crash" role="alert">
        <h1>Something went wrong</h1>
        <p>Your records are safe. Please open MediTrack again.</p>
        {/* A full reload on purpose: the app's own navigation may be what broke. */}
        <p><a href="/dashboard">Open MediTrack</a></p>
      </main>
    );
  }
}

export default ErrorBoundary;
