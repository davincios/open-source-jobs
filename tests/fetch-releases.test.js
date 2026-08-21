import childProcess from 'child_process';
import fs from 'fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fetchReleasesScript from '../scripts/fetch-releases.js';

const { parseCommitLine, buildUpdateEntry, generateRSS, fetchRepoUpdates } = fetchReleasesScript;

describe('parseCommitLine', () => {
    it('parses a "%H|%an|%ae|%at|%s" git log line', () => {
        expect(parseCommitLine('abc123|Tim|tim@example.com|1735786800|Add acme/tool')).toEqual({
            hash: 'abc123',
            author: 'Tim',
            email: 'tim@example.com',
            timestamp: '1735786800',
            message: 'Add acme/tool'
        });
    });

    it('keeps pipes that are part of the commit message', () => {
        const commit = parseCommitLine('abc123|Tim|tim@example.com|1735786800|Add a|b|c');

        expect(commit.message).toBe('Add a|b|c');
    });
});

describe('buildUpdateEntry', () => {
    it('builds an update entry from a parsed commit', () => {
        const changes = { added: [], removed: [{ repository: 'old/repo' }] };
        const commit = {
            hash: 'abc123',
            author: 'Tim',
            email: 'tim@example.com',
            timestamp: '1735786800',
            message: 'Remove old/repo'
        };

        expect(buildUpdateEntry(commit, changes)).toEqual({
            id: 'abc123',
            type: 'repo-update',
            title: 'Remove old/repo',
            message: 'Remove old/repo',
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
            throw new Error('read-only file system');
        });
        vi.spyOn(console, 'error').mockImplementation(() => { });

        expect(() => generateRSS([])).toThrow('read-only file system');
    });
});

const gitLog = [
    'abc123|Tim|tim@example.com|1735786800|Add acme/tool',
    'def456|Tim|tim@example.com|1735700400|Tweak descriptions'
].join('\n');

const showByHash = {
    abc123: [
        '--- a/repos.csv',
        '+++ b/repos.csv',
        '+acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,A tool'
    ].join('\n'),
    def456: [
        '--- a/repos.csv',
        '+++ b/repos.csv',
        ' unchanged/repo,Unchanged,https://u.com,https://u.com/jobs,web,Go,Unchanged'
    ].join('\n')
};

describe('fetchRepoUpdates', () => {
    let writeFileSync;
    let execSync;

    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => { });
        vi.spyOn(console, 'warn').mockImplementation(() => { });
        vi.spyOn(console, 'error').mockImplementation(() => { });
        vi.spyOn(process, 'exit').mockImplementation(() => { });
        vi.spyOn(fs, 'existsSync').mockReturnValue(true);
        writeFileSync = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => { });
        execSync = vi.spyOn(childProcess, 'execSync').mockImplementation((command) => {
            if (command.startsWith('git log')) return gitLog;
            const hash = command.split(' ')[2];
            return showByHash[hash] ?? '';
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('records only the commits that add or remove repos', async () => {
        await fetchRepoUpdates();

        const [updatesPath, updatesJson] = writeFileSync.mock.calls[0];
        expect(String(updatesPath).endsWith('/data/updates.json')).toBe(true);

        const updates = JSON.parse(updatesJson);
        expect(updates.map(u => u.id)).toEqual(['abc123']);
        expect(updates[0].changes.added.map(r => r.repository)).toEqual(['acme/tool']);
        expect(updates[0].changes.removed).toEqual([]);
    });

    it('regenerates the rss feed alongside updates.json', async () => {
        await fetchRepoUpdates();

        const [rssPath, rss] = writeFileSync.mock.calls[1];
        expect(String(rssPath).endsWith('/public/rss.xml')).toBe(true);
        expect(rss).toContain('<guid isPermaLink="false">abc123</guid>');
    });

    it('creates the data directory when it is missing', async () => {
        vi.spyOn(fs, 'existsSync').mockReturnValue(false);
        const mkdirSync = vi.spyOn(fs, 'mkdirSync').mockImplementation(() => { });

        await fetchRepoUpdates();

        expect(mkdirSync).toHaveBeenCalledWith(expect.stringContaining('/data'), { recursive: true });
    });

    it('warns and skips a commit whose diff cannot be read', async () => {
        execSync.mockImplementation((command) => {
            if (command.startsWith('git log')) return gitLog;
            throw new Error('bad object');
        });

        await fetchRepoUpdates();

        expect(console.warn).toHaveBeenCalledWith('Warning: Could not process commit abc123');
        expect(JSON.parse(writeFileSync.mock.calls[0][1])).toEqual([]);
    });

    it('returns early when repos.csv has no history', async () => {
        execSync.mockReturnValue('');

        expect(await fetchRepoUpdates()).toEqual([]);
        expect(writeFileSync).not.toHaveBeenCalled();
    });

    it('exits with a failure when git fails', async () => {
        execSync.mockImplementation(() => {
            throw new Error('not a git repository');
        });

        await fetchRepoUpdates();

        expect(console.error).toHaveBeenCalledWith('❌ Error fetching updates:', 'not a git repository');
        expect(process.exit).toHaveBeenCalledWith(1);
    });
});
