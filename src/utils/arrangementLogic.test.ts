import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSessionHistory,
  buildCloudflareFluxPrompt,
  buildStrictImagePrompt,
  computeCutLengthCm,
  DEFAULT_CLOUDFLARE_IMAGE_MODEL,
  evaluateFlowerBalance,
  isValidCloudflareAccountId,
  normalizeAnalysisPayload,
  normalizePlanAndGuidePayload,
  removeSessionHistory,
  resolveCloudflareModel,
  resolveReferenceCapableCloudflareModels,
  selectActiveImageProvider,
  validateFlowerStep,
  validateVaseStep,
} from './arrangementLogic';
import type { FlowerInput, SessionResult, UploadedPhoto } from '../types/arrangement';

const mockPhoto: UploadedPhoto = {
  id: 'p1',
  previewUrl: '/sample.jpg',
  mimeType: 'image/jpeg',
  fileName: 'sample.jpg',
};

test('validateVaseStep blocks empty vase list and passes with >= 1 photo', () => {
  assert.equal(validateVaseStep([]).valid, false);
  assert.equal(validateVaseStep([mockPhoto]).valid, true);
});

test('validateFlowerStep blocks empty flowers and invalid stem counts, allows blank stemCount', () => {
  assert.equal(validateFlowerStep([]).valid, false);

  const validBlank: FlowerInput[] = [{ id: 'f1', photo: mockPhoto, stemCount: null }];
  assert.equal(validateFlowerStep(validBlank).valid, true);

  const invalidZero: FlowerInput[] = [{ id: 'f1', photo: mockPhoto, stemCount: 0 }];
  assert.equal(validateFlowerStep(invalidZero).valid, false);

  const validCount: FlowerInput[] = [{ id: 'f1', photo: mockPhoto, stemCount: 5 }];
  assert.equal(validateFlowerStep(validCount).valid, true);
});

test('evaluateFlowerBalance flags too-few, balanced, and too-many stems properly', () => {
  const vase = { estimatedHeightCm: 28, mouthWidthCm: 12 };

  const tooFew = evaluateFlowerBalance(vase, [{ stemCount: 2, role: 'chinh' }]);
  assert.equal(tooFew.status, 'too-few');
  assert.ok(tooFew.advisory && tooFew.advisory.includes('2 cành'));

  const balanced = evaluateFlowerBalance(vase, [
    { stemCount: 4, role: 'chinh' },
    { stemCount: 4, role: 'la-dem' },
  ]);
  assert.equal(balanced.status, 'balanced');
  assert.equal(balanced.advisory, null);

  const tooMany = evaluateFlowerBalance(vase, [
    { stemCount: 15, role: 'chinh' },
    { stemCount: 15, role: 'phu' },
  ]);
  assert.equal(tooMany.status, 'too-many');
  assert.ok(tooMany.advisory && tooMany.advisory.includes('30 cành'));
});

test('computeCutLengthCm computes stem length safely relative to vase height', () => {
  assert.equal(computeCutLengthCm(26, 1.5), 39);
  assert.equal(computeCutLengthCm(30, 2.0), 60);
  // Clamps extreme ratios
  assert.equal(computeCutLengthCm(20, 10), 52);
});

test('buildStrictImagePrompt enforces reference fidelity rules and exact stem counts', () => {
  const prompt = buildStrictImagePrompt({
    vase: {
      shape: 'Bình gốm cổ thon',
      estimatedHeightCm: 26,
      mouthWidthCm: 9,
      color: 'Trắng men rạn',
      material: 'Gốm Bát Tràng',
      pattern: 'Men rạn nhẹ',
      stabilityNote: 'Đế chắc',
    },
    flowers: [
      {
        id: 'f1',
        name: 'Hoa mẫu đơn hồng phấn',
        color: 'Hồng phấn',
        bloomSize: 'To 10cm',
        flowerForm: 'Cánh xếp tròn',
        estimatedStemLengthCm: 45,
        role: 'chinh',
        stemCount: 3,
        stemCountWasEstimated: false,
      },
    ],
    plan: {
      styleName: 'Dáng quạt thanh thoát',
      shapeCategory: 'Dáng quạt',
      totalHeightRatio: 1.7,
      targetHeightCm: 44,
      adjustmentNote: null,
      compositionSummary: 'Hoa chính ở tâm',
      placements: [
        {
          flowerId: 'f1',
          flowerName: 'Hoa mẫu đơn hồng phấn',
          stemsUsed: 3,
          role: 'chinh',
          heightRatio: 1.4,
          cutLengthCm: 36,
          positionDescription: 'Cụm trung tâm hơi lệch tam giác',
          angleDescription: 'Nghiêng 15 độ ra trước',
        },
      ],
    },
    occasion: 'phong-khach',
    placement: 'ban-tra',
  });

  assert.ok(prompt.includes('GIỮ NGUYÊN 100% CHIẾC BÌNH'));
  assert.ok(prompt.includes('TUYỆT ĐỐI KHÔNG THÊM'));
  assert.ok(prompt.includes('ĐÚNG 3 cành'));
  assert.ok(prompt.includes('Hoa mẫu đơn hồng phấn'));
  assert.ok(prompt.includes('Góc chụp chính diện'));
});

test('Cloudflare account ID validation, model allowlist, provider routing, and FLUX.2 prompt', () => {
  assert.equal(isValidCloudflareAccountId('a1b2c3d4e5f60718293a4b5c6d7e8f90'), true);
  assert.equal(isValidCloudflareAccountId('../evil/path'), false);
  assert.equal(isValidCloudflareAccountId(''), false);

  assert.equal(resolveCloudflareModel('@cf/black-forest-labs/flux-2-klein-9b'), '@cf/black-forest-labs/flux-2-klein-9b');
  assert.equal(resolveCloudflareModel('../malicious-model'), DEFAULT_CLOUDFLARE_IMAGE_MODEL);
  assert.equal(resolveCloudflareModel(undefined), DEFAULT_CLOUDFLARE_IMAGE_MODEL);

  // Reference-capable resolver upgrades text-only flux-1-schnell to FLUX.2 models (lowest neuron cost first)
  assert.deepEqual(resolveReferenceCapableCloudflareModels('@cf/black-forest-labs/flux-1-schnell'), [
    '@cf/black-forest-labs/flux-2-klein-4b',
    '@cf/black-forest-labs/flux-2-klein-9b',
    '@cf/black-forest-labs/flux-2-dev',
  ]);
  assert.equal(
    resolveReferenceCapableCloudflareModels('@cf/black-forest-labs/flux-2-dev')[0],
    '@cf/black-forest-labs/flux-2-dev'
  );

  assert.equal(selectActiveImageProvider('auto', true), 'cloudflare');
  assert.equal(selectActiveImageProvider('auto', false), 'gemini');
  assert.equal(selectActiveImageProvider('cloudflare', false), 'cloudflare');
  assert.equal(selectActiveImageProvider('gemini', true), 'gemini');

  const cfPrompt = buildCloudflareFluxPrompt({
    vase: {
      shape: 'Bình gốm cổ thon',
      estimatedHeightCm: 26,
      mouthWidthCm: 9,
      color: 'Trắng men rạn',
      material: 'Gốm sứ',
      pattern: 'Men rạn',
      stabilityNote: 'Vững',
    },
    flowers: [
      {
        id: 'f1',
        name: 'Hoa mẫu đơn hồng',
        color: 'Hồng phấn',
        bloomSize: '10cm',
        flowerForm: 'Cánh kép',
        estimatedStemLengthCm: 45,
        role: 'chinh',
        stemCount: 3,
        stemCountWasEstimated: false,
      },
    ],
    plan: {
      styleName: 'Dáng quạt',
      shapeCategory: 'Quạt mềm',
      totalHeightRatio: 1.7,
      targetHeightCm: 44,
      adjustmentNote: null,
      compositionSummary: 'Hoa chính ở giữa',
      placements: [
        {
          flowerId: 'f1',
          flowerName: 'Hoa mẫu đơn hồng',
          stemsUsed: 3,
          role: 'chinh',
          heightRatio: 1.4,
          cutLengthCm: 36,
          positionDescription: 'Trung tâm',
          angleDescription: 'Nghiêng 15 độ',
        },
      ],
    },
    occasion: 'phong-khach',
    placement: 'ban-tra',
    referencedFlowerCount: 1,
  });

  assert.ok(cfPrompt.includes('EXACT vase from image 0'));
  assert.ok(cfPrompt.includes('from image 1'));
  assert.ok(cfPrompt.includes('3 stems'));
  assert.ok(cfPrompt.length <= 2000);

  const schnellPrompt = buildCloudflareFluxPrompt({
    vase: {
      shape: 'Bình gốm cổ thon',
      estimatedHeightCm: 26,
      mouthWidthCm: 9,
      color: 'Trắng men rạn',
      material: 'Gốm sứ',
      pattern: 'Men rạn',
      stabilityNote: 'Vững',
    },
    flowers: [
      {
        id: 'f1',
        name: 'Hoa anh túc đỏ',
        color: 'Đỏ tươi',
        bloomSize: '8cm',
        flowerForm: 'Cánh mỏng',
        estimatedStemLengthCm: 45,
        role: 'chinh',
        stemCount: 2,
        stemCountWasEstimated: false,
      },
    ],
    plan: {
      styleName: 'Tối giản',
      shapeCategory: 'Đứng thoáng',
      totalHeightRatio: 1.6,
      targetHeightCm: 40,
      adjustmentNote: null,
      compositionSummary: 'Tối giản',
      placements: [
        {
          flowerId: 'f1',
          flowerName: 'Hoa anh túc đỏ',
          stemsUsed: 2,
          role: 'chinh',
          heightRatio: 1.5,
          cutLengthCm: 35,
          positionDescription: 'Trung tâm',
          angleDescription: '15 độ',
        },
      ],
    },
    occasion: 'phong-khach',
    placement: 'ban-tra',
    referencedFlowerCount: 0,
    supportsReferenceImages: false,
  });

  assert.equal(schnellPrompt.includes('image 0'), false);
  assert.ok(schnellPrompt.includes('2 stems of Hoa anh túc đỏ'));
  assert.ok(schnellPrompt.length <= 2000);
});

test('normalizeAnalysisPayload and normalizePlanAndGuidePayload keep flower counts consistent', () => {
  const flowerInputs: FlowerInput[] = [
    { id: 'f1', photo: mockPhoto, stemCount: 3, label: 'Mẫu đơn' },
    { id: 'f2', photo: mockPhoto, stemCount: null, label: 'Lá bạc' },
  ];

  const analysis = normalizeAnalysisPayload(
    {
      vase: { estimatedHeightCm: 25, mouthWidthCm: 9, shape: 'Bình gốm', color: 'Trắng', material: 'Gốm' },
      flowers: [
        { id: 'f1', name: 'Hoa mẫu đơn hồng', detectedStemCount: 5, role: 'chinh' },
        { id: 'f2', name: 'Cành lá bạc', detectedStemCount: 4, role: 'la-dem' },
      ],
    },
    flowerInputs
  );

  // User-provided count (3) takes precedence over detected count (5)
  assert.equal(analysis.flowers[0].stemCount, 3);
  assert.equal(analysis.flowers[0].stemCountWasEstimated, false);
  // Blank user count adopts AI detected count (4)
  assert.equal(analysis.flowers[1].stemCount, 4);
  assert.equal(analysis.flowers[1].stemCountWasEstimated, true);

  const { plan, guide } = normalizePlanAndGuidePayload(
    {
      plan: {
        styleName: 'Cắm tròn tự nhiên',
        placements: [
          { flowerId: 'f1', stemsUsed: 9, heightRatio: 1.4 }, // Should clamp to max 3 available!
          { flowerId: 'f2', stemsUsed: 4, heightRatio: 1.3 },
        ],
      },
      guide: {
        steps: [{ title: 'Cắm hoa chính', action: 'Cắm 3 bông mẫu đơn', cutLength: '35 cm', tip: 'Tách nhẹ cánh' }],
      },
    },
    analysis
  );

  assert.equal(plan.placements[0].stemsUsed, 3);
  assert.equal(plan.placements[1].stemsUsed, 4);
  const flowerPrep = guide.prepList.filter((p) => p.category === 'hoa');
  assert.equal(flowerPrep.length, 2);
  assert.ok(flowerPrep[0].detail.includes('3 cành'));
  assert.ok(flowerPrep[1].detail.includes('4 cành'));
});

test('addSessionHistory and removeSessionHistory maintain ordering and max cap', () => {
  const makeEntry = (id: string) => ({ id } as SessionResult);
  let history: SessionResult[] = [];
  history = addSessionHistory(history, makeEntry('a'), 2);
  history = addSessionHistory(history, makeEntry('b'), 2);
  history = addSessionHistory(history, makeEntry('c'), 2);
  assert.deepEqual(
    history.map((h) => h.id),
    ['c', 'b']
  );
  history = removeSessionHistory(history, 'c');
  assert.deepEqual(
    history.map((h) => h.id),
    ['b']
  );
});
