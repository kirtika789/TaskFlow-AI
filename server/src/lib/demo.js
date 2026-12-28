/** Demo accounts are recognised by this address. No one can sign up with it. */
export const DEMO_DOMAIN = '@demo.taskflow.invalid';

export const isDemo = ({ email }) => email.endsWith(DEMO_DOMAIN);
