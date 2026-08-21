import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import Papa from 'papaparse';

const GITHUB_API_BASE = 'https://api.github.com/repos';

interface RepoData {
    Repository: string;
    Description: string;
    'Job Page': string;
    Tags?: string;
    Language?: string;
}

interface RepoMetadata {
    topics: string[];
    language: string;
    description: string;
}

/**
 * Fetches repo metadata from GitHub.
 * Returns null when the repo does not exist, so callers can keep the CSV row as is.
 * Throws on any other failure: overwriting the CSV with blank data would lose
 * previously fetched tags and languages.
 */
async function fetchRepoData(repo: string): Promise<RepoMetadata | null> {
    const headers: HeadersInit = {
        'User-Agent': 'open-source-jobs-updater',
        'Accept': 'application/vnd.github.mercy-preview+json' // For topics
    };

    if (process.env.GITHUB_TOKEN) {
        headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
    }

    let response: Response;
    try {
        response = await fetch(`${GITHUB_API_BASE}/${repo}`, { headers });
    } catch (error) {
        throw new Error(`Network error while fetching ${repo}`, { cause: error });
    }

    if (response.status === 404) {
        console.warn(`Repo not found: ${repo}, keeping existing CSV values`);
        return null;
    }

    if (!response.ok) {
        const body = await response.text().catch(() => '');
        const hint = response.status === 403 || response.status === 429
            ? ' (rate limited: set GITHUB_TOKEN or retry later)'
            : '';
        throw new Error(
            `Failed to fetch ${repo}: ${response.status} ${response.statusText}${hint}${body ? ` - ${body.slice(0, 200)}` : ''}`
        );
    }

    const data = await response.json();
    return {
        topics: Array.isArray(data.topics) ? data.topics : [],
        language: data.language || '',
        description: data.description || ''
    };
}

async function main() {
    const csvPath = path.join(process.cwd(), 'repos.csv');
    const csvContent = fs.readFileSync(csvPath, 'utf8');

    const { data, errors } = Papa.parse<RepoData>(csvContent, {
        header: true,
        skipEmptyLines: true
    });

    if (errors.length > 0) {
        const details = errors.map((error) => `row ${error.row ?? '?'}: ${error.message}`).join('; ');
        throw new Error(`Failed to parse ${csvPath}: ${details}`);
    }

    const updatedData: RepoData[] = [];

    console.log(`Processing ${data.length} repositories...`);

    for (const [index, row] of data.entries()) {
        const repo = row.Repository;
        if (!repo) continue;

        console.log(`[${index + 1}/${data.length}] Fetching data for ${repo}...`);

        // Add a small delay to be nice to the API
        await new Promise(resolve => setTimeout(resolve, 500));

        const metadata = await fetchRepoData(repo);

        if (!metadata) {
            updatedData.push(row);
            continue;
        }

        updatedData.push({
            ...row,
            Description: metadata.description || row.Description, // Keep original if fetch is empty
            Tags: metadata.topics.join(', '),
            Language: metadata.language
        });
    }

    const newCsv = Papa.unparse(updatedData, {
        columns: ['Repository', 'Description', 'Job Page', 'Tags', 'Language']
    });

    fs.writeFileSync(csvPath, newCsv);
    console.log('Successfully updated repos.csv with Tags and Language.');
}

main().catch((error) => {
    console.error('Failed to update repos.csv:', error);
    process.exit(1);
});
