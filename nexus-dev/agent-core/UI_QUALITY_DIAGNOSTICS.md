# UI quality diagnostics

Offline advisory checks for HTML, JSX, TSX, Vue, and Svelte source:
- images missing an `alt` attribute;
- form controls without a detectable `aria-label`, `aria-labelledby`, or associated `label for`;
- clickable `div`/`span` elements without both a role and keyboard focus target;
- buttons without detectable text, ARIA name, or title.

The analyzer is deliberately bounded and regex-based. It cannot see component runtime output, translations, dynamically supplied labels, or full accessibility semantics. It is not a substitute for axe, Android Accessibility Scanner, TalkBack/VoiceOver, keyboard navigation, or manual review.
