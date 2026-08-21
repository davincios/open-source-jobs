const fs = require('fs');
const path = require('path');
const { parseCSVLine } = require('./lib/csv-diff');

// 解析 CSV 内容，按公司名称字母顺序排序
function parseRows(csvContent) {
    const lines = csvContent.split('\n').map(line => line.replace(/\r$/, ''));
    const headers = parseCSVLine(lines[0]);

    // 找到需要的列的索引
    const repoIndex = headers.indexOf('Repository');
    const companyNameIndex = headers.indexOf('Company Name');
    const companyUrlIndex = headers.indexOf('Company URL');
    const descIndex = headers.indexOf('Description');
    const careerUrlIndex = headers.indexOf('Career URL');

    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (!line.trim()) continue; // 跳过空行

        const columns = parseCSVLine(line);
        rows.push({
            repo: columns[repoIndex] || '',
            companyName: columns[companyNameIndex] || '',
            companyUrl: columns[companyUrlIndex] || '',
            desc: columns[descIndex] || '',
            careerUrl: columns[careerUrlIndex] || ''
        });
    }

    rows.sort((a, b) => a.companyName.localeCompare(b.companyName));

    return rows;
}

// 生成 Markdown 表格
function buildMarkdownTable(rows) {
    let markdownTable = '\n## Job List\n\n';
    markdownTable += '> **Note:** This list is auto-generated. [Better view](https://open-source-jobs.com) | [Edit list](repos.csv) | [Add new repo](https://github.com/timqian/open-source-jobs/issues/new?template=new-repository.yml)\n\n';
    markdownTable += '| Company | Repository | Job Page |\n';
    markdownTable += '|---------|------------|----------|\n';

    for (const row of rows) {
        // Company 列：公司名称链接
        const companyLink = `[${row.companyName}](${row.companyUrl})`;

        // Repository 列：仓库链接 + star badge + 描述
        const repoUrl = row.repo.includes('http') ? row.repo : `https://github.com/${row.repo}`;
        const repoLink = `[${row.repo}](${repoUrl})`;
        const starBadge = `![Stars](https://img.shields.io/github/stars/${row.repo}?style=social&label=%20)`;

        // 使用 <br> 在同一单元格内换行
        const repoContent = `${repoLink} ${starBadge}<br>${row.desc}`;

        // Job Page 列
        const jobLink = row.careerUrl ? `[Apply](${row.careerUrl})` : '';

        markdownTable += `| ${companyLink} | ${repoContent} | ${jobLink} |\n`;
    }

    return markdownTable;
}

// 用新表格替换 README 中旧的 Job List 部分
function replaceJobList(readmeContent, markdownTable) {
    const jobListStart = readmeContent.indexOf('## Job List');
    const head = jobListStart !== -1
        ? readmeContent.substring(0, jobListStart).trim()
        : readmeContent;

    return head + markdownTable;
}

function updateReadme() {
    const csvPath = path.join(__dirname, '..', 'repos.csv');
    const csvContent = fs.readFileSync(csvPath, 'utf8');

    const rows = parseRows(csvContent);
    const markdownTable = buildMarkdownTable(rows);

    const readmePath = path.join(__dirname, '..', 'README.md');
    const readmeContent = fs.readFileSync(readmePath, 'utf8');

    fs.writeFileSync(readmePath, replaceJobList(readmeContent, markdownTable), 'utf8');

    console.log('✅ README.md updated with job list!');
    console.log(`📊 Added ${rows.length} jobs`);
}

if (require.main === module) {
    updateReadme();
}

module.exports = { parseRows, buildMarkdownTable, replaceJobList, updateReadme };
