import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();
function sourceWithBranches(count: number): string {
  const branches = Array.from({ length: count }, (_, i) => `if (value > ${i}) result++;`).join(
    '\n',
  );
  return `export function example(value: number) { let result = 0; ${branches} return result; }`;
}

describe('SDK complexity gate', () => {
  it('allows complexity 15 and rejects 16 using the actual project configuration', async () => {
    for (const [branches, expectedErrors] of [
      [14, 0],
      [15, 1],
    ] as const) {
      const results = await eslint.lintText(sourceWithBranches(branches), {
        filePath: 'packages/http-sdk/src/complexity-fixture.ts',
      });
      const errors = results
        .flatMap((result) => result.messages)
        .filter((message) => message.ruleId === 'complexity');
      expect(errors).toHaveLength(expectedErrors);
      if (expectedErrors)
        expect(errors[0]).toMatchObject({
          severity: 2,
          message: expect.stringContaining('Maximum allowed is 15'),
        });
    }
  });
});
