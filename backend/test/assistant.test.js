const assert = require('node:assert/strict');
const { test } = require('node:test');
const { retrieve, verifiedExcerpts } = require('../routes/assistant');
const corpus = [{
  title: 'Synthetic tenancy fixture', url: 'https://na.gov.pk/',
  reviewedAt: '2026-11-29', excerpt: 'This tenancy test excerpt is synthetic and contains no statement of law.',
}];

test('unsupported questions and fabricated provider citations produce no excerpts', () => {
  assert.deepEqual(retrieve(corpus, 'unrelated astronomy'), []);
  assert.deepEqual(verifiedExcerpts({ excerpts: [
    { index: 99, quote: corpus[0].excerpt },
    { index: 0, quote: 'Invented Pakistani legal provision 823.' },
    { index: '0', quote: corpus[0].excerpt },
  ] }, corpus), []);
});

test('takes citations only from the server corpus and deduplicates quoted evidence', () => {
  const evidence = { index: 0, quote: corpus[0].excerpt, url: 'https://untrusted.example' };
  assert.deepEqual(retrieve(corpus, 'tenancy'), corpus);
  assert.deepEqual(verifiedExcerpts({ excerpts: [evidence, evidence] }, corpus), [{
    quote: corpus[0].excerpt, title: corpus[0].title, url: corpus[0].url, reviewedAt: corpus[0].reviewedAt,
  }]);
});
