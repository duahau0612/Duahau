import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFluxMultiRefPrompt,
  clampVariationSeed,
  decodeValidatedImageBase64,
  isCloudflareConfigured,
  isValidCloudflareAccountId,
  sanitizeImageMimeType,
  selectFluxReferenceFlowers,
} from './cloudflareFluxPrompt.ts';
import type { AnalysisResult, ArrangementPlan } from '../types/arrangement.ts';

const SAMPLE_ANALYSIS: AnalysisResult = {
  vase: {
    shape: 'Bình trụ tròn gốm sần',
    estimatedHeightCm: 22,
    mouthWidthCm: 11,
    color: 'Hồng phấn chấm đá',
    material: 'Gốm nhám',
    pattern: 'Chấm hạt tự nhiên',
    stabilityNote: 'Đáy vững',
  },
  flowers: [
    {
      id: 'f-leaf',
      name: 'Lá bạc khuynh diệp',
      color: 'Xanh bạc',
      bloomSize: 'nhỏ',
      flowerForm: 'cành lá',
      estimatedStemLengthCm: 40,
      role: 'la-dem',
      stemCount: 3,
      stemCountWasEstimated: false,
    },
    {
      id: 'f-poppy',
      name: 'Hoa anh túc đỏ',
      color: 'Đỏ thẫm',
      bloomSize: 'trung bình',
      flowerForm: 'bông đơn',
      estimatedStemLengthCm: 45,
      role: 'chinh',
      stemCount: 7,
      stemCountWasEstimated: false,
    },
    {
      id: 'f-orchid',
      name: 'Lan trắng',
      color: 'Trắng',
      bloomSize: 'trung bình',
      flowerForm: 'cành vươn',
      estimatedStemLengthCm: 52,
      role: 'tao-dang',
      stemCount: 2,
      stemCountWasEstimated: false,
    },
    {
      id: 'f-baby',
      name: 'Hoa baby trắng',
      color: 'Trắng kem',
      bloomSize: 'nhỏ',
      flowerForm: 'chùm nhỏ',
      estimatedStemLengthCm: 35,
      role: 'phu',
      stemCount: 2,
      stemCountWasEstimated: false,
    },
  ],
  qualityIssues: [],
  balanceWarning: null,
  summaryNote: 'Hài hòa',
};

const SAMPLE_PLAN: ArrangementPlan = {
  styleName: 'Dáng quạt tự nhiên',
  shapeCategory: 'Dáng quạt',
  totalHeightRatio: 1.7,
  targetHeightCm: 37,
  adjustmentNote: null,
  compositionSummary: 'Cắm anh túc đỏ ở trung tâm, lan trắng vươn hai bên.',
  placements: [
    {
      flowerId: 'f-poppy',
      flowerName: 'Hoa anh túc đỏ',
      stemsUsed: 7,
      role: 'chinh',
      heightRatio: 1.5,
      cutLengthCm: 33,
      positionDescription: 'Cụm trung tâm xòe đều',
      angleDescription: '10-25 độ',
    },
    {
      flowerId: 'f-orchid',
      flowerName: 'Lan trắng',
      stemsUsed: 2,
      role: 'tao-dang',
      heightRatio: 1.7,
      cutLengthCm: 37,
      positionDescription: 'Vươn hai bên phía sau',
      angleDescription: '30 độ',
    },
    {
      flowerId: 'f-leaf',
      flowerName: 'Lá bạc khuynh diệp',
      stemsUsed: 3,
      role: 'la-dem',
      heightRatio: 1.25,
      cutLengthCm: 28,
      positionDescription: 'Viền quanh miệng bình',
      angleDescription: '45 độ',
    },
  ],
};

test('isValidCloudflareAccountId rejects path traversal, placeholders, and non-hex strings', () => {
  assert.equal(isValidCloudflareAccountId('a1b2c3d4e5f60718293a4b5c6d7e8f90'), true);
  assert.equal(isValidCloudflareAccountId('MY_CLOUDFLARE_ACCOUNT_ID'), false);
  assert.equal(isValidCloudflareAccountId('../admin/secret'), false);
  assert.equal(isValidCloudflareAccountId('https://evil.com'), false);
  assert.equal(isValidCloudflareAccountId('short'), false);
  assert.equal(isCloudflareConfigured('a1b2c3d4e5f60718293a4b5c6d7e8f90', 'cf_token_1234567890abcdef'), true);
  assert.equal(isCloudflareConfigured('a1b2c3d4e5f60718293a4b5c6d7e8f90', 'MY_CLOUDFLARE_API_TOKEN'), false);
});

test('selectFluxReferenceFlowers prioritizes focal/accent flowers into 3 slots and preserves extras', () => {
  const flowerImgs = SAMPLE_ANALYSIS.flowers.map((f) => ({
    id: f.id,
    base64Data: 'AAAA',
    mimeType: 'image/jpeg',
  }));
  const refSet = selectFluxReferenceFlowers(flowerImgs, SAMPLE_ANALYSIS.flowers);
  assert.equal(refSet.refFlowers.length, 3);
  assert.equal(refSet.refFlowers[0].flowerId, 'f-poppy'); // chinh first
  assert.equal(refSet.refFlowers[0].slotIndex, 1);
  assert.equal(refSet.refFlowers[1].flowerId, 'f-orchid'); // tao-dang second
  assert.equal(refSet.refFlowers[2].flowerId, 'f-baby'); // phu third
  assert.equal(refSet.extraFlowers.length, 1);
  assert.equal(refSet.extraFlowers[0].id, 'f-leaf');
});

test('buildFluxMultiRefPrompt enforces exact vase, flowers, stem counts, and clean studio backdrop', () => {
  const flowerImgs = SAMPLE_ANALYSIS.flowers.slice(0, 3).map((f) => ({
    id: f.id,
    base64Data: 'AAAA',
    mimeType: 'image/jpeg',
  }));
  const refSet = selectFluxReferenceFlowers(flowerImgs, SAMPLE_ANALYSIS.flowers);
  const prompt = buildFluxMultiRefPrompt({
    analysis: SAMPLE_ANALYSIS,
    plan: SAMPLE_PLAN,
    occasion: 'phong-khach',
    placement: 'ban-tra',
    refSet,
    variationSeed: 2,
  });

  assert.match(prompt, /input image 0/);
  assert.match(prompt, /input image 1/);
  assert.match(prompt, /exactly 7 stems/);
  assert.match(prompt, /Do NOT add any extra flower species/);
  assert.match(prompt, /remove all messy room backgrounds/);
  assert.match(prompt, /variation #2/);
});

test('decodeValidatedImageBase64 and mime sanitizer validate safe payloads cleanly', () => {
  const validBuf = decodeValidatedImageBase64(Buffer.alloc(64, 1).toString('base64'));
  assert.ok(validBuf && validBuf.length === 64);
  assert.equal(decodeValidatedImageBase64('not valid!@#'), null);
  assert.equal(decodeValidatedImageBase64(''), null);
  assert.equal(sanitizeImageMimeType('image/png'), 'image/png');
  assert.equal(sanitizeImageMimeType('text/html'), 'image/jpeg');
  assert.equal(clampVariationSeed(-5), 0);
  assert.equal(clampVariationSeed(42.9), 42);
});
