import { describe, expect, it } from 'vitest';
import csvDiff from '../scripts/lib/csv-diff.js';

const {
    parseCSVLine,
    parseRepoLine,
    extractRepos,
    parseDiff,
    escapeXml,
    buildRssDescription,
    buildRSS
} = csvDiff;

describe('parseCSVLine', () => {
    it('splits on commas and trims each field', () => {
        expect(parseCSVLine('a/b, Company , https://c.dev')).toEqual(['a/b', 'Company', 'https://c.dev']);
    });

    it('keeps commas that are inside quotes', () => {
        expect(parseCSVLine('a/b,"Fast, scalable database",https://c.dev')).toEqual([
            'a/b',
            'Fast, scalable database',
            'https://c.dev'
        ]);
    });

    it('returns empty strings for empty fields', () => {
        expect(parseCSVLine('a/b,,')).toEqual(['a/b', '', '']);
    });

    it('returns a single empty field for an empty line', () => {
        expect(parseCSVLine('')).toEqual(['']);
    });
});

describe('parseRepoLine', () => {
    it('maps columns to repo fields', () => {
        expect(parseRepoLine('acme/tool,Acme,https://acme.com,https://acme.com/jobs,"cli, go",Go,A tool')).toEqual({
            repository: 'acme/tool',
            companyName: 'Acme',
            companyUrl: 'https://acme.com',
            careerUrl: 'https://acme.com/jobs',
            tags: 'cli, go',
            language: 'Go',
            description: 'A tool'
        });
    });

    it('defaults missing columns to empty strings', () => {
        expect(parseRepoLine('acme/tool,Acme')).toEqual({
            repository: 'acme/tool',
            companyName: 'Acme',
            companyUrl: '',
            careerUrl: '',
            tags: '',
            language: '',
            description: ''
        });
    });
});

const diff = `diff --git a/repos.csv b/repos.csv
index 1234567..89abcde 100644
--- a/repos.csv
+++ b/repos.csv
@@ -1,3 +1,3 @@
 Repository,Company Name,Company URL,Career URL,Tags,Language,Description
+acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,A tool
-old/repo,Old,https://old.com,https://old.com/jobs,web,Rust,Old thing
`;

describe('extractRepos', () => {
    it('extracts added repos and ignores the +++ file header', () => {
        expect(extractRepos(diff, '+')).toEqual([
            {
                repository: 'acme/tool',
                companyName: 'Acme',
                companyUrl: 'https://acme.com',
                careerUrl: 'https://acme.com/jobs',
                tags: 'cli',
                language: 'Go',
                description: 'A tool'
            }
        ]);
    });

    it('extracts removed repos and ignores the --- file header', () => {
        expect(extractRepos(diff, '-').map(r => r.repository)).toEqual(['old/repo']);
    });

    it('skips the csv header row and blank lines', () => {
        const headerDiff = '+Repository,Company Name,Company URL\n+\n+acme/tool,Acme,https://acme.com';
        expect(extractRepos(headerDiff, '+').map(r => r.repository)).toEqual(['acme/tool']);
    });

    it('returns an empty list when nothing matches the prefix', () => {
        expect(extractRepos(diff, '+').length).toBe(1);
        expect(extractRepos('unchanged line\n', '+')).toEqual([]);
    });
});

describe('parseDiff', () => {
    it('reports added and removed repos', () => {
        const { added, removed } = parseDiff(diff);
        expect(added.map(r => r.repository)).toEqual(['acme/tool']);
        expect(removed.map(r => r.repository)).toEqual(['old/repo']);
    });

    it('treats a repo present on both sides as a modification, not an add or remove', () => {
        const modifiedDiff = [
            '--- a/repos.csv',
            '+++ b/repos.csv',
            '-acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,Old description',
            '+acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,New description',
            '+other/repo,Other,https://other.com,https://other.com/jobs,web,TypeScript,Other'
        ].join('\n');

        const { added, removed } = parseDiff(modifiedDiff);
        expect(added.map(r => r.repository)).toEqual(['other/repo']);
        expect(removed).toEqual([]);
    });

    it('returns empty changes for a diff without repo lines', () => {
        expect(parseDiff('')).toEqual({ added: [], removed: [] });
    });
});

describe('escapeXml', () => {
    it('escapes xml special characters', () => {
        expect(escapeXml(`<a href="x">Tim & Co's</a>`)).toBe(
            '&lt;a href=&quot;x&quot;&gt;Tim &amp; Co&apos;s&lt;/a&gt;'
        );
    });

    it('returns an empty string for falsy input', () => {
        expect(escapeXml('')).toBe('');
        expect(escapeXml(undefined)).toBe('');
        expect(escapeXml(null)).toBe('');
    });
});

describe('buildRssDescription', () => {
    it('describes added repos with links, company, description and career url', () => {
        const description = buildRssDescription({
            changes: {
                added: [
                    {
                        repository: 'acme/tool',
                        companyName: 'Acme & Co',
                        description: 'A <fast> tool',
                        careerUrl: 'https://acme.com/jobs'
                    }
                ],
                removed: []
            }
        });

        expect(description).toBe(
            '<h3>Added 1 repository:</h3><ul>' +
            '<li><strong><a href="https://github.com/acme/tool">acme/tool</a></strong>' +
            ' by Acme &amp; Co' +
            '<br/>A &lt;fast&gt; tool' +
            '<br/><a href="https://acme.com/jobs">Apply for job</a>' +
            '</li></ul>'
        );
    });

    it('pluralizes counts and omits optional repo fields', () => {
        const description = buildRssDescription({
            changes: {
                added: [{ repository: 'a/one' }, { repository: 'b/two' }],
                removed: [{ repository: 'c/three' }, { repository: 'd/four' }]
            }
        });

        expect(description).toContain('<h3>Added 2 repositories:</h3>');
        expect(description).toContain('<p>Removed 2 repositories</p>');
        expect(description).not.toContain('Apply for job');
        expect(description).not.toContain(' by ');
    });

    it('uses the singular form for a single removed repo', () => {
        const description = buildRssDescription({
            changes: { added: [], removed: [{ repository: 'c/three' }] }
        });

        expect(description).toBe('<p>Removed 1 repository</p>');
    });

    it('returns an empty description when there are no changes', () => {
        expect(buildRssDescription({ title: 'no changes' })).toBe('');
        expect(buildRssDescription({ changes: { added: [], removed: [] } })).toBe('');
    });
});

describe('buildRSS', () => {
    const update = {
        id: 'abc123',
        title: 'Add acme/tool & friends',
        html_url: 'https://github.com/timqian/open-source-jobs/commit/abc123',
        date: '2025-01-02T03:04:05.000Z',
        changes: { added: [{ repository: 'acme/tool' }], removed: [] }
    };

    it('wraps items in a valid rss channel', () => {
        const rss = buildRSS([update]);

        expect(rss.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
        expect(rss).toContain('<title>Open Source Jobs - Updates</title>');
        expect(rss).toContain('<atom:link href="https://open-source-jobs.com/rss.xml" rel="self" type="application/rss+xml" />');
        expect(rss.trimEnd().endsWith('</rss>')).toBe(true);
    });

    it('escapes item titles and links and formats the pubDate as RFC 822', () => {
        const rss = buildRSS([update]);

        expect(rss).toContain('<title>Add acme/tool &amp; friends</title>');
        expect(rss).toContain('<guid isPermaLink="false">abc123</guid>');
        expect(rss).toContain('<pubDate>Thu, 02 Jan 2025 03:04:05 GMT</pubDate>');
        expect(rss).toContain('<description><![CDATA[<h3>Added 1 repository:</h3>');
    });

    it('emits one item per update', () => {
        const rss = buildRSS([update, { ...update, id: 'def456' }]);
        expect(rss.match(/<item>/g)).toHaveLength(2);
    });

    it('emits a channel with no items for an empty update list', () => {
        expect(buildRSS([])).not.toContain('<item>');
    });
});
