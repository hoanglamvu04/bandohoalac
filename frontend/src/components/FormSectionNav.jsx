// In-page shortcuts, not a multi-step submission workflow.
export default function FormSectionNav({ sections }) {
  function jump(id) {
    const target = document.getElementById(id);
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  return <nav className="hm-form-step-links" aria-label="Các phần biểu mẫu">
    {sections.map(([id,label], index) =>
      <button type="button" key={id} onClick={() => jump(id)}>
        <span aria-hidden="true">{index + 1}</span>{label}
      </button>)}
  </nav>;
}
