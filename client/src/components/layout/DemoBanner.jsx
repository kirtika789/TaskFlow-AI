import { useState } from 'react';
import { logout } from '../../api/auth.js';
import { getErrorMessage } from '../../api/client.js';

export default function DemoBanner() {
  const [error, setError] = useState(null);
  const signUp = async () => {
    try {
      await logout();
      // Loads a new page without telling the app first, or it would go to the login page instead.
      window.location.assign('/register');
    } catch (failure) {
      setError(getErrorMessage(failure));
    }
  };
  return (
    <div className="border-b border-line bg-brand-soft px-4 py-2 text-center text-sm sm:px-6">
      You are using a demo with sample data. Only you can see it, and it is deleted after 24 hours
      or lost when you sign out.{' '}
      <button type="button" onClick={signUp} className="font-medium text-brand underline">
        Create your own account
      </button>
      {error && (
        <span role="alert" className="block text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
