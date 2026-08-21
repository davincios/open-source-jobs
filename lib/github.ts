export function repoUrl(repository: string): string {
  return repository.includes("http")
    ? repository
    : `https://github.com/${repository}`;
}

interface StarBadgeOptions {
  svg?: boolean;
  label?: string;
}

export function starBadgeUrl(
  repository: string,
  { svg = false, label = "%20" }: StarBadgeOptions = {},
): string {
  const extension = svg ? ".svg" : "";
  return `https://img.shields.io/github/stars/${repository}${extension}?style=social&label=${label}`;
}

export function faviconUrl(domain: string): string {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
}
