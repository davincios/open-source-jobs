/* eslint-disable @typescript-eslint/no-require-imports */
const { commitUrl } = require('./github-urls');

function createRepoUpdate({ hash, author, email, timestamp, message, added, removed }) {
  return {
    id: hash,
    type: 'repo-update',
    title: message,
    message: message,
    date: new Date(parseInt(timestamp) * 1000).toISOString(),
    html_url: commitUrl(hash),
    author: {
      login: author,
      email: email,
      avatar_url: null,
      html_url: null
    },
    changes: {
      added,
      removed
    }
  };
}

module.exports = { createRepoUpdate };
