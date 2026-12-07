/*
  ByteQuest — règles pures de périmètre d'apprentissage.
  Ce module est chargé dans le navigateur et testé avec node:test.
*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ByteQuestScope = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ALL_PDFS = '__all__';

  /** Un cours actif cible un seul PDF ; le mode global cible tous les PDF du compte. */
  function selectContentPdfs(pdfs, selection) {
    const list = Array.isArray(pdfs) ? pdfs.filter(Boolean) : [];
    if (selection === ALL_PDFS) return list.slice();
    const active = list.find((record) => record && record.id === selection);
    return active ? [active] : list.slice();
  }

  /** Les anciennes statistiques intégrées ne doivent jamais s'ajouter aux questions PDF. */
  function scopeQuestionStats(stats, questions, keyOf, pdfCentric) {
    const source = stats && typeof stats === 'object' ? stats : {};
    if (!pdfCentric) return source;
    const validKeys = new Set((questions || []).map((question) => keyOf(question)));
    return Object.fromEntries(Object.entries(source).filter(([key]) => validKeys.has(key)));
  }

  return { ALL_PDFS, selectContentPdfs, scopeQuestionStats };
});
