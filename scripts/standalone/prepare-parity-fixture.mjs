import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const artifacts = fileURLToPath(new URL('../../artifacts/standalone/', import.meta.url));
const files = {
  'ParityProbe.ino': '#include "probe.h"\n\nvoid setup() {\n  volatile int result = parityValue() + secondaryValue();\n  (void)result;\n}\n\nvoid loop() {}\n',
  'Secondary.ino': 'int secondaryValue() { return 2; }\n',
  'probe.h': '#pragma once\n\nint parityValue();\n',
  'probe.cpp': '#include "probe.h"\n#include "src/nested/value.h"\n\nint parityValue() { return nestedValue(); }\n',
  'src/nested/value.h': '#pragma once\n\nint nestedValue();\n',
  'src/nested/value.cpp': '#include "value.h"\n\nint nestedValue() { return 40; }\n',
  'data/fixture.txt': 'TASK-S07 data sentinel. Never upload this fixture.\n',
};
export function prepareParityFixture(sketchbook) {
  const root = join(sketchbook, 'ParityProbe');
  for (const [path, contents] of Object.entries(files)) {
    const destination = join(root, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, contents, { flag: 'wx' });
  }
  return root;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  mkdirSync(artifacts, { recursive: true });
  console.log(join(prepareParityFixture(mkdtempSync(join(artifacts, 's07-parity-'))), 'ParityProbe.ino'));
}
