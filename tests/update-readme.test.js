import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import updateReadmeScript from '../scripts/update-readme.js';

const { parseRows, buildMarkdownTable, replaceJobList, updateReadme } = updateReadmeScript;

afterEach(() => {
    vi.restoreAllMocks();
});

const csv = [
    'Repository,Company Name,Company URL,Career URL,Tags,Language,Description',
    'zeta/repo,Zeta,https://zeta.com,https://zeta.com/jobs,web,Go,Zeta thing',
    'acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Rust,"Fast, small tool"',
    '',
    'mid/repo,Mid,https://mid.com,,web,Go,Mid thing'
].join('\n');

describe('parseRows', () => {
    it('reads columns by header name and sorts by company name', () => {
        const rows = parseRows(csv);

        expect(rows.map(r => r.companyName)).toEqual(['Acme', 'Mid', 'Zeta']);
        expect(rows[0]).toEqual({
            repo: 'acme/tool',
            companyName: 'Acme',
            companyUrl: 'https://acme.com',
            desc: 'Fast, small tool',
            careerUrl: 'https://acme.com/jobs'
        });
    });

    it('skips blank lines and tolerates a missing career url', () => {
        const rows = parseRows(csv);

        expect(rows).toHaveLength(3);
        expect(rows[1].careerUrl).toBe('');
    });

    it('handles CRLF line endings', () => {
        const rows = parseRows(csv.split('\n').join('\r\n'));

        expect(rows.map(r => r.repo)).toEqual(['acme/tool', 'mid/repo', 'zeta/repo']);
        expect(rows[0].careerUrl).toBe('https://acme.com/jobs');
    });

    it('returns no rows when the csv only has a header', () => {
        expect(parseRows('Repository,Company Name\n')).toEqual([]);
    });
});

describe('buildMarkdownTable', () => {
    it('renders a company link, repo link with star badge, description and apply link', () => {
        const table = buildMarkdownTable([
            {
                repo: 'acme/tool',
                companyName: 'Acme',
                companyUrl: 'https://acme.com',
                desc: 'A tool',
                careerUrl: 'https://acme.com/jobs'
            }
        ]);

        expect(table).toContain('| Company | Repository | Job Page |');
        expect(table).toContain(
            '| [Acme](https://acme.com) | [acme/tool](https://github.com/acme/tool) ' +
            '![Stars](https://img.shields.io/github/stars/acme/tool?style=social&label=%20)<br>A tool ' +
            '| [Apply](https://acme.com/jobs) |'
        );
    });

    it('leaves the job page cell empty when there is no career url', () => {
        const table = buildMarkdownTable([
            { repo: 'acme/tool', companyName: 'Acme', companyUrl: 'https://acme.com', desc: '', careerUrl: '' }
        ]);

        expect(table.trimEnd().endsWith('<br> |  |')).toBe(true);
    });

    it('uses the repository value as-is when it is already a url', () => {
        const table = buildMarkdownTable([
            {
                repo: 'https://gitlab.com/acme/tool',
                companyName: 'Acme',
                companyUrl: 'https://acme.com',
                desc: '',
                careerUrl: ''
            }
        ]);

        expect(table).toContain('[https://gitlab.com/acme/tool](https://gitlab.com/acme/tool)');
    });

    it('renders only the header for an empty row list', () => {
        const table = buildMarkdownTable([]);

        expect(table).toContain('## Job List');
        expect(table.trimEnd().endsWith('|---------|------------|----------|')).toBe(true);
    });
});

describe('replaceJobList', () => {
    it('replaces an existing job list section', () => {
        const readme = '# Title\n\nIntro\n\n## Job List\n\nold table\n';
        const result = replaceJobList(readme, '\n## Job List\n\nnew table\n');

        expect(result).toBe('# Title\n\nIntro\n## Job List\n\nnew table\n');
        expect(result).not.toContain('old table');
    });

    it('appends the table when there is no job list section yet', () => {
        expect(replaceJobList('# Title\n', '\n## Job List\n')).toBe('# Title\n\n## Job List\n');
    });
});

describe('updateReadme', () => {
    it('rewrites the job list section of README.md from repos.csv', () => {
        const readme = '# Open Source Jobs\n\nIntro\n\n## Job List\n\nstale table\n';
        vi.spyOn(fs, 'readFileSync').mockImplementation((filePath) =>
            String(filePath).endsWith('repos.csv') ? csv : readme
        );
        const writeFileSync = vi.spyOn(fs, 'writeFileSync').mockImplementation(() => { });
        vi.spyOn(console, 'log').mockImplementation(() => { });

        updateReadme();

        const [writtenPath, written, encoding] = writeFileSync.mock.calls[0];
        expect(writtenPath).toBe(path.join(process.cwd(), 'README.md'));
        expect(encoding).toBe('utf8');
        expect(written).toContain('# Open Source Jobs\n\nIntro\n## Job List');
        expect(written).not.toContain('stale table');
        expect(written).toContain('| [Acme](https://acme.com) |');
        expect(console.log).toHaveBeenCalledWith('📊 Added 3 jobs');
    });
});
