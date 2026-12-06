# TASK-S01 — Freeze and verify the VS Code fallback

**Status:** Complete (baseline preservation and fresh software regression).  
**Requirements:** `REQ-PROD-01`, `REQ-ARCH-06`  
**Dependencies:** None; requires access to the current workspace and installed test tools.  
**Surfaces:** —

**Objective and user-visible outcome:** Freeze and verify the VS Code fallback.

**Specifications:** [Migration plan](../../Robotics-Standalone-Migration-Plan.md), [repository audit](../../Robotics-Repository-Migration-Audit.md), [implementation-plan-and-task-packets](../../docs/implementation-plan-and-task-packets.md), [testing-and-requirement-traceability](../../docs/testing-and-requirement-traceability.md); [standalone design 20](../../Robotics-Standalone-Design-Pack/docs/20-visual-qa-and-agent-handoff.md).

**Current implementation evidence:** `package.json`, `package-lock.json`, `tasks/task-index.json`, `verification/task-12.json` and the local VSIX distinguish source, dependency identity and prior release evidence.

**Scope, expected changes and exclusions:** Only this packet and its baseline evidence; read the root scripts and existing task records. Do not rebuild over the historical VSIX or alter extension implementation. Paths introduced by this task are proposals; named baseline paths are inspection or reuse points unless listed as write scope.

**Implementation steps:** Record HEAD, dirty paths, lock/VSIX hashes, tools and evidence provenance. Run fresh checks on the present tree and distinguish them from the historical package. Amend D08 to authorize the isolated spike.

**Acceptance:** A reader can identify and resume the original VS Code product; prior tasks/records are byte-preserved and fresh outcomes are recorded.

**Verification (planned):** `npm run check`; `npm test`; `git status --porcelain=v1 -- tasks`; check archived VSIX identity without installing over the user profile. No hardware required.

**Data preservation and rollback:** Keep the dirty UI edits and old package intact; return to the original VS Code environment by closing the isolated desktop host.

**Completion record (2026-11-07, Windows x64):**

```yaml
taskId: TASK-S01
requirements: [REQ-PROD-01, REQ-ARCH-06]
changedFiles: [AGENTS.md, 00-START-HERE.md, docs/architecture-decisions.md, tasks/standalone/TASK-S01.md]
checks:
  - commandOrProcedure: git rev-parse HEAD
    result: passed
    evidence: 67f4a892e5601aabf66d2871e55cb013b8cd48eb, codex/task-12-release, with pre-existing UI edits
  - commandOrProcedure: npm run check
    result: passed
    evidence: Node 24.18.0 and npm 11.16.0; type check, 13 tests and evidence integrity passed; exit 0
  - commandOrProcedure: npm test
    result: passed
    evidence: workbench build and root regression suite; exit 0, run on the existing dirty tree before standalone implementation
  - commandOrProcedure: npm run test:host
    result: failed
    evidence: VS Code development test runner returned exit 1 in the trusted lane; local artifacts/standalone/vscode-host.log and artifacts/development-trusted.log
  - commandOrProcedure: node scripts/test-host.mjs
    result: passed
    evidence: Retry on the already rebuilt outputs after desktop tests shut down and memory recovered; trusted and restricted development lanes both passed, with companion exit observed in artifacts/standalone/vscode-host-retry.log
  - commandOrProcedure: git status --porcelain=v1 -- tasks
    result: passed
    evidence: legacy task paths clean at inspection; additions are confined to tasks/standalone/
  - commandOrProcedure: Get-FileHash artifacts/robotics-workbench-0.1.0.vsix, package-lock.json -Algorithm SHA256
    result: passed
    evidence: historical VSIX 3ee722655def6508c21f3fa53390a80c14776d466ef73f057f6d543e1860fabf; lockfile 18fffd7e88cefb958952791303d58d84b7a15c8586dadd51c74e77e2e4f3284f
remainingGates: []
limitations:
  - Historical VSIX was identified without reinstalling it. Fresh software tests do not establish new VSIX, provider, or hardware evidence.
  - The original VS Code host attempt failed. The retry passed both native development lanes. The retry did not rerun packaged VSIX, provider, or hardware checks.
  - Prior TASK-11 and TASK-12 limitations remain in their original records.
```
