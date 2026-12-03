import { describe, it, expect } from 'vitest';
import { assertStageUnlocked, parseValidatedStages } from '../projects/projects.service';

describe('API Stage Validation Gates', () => {
  it('parses validated stages safely', () => {
    expect(parseValidatedStages(['TOPIC', 'SCRIPT', 'INVALID'])).toEqual(['TOPIC', 'SCRIPT']);
    expect(parseValidatedStages(null)).toEqual(['TOPIC']);
  });

  it('blocks VIDEOS generation until SCENES is explicitly validated', () => {
    expect(() => assertStageUnlocked('VIDEOS', ['TOPIC', 'SCRIPT', 'CHARACTERS'])).toThrow(
      /Étape verrouillée/,
    );
    expect(() => assertStageUnlocked('VIDEOS', ['TOPIC', 'SCRIPT', 'CHARACTERS', 'SCENES'])).not.toThrow();
  });

  it('blocks EXPORT until VIDEOS is validated', () => {
    expect(() => assertStageUnlocked('EXPORT', ['TOPIC', 'SCRIPT', 'CHARACTERS', 'SCENES'])).toThrow(
      /Étape verrouillée/,
    );
    expect(() =>
      assertStageUnlocked('EXPORT', ['TOPIC', 'SCRIPT', 'CHARACTERS', 'SCENES', 'VIDEOS']),
    ).not.toThrow();
  });
});
