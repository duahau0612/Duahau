import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeArrangementStemSlots,
  normalizeFlowerProfile,
  normalizeHexColor,
  normalizeVaseProfile,
} from './freeCompositorMath';
import type { FlowerPlacementPlan } from '../types/arrangement';

test('normalizeHexColor validates 3-digit and 6-digit hex colors and falls back safely', () => {
  assert.equal(normalizeHexColor('#a1b2c3', '#000000'), '#A1B2C3');
  assert.equal(normalizeHexColor('#f0a', '#000000'), '#FF00AA');
  assert.equal(normalizeHexColor('red', '#123456'), '#123456');
  assert.equal(normalizeHexColor(null, '#ABCDEF'), '#ABCDEF');
});

test('normalizeVaseProfile and normalizeFlowerProfile sanitize invalid enums cleanly', () => {
  const vase = normalizeVaseProfile({
    silhouette: 'cylinder',
    primaryHex: '#dfb8ae',
    secondaryHex: 'bad',
    finish: 'speckled-ceramic',
  });
  assert.equal(vase.silhouette, 'cylinder');
  assert.equal(vase.primaryHex, '#DFB8AE');
  assert.equal(vase.secondaryHex, '#BEB9AC');
  assert.equal(vase.finish, 'speckled-ceramic');

  const leaf = normalizeFlowerProfile({ botanicalStyle: 'unknown' as never, bloomScale: 5 }, 'la-dem');
  assert.equal(leaf.botanicalStyle, 'eucalyptus-leaves');
  assert.equal(leaf.bloomScale, 1.55);
});

test('computeArrangementStemSlots creates exact stem count matching plan and varies angles on regenerate', () => {
  const placements: FlowerPlacementPlan[] = [
    {
      flowerId: 'poppy',
      flowerName: 'Hoa anh túc đỏ',
      stemsUsed: 5,
      role: 'chinh',
      heightRatio: 1.5,
      cutLengthCm: 38,
      positionDescription: 'Cụm trung tâm',
      angleDescription: '15–25 độ',
    },
    {
      flowerId: 'orchid',
      flowerName: 'Lan hồ điệp',
      stemsUsed: 2,
      role: 'tao-dang',
      heightRatio: 1.8,
      cutLengthCm: 47,
      positionDescription: 'Phía sau vươn cao',
      angleDescription: '30 độ',
    },
    {
      flowerId: 'leaf',
      flowerName: 'Lá bạc',
      stemsUsed: 3,
      role: 'la-dem',
      heightRatio: 1.3,
      cutLengthCm: 34,
      positionDescription: 'Hai bên mép bình',
      angleDescription: '45 độ',
    },
  ];

  const slots0 = computeArrangementStemSlots(placements, 0);
  assert.equal(slots0.length, 10);
  assert.equal(slots0.filter((s) => s.flowerId === 'poppy').length, 5);
  assert.equal(slots0.filter((s) => s.flowerId === 'orchid').length, 2);
  assert.equal(slots0.filter((s) => s.flowerId === 'leaf').length, 3);

  const firstFrontIdx = slots0.findIndex((s) => s.layer === 'front');
  const lastBackIdx = slots0.map((s) => s.layer).lastIndexOf('back');
  assert.ok(lastBackIdx < firstFrontIdx);

  const slots1 = computeArrangementStemSlots(placements, 1);
  assert.equal(slots1.length, 10);
  assert.notEqual(slots0[0].angleDeg, slots1[0].angleDeg);
});
