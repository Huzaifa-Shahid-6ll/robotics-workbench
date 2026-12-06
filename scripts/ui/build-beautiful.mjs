import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { build } from 'esbuild';

export async function buildBeautiful({ catalog = false } = {}) {
  const source = resolve('packages/webviews/src/ui/beautiful');
  const result = await postcss([tailwindcss({ base: source, optimize: false })]).process(await readFile(join(source, 'foundation.css'), 'utf8'), { from: join(source, 'foundation.css') });
  const css = result.root;
  // Utilities must retain priority over existing unlayered host control styles.
  css.walkAtRules('layer', rule => { if (rule.nodes) rule.replaceWith(...rule.nodes); else rule.remove(); });
  css.walkRules(rule => {
    rule.selectors = rule.selectors.map(selector => {
      if (selector === 'html' || selector === 'body') return ':scope';
      return selector.replace(/:root|:host\b/g, ':scope').replace(/\.dark(?=[\s,)>+~:]|$)/g, ':scope.dark');
    });
  });
  css.walkAtRules('keyframes', rule => {
    if (rule.params.startsWith('bui-')) return;
    const name = rule.params;
    rule.params = 'bui-' + name;
    css.walkDecls(declaration => {
      if (declaration.prop.includes('animation') || declaration.prop.startsWith('--animate-')) declaration.value = declaration.value.replace(new RegExp(`(?<![\\w-])${name}(?![\\w-])`, 'g'), 'bui-' + name);
    });
  });
  const output = postcss.root();
  css.walkAtRules(/^(property|keyframes)$/, rule => { output.append(rule.clone()); rule.remove(); });
  const scope = postcss.atRule({ name: 'scope', params: '(.beautiful-ui)' });
  scope.append(...css.nodes);
  output.append(scope);
  await writeFile(join(source, 'compiled.css'), '/*! Beautiful UI — MIT, Copyright (c) 2026 Shane Levine. See LICENSE. */\n' + output.toString());
  if (catalog) {
    const target = resolve('artifacts/beautiful-ui');
    await mkdir(target, { recursive: true });
    const bundle = await build({ entryPoints: [join(source, 'catalog.tsx')], bundle: true, platform: 'browser', target: 'es2022', format: 'iife', minify: true, metafile: true, outfile: join(target, 'catalog.js'), define: { 'process.env.NODE_ENV': '"production"' } });
    const packages = new Set(Object.keys(bundle.metafile.inputs).map(path => path.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean));
    let notices = 'Beautiful UI — https://github.com/slev12397/beautiful-ui/tree/44a274e598395ab61e7c96c26fda2758780253b7\n' + await readFile(join(source, 'LICENSE'), 'utf8');
    for (const path of [...packages, 'node_modules/shadow-plugin']) {
      const pkg = JSON.parse(await readFile(join(path, 'package.json'), 'utf8'));
      let license;
      for (const name of ['LICENSE', 'LICENSE.txt', 'LICENSE.md', 'license', 'license.txt']) {
        try { license = await readFile(join(path, name), 'utf8'); break; } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      if (!license) throw Error(`Missing bundled license for ${pkg.name}`);
      notices += `\n\n${pkg.name}@${pkg.version}\n${license}`;
    }
    await writeFile(join(target, 'THIRD-PARTY-NOTICES.txt'), notices);
    await writeFile(join(target, 'catalog-inputs.json'), JSON.stringify(bundle.metafile, null, 2));
    await copyFile(join(source, 'agent-desktop.webp'), join(target, 'agent-desktop.webp'));
    await writeFile(join(target, 'index.html'), '<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Robotics Workbench · Beautiful UI</title><link rel="stylesheet" href="catalog.css"></head><body><div id="root"></div><script src="catalog.js"></script></body></html>');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await buildBeautiful({ catalog: true });
