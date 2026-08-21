/* eslint-disable @typescript-eslint/no-require-imports */
const { execSync } = require('child_process');
const { repoFromLine } = require('./csv');

function extractChangedLines(diff, prefix) {
  const marker = prefix === '+' ? '+++' : '---';

  return diff
    .split('\n')
    .filter(line => line.startsWith(prefix) && !line.startsWith(marker))
    .map(line => line.substring(1).trim())
    .filter(line => line && !line.startsWith('Repository,'));
}

function parseRepoChanges(diff, options = {}) {
  const addedRepos = extractChangedLines(diff, '+').map(repoFromLine).filter(Boolean);
  const removedRepos = extractChangedLines(diff, '-').map(repoFromLine).filter(Boolean);

  if (!options.filterModifications) {
    return { added: addedRepos, removed: removedRepos };
  }

  const addedRepositoryNames = new Set(addedRepos.map(repo => repo.repository));
  const removedRepositoryNames = new Set(removedRepos.map(repo => repo.repository));
  const modifiedRepos = new Set(
    [...addedRepositoryNames].filter(repository => removedRepositoryNames.has(repository))
  );

  return {
    added: addedRepos.filter(repo => !modifiedRepos.has(repo.repository)),
    removed: removedRepos.filter(repo => !modifiedRepos.has(repo.repository))
  };
}

function getCommitMetadata(rootDir) {
  const commitLine = execSync(
    'git log -1 --pretty=format:"%H|%an|%ae|%at|%s"',
    { encoding: 'utf8', cwd: rootDir }
  );
  const [hash, author, email, timestamp, ...messageParts] = commitLine.trim().split('|');

  return {
    hash,
    author,
    email,
    timestamp,
    message: messageParts.join('|')
  };
}

module.exports = { extractChangedLines, parseRepoChanges, getCommitMetadata };
