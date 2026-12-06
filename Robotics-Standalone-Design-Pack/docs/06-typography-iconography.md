# 06 — Typography and iconography

Status: approved visual direction; font asset availability, licenses, and host integration must be checked before packaging.

## Font roles

Use IBM Plex Sans for new interface text and IBM Plex Mono for code-like technical values. Provide system fallbacks. Preserve the host editor's configurable font family and size; the application theme must not override a user's coding preference.

Body copy is 14 px with approximately 1.45 line height. Secondary metadata is 12–13 px and must remain readable. Workspace headings are 18–20 px with medium or semibold weight. Use sentence case for commands and labels. All-caps labels are limited to short conventional technical terms such as PWM, I²C, and UART; avoid letter-spaced uppercase navigation.

Technical quantities use tabular numerals where available. Display units adjacent to values, with a separating space where conventional: `12.4 V`, `9600 baud`, `38 ms`. Precision follows evidence rather than decorative consistency. Unknown values use a labeled unknown state, not zero.

## Text behavior

Long filenames, board names, paths, and component labels are expected fixtures. Ellipsis requires access to the full value through an accessible tooltip, inspector, or copy action. Preserve distinguishing filename suffixes and relevant path segments where possible. Do not put essential diagnostics exclusively in hover text.

Paragraphs should have reasonable reading width inside a wider workspace. Code and logs can scroll horizontally where preserving columns is necessary. Tool outputs retain line breaks and monospace alignment. Search results highlight matches without making nonmatched text illegible.

## Icon system

Lucide is the primary general-purpose icon family for new surfaces. Use consistent stroke treatment and optical size, normally 16 px within compact controls and 20 px for larger navigation. Native host icons may remain where replacement would disrupt behavior or require fragile overrides. Custom SVG symbols cover boards, connectors, pins, and electrical concepts that general-purpose icons cannot express accurately.

Every icon-only actionable control has an accessible name and a discoverable tooltip. Reuse the same icon and label for the same command across toolbar, menu, and palette. Different commands must not share an ambiguous generic sparkle icon. AI branding must not obscure actual function.

## Domain symbol registry

Each custom technical symbol records identifier, meaning, viewBox, stroke rules, label requirements, orientation behavior, and source/provenance. Distinguish a pin, connector, component, physical board, and software target. Symbol appearance cannot imply electrical compatibility. Wire junction markers and crossings need explicitly different shapes.

## Acceptance criteria

- Four representative screens share the same type-role mapping.
- No essential label is reduced below the minimum readable scale to fit a layout.
- Increased UI scaling preserves access to actions and values.
- All icon-only buttons expose meaningful accessible names.
- A command has consistent icon/wording wherever it appears.
- Font loading failure produces a usable local fallback without major clipping.
- Custom hardware SVGs remain legible in both themes and at normal zoom.
- License notices for bundled fonts and icons are included in the release process.
