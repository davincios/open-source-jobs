import childProcess from 'child_process';
import fs from 'fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import generateUpdateScript from '../scripts/generate-update-from-diff.js';

const { mergeUpdate, buildUpdateEntry, generateRSS, generateUpdateFromDiff } = generateUpdateScript;

const entry = (id) => ({ id, title: `commit ${id}` });

describe('mergeUpdate', () => {
    it('prepends a new update', () => {
        const updates = mergeUpdate([entry('old')], entry('new'));

        expect(updates.map(u => u.id)).toEqual(['new', 'old']);
    });

    it('replaces the entry for a commit that is already recorded', () => {
        const updates = mergeUpdate([entry('a'), entry('b')], { id: 'b', title: 'amended' });

        expect(updates.map(u => u.id)).toEqual(['a', 'b']);
        expect(updates[1].title).toBe('amended');
    });

    it('keeps only the 100 most recent updates', () => {
        const existing = Array.from({ length: 120 }, (_, i) => entry(`c${i}`));
        const updates = mergeUpdate(existing, entry('newest'));

        expect(updates).toHaveLength(100);
        expect(updates[0].id).toBe('newest');
        expect(updates[99].id).toBe('c98');
    });

    it('does not mutate the existing updates', () => {
        const existing = [entry('a')];
        mergeUpdate(existing, entry('b'));

        expect(existing.map(u => u.id)).toEqual(['a']);
    });
});

describe('buildUpdateEntry', () => {
    it('builds an update entry from commit metadata', () => {
        const changes = { added: [{ repository: 'acme/tool' }], removed: [] };

        expect(buildUpdateEntry({
            commitHash: 'abc123',
            commitMessage: 'Add acme/tool',
            commitAuthor: 'Tim',
            commitEmail: 'tim@example.com',
            commitTimestamp: '1735786800',
            changes
        })).toEqual({
            id: 'abc123',
            type: 'repo-update',
            title: 'Add acme/tool',
            message: 'Add acme/tool',
            date: '2025-01-02T03:00:00.000Z',
            html_url: 'https://github.com/timqian/open-source-jobs/commit/abc123',
            author: {
                login: 'Tim',
                email: 'tim@example.com',
                avatar_url: null,
                html_url: null
            },
            changes
        });
    });
});

describe('generateRSS', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('writes the feed to public/rss.xml', () => {
        const writeFileSync = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => { });
        vi.spyOn(console, 'log').mockImplementation(() => { });

        generateRSS([{ id: 'abc', title: 'Add acme/tool', html_url: 'https://x.dev', date: 0 }]);

        const [writtenPath, rss] = writeFileSync.mock.calls[0];
        expect(String(writtenPath).endsWith('/public/rss.xml')).toBe(true);
        expect(rss).toContain('<title>Add acme/tool</title>');
    });

    it('rethrows write failures', () => {
        vi.spyOn(fs, 'writeFileSync').mockImplementation(() => {
            throw new Error('disk full');
        });
        vi.spyOn(console, 'error').mockImplementation(() => { });

        expect(() => generateRSS([])).toThrow('disk full');
        expect(console.error).toHaveBeenCalledWith('❌ Error generating RSS:', 'disk full');
    });
});

const diffWithAddedRepo = [
    '--- a/repos.csv',
    '+++ b/repos.csv',
    '+acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,A tool'
].join('\n');

const gitOutputs = {
    'git rev-parse HEAD': 'abc123def456\n',
    'git log -1 --pretty=%s': 'Add acme/tool\n',
    'git log -1 --pretty=%an': 'Tim\n',
    'git log -1 --pretty=%ae': 'tim@example.com\n',
    'git log -1 --pretty=%at': '1735786800\n'
};

describe('generateUpdateFromDiff', () => {
    let writeFileSync;
    let execSync;

    beforeEach(() => {
        delete process.env.GITHUB_BASE_REF;
        vi.spyOn(console, 'log').mockImplementation(() => { });
        vi.spyOn(console, 'error').mockImplementation(() => { });
        vi.spyOn(process, 'exit').mockImplementation(() => { });
        writeFileSync = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => { });
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        execSync = vi.spyOn(childProcess, 'execSync').mockImplementation((command) => {
            if (command.startsWith('git diff')) return diffWithAddedRepo;
            return gitOutputs[command] ?? '';
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('appends an entry for the new repo and regenerates the feed', async () => {
        vi.spyOn(fs, 'readFileSync').mockReturnValue(JSON.stringify([{ id: 'older', title: 'older commit' }]));

        await generateUpdateFromDiff();

        const [updatesPath, updatesJson] = writeFileSync.mock.calls[0];
        expect(String(updatesPath).endsWith('/data/updates.json')).toBe(true);

        const updates = JSON.parse(updatesJson);
        expect(updates.map(u => u.id)).toEqual(['abc123def456', 'older']);
        expect(updates[0]).toMatchObject({
            title: 'Add acme/tool',
            date: '2025-01-02T03:00:00.000Z',
            author: { login: 'Tim', email: 'tim@example.com' }
        });
        expect(updates[0].changes.added.map(r => r.repository)).toEqual(['acme/tool']);

        const [rssPath, rss] = writeFileSync.mock.calls[1];
        expect(String(rssPath).endsWith('/public/rss.xml')).toBe(true);
        expect(rss).toContain('<title>Add acme/tool</title>');
    });

    it('diffs against the base branch when running on a pull request', async () => {
        process.env.GITHUB_BASE_REF = 'main';
        vi.spyOn(fs, 'readFileSync').mockReturnValue('[]');

        await generateUpdateFromDiff();

        expect(execSync).toHaveBeenCalledWith('git diff origin/main...HEAD -- repos.csv', expect.anything());
    });

    it('starts fresh when updates.json cannot be parsed', async () => {
        vi.spyOn(fs, 'readFileSync').mockReturnValue('not json');

        await generateUpdateFromDiff();

        expect(JSON.parse(writeFileSync.mock.calls[0][1])).toHaveLength(1);
        expect(console.log).toHaveBeenCalledWith('Could not parse existing updates.json, starting fresh');
    });

    it('creates the data directory when it is missing', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(false);
        const mkdirSync = vi.spyOn(fs, 'mkdirSync').mockImplementation(() => { });

        await generateUpdateFromDiff();

        expect(mkdirSync).toHaveBeenCalledWith(expect.stringContaining('/data'), { recursive: true });
    });

    it('writes nothing when repos.csv is unchanged', async () => {
        execSync.mockReturnValue('');

        await generateUpdateFromDiff();

        expect(writeFileSync).not.toHaveBeenCalled();
        expect(console.log).toHaveBeenCalledWith('No changes detected in repos.csv');
    });

    it('writes nothing when the diff only modifies existing repos', async () => {
        execSync.mockImplementation((command) => {
            if (command.startsWith('git diff')) {
                return [
                    '-acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,Old',
                    '+acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,New'
                ].join('\n');
            }
            return gitOutputs[command] ?? '';
        });

        await generateUpdateFromDiff();

        expect(writeFileSync).not.toHaveBeenCalled();
        expect(console.log).toHaveBeenCalledWith('No new repos added or removed (only modifications detected)');
    });

    it('exits with a failure when git fails', async () => {
        execSync.mockImplementation(() => {
            throw new Error('not a git repository');
        });

        await generateUpdateFromDiff();

        expect(console.error).toHaveBeenCalledWith('❌ Error generating update:', 'not a git repository');
        expect(process.exit).toHaveBeenCalledWith(1);
    });
});
