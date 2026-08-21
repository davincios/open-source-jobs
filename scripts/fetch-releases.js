/* eslint-disable @typescript-eslint/no-require-imports */
const { execSync } = require('child_process');
const { parseRepoChanges } = require('./lib/diff');
const { createRepoUpdate } = require('./lib/updates');
const { rootDir, updatesPath, writeUpdates } = require('./lib/paths');
const { generateRSS } = require('./lib/rss');

async function fetchRepoUpdates() {
  console.log('Fetching repos.csv change history...');

  try {
    // Only show updates from this commit onwards (inclusive)
    const START_COMMIT = 'a23a2f9288f11d627061a7c13d29d21f1ed6b776';

    // Get git log for repos.csv file only, starting from START_COMMIT
    const gitLog = execSync(
      `git log --follow --pretty=format:"%H|%an|%ae|%at|%s" ${START_COMMIT}^..HEAD -- repos.csv`,
      { encoding: 'utf8', cwd: rootDir }
    );

    if (!gitLog.trim()) {
      console.log('No git history found for repos.csv');
      return [];
    }

    const commits = gitLog.trim().split('\n');
    console.log(`Found ${commits.length} commits that modified repos.csv`);

    const updateData = [];

    for (const commitLine of commits) {
      const [hash, author, email, timestamp, ...messageParts] = commitLine.split('|');
      const message = messageParts.join('|');

      try {
        // Get the diff for this commit
        const diff = execSync(
          `git show ${hash} -- repos.csv`,
          { encoding: 'utf8', cwd: rootDir }
        );

        const { added: addedRepos, removed: removedRepos } = parseRepoChanges(diff);

        if (addedRepos.length > 0 || removedRepos.length > 0) {
          updateData.push(createRepoUpdate({
            hash,
            author,
            email,
            timestamp,
            message,
            added: addedRepos,
            removed: removedRepos
          }));
        }
      } catch {
        console.warn(`Warning: Could not process commit ${hash.substring(0, 7)}`);
      }
    }

    // Save to file
    writeUpdates(updateData);

    console.log(`✅ Update data saved to ${updatesPath}`);
    console.log(`📊 Total repo updates: ${updateData.length}`);

    // Show first 5 updates as preview
    if (updateData.length > 0) {
      console.log('\n📦 Most recent updates:');
      updateData.slice(0, 5).forEach(update => {
        const addedCount = update.changes.added.length;
        const removedCount = update.changes.removed.length;
        const changesSummary = [];
        if (addedCount > 0) changesSummary.push(`+${addedCount} repos`);
        if (removedCount > 0) changesSummary.push(`-${removedCount} repos`);
        console.log(`  - ${update.title.substring(0, 50)}${update.title.length > 50 ? '...' : ''}`);
        console.log(`    ${changesSummary.join(', ')} (${new Date(update.date).toLocaleDateString()})`);
      });
    }

    // Generate RSS feed
    console.log('\n📡 Generating RSS feed...');
    generateRSS(updateData);

  } catch (error) {
    console.error('❌ Error fetching updates:', error.message);
    process.exit(1);
  }
}

fetchRepoUpdates();
