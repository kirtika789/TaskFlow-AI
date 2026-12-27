// Applies the saved theme before the page is drawn, so it never flashes the other one.
// A separate file because the content security policy blocks inline scripts.
try {
  if (localStorage.getItem('taskflow-theme') === 'emerald') {
    document.documentElement.dataset.theme = 'emerald';
  }
} catch {
  // Storage is blocked: the light theme is used.
}
