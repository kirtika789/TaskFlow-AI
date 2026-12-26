import { Component } from 'react';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';

/** Keeps the menu usable when a page fails, or cannot be downloaded. */
export default class PageBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Alert className="flex flex-wrap items-center justify-between gap-3">
        This page could not be shown. Check your connection and reload it.
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Reload page
        </Button>
      </Alert>
    );
  }
}
