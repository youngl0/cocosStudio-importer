'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const reportName = /^studio-import-report(?:__.*)?\.json(?:\.meta)?$/;
function reportDirectory(output, projectMode = false) {
  output = path.resolve(output);
  if (projectMode) return path.join(output, 'import-logs', 'cocos-studio', 'studio');
  for (let current = output; current !== path.dirname(current); current = path.dirname(current)) {
    if (path.basename(current).toLowerCase() === 'assets') {
      return path.join(path.dirname(current), 'import-logs', 'cocos-studio', path.relative(current, output) || '_assets');
    }
  }
  // An arbitrary CLI asset directory has no known Creator project root.
  return output + '.import-logs';
}
function assertNoLinks(file) {
  for (let current = path.resolve(file); ; current = path.dirname(current)) {
    try { if (fs.lstatSync(current).isSymbolicLink()) throw Error('导入日志路径不能包含符号链接'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (current === path.dirname(current)) break;
  }
}
function createReport(output, report, projectMode = false) {
  const directory = reportDirectory(output, projectMode);
  assertNoLinks(directory); fs.mkdirSync(directory, { recursive: true });
  for (let attempt = 0; ; attempt++) {
    const name = 'studio-import-report' + (attempt ? '__' + crypto.randomUUID().replace(/-/g, '') : '') + '.json';
    const file = path.join(directory, name);
    if (fs.existsSync(file + '.meta')) continue;
    assertNoLinks(directory);
    try { fs.writeFileSync(file, JSON.stringify(report, null, 2), { flag: 'wx' }); return file; }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
}
function writeReport(file, report) {
  assertNoLinks(file); fs.writeFileSync(file, JSON.stringify(report, null, 2));
}
// Immutable historical evidence may still contain the former assets path.
function resolveReportPath(file) {
  file = path.resolve(file);
  if (!reportName.test(path.basename(file)) || fs.existsSync(file)) return file;
  if (!path.dirname(file).split(path.sep).some(part => part.toLowerCase() === 'assets')) return file;
  return path.join(reportDirectory(path.dirname(file)), path.basename(file));
}
module.exports = { reportDirectory, createReport, writeReport, resolveReportPath, reportName };
