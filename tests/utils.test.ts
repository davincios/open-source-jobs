import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/utils';

describe('cn', () => {
    it('joins class names', () => {
        expect(cn('px-2', 'text-sm')).toBe('px-2 text-sm');
    });

    it('drops falsy and conditional values', () => {
        expect(cn('px-2', false, undefined, null, { hidden: false, flex: true })).toBe('px-2 flex');
    });

    it('flattens arrays', () => {
        expect(cn(['px-2', ['text-sm']])).toBe('px-2 text-sm');
    });

    it('lets the last conflicting tailwind class win', () => {
        expect(cn('px-2 text-sm', 'px-4')).toBe('text-sm px-4');
    });

    it('returns an empty string for no input', () => {
        expect(cn()).toBe('');
    });
});
