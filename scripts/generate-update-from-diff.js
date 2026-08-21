/* eslint-disable @typescript-eslint/no-require-imports */
const { execSync } = require('child_process');
const { parseRepoChanges, getCommitMetadata } = require('./lib/diff');
const { createRepoUpdate } = require('./lib/updates');
const { rootDir, updatesPath, readUpdates, writeUpdates } = require('./lib/paths');
const { generateRSS } = require('./lib/rss');

async function generateUpdateFromDiff() {
  console.log('Generating update from repos.csv diff...');

  try {
    // Determine what to compare
    // In GitHub Actions PR: compare base branch with HEAD
    // In GitHub Actions push: compare HEAD~1 with HEAD
    // Locally: compare HEAD~1 with HEAD
    const baseBranch = process.env.GITHUB_BASE_REF;
    let diffCommand;

    if (baseBranch) {
      // In a PR
      console.log(`Comparing against base branch: origin/${baseBranch}`);
      diffCommand = `git diff origin/${baseBranch}...HEAD -- repos.csv`;
    } else {
      // Direct push or local
      console.log('Comparing HEAD~1...HEAD');
      diffCommand = `git diff HEAD~1 HEAD -- repos.csv`;
    }

    const diff = execSync(diffCommand, {
      encoding: 'utf8',
      cwd: rootDir
    });

    if (!diff.trim()) {
      console.log('No changes detected in repos.csv');
      return;
    }

    // Filter modifications because an added and removed row for the same repo is an edit.
    const { added: finalAddedRepos, removed: finalRemovedRepos } = parseRepoChanges(diff, {
      filterModifications: true
    });

    if (finalAddedRepos.length === 0 && finalRemovedRepos.length === 0) {
      console.log('No new repos added or removed (only modifications detected)');
      return;
    }

    const {
      hash: commitHash,
      message: commitMessage,
      author: commitAuthor,
      email: commitEmail,
      timestamp: commitTimestamp
    } = getCommitMetadata(rootDir);

    const newUpdate = createRepoUpdate({
      hash: commitHash,
      author: commitAuthor,
      email: commitEmail,
      timestamp: commitTimestamp,
      message: commitMessage,
      added: finalAddedRepos,
      removed: finalRemovedRepos
    });

    // Read existing updates
    let existingUpdates = [];

    try {
      existingUpdates = readUpdates();
    } catch {
      console.log('Could not parse existing updates.json, starting fresh');
    }

    // Check if this commit already exists
    const existingIndex = existingUpdates.findIndex(u => u.id === commitHash);
    if (existingIndex !== -1) {
      // Update existing entry
      existingUpdates[existingIndex] = newUpdate;
      console.log(`Updated existing entry for commit ${commitHash.substring(0, 7)}`);
    } else {
      // Add new entry at the beginning
      existingUpdates.unshift(newUpdate);
      console.log(`Added new entry for commit ${commitHash.substring(0, 7)}`);
    }

    // Keep only last 100 updates
    existingUpdates = existingUpdates.slice(0, 100);

    writeUpdates(existingUpdates);

    console.log(`✅ Updates saved to ${updatesPath}`);
    console.log(`📊 Added: ${finalAddedRepos.length}, Removed: ${finalRemovedRepos.length}`);

    // Generate RSS feed
    console.log('\n📡 Generating RSS feed...');
    generateRSS(existingUpdates);

  } catch (error) {
    console.error('❌ Error generating update:', error.message);
    process.exit(1);
  }
}

generateUpdateFromDiff();
