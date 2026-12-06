# 17 — Setup, settings, and providers

Status: implementation specification. Reuse shared controls and Attio-like information organization. The product is a personal desktop tool; onboarding must not impose accounts, subscriptions, analytics consent, or cloud dependencies that are unnecessary for local Arduino work.

## First-run journey

The first screen explains the three immediate tasks: open/create a project, connect/configure a board, and optionally configure an agent. Users may skip agent setup and use native Arduino workflows. Setup checks run visibly with per-item states: checking, available, missing, incompatible, failed, or not checked. A successful check identifies the discovered executable or resource and measured version where available.

Group results into Required for selected task and Optional tools. Do not overwhelm users with every possible CAD/provider integration. Choosing a capability reveals its prerequisites. Installation actions show destination and actual progress; they must not silently alter unrelated system tools or global preferences.

## Tool configuration

The tools table contains capability, executable/path, detected version, health, and last check. Details expose configuration, test action, logs, and removal/reset behavior. A Test connection action reports exactly what it tested. Executable presence does not prove authentication, board access, or successful operation.

Paths support spaces and non-ASCII characters. Picker controls coexist with editable text. Errors identify the failing field and preserve entered values. Detect automatically is helpful but never overwrites a deliberate custom path without an explicit action. Changes that require restart are clearly labeled and applied consistently.

## Provider setup

Separate provider configuration from active session selection. Distinguish local CLI authentication, API credentials, and any supported account-based authorization. Existing subscriptions are used only through supported interfaces; subscription ownership must not be represented as automatic API credit availability.

Credential fields are masked, support replace/remove, and do not re-display stored secrets. Diagnostic logs redact secrets and authorization headers. Connection tests disclose whether they make a network request or potentially billable inference. A saved configuration can be valid syntactically while its authentication remains unverified; show both facts.

The provider detail view includes executable/model configuration where applicable, availability, last error, and a link to relevant setup instructions. Model lists can be stale or unavailable; preserve user-entered supported identifiers rather than inventing provider capabilities.

## Preferences architecture

Use searchable settings grouped into Appearance, Editor, Hardware, Agent, Experiments, Tools, Keyboard, and Recovery. Appearance includes light/dark/system theme, density, text size, and reduced motion. Preserve native editor settings and shortcut conventions. Show settings scope—application, workspace, or session—next to controls where ambiguity matters.

Immediate settings such as theme can apply live. Risky or restart-dependent settings use explicit Apply with dirty-state indication. Reset shows the scope and affected setting. Exporting diagnostic configuration excludes secrets by default. Configuration import previews changes and validates paths for the current machine.

## States and interruption

Support no internet, package download interrupted, permission denied, executable incompatible, authentication expired, provider unavailable, and device access denied. Resume setup from completed checks without claiming a previously successful check is still current. Store the last result and timestamp, then recheck when needed. Users must be able to continue with unaffected capabilities.

On the small display, setup uses one primary step with optional expandable detail. Avoid a tall modal that hides its actions behind the virtual viewport. Validation messages occupy predictable space and do not erase typed values. Every form field has a persistent label.

## Acceptance criteria

- A new user can open a sketch and compile without configuring an AI provider.
- Missing optional CAD tools do not block code workflows.
- Custom paths survive failed validation and app restart.
- Stored credentials never appear in normal UI, exported configuration, or logs.
- A provider connection test differentiates executable, authentication, and inference availability.
- Theme and reduced-motion choices apply consistently across native and custom surfaces.
- Settings remain usable at the target screen size and increased text scaling.
- Interrupted installation exposes honest recovery actions and preserves completed setup.
