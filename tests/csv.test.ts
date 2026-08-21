import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJobs } from '@/lib/csv';

function mockCsv(content: string) {
    vi.spyOn(fs, 'readFileSync').mockReturnValue(content);
}

afterEach(() => {
    vi.restoreAllMocks();
});

const header = 'Repository,Company Name,Company URL,Career URL,Tags,Language,Description';

describe('getJobs', () => {
    it('maps csv headers to job fields and splits tags', async () => {
        mockCsv([
            header,
            'acme/tool,Acme,https://acme.com,https://acme.com/jobs,"cli, go",Go,A fast tool'
        ].join('\n'));

        expect(await getJobs()).toEqual([
            {
                repository: 'acme/tool',
                companyName: 'Acme',
                companyUrl: 'https://acme.com',
                jobPage: 'https://acme.com/jobs',
                description: 'A fast tool',
                tags: ['cli', 'go'],
                language: 'Go'
            }
        ]);
    });

    it('reads repos.csv from the working directory', async () => {
        const readFileSync = vi.spyOn(fs, 'readFileSync').mockReturnValue(header);

        await getJobs();

        expect(readFileSync).toHaveBeenCalledWith(path.join(process.cwd(), 'repos.csv'), 'utf8');
    });

    it('trims whitespace around values', async () => {
        mockCsv([header, '  acme/tool ,  Acme  ,https://acme.com,https://acme.com/jobs,cli,Go, A tool '].join('\n'));

        const [job] = await getJobs();

        expect(job.repository).toBe('acme/tool');
        expect(job.companyName).toBe('Acme');
        expect(job.description).toBe('A tool');
    });

    it('defaults missing tags and language to empty values', async () => {
        mockCsv([header, 'acme/tool,Acme,https://acme.com,https://acme.com/jobs,,,A tool'].join('\n'));

        const [job] = await getJobs();

        expect(job.tags).toEqual([]);
        expect(job.language).toBe('');
    });

    it('drops empty entries from the tag list', async () => {
        mockCsv([header, 'acme/tool,Acme,https://acme.com,https://acme.com/jobs,"cli, ,go,",Go,A tool'].join('\n'));

        const [job] = await getJobs();

        expect(job.tags).toEqual(['cli', 'go']);
    });

    it('skips empty lines and returns every row', async () => {
        mockCsv([
            header,
            'acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,A tool',
            '',
            'other/repo,Other,https://other.com,https://other.com/jobs,web,TypeScript,Other thing'
        ].join('\n'));

        expect((await getJobs()).map(job => job.repository)).toEqual(['acme/tool', 'other/repo']);
    });

    it('returns no jobs for a header-only csv', async () => {
        mockCsv(header);

        expect(await getJobs()).toEqual([]);
    });

    it('keeps unmapped columns under their original header', async () => {
        mockCsv([`${header},Extra`, 'acme/tool,Acme,https://acme.com,https://acme.com/jobs,cli,Go,A tool,note'].join('\n'));

        const [job] = await getJobs();

        expect(job).toMatchObject({ Extra: 'note' });
    });
});
