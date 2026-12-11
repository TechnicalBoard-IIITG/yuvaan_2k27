import { readFileSync } from 'node:fs';
import ts from 'typescript';

const frontend = new URL('../../frontend/', import.meta.url);

// Read literal data only. Page modules import React, CSS and browser-only components.
export function literal(node) {
  if (ts.isNewExpression(node) && node.expression.getText() === 'Set' &&
      node.arguments?.length === 1 && ts.isArrayLiteralExpression(node.arguments[0])) {
    return new Set(literal(node.arguments[0]));
  }
  if (ts.isAsExpression(node)) return literal(node.expression);
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isObjectLiteralExpression(node)) {
    return Object.fromEntries(node.properties.map(property => {
      if (!ts.isPropertyAssignment(property) || !('text' in property.name)) {
        throw new Error('Expected a literal fixture property: ' + property.getText());
      }
      return [property.name.text, literal(property.initializer)];
    }));
  }
  throw new Error('Unsupported fixture expression: ' + node.getText());
}

export function readFixture(path, name) {
  const source = ts.createSourceFile(path, readFileSync(new URL(path, frontend), 'utf8'),
    ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  for (const statement of source.statements.filter(ts.isVariableStatement)) {
    for (const declaration of statement.declarationList.declarations) {
      if (declaration.name.getText() === name && declaration.initializer) {
        return literal(declaration.initializer);
      }
    }
  }
  throw new Error('Missing fixture ' + name + ' in ' + path);
}
