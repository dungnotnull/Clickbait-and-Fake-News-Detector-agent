import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LanguageDetector, SUPPORTED_LANGUAGES } from '../scripts/utils/language-detector.js';

const detector = new LanguageDetector();

test('detects English from English stopwords', () => {
  const r = detector.detect('The president of the United States announced a new policy in the White House.');
  assert.equal(r.language, 'en');
  assert.ok(r.confidence > 0);
});

test('detects Spanish from Spanish stopwords', () => {
  const r = detector.detect('El presidente de la república anunció una nueva política para el país.');
  assert.equal(r.language, 'es');
});

test('detects French from French stopwords', () => {
  const r = detector.detect('Le président de la république a annoncé une nouvelle politique pour le pays.');
  assert.equal(r.language, 'fr');
});

test('detects German from German stopwords', () => {
  const r = detector.detect('Der Präsident der Republik hat eine neue Politik für das Land angekündigt.');
  assert.equal(r.language, 'de');
});

test('resolve prefers explicit language over detection', () => {
  assert.equal(detector.resolve('fr', 'The president announced the policy.'), 'fr');
});

test('resolve falls back to detection when explicit is empty', () => {
  assert.equal(detector.resolve(undefined, 'The president of the United States announced policy.'), 'en');
});

test('supported languages include the big six', () => {
  for (const lang of ['en', 'es', 'fr', 'de', 'it', 'pt']) {
    assert.ok(SUPPORTED_LANGUAGES.includes(lang), `missing ${lang}`);
  }
});

test('empty text yields english with zero confidence', () => {
  const r = detector.detect('');
  assert.equal(r.language, 'en');
  assert.equal(r.confidence, 0);
});
