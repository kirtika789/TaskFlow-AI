export const AVATAR_COLORS = {
  teal: 'bg-teal-700',
  sky: 'bg-sky-700',
  violet: 'bg-violet-700',
  rose: 'bg-rose-700',
  amber: 'bg-amber-700',
  slate: 'bg-slate-600',
};

const initials = (name) => {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : [words[0]];
  return letters.map((word) => [...word][0]?.toUpperCase()).join('');
};

export default function Avatar({ user, className = 'size-9 text-xs' }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-white ${
        AVATAR_COLORS[user.avatar] ?? AVATAR_COLORS.teal
      } ${className}`}
    >
      {initials(user.name)}
    </span>
  );
}
