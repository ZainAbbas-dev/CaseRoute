export default function FieldLabel({ children, required = true }) {
  return <span>{children}{required && <span className="required-marker" aria-hidden="true" />}</span>;
}
