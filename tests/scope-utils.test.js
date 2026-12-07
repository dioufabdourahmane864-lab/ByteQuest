const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ALL_PDFS,
  selectContentPdfs,
  scopeQuestionStats,
} = require('../scope-utils.js');

const pdfs = [
  { id: 'maths', subject: 'Mathématiques', cards: [{ key: 'maths:1' }] },
  { id: 'info', subject: 'Informatique', cards: [{ key: 'info:1' }] },
];

test('le cours actif ne garde que le PDF sélectionné', () => {
  assert.deepEqual(selectContentPdfs(pdfs, 'info'), [pdfs[1]]);
});

test('le mode tous les PDF garde chaque PDF sans contenu extérieur', () => {
  assert.deepEqual(selectContentPdfs(pdfs, ALL_PDFS), pdfs);
});

test('un identifiant absent ou vide retombe sur tous les PDF du compte', () => {
  assert.deepEqual(selectContentPdfs(pdfs, ''), pdfs);
  assert.deepEqual(selectContentPdfs(pdfs, 'supprimé'), pdfs);
});

test('les statistiques PDF excluent les notions intégrées', () => {
  const stats = {
    'static:html': { q: 'Que signifie HTML ?', subject: 'Informatique' },
    'pdf:info:q0': { q: 'Complète cette phrase…', subject: 'Informatique' },
  };
  const questions = [{ key: 'pdf:info:q0' }];
  const scoped = scopeQuestionStats(stats, questions, (question) => question.key, true);
  assert.deepEqual(Object.keys(scoped), ['pdf:info:q0']);
});

test('sans PDF, les statistiques intégrées restent disponibles', () => {
  const stats = { 'static:html': { q: 'Que signifie HTML ?' } };
  assert.equal(scopeQuestionStats(stats, [], (question) => question.key, false), stats);
});
