// Lets Node's built-in test runner load the app's TypeScript: "@/x" and extensionless imports.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const src = new URL('../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith('@/')
      ? new URL(specifier.slice(2), src)
      : specifier.startsWith('.') && context.parentURL
        ? new URL(specifier, context.parentURL)
        : null;
    if (local && !existsSync(fileURLToPath(local))) {
      const ts = new URL(`${local.href}.ts`);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, context);
    }
    return next(local ? local.href : specifier, context);
  },
});
