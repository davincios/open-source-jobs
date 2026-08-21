function repoUrl(repository) {
  return repository.includes('http') ? repository : `https://github.com/${repository}`;
}

function starBadgeUrl(repository, options = {}) {
  const extension = options.svg ? '.svg' : '';
  const label = options.label || '%20';
  return `https://img.shields.io/github/stars/${repository}${extension}?style=social&label=${label}`;
}

function faviconUrl(domain) {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=32`;
}

function commitUrl(hash) {
  return `https://github.com/timqian/open-source-jobs/commit/${hash}`;
}

module.exports = { repoUrl, starBadgeUrl, faviconUrl, commitUrl };
