import { expect, it } from 'vitest';
import { version } from '../package.json';
import readme from '../README.md?raw';

it('версия из трёх чисел, в README та же, что в игре', () => {
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(readme).toContain(`**Version ${version}**`);
});
