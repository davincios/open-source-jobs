const ALLOWED_PROTOCOLS = ["http:", "https:"];

const REPO_SLUG_PATTERN = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

/**
 * Returns the url if it is an absolute http(s) url, otherwise undefined.
 * Data coming from repos.csv is community contributed, so protocols such as
 * `javascript:` or `data:` must never reach an anchor href.
 */
export function safeExternalUrl(url: string | undefined | null): string | undefined {
    if (!url) return undefined;

    try {
        const parsed = new URL(url.trim());
        return ALLOWED_PROTOCOLS.includes(parsed.protocol) ? parsed.toString() : undefined;
    } catch {
        return undefined;
    }
}

/** Returns `owner/repo` if the value is a plain GitHub slug, otherwise undefined. */
export function safeRepoSlug(repository: string | undefined | null): string | undefined {
    if (!repository) return undefined;

    const slug = repository.trim();
    return REPO_SLUG_PATTERN.test(slug) ? slug : undefined;
}

export function githubRepoUrl(repository: string | undefined | null): string | undefined {
    const slug = safeRepoSlug(repository);
    return slug ? `https://github.com/${slug}` : undefined;
}
