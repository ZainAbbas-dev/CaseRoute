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

test('questions that name an article are answered from that article only', () => {
  const source = (number, excerpt) => ({ title: `Constitution of Pakistan, Article ${number} — Example`, url: 'https://na.gov.pk/', reviewedAt: '2026-11-29', excerpt });
  const articles = ['9', '10A', '14', '19', '24', '25'].map((number) => source(number, `Synthetic text for article ${number} about liberty and equality.`));
  const numbers = (question) => retrieve(articles, question).map((item) => item.title.match(/Article (\w+)/)[1]);
  assert.deepEqual(numbers('What does Article 25 say?'), ['25']);
  assert.deepEqual(numbers('What does article 10a say?'), ['10A']);
  assert.deepEqual(numbers('Compare Articles 9 and 25'), ['9', '25']);
  assert.deepEqual(numbers('What does Article 25A say?'), []);
  assert.deepEqual(numbers('What is Article 6?'), []);
  assert.deepEqual(numbers('What does the Constitution of Pakistan say?'), []);
  assert.equal(numbers('Tell me about liberty').length, 5);
});
