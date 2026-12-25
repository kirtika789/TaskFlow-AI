/** Options for a select, from a map such as PRIORITIES. */
export default function OptionList({ from }) {
  return Object.entries(from).map(([value, { label }]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}
