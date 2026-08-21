/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('fs');
const { repoUrl } = require('./github-urls');
const { rssPath } = require('./paths');

function escapeXml(unsafe) {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function generateRSS(updates) {
  try {
    const siteUrl = 'https://open-source-jobs.com';
    const rssUrl = `${siteUrl}/rss.xml`;
    const existingRss = fs.existsSync(rssPath) ? fs.readFileSync(rssPath, 'utf8') : '';
    const existingBuildDate = existingRss.match(/<lastBuildDate>(.*?)<\/lastBuildDate>/);
    const lastBuildDate = existingBuildDate ? existingBuildDate[1] : new Date().toUTCString();

    let rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Open Source Jobs - Updates</title>
    <link>${siteUrl}</link>
    <description>Latest job opportunities from open source projects</description>
    <language>en-us</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <atom:link href="${rssUrl}" rel="self" type="application/rss+xml" />
`;

    updates.forEach(update => {
      const title = escapeXml(update.title);
      const link = escapeXml(update.html_url);
      const pubDate = new Date(update.date).toUTCString();
      const guid = update.id;
      let description = '';

      if (update.changes) {
        if (update.changes.added.length > 0) {
          description += `<h3>Added ${update.changes.added.length} ${update.changes.added.length === 1 ? 'repository' : 'repositories'}:</h3><ul>`;

          update.changes.added.forEach(repo => {
            description += `<li>`;
            description += `<strong><a href="${escapeXml(repoUrl(repo.repository))}">${escapeXml(repo.repository)}</a></strong>`;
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
      }

      rss += `
    <item>
      <title>${title}</title>
      <link>${link}</link>
      <guid isPermaLink="false">${guid}</guid>
      <pubDate>${pubDate}</pubDate>
      <description><![CDATA[${description}]]></description>
    </item>`;
    });

    rss += `
  </channel>
</rss>`;

    fs.writeFileSync(rssPath, rss, 'utf8');
    console.log(`✅ RSS feed generated at ${rssPath}`);
    console.log(`📊 Total RSS items: ${updates.length}`);
  } catch (error) {
    console.error('❌ Error generating RSS:', error.message);
    throw error;
  }
}

module.exports = { escapeXml, generateRSS };
