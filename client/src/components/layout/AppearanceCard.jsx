import { setTheme, THEMES, useTheme } from '../../lib/theme.js';
import Card from '../ui/Card.jsx';

/** A small drawing of the app. `data-theme` gives it that theme's colours, whichever is in use. */
function Preview({ theme }) {
  return (
    <span
      data-theme={theme}
      aria-hidden="true"
      className="flex h-24 overflow-hidden rounded-lg border border-line bg-canvas"
    >
      <span className="w-1/4 space-y-1.5 border-r border-line bg-sidebar p-2">
        <span className="block h-2 rounded-sm bg-brand" />
        <span className="block h-2 rounded-sm bg-sidebar-raised" />
        <span className="block h-2 rounded-sm bg-sidebar-raised" />
      </span>
      <span className="flex flex-1 gap-2 p-3">
        {[0, 1].map((i) => (
          <span key={i} className="flex-1 space-y-2 rounded-md border border-line bg-surface p-2">
            <span className="block h-1.5 w-3/4 rounded-sm bg-ink" />
            <span className="block h-1.5 w-1/2 rounded-sm bg-muted" />
            <span className="block h-1.5 rounded-sm bg-brand" />
          </span>
        ))}
      </span>
    </span>
  );
}

export default function AppearanceCard() {
  const current = useTheme();
  return (
    <Card className="p-6">
      <fieldset>
        <legend className="font-semibold">Theme</legend>
        <p className="mt-1 text-sm text-muted">Saved in this browser.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {Object.entries(THEMES).map(([theme, { label, description }]) => (
            <label
              key={theme}
              className="cursor-pointer rounded-xl border border-line p-3 transition-colors hover:border-muted/60 has-checked:border-brand has-checked:ring-1 has-checked:ring-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
            >
              <Preview theme={theme} />
              <span className="mt-3 flex items-start gap-2.5">
                <input
                  type="radio"
                  name="theme"
                  value={theme}
                  checked={current === theme}
                  onChange={() => setTheme(theme)}
                  className="mt-0.5 size-4 accent-brand outline-none"
                />
                <span>
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-sm text-muted">{description}</span>
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </Card>
  );
}
