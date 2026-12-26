import { useState } from 'react';
import { getErrorMessage, getFieldErrors } from '../api/client.js';

/** Form state with API validation errors shown next to the matching fields. */
export function useForm(initial, onSubmit) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);

  const setValue = (name, value) => {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const field = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event) => setValue(name, event.target.value),
  });

  const reset = () => setValues(initial);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      await onSubmit(values, { reset });
    } catch (error) {
      const fields = getFieldErrors(error);
      const matched = Object.keys(fields).some((name) => name in values);
      setErrors(fields);
      if (!matched) setFormError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return {
    values,
    field,
    setValue,
    setValues,
    handleSubmit,
    formError,
    busy,
    reset,
  };
}
