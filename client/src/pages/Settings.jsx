import { useState } from 'react';
import { changePassword, updateProfile } from '../api/auth.js';
import AppearanceCard from '../components/layout/AppearanceCard.jsx';
import CalendarLinkCard from '../components/layout/CalendarLinkCard.jsx';
import SystemStatus from '../components/layout/SystemStatus.jsx';
import Alert from '../components/ui/Alert.jsx';
import Avatar, { AVATAR_COLORS } from '../components/ui/Avatar.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import Field from '../components/ui/Field.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useForm } from '../hooks/useForm.js';
import { timeZones } from '../lib/timeZone.js';

function ProfileForm() {
  const { user, setUser } = useAuth();
  const [saved, setSaved] = useState(false);
  const form = useForm(
    { name: user.name, avatar: user.avatar ?? 'teal', timeZone: user.timeZone },
    async (values) => {
      setSaved(false);
      setUser(await updateProfile(values));
      setSaved(true);
    },
  );

  return (
    <Card as="form" onSubmit={form.handleSubmit} noValidate className="space-y-5 p-6">
      <h2 className="font-semibold">Profile</h2>
      <div className="flex items-center gap-4">
        <Avatar
          user={{ name: form.values.name || user.name, avatar: form.values.avatar }}
          className="size-14 text-lg"
        />
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Avatar colour</legend>
          <div className="flex flex-wrap gap-3">
            {Object.entries(AVATAR_COLORS).map(([color, background]) => (
              <input
                key={color}
                type="radio"
                name="avatar"
                aria-label={color}
                checked={form.values.avatar === color}
                onChange={() => form.setValue('avatar', color)}
                className={`size-7 cursor-pointer appearance-none rounded-full ring-offset-2 ring-offset-surface checked:ring-2 checked:ring-ink ${background}`}
              />
            ))}
          </div>
        </fieldset>
      </div>
      <Field label="Name" autoComplete="name" {...form.field('name')} />
      <Field label="Email" value={user.email} disabled hint="Your email cannot be changed yet." />
      <Field
        as="select"
        label="Time zone"
        hint="Decides when you are reminded about deadlines."
        {...form.field('timeZone')}
      >
        {timeZones(user.timeZone).map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll('_', ' ')}
          </option>
        ))}
      </Field>
      <Alert>{form.formError}</Alert>
      {saved && <Alert tone="success">Profile saved.</Alert>}
      <Button type="submit" busy={form.busy}>
        Save profile
      </Button>
    </Card>
  );
}

function PasswordForm() {
  const { setUser } = useAuth();
  const [saved, setSaved] = useState(false);
  const form = useForm({ currentPassword: '', newPassword: '' }, async (values, { reset }) => {
    setSaved(false);
    setUser(await changePassword(values));
    reset();
    setSaved(true);
  });

  return (
    <Card as="form" onSubmit={form.handleSubmit} noValidate className="space-y-5 p-6">
      <div>
        <h2 className="font-semibold">Password</h2>
        <p className="mt-1 text-sm text-muted">Changing it signs you out on every other device.</p>
      </div>
      <PasswordField
        label="Current password"
        autoComplete="current-password"
        {...form.field('currentPassword')}
      />
      <PasswordField
        label="New password"
        autoComplete="new-password"
        hint="At least 8 characters"
        {...form.field('newPassword')}
      />
      <Alert>{form.formError}</Alert>
      {saved && <Alert tone="success">Password changed.</Alert>}
      <Button type="submit" busy={form.busy}>
        Change password
      </Button>
    </Card>
  );
}

export default function Settings() {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Your profile, sign-in details, theme and calendar link."
      />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <ProfileForm />
          <CalendarLinkCard />
        </div>
        <div className="space-y-6">
          <PasswordForm />
          <AppearanceCard />
        </div>
      </div>
      <div className="mt-8">
        <SystemStatus />
      </div>
    </>
  );
}
