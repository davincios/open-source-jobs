/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '..', '..');
const dataDir = path.join(rootDir, 'data');
const updatesPath = path.join(dataDir, 'updates.json');
const rssPath = path.join(rootDir, 'public', 'rss.xml');

function readUpdates() {
  if (!fs.existsSync(updatesPath)) {
    return [];
  }

  return JSON.parse(fs.readFileSync(updatesPath, 'utf8'));
}

function writeUpdates(updates) {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  fs.writeFileSync(updatesPath, JSON.stringify(updates, null, 2), 'utf8');
}

module.exports = {
  rootDir,
  dataDir,
  updatesPath,
  rssPath,
  readUpdates,
  writeUpdates
};
