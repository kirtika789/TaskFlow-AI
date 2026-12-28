/** Demo accounts are recognised by this address. No one can sign up with it. */
export const DEMO_DOMAIN = '@demo.taskflow.invalid';

export const isDemo = ({ email }) => email.endsWith(DEMO_DOMAIN);

/**
 * All visitors share one demo, so nobody may remove its data, rename the guest, or connect it to
 * real accounts through teams and invitations.
 */
export const isRefusedInDemo = ({ method, originalUrl }) =>
  method === 'DELETE' ||
  (method !== 'GET' && /^\/api\/(teams|invitations|auth\/me)\b/i.test(originalUrl));
