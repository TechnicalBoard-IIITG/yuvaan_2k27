import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import ts from 'typescript';
import { literal } from '../read-fixture.mjs';

export async function renderFixtures(dir, files) {
  // Desktop creates two chains even when fewer than six events are published.
  const layout = join(dir, 'components/events/layoutGenerator.ts');
  const source = await readFile(layout, 'utf8');
  const tail = '...chains.map((c) => c.cards[c.cards.length - 1].restY + cardH / 2 + 350)';
  if (source.split(tail).length !== 2) throw new Error('Review event canvas height calculation');
  await writeFile(layout, source.replace(tail, 'cardH, ...chains.flatMap(c => c.cards.slice(-1).map(card => card.restY + cardH / 2 + 350))'));
  for (const [file, values] of Object.entries(files)) {
    const path = join(dir, file);
    let text = await readFile(path, 'utf8');
    const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const edits = [];
    for (const [name, value] of Object.entries(values)) {
      const matches = ast.statements.filter(ts.isVariableStatement)
        .flatMap(s => [...s.declarationList.declarations]).filter(d => d.name.getText() === name);
      if (matches.length !== 1) throw new Error('Missing or ambiguous fixture: ' + file + ' ' + name);
      let node = matches[0].initializer;
      if (node && ts.isAsExpression(node)) node = node.expression;
      const set = value instanceof Set;
      if (set) {
        if (!node || !ts.isNewExpression(node) || node.expression.getText() !== 'Set' || node.arguments?.length !== 1) {
          throw new Error('Expected a Set initializer: ' + file + ' ' + name);
        }
        node = node.arguments[0];
      }
      if (!node || !(set || Array.isArray(value) ? ts.isArrayLiteralExpression(node) : ts.isObjectLiteralExpression(node))) {
        throw new Error('Unexpected initializer: ' + file + ' ' + name);
      }
      literal(node);
      edits.push([node.getStart(), node.end, JSON.stringify(set ? [...value] : value, null, 2)]);
    }
    for (const [start, end, replacement] of edits.sort((a, b) => b[0] - a[0])) {
      text = text.slice(0, start) + replacement + text.slice(end);
    }
    await writeFile(path, text);
  }
}
