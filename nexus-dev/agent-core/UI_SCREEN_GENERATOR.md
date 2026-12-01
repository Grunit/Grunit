# UI screen generator

Deterministic generator for small web and Android XML screen proposals.

## Usage

```js
import {generateUiScreen} from "./ui-screen-generator.js";
const proposal = generateUiScreen({
  platform: "web", // or "android"
  screenId: "account-home",
  title: "Account",
  description: "Manage your profile",
  actionLabel: "Continue"
});
```

- Web emits an HTML fragment, scoped CSS, and a small accessible click handler.
- Android emits one XML layout under app/src/main/res/layout. It does not modify an Activity or wire navigation.
- All outputs are create-only proposals. Existing files must not be overwritten.
- Callers must validate with the pipeline contract and quality gate, then request explicit workspace approval before applying.
- No network access, dependency installation, or code execution occurs.
- This is deterministic scaffolding, not a visual preview or proof of compilation.
