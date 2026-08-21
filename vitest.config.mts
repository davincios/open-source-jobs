import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    resolve: {
        alias: {
            '@': rootDir,
        },
    },
    test: {
        environment: 'node',
        include: ['tests/**/*.test.{ts,js}'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'html'],
            include: ['lib/**/*.ts', 'scripts/**/*.js'],
        },
    },
});
