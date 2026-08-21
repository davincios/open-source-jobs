const fs = require('fs');
const path = require('path');
const childProcess = require('child_process');
const { parseDiff, buildRSS } = require('./lib/csv-diff');

function generateRSS(updates) {
  try {
    const outputPath = path.join(__dirname, '..', 'public', 'rss.xml');
    fs.writeFileSync(outputPath, buildRSS(updates), 'utf8');

    console.log(`✅ RSS feed generated`);
  } catch (error) {
    console.error('❌ Error generating RSS:', error.message);
    throw error;
  }
}

// 同一 commit 已存在则替换，否则插到最前面，只保留最近 100 条
function mergeUpdate(existingUpdates, newUpdate) {
  const updates = [...existingUpdates];
  const existingIndex = updates.findIndex(u => u.id === newUpdate.id);

  if (existingIndex !== -1) {
    updates[existingIndex] = newUpdate;
  } else {
    updates.unshift(newUpdate);
  }

  return updates.slice(0, 100);
}

function buildUpdateEntry({ commitHash, commitMessage, commitAuthor, commitEmail, commitTimestamp, changes }) {
  return {
    id: commitHash,
    type: 'repo-update',
    title: commitMessage,
    message: commitMessage,
    date: new Date(parseInt(commitTimestamp) * 1000).toISOString(),
    html_url: `https://github.com/timqian/open-source-jobs/commit/${commitHash}`,
    author: {
      login: commitAuthor,
      email: commitEmail,
      avatar_url: null,
      html_url: null
    },
    changes
  };
}

async function generateUpdateFromDiff() {
  console.log('Generating update from repos.csv diff...');

  try {
    const rootDir = path.join(__dirname, '..');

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

    const diff = childProcess.execSync(diffCommand, {
      encoding: 'utf8',
      cwd: rootDir
    });

    if (!diff.trim()) {
      console.log('No changes detected in repos.csv');
      return;
    }

    const changes = parseDiff(diff);

    if (changes.added.length === 0 && changes.removed.length === 0) {
      console.log('No new repos added or removed (only modifications detected)');
      return;
    }

    const gitOutput = (command) => childProcess.execSync(command, { encoding: 'utf8', cwd: rootDir }).trim();

    const newUpdate = buildUpdateEntry({
      commitHash: gitOutput('git rev-parse HEAD'),
      commitMessage: gitOutput('git log -1 --pretty=%s'),
      commitAuthor: gitOutput('git log -1 --pretty=%an'),
      commitEmail: gitOutput('git log -1 --pretty=%ae'),
      commitTimestamp: gitOutput('git log -1 --pretty=%at'),
      changes
    });

    // Read existing updates
    const updatesPath = path.join(__dirname, '..', 'data', 'updates.json');
    let existingUpdates = [];

    if (fs.existsSync(updatesPath)) {
      try {
        existingUpdates = JSON.parse(fs.readFileSync(updatesPath, 'utf8'));
      } catch {
        console.log('Could not parse existing updates.json, starting fresh');
      }
    }

    const updates = mergeUpdate(existingUpdates, newUpdate);
    console.log(`Saved entry for commit ${newUpdate.id.substring(0, 7)}`);

    // Save updates
    const dataDir = path.join(__dirname, '..', 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    fs.writeFileSync(updatesPath, JSON.stringify(updates, null, 2), 'utf8');

    console.log(`✅ Updates saved to ${updatesPath}`);
    console.log(`📊 Added: ${changes.added.length}, Removed: ${changes.removed.length}`);

    // Generate RSS feed
    console.log('\n📡 Generating RSS feed...');
    generateRSS(updates);

  } catch (error) {
    console.error('❌ Error generating update:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  generateUpdateFromDiff();
}

module.exports = { mergeUpdate, buildUpdateEntry, generateRSS, generateUpdateFromDiff };
