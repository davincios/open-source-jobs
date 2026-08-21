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

function repoFromColumns(columns) {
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

function repoFromLine(line) {
  try {
    const repo = repoFromColumns(parseCSVLine(line));
    return repo.repository ? repo : null;
  } catch {
    return null;
  }
}

module.exports = { parseCSVLine, repoFromColumns, repoFromLine };
