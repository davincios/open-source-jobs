import fs from 'fs';
import path from 'path';
import Papa from 'papaparse';

export interface Job {
    repository: string;
    companyName: string;
    companyUrl: string;
    description: string;
    jobPage: string;
    tags: string[];
    language: string;
}

interface JobRow {
    repository?: string;
    companyName?: string;
    companyUrl?: string;
    description?: string;
    jobPage?: string;
    tags?: string;
    language?: string;
}

const HEADER_MAP: Record<string, string> = {
    'Repository': 'repository',
    'Company Name': 'companyName',
    'Company URL': 'companyUrl',
    'Description': 'description',
    'Career URL': 'jobPage',
    'Tags': 'tags',
    'Language': 'language'
};

export async function getJobs(): Promise<Job[]> {
    const filePath = path.join(process.cwd(), 'repos.csv');

    let fileContent: string;
    try {
        fileContent = fs.readFileSync(filePath, 'utf8');
    } catch (error) {
        throw new Error(`Failed to read job list at ${filePath}`, { cause: error });
    }

    const { data, errors } = Papa.parse<JobRow>(fileContent, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header) => HEADER_MAP[header] || header,
        transform: (value) => value.trim()
    });

    if (errors.length > 0) {
        const details = errors
            .map((error) => `row ${error.row ?? '?'}: ${error.message}`)
            .join('; ');
        throw new Error(`Failed to parse ${filePath}: ${details}`);
    }

    const jobs: Job[] = [];
    for (const [index, row] of data.entries()) {
        if (!row.repository) {
            // CSV line number: +2 accounts for the header row and 1-based numbering.
            console.warn(`Skipping row ${index + 2} of repos.csv: missing Repository`);
            continue;
        }

        jobs.push({
            repository: row.repository,
            companyName: row.companyName || '',
            companyUrl: row.companyUrl || '',
            description: row.description || '',
            jobPage: row.jobPage || '',
            tags: row.tags ? row.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
            language: row.language || ''
        });
    }

    return jobs;
}
