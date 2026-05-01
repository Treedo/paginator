import { describe, expect, it } from 'vitest';
import { VERSION } from './index.js';

describe('@paginatorika/core', () => {
  it('exports VERSION', () => {
    expect(typeof VERSION).toBe('string');
  });
});
