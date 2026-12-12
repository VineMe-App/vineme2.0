// apps/web uses a newer React than the mobile app, whose copy sits in the repo
// root node_modules. Libraries hoisted to the root (e.g. @base-ui, recharts)
// would otherwise load the root copy, giving two Reacts and broken hooks.
// Send every `react` / `react-dom` import in the test run to apps/web's copy.
import Module from 'node:module';
import path from 'node:path';

const webRoot = path.dirname(new URL(import.meta.url).pathname);
const PINNED = /^react(-dom)?(\/.*)?$/;

type Resolve = (request: string, parent: unknown, ...rest: unknown[]) => string;
const mod = Module as unknown as {
  _resolveFilename: Resolve;
  _nodeModulePaths: (dir: string) => string[];
};
const webParent = {
  id: path.join(webRoot, 'package.json'),
  filename: path.join(webRoot, 'package.json'),
  paths: mod._nodeModulePaths(webRoot),
};
const original = mod._resolveFilename;
mod._resolveFilename = function (request, parent, ...rest) {
  return original.call(
    this,
    request,
    PINNED.test(request) ? webParent : parent,
    ...rest
  );
};
