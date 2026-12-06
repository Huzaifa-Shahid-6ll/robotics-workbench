# TASK-S09 — Carry agent context and review through one real workflow

**Status:** Native agent pane and standalone tool policy implemented. Windows fixtures passed. An OpenCode task completed on the packaged host, and a subsequent fixture check verified the fix for the pane's rejected presentation. Live native acceptance after that fix is pending.  
**Requirements:** `REQ-PROD-02`, `REQ-AGENT-01`, `REQ-AGENT-02`, `REQ-AGENT-03`, `REQ-AGENT-04`, `REQ-AGENT-05`, `REQ-AGENT-06`, `REQ-UX-02`  
**Dependencies:** [S05](TASK-S05.md), [S06](TASK-S06.md), [S08](TASK-S08.md)  
**Surfaces:** WB12–WB14/WB27

**Objective and user-visible outcome:** Carry agent context and review through one real workflow.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [provider-adapter-contract](../../docs/provider-adapter-contract.md), [context-provenance-and-freshness](../../docs/context-provenance-and-freshness.md), [memory-and-session-continuity](../../docs/memory-and-session-continuity.md), [tool-catalog-and-action-policy](../../docs/tool-catalog-and-action-policy.md); [standalone design 4](../../Robotics-Standalone-Design-Pack/docs/04-end-to-end-journeys.md), [standalone design 12](../../Robotics-Standalone-Design-Pack/docs/12-agent-and-context.md), [standalone design 13](../../Robotics-Standalone-Design-Pack/docs/13-change-review-and-conflicts.md), [standalone design 18](../../Robotics-Standalone-Design-Pack/docs/18-operation-states-and-recovery.md).

**Current implementation evidence:** `apps/companion/src/agent-service.ts`, `apps/extension/src/agent-controller.ts`, `packages/agents/`, `packages/webviews/src/agent.tsx` implement existing behavior.

**Scope, expected changes and exclusions:** Standalone agent/context/review view and validated host presentation adapter; reuse provider and session services. No generic agent framework, new account service or unrestricted hardware shell claims. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Adapt bootstrap and resource URIs; reuse messages/session semantics without another runtime in native contribution. Carry bounded snapshot, draft, streaming, approval, cancellation, review, compile/receipt and restart. Exercise Codex and OpenCode supported sign-in/capability paths.

**Acceptance:** A live provider journey preserves draft and evidence across reload; both provider adapters preserve provenance/permission semantics; a provider assertion cannot manufacture an effect receipt.

**Verification (planned):** `npm test`; `npm run build`; native task/review/cancel/reconnect using existing supported accounts, recording a successful and a failed outcome; physical link only with S06 equipment.

**Data preservation and rollback:** Keep app-owned memory and approved review scoped; no secrets copied or prompt/transcript export by default.

**Implementation record:** The native pane uses the managed project binding and existing companion task journal. It exposes Codex and OpenCode readiness, an explicit model route, retained task selection, a draft scoped to the renderer session, and bounded transcript and context views. The host prepares a saved source snapshot and checks every linked operation against the companion receipt. The standalone tool bridge permits reads and a compile tied to that saved snapshot. Provider source writes and physical operations require the native host workflow. A provider proposal is structured data scoped to the original main sketch and exact saved SHA-256. Staging delegates to the S05 native review, with separate preview, editor Apply and Save.

**Execution record (Windows x64):**

```yaml
taskId: TASK-S09
requirements: [REQ-PROD-02, REQ-AGENT-01, REQ-AGENT-02, REQ-AGENT-03, REQ-AGENT-04, REQ-AGENT-05, REQ-AGENT-06, REQ-UX-02]
changedFiles:
  - apps/companion/src/agent-service.ts
  - apps/companion/src/main.ts
  - apps/companion/test/agent-service.test.ts
  - scripts/standalone/agent-panel.test.mjs
  - scripts/standalone/agent-live-smoke.mjs
  - scripts/standalone/stage.mjs
  - standalone/host/arduino.patch
  - standalone/host/robotics-agent-backend.ts
  - standalone/host/robotics-agent-panel.tsx
  - standalone/host/robotics-agent-protocol.ts
  - standalone/host/robotics-widget.tsx
  - tasks/standalone/TASK-S09.md
checks:
  - commandOrProcedure: node --test scripts/standalone/agent-panel.test.mjs
    result: passed
    evidence: artifacts/standalone/s09-agent-panel.test.log (3 fixtures, including lost admission lookup, receipt identity, and cross-sketch and stale proposal refusal)
  - commandOrProcedure: node scripts/standalone/agent-live-smoke.mjs 9331 artifacts/standalone/enabled-yOqlXV opencode openai/gpt-6.1-sol
    result: failed
    evidence: artifacts/standalone/s09-native-opencode.log and read-only inspection of the fixture's workbench-data/workbench.sqlite. The live task succeeded with an exact-hash structured proposal and no linked operations. The pane rejected the presentation before review because the validator treated context unknown strings as objects.
  - commandOrProcedure: node --test scripts/standalone/agent-panel.test.mjs
    result: passed
    evidence: artifacts/standalone/s09-agent-panel-unknowns.test.log (3 fixtures, including initial and terminal JSON round trips that retain legitimate context unknowns and refuse object entries)
  - commandOrProcedure: Read the nine retained OpenCode journal records using Node SQLite read-only mode. Project each through the corrected S09 host and validate a JSON wire round trip.
    result: passed
    evidence: artifacts/standalone/s09-retained-opencode-projection.log (9 of 9 projections accepted, including the terminal proposal and its two retained context unknowns)
  - commandOrProcedure: node_modules/.bin/esbuild.cmd apps/companion/test/agent-service.test.ts --bundle --platform=node --format=cjs --target=node24 --outfile=artifacts/standalone/s09-agent-service.test.cjs && node --test artifacts/standalone/s09-agent-service.test.cjs
    result: passed
    evidence: artifacts/standalone/s09-agent-service.test.log (21 fixtures, including standalone read-only admission, denied hardware scope, and one linked compile receipt)
  - commandOrProcedure: node artifacts/standalone/s09-tscheck.cjs
    result: passed
    evidence: artifacts/standalone/s09-tscheck.log (pinned TypeScript 5.8.2 on three native S09 roots and resolved dependencies)
  - commandOrProcedure: node --check scripts/standalone/agent-live-smoke.mjs
    result: passed
    evidence: Node exit code zero for smoke syntax; live provider and native host were not exercised by this command
  - commandOrProcedure: Run node scripts/standalone/agent-live-smoke.mjs 9331 artifacts/standalone/enabled-yOqlXV opencode openai/gpt-6.1-sol --resume.
    result: passed
    evidence: artifacts/standalone/s09-native-opencode-resume.log records actual provider proposal recovery and native diff, apply, save, Undo and reload.
  - commandOrProcedure: Run a packaged native turn with pinned Codex 0.160.1 and inspect the task and operation journal.
    result: passed
    evidence: artifacts/standalone/s09-native-pinned-codex-evidence.json records completed provider turn, provider-reported compile denial and zero linked or retained Workbench operations.
remainingGates:
  - Successful and failed live provider outcomes with a retained operation receipt where the provider permits compile
limitations:
  - Proposal review is for the original single main sketch file, with one draft per managed project and renderer session.
  - Provider permission profiles remain authoritative; for example the existing OpenCode read-only profile permits inspection tools but denies compile.
  - Fixture runs used synthetic providers and software compiler receipts. They do not verify account access, model execution or hardware.
```

### Refreshed packaged OpenCode recovery

Reopened the same disposable project and companion data directory on the package containing the corrected presentation validator. `node scripts/standalone/agent-live-smoke.mjs 9331 artifacts/standalone/enabled-yOqlXV opencode openai/gpt-6.1-sol --resume` passed. The pane recovered the actual successful OpenCode task without replay, showed zero linked operations, staged the exact-hash proposal, opened the native diff, applied it to the editor, saved and undid it, and restored the retained task after reload. [Native result](../../artifacts/standalone/s09-native-opencode-resume.log) · [Package hashes](../../artifacts/standalone/s07-package-SqA8V8/package-evidence.json)

The packaged pane also admitted a live turn using the exact Codex 0.160.1 executable and existing ChatGPT route. Codex completed and reported that its approval policy blocked the attempted compile. The retained task linked zero operations, the project journal contained zero operations, and the native pane showed no operation receipt. Source bytes matched the original fixture. The allowed compiler path remains covered by the companion fixture. [Native reconciliation](../../artifacts/standalone/s09-native-pinned-codex-reconcile.log) · [Codex evidence](../../artifacts/standalone/s09-native-pinned-codex-evidence.json)
