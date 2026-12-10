import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve, relative, sep } from 'node:path';
import ts from 'typescript';
const root = process.cwd();
const sourceRoots = [
  'packages/http-sdk/src',
  'apps/accounts-angular/src',
  'apps/movements-angular/src',
];
function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(resolve(directory, entry.name))
      : /\.tsx?$/.test(entry.name)
        ? [resolve(directory, entry.name)]
        : [],
  );
}
const allFiles = sourceRoots.flatMap((directory) => files(resolve(root, directory)));
const graph = new Map();
const failures = [];
for (const file of allFiles) {
  const local = relative(root, file).split(sep).join('/');
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const edges = [];
  function inspect(node) {
    let specifier;
    let typeOnly = false;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier))
        specifier = node.moduleSpecifier.text;
      typeOnly = ts.isImportDeclaration(node)
        ? node.importClause?.isTypeOnly === true
        : node.isTypeOnly;
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      specifier = node.arguments[0].text;
    if (specifier) {
      const target = specifier.startsWith('.')
        ? relative(root, resolve(dirname(file), specifier))
            .split(sep)
            .join('/')
        : specifier;
      const deny = (message) => failures.push(`${local}: ${message} (${specifier})`);
      if (local.startsWith('packages/http-sdk/src/')) {
        const optionalAreas = {
          rxjs: ['rxjs'],
          angular: ['@angular/core'],
          react: ['react'],
        };
        const area = Object.keys(optionalAreas).find((name) =>
          local.startsWith(`packages/http-sdk/src/${name}/`),
        );
        if (!specifier.startsWith('.') && !optionalAreas[area]?.includes(specifier))
          deny('External dependencies belong only to their optional SDK entry');
        if (target.startsWith('apps/') || target.startsWith('mocks/'))
          deny('SDK cannot depend on consumers');
        if (local.includes('/core/') && !target.startsWith('packages/http-sdk/src/core/'))
          deny('Core cannot depend on adapters or composition');
        for (const name of Object.keys(optionalAreas)) {
          if (
            target.startsWith(`packages/http-sdk/src/${name}/`) &&
            area !== name &&
            !(area === 'angular' && name === 'rxjs')
          )
            deny('Core, composition and optional entries preserve framework isolation');
        }
        if (specifier.startsWith('.') && !typeOnly) edges.push(target.replace(/\.js$/, '.ts'));
      } else {
        if (
          local.startsWith('apps/movements-angular/') &&
          specifier.startsWith('@frontend-platform/http-sdk/')
        )
          deny('Promise demo consumes only the framework-independent SDK entry');
        const appRoot = local.split('/').slice(0, 2).join('/') + '/';
        if (specifier.startsWith('.') && !target.startsWith(appRoot))
          deny('Application cannot import another workspace source');
        if (
          specifier.startsWith('@frontend-platform/http-sdk/') &&
          !['rxjs', 'angular', 'react'].some(
            (name) => specifier === `@frontend-platform/http-sdk/${name}`,
          )
        )
          deny('SDK internals are private');
        if (
          local.includes('/accounts/') &&
          /\.page(?:\.tsx?)?$/.test(target) &&
          !local.endsWith('accounts.routes.ts')
        )
          deny('Data/model/state cannot import a page');
        if (local.endsWith('.model.ts') && /@angular|react|http-client|api.service/.test(specifier))
          deny('Domain model must be framework/transport independent');
      }
    }
    ts.forEachChild(node, inspect);
  }
  inspect(source);
  graph.set(local, edges);
}
const visiting = new Set();
const visited = new Set();
function visit(file) {
  if (visiting.has(file)) {
    failures.push(`Runtime dependency cycle: ${[...visiting, file].join(' -> ')}`);
    return;
  }
  if (visited.has(file)) return;
  visiting.add(file);
  for (const next of graph.get(file) ?? []) visit(next);
  visiting.delete(file);
  visited.add(file);
}
for (const file of graph.keys()) visit(file);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else console.log(`Architecture boundaries OK (${allFiles.length} source files).`);
