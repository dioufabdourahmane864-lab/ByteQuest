const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const sandbox = { window: {} };
vm.createContext(sandbox);
for (const file of ['lang.js', 'lang-extra.js', 'lang-dash.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), sandbox, { filename: file });
}

const dictionaries = sandbox.window.BYTEQUEST_I18N;
const languages = ['fr', 'en', 'es', 'pt', 'de', 'wo', 'zh', 'ar'];
const keys = [
  'pdf.studyAll',
  'pdf.studyAll.active',
  'pdf.studyAll.saved',
  'pdf.studyAll.note',
  'quiz.source.pdfAll',
  'pdf.active.badge',
  'pdf.active.allBadge',
  'pdf.err.type',
  'pdf.err.corrupt',
  'pdf.err.empty',
  'settings.personal.title',
  'settings.personal.hint',
  'settings.personal.pdfs',
  'settings.personal.scores',
  'settings.personal.pdfs.confirm',
  'settings.personal.pdfs.done',
  'settings.personal.pdfs.none',
  'settings.personal.scores.confirm',
  'settings.personal.scores.done',
  'settings.personal.login',
  'settings.personal.error',
];

test('le mode tous les PDF est traduit dans toutes les langues', () => {
  languages.forEach((language) => {
    const dictionary = dictionaries[language] || {};
    keys.forEach((key) => {
      assert.equal(typeof dictionary[key], 'string', `${language} : ${key}`);
      assert.ok(dictionary[key].trim().length > 0, `${language} : ${key} est vide`);
    });
  });
});
