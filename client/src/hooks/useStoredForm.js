import { useState } from 'react';
import { useForm } from './useForm.js';

/**
 * A form for editing something other people may change at the same time. Their changes appear in
 * the fields this person has not touched, and only touched fields are saved, so neither side
 * undoes the other.
 *
 * @param stored current saved values, as form strings
 * @param save receives only the changed fields. Not called when nothing changed.
 */
export function useStoredForm(stored, save) {
  const [baseline, setBaseline] = useState(stored);
  const form = useForm(stored, async (values) => {
    const changes = Object.fromEntries(
      Object.entries(values).filter(([name, value]) => value !== stored[name]),
    );
    if (Object.keys(changes).length > 0) await save(changes);
  });

  // Adjusted while rendering, as React recommends, so outdated values are never shown.
  if (Object.keys(stored).some((name) => stored[name] !== baseline[name])) {
    setBaseline(stored);
    form.setValues((values) =>
      Object.fromEntries(
        Object.entries(values).map(([name, value]) => [
          name,
          value === baseline[name] ? stored[name] : value,
        ]),
      ),
    );
  }
  return form;
}
