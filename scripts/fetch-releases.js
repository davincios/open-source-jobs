const fs = require('fs');
const path = require('path');
const childProcess = require('child_process');
const { extractRepos, buildRSS } = require('./lib/csv-diff');

// 把 git log 的一行 "%H|%an|%ae|%at|%s" 解析成 commit 元信息
function parseCommitLine(commitLine) {
  const [hash, author, email, timestamp, ...messageParts] = commitLine.split('|');
  return {
    hash,
    author,
    email,
    timestamp,
    message: messageParts.join('|')
  };
}

function buildUpdateEntry(commit, changes) {
  return {
    id: commit.hash,
    type: 'repo-update',
    title: commit.message,
    message: commit.message,
    date: new Date(parseInt(commit.timestamp) * 1000).toISOString(),
    html_url: `https://github.com/timqian/open-source-jobs/commit/${commit.hash}`,
    author: {
      login: commit.author,
      email: commit.email,
      avatar_url: null,
      html_url: null
    },
    changes
  };
}

async function fetchRepoUpdates() {
  console.log('Fetching repos.csv change history...');

  try {
    // Only show updates from this commit onwards (inclusive)
    const START_COMMIT = 'a23a2f9288f11d627061a7c13d29d21f1ed6b776';

    // Get git log for repos.csv file only, starting from START_COMMIT
    const gitLog = childProcess.execSync(
      `git log --follow --pretty=format:"%H|%an|%ae|%at|%s" ${START_COMMIT}^..HEAD -- repos.csv`,
      { encoding: 'utf8', cwd: path.join(__dirname, '..') }
    );

    if (!gitLog.trim()) {
      console.log('No git history found for repos.csv');
      return [];
    }

    const commits = gitLog.trim().split('\n');
    console.log(`Found ${commits.length} commits that modified repos.csv`);

    const updateData = [];

    for (const commitLine of commits) {
      const commit = parseCommitLine(commitLine);

      try {
        // Get the diff for this commit
        const diff = childProcess.execSync(
          `git show ${commit.hash} -- repos.csv`,
          { encoding: 'utf8', cwd: path.join(__dirname, '..') }
        );

        const changes = {
          added: extractRepos(diff, '+'),
          removed: extractRepos(diff, '-')
        };

        if (changes.added.length > 0 || changes.removed.length > 0) {
          updateData.push(buildUpdateEntry(commit, changes));
        }
      } catch {
        console.warn(`Warning: Could not process commit ${commit.hash.substring(0, 7)}`);
      }
    }

    // Save to file
    const outputPath = path.join(__dirname, '..', 'data', 'updates.json');

    // Create data directory if it doesn't exist
    const dataDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    fs.writeFileSync(outputPath, JSON.stringify(updateData, null, 2), 'utf8');

    console.log(`✅ Update data saved to ${outputPath}`);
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

function generateRSS(updates) {
  try {
    const outputPath = path.join(__dirname, '..', 'public', 'rss.xml');
    fs.writeFileSync(outputPath, buildRSS(updates), 'utf8');

    console.log(`✅ RSS feed generated at ${outputPath}`);
    console.log(`📊 Total RSS items: ${updates.length}`);
  } catch (error) {
    console.error('❌ Error generating RSS:', error.message);
    throw error;
  }
}

if (require.main === module) {
  fetchRepoUpdates();
}

module.exports = { parseCommitLine, buildUpdateEntry, generateRSS, fetchRepoUpdates };
