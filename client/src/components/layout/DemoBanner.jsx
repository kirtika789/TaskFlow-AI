import { useState } from 'react';
import { getErrorMessage } from '../../api/client.js';
import { useAuth } from '../../hooks/useAuth.js';

export default function DemoBanner() {
  const { logout } = useAuth();
  const [error, setError] = useState(null);
  const signUp = async () => {
    try {
      await logout();
      // A full page load, because signing out makes the route guard redirect to the login page.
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
