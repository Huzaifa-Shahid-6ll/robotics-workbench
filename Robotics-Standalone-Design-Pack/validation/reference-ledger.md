# Evidence and reference ledger

This pack combines user-approved design references and proposed implementation contracts. Screens were inspected in the preceding reference-selection work; they are not original UI assets and are not bundled. User approval covers the pattern mapping and subsequent theme proposal. Screenshots demonstrate composition, not all interaction behavior.

| Reference | Source | Contribution |
|---|---|---|
| Linear | https://refero.design/pages/284e6293-0cae-4458-b082-846ca1220d5a | Restrained shell hierarchy |
| Cursor | https://refero.design/pages/acc9b60c-b2b4-4126-ad0f-82361e37a027 | Agent sessions; this reference is not its full editor |
| Factory | https://refero.design/pages/beb6c1d6-a0fe-4d8c-9761-e1b321183102 | Inspectable context and grouped activity |
| Attio | https://refero.design/pages/361d1d78-a133-43a7-b1ca-52a9ee163e15 | Tables, filters, record details |
| n8n | https://refero.design/pages/bc1e065f-1c09-4748-9ffb-fc04bffbd6d9 | Connection editing and contextual configuration |
| GitHub | https://refero.design/pages/4b64c360-ee73-4c4e-91e2-1c7a9b923f8b | Changed-file navigation and review |
| Weights & Biases | https://refero.design/pages/1141e627-682d-4219-a1bd-9efc6e15fcee | Run results and associated configuration |
| Spline | https://refero.design/pages/d73f2952-65c8-4b43-9416-31c8f9121103 | Canvas composition and inspectors |

## Primary technical references checked during design discussion
- Theia widgets: https://theia-ide.org/docs/widgets/ — host shared React integration; pinned baseline compatibility still requires testing.
- Radix introduction/accessibility: https://www.radix-ui.com/primitives/docs/overview/introduction and https://www.radix-ui.com/primitives/docs/overview/accessibility — low-level UI primitives and interaction support, not automatic application accessibility certification.
- shadcn introduction: https://ui.shadcn.com/docs — editable component distribution; not a mandate to use stock appearance.
- TanStack Table overview: https://tanstack.com/table/latest/docs/overview — headless table rendering; select compatible version during implementation.
- React Flow accessibility: https://reactflow.dev/learn/advanced-use/accessibility — keyboard and label support; custom electrical semantics remain ours.
- Lucide: https://github.com/lucide-icons/lucide — icon sources and ISC license; retain notices.
- uPlot: https://github.com/leeoniya/uPlot — time-series candidate; upstream benchmarks do not establish app performance.
- Motion reduced motion: https://motion.dev/docs/react-use-reduced-motion and https://motion.dev/docs/react-motion-config — optional runtime support.

## Evidence limits
No production hardware, Windows packaged runtime, native screen reader, installed host dependency compatibility or repository regression suite was exercised to create this design pack. Any preview checks are recorded separately. Exact colors and dimensions are original proposals approved by the user, not measurements claimed extracted from Refero. Mockups and prototype controls use fixtures only. Asset production is a specified backlog; no mascot or third-party product brand copying is authorized by this pack.
