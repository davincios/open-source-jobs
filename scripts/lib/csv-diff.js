// repos.csv 的解析与 RSS 生成，供 scripts/ 下的脚本共用

// 简单 CSV 解析，处理引号内的逗号
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

function parseRepoLine(line) {
  const columns = parseCSVLine(line);
  return {
    repository: columns[0] || '',
    companyName: columns[1] || '',
    companyUrl: columns[2] || '',
    careerUrl: columns[3] || '',
    tags: columns[4] || '',
    language: columns[5] || '',
    description: columns[6] || ''
  };
}

// 从 diff 中取出以 prefix（'+' 或 '-'）开头的仓库行
function extractRepos(diff, prefix) {
  const fileHeader = prefix.repeat(3);

  return diff
    .split('\n')
    .filter(line => line.startsWith(prefix) && !line.startsWith(fileHeader))
    .map(line => line.substring(1).trim())
    .filter(line => line && !line.startsWith('Repository,'))
    .map(parseRepoLine)
    .filter(repo => repo.repository);
}

// 修改过的行同时出现在 + 和 - 中，既不算新增也不算删除
function parseDiff(diff) {
  const addedRepos = extractRepos(diff, '+');
  const removedRepos = extractRepos(diff, '-');

  const removedRepoNames = new Set(removedRepos.map(r => r.repository));
  const duplicateRepos = new Set(
    addedRepos.map(r => r.repository).filter(name => removedRepoNames.has(name))
  );

  return {
    added: addedRepos.filter(r => !duplicateRepos.has(r.repository)),
    removed: removedRepos.filter(r => !duplicateRepos.has(r.repository))
  };
}

function escapeXml(unsafe) {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildRssDescription(update) {
  let description = '';

  if (!update.changes) return description;

  if (update.changes.added.length > 0) {
    description += `<h3>Added ${update.changes.added.length} ${update.changes.added.length === 1 ? 'repository' : 'repositories'}:</h3><ul>`;

    update.changes.added.forEach(repo => {
      const repoUrl = `https://github.com/${repo.repository}`;
      description += `<li>`;
      description += `<strong><a href="${escapeXml(repoUrl)}">${escapeXml(repo.repository)}</a></strong>`;
      if (repo.companyName) {
        description += ` by ${escapeXml(repo.companyName)}`;
      }
      if (repo.description) {
        description += `<br/>${escapeXml(repo.description)}`;
      }
      if (repo.careerUrl) {
        description += `<br/><a href="${escapeXml(repo.careerUrl)}">Apply for job</a>`;
      }
      description += `</li>`;
    });

    description += '</ul>';
  }

  if (update.changes.removed.length > 0) {
    description += `<p>Removed ${update.changes.removed.length} ${update.changes.removed.length === 1 ? 'repository' : 'repositories'}</p>`;
  }

  return description;
}

function buildRSS(updates) {
  const siteUrl = 'https://open-source-jobs.com';
  const rssUrl = `${siteUrl}/rss.xml`;

  let rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Open Source Jobs - Updates</title>
    <link>${siteUrl}</link>
    <description>Latest job opportunities from open source projects</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${rssUrl}" rel="self" type="application/rss+xml" />
`;

  updates.forEach(update => {
    rss += `
    <item>
      <title>${escapeXml(update.title)}</title>
      <link>${escapeXml(update.html_url)}</link>
      <guid isPermaLink="false">${update.id}</guid>
      <pubDate>${new Date(update.date).toUTCString()}</pubDate>
      <description><![CDATA[${buildRssDescription(update)}]]></description>
    </item>`;
  });

  rss += `
  </channel>
</rss>`;

  return rss;
}

module.exports = {
  parseCSVLine,
  parseRepoLine,
  extractRepos,
  parseDiff,
  escapeXml,
  buildRssDescription,
  buildRSS
};
