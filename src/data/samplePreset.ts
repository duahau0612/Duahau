import type { FlowerInput, SessionResult, UploadedPhoto } from '../types/arrangement';

export const SAMPLE_ASSETS = {
  vase: '/src/assets/images/sample_ceramic_vase_1795884015932.jpg',
  peony: '/src/assets/images/sample_pink_peony_1795884016895.jpg',
  orchid: '/src/assets/images/sample_white_orchid_1795884018393.jpg',
  eucalyptus: '/src/assets/images/sample_eucalyptus_leaves_1795884018837.jpg',
  finished: '/src/assets/images/sample_finished_arrangement_1795884019896.jpg',
} as const;

export function createSampleVasePhoto(): UploadedPhoto {
  return {
    id: 'sample-vase-1',
    previewUrl: SAMPLE_ASSETS.vase,
    mimeType: 'image/jpeg',
    fileName: 'binh-gom-men-ran.jpg',
    isAssetUrl: true,
  };
}

export function createSampleFlowerInputs(): FlowerInput[] {
  return [
    {
      id: 'sample-flower-peony',
      photo: {
        id: 'photo-sample-peony',
        previewUrl: SAMPLE_ASSETS.peony,
        mimeType: 'image/jpeg',
        fileName: 'hoa-mau-don-hong.jpg',
        isAssetUrl: true,
      },
      stemCount: 3,
      label: 'Hoa mẫu đơn hồng phấn',
    },
    {
      id: 'sample-flower-orchid',
      photo: {
        id: 'photo-sample-orchid',
        previewUrl: SAMPLE_ASSETS.orchid,
        mimeType: 'image/jpeg',
        fileName: 'lan-ho-diep-trang.jpg',
        isAssetUrl: true,
      },
      stemCount: 2,
      label: 'Lan hồ điệp trắng',
    },
    {
      id: 'sample-flower-eucalyptus',
      photo: {
        id: 'photo-sample-eucalyptus',
        previewUrl: SAMPLE_ASSETS.eucalyptus,
        mimeType: 'image/jpeg',
        fileName: 'la-bac-khuynh-diep.jpg',
        isAssetUrl: true,
      },
      stemCount: 3,
      label: 'Lá bạc khuynh diệp',
    },
  ];
}

export const DEMO_REFERENCE_SESSION: SessionResult = {
  id: 'demo-session-ceramic-peony',
  createdAt: new Date().toISOString(),
  vasePhotos: [createSampleVasePhoto()],
  flowerInputs: createSampleFlowerInputs(),
  occasion: 'phong-khach',
  placement: 'ban-tra',
  isDemoSample: true,
  resultImageUrl: SAMPLE_ASSETS.finished,
  imageError: null,
  imageErrorCode: null,
  analysis: {
    vase: {
      shape: 'Bình gốm bụng tròn, cổ thon loe nhẹ',
      estimatedHeightCm: 26,
      mouthWidthCm: 9,
      color: 'Trắng ngà ánh xanh ngọc nhạt',
      material: 'Gốm sứ tráng men rạn',
      pattern: 'Men rạn nhẹ thanh lịch',
      stabilityNote: 'Bình dáng bụng bầu khá đầm tay, đặt trên bàn trà rất vững.',
      visualProfile: {
        silhouette: 'tapered-neck',
        primaryHex: '#E0E3DB',
        secondaryHex: '#BCC2B6',
        finish: 'glossy-ceramic',
      },
    },
    flowers: [
      {
        id: 'sample-flower-peony',
        name: 'Hoa mẫu đơn hồng phấn',
        color: 'Hồng phấn nhạt, lá xanh đậm',
        bloomSize: 'Bông to 10–11 cm',
        flowerForm: 'Cánh kép tròn xòe nhiều lớp',
        estimatedStemLengthCm: 48,
        role: 'chinh',
        stemCount: 3,
        stemCountWasEstimated: false,
        visualProfile: {
          botanicalStyle: 'peony-ruffled',
          petalPrimaryHex: '#F0BFC5',
          petalSecondaryHex: '#CF8B95',
          centerHex: '#E8BC5D',
          stemLeafHex: '#466A49',
          bloomScale: 1.15,
        },
      },
      {
        id: 'sample-flower-orchid',
        name: 'Lan hồ điệp trắng',
        color: 'Trắng tinh khôi, nhụy vàng nhạt',
        bloomSize: 'Bông vừa 7–8 cm chạy dọc cành',
        flowerForm: 'Cành vươn cong có nụ đầu ngọn',
        estimatedStemLengthCm: 62,
        role: 'tao-dang',
        stemCount: 2,
        stemCountWasEstimated: false,
        visualProfile: {
          botanicalStyle: 'orchid-branch',
          petalPrimaryHex: '#FAF9F6',
          petalSecondaryHex: '#D8D6CE',
          centerHex: '#E6C255',
          stemLeafHex: '#55784B',
          bloomScale: 1.0,
        },
      },
      {
        id: 'sample-flower-eucalyptus',
        name: 'Lá bạc khuynh diệp',
        color: 'Xanh bạc dịu mắt',
        bloomSize: 'Lá tròn nhỏ đều dọc nhánh',
        flowerForm: 'Nhánh lá mềm tỏa rộng',
        estimatedStemLengthCm: 44,
        role: 'la-dem',
        stemCount: 3,
        stemCountWasEstimated: false,
        visualProfile: {
          botanicalStyle: 'eucalyptus-leaves',
          petalPrimaryHex: '#7D9884',
          petalSecondaryHex: '#597461',
          centerHex: '#6F8B75',
          stemLeafHex: '#627C67',
          bloomScale: 1.0,
        },
      },
    ],
    qualityIssues: [],
    balanceWarning: null,
    summaryNote: 'Tỷ lệ 8 cành (3 hoa chính, 2 cành tạo dáng, 3 lá đệm) rất vừa vặn cho miệng bình rộng 9 cm.',
  },
  plan: {
    styleName: 'Dáng quạt tỏa mềm phòng khách',
    shapeCategory: 'Dáng chữ V mở rộng thanh thoát',
    totalHeightRatio: 1.8,
    targetHeightCm: 47,
    adjustmentNote: null,
    compositionSummary:
      'Cắm 3 bông mẫu đơn hồng tạo cụm tam giác làm tâm điểm gần miệng bình, vươn 2 cành lan hồ điệp trắng chéo hai bên lấy chiều cao, rồi viền 3 cành lá bạc tỏa ngang để làm mềm cổ bình.',
    placements: [
      {
        flowerId: 'sample-flower-eucalyptus',
        flowerName: 'Lá bạc khuynh diệp',
        stemsUsed: 3,
        role: 'la-dem',
        heightRatio: 1.3,
        cutLengthCm: 34,
        positionDescription: 'Tỏa thấp hai bên mép bình và một nhánh đệm nhẹ phía sau',
        angleDescription: 'Nghiêng mở 40–50 độ sang trái và phải',
      },
      {
        flowerId: 'sample-flower-peony',
        flowerName: 'Hoa mẫu đơn hồng phấn',
        stemsUsed: 3,
        role: 'chinh',
        heightRatio: 1.4,
        cutLengthCm: 36,
        positionDescription: 'Xếp thành hình tam giác lệch ở chính giữa: 1 bông cao hơn phía sau, 2 bông thấp hơn hướng mặt ra trước',
        angleDescription: 'Bông giữa gần thẳng (10 độ), 2 bông trước nghiêng 20–25 độ',
      },
      {
        flowerId: 'sample-flower-orchid',
        flowerName: 'Lan hồ điệp trắng',
        stemsUsed: 2,
        role: 'tao-dang',
        heightRatio: 1.8,
        cutLengthCm: 47,
        positionDescription: 'Cắm phía sau cụm mẫu đơn, uốn vươn cong đối xứng nhẹ sang hai góc trên trái và phải',
        angleDescription: 'Nghiêng vươn 30–35 độ về hai phía tạo dáng bay',
      },
    ],
  },
  guide: {
    summaryTitle: 'Hướng dẫn cắm bình gốm men rạn dáng quạt thanh thoát',
    prepList: [
      {
        name: 'Xốp cắm hoa khô',
        detail: '1 khối nhỏ cắt vừa khít cổ bình, tụt sâu dưới miệng 1 cm',
        category: 'dung-cu',
      },
      {
        name: 'Kìm cắt dây kẽm',
        detail: 'Dùng cắt hoặc gập gọn phần thân lõi thép bên trong cành hoa',
        category: 'dung-cu',
      },
      {
        name: 'Sỏi hoặc đá nhỏ sạch',
        detail: 'Lót 3–4 cm dưới đáy bình để giữ bình vững khi vươn cành lan cao',
        category: 'dung-cu',
      },
      {
        name: 'Hoa mẫu đơn hồng phấn',
        detail: 'Dùng đủ 3 cành (hoa chính làm tâm điểm)',
        category: 'hoa',
      },
      {
        name: 'Lan hồ điệp trắng',
        detail: 'Dùng đủ 2 cành (tạo dáng vươn cao thanh thoát)',
        category: 'hoa',
      },
      {
        name: 'Lá bạc khuynh diệp',
        detail: 'Dùng đủ 3 cành (tạo nền xanh và che miệng bình)',
        category: 'hoa',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lót đáy và cố định xốp cắm',
        action: 'Đổ lớp sỏi dày khoảng 3 cm xuống đáy bình. Cắt khối xốp khô vừa khít cổ bình, ấn chặt xuống sao cho mặt xốp thấp hơn mép miệng bình khoảng 1 cm.',
        cutLength: 'Chưa cần cắt hoa ở bước này',
        placement: 'Đáy bình và phần cổ bên trong miệng bình',
        tiltAngle: 'Đặt mặt xốp nằm ngang phẳng, không bị lung lay',
        tip: 'Mẹo: Nếu miệng bình trơn, chèn thêm miếng giấy báo vo tròn quanh cạnh xốp để xốp bám chắc không xoay.',
      },
      {
        stepNumber: 2,
        title: 'Tạo khung nền bằng 3 cành lá bạc khuynh diệp',
        action: 'Cắm 2 cành lá bạc tỏa ngang ra hai bên trái và phải sát miệng bình, cành thứ 3 cắm chếch nhẹ ra phía sau để tạo độ sâu.',
        cutLength: 'Gấp 1,3 lần chiều cao bình (khoảng 34 cm, tính cả phần cắm vào xốp)',
        placement: 'Sát mép trái, mép phải và phía sau miệng bình',
        tiltAngle: 'Nghiêng rộng 40–50 độ ra hai bên để khung bình thoáng',
        tip: 'Mẹo: Bẻ nhẹ các nhánh lá nhỏ hướng lên trên và xoay mặt lá ra trước để che kín mép xốp.',
      },
      {
        stepNumber: 3,
        title: 'Đặt 3 bông mẫu đơn hồng phấn làm tâm điểm',
        action: 'Cắm 1 bông cao nhất hơi lùi về sau ở chính giữa, rồi cắm 2 bông còn lại thấp hơn khoảng 3–4 cm ở phía trước bên trái và bên phải tạo hình tam giác đều.',
        cutLength: 'Bông giữa gấp 1,4 lần chiều cao bình (36 cm); 2 bông trước gấp 1,25 lần (32 cm)',
        placement: 'Cụm trung tâm ngay trên miệng bình, cách nhau 1–2 cm không đè cánh',
        tiltAngle: 'Bông giữa nghiêng nhẹ 10 độ, 2 bông trước nghiêng 20–25 độ hướng mặt ra người nhìn',
        tip: 'Mẹo: Gập bớt phần cuống thừa thay vì cắt ngắn ngay từ đầu để dễ điều chỉnh lại độ cao nếu cần.',
      },
      {
        stepNumber: 4,
        title: 'Vươn 2 cành lan hồ điệp trắng tạo dáng cao',
        action: 'Cắm 2 cành lan phía sau bông mẫu đơn trung tâm, một cành hơi cao hơn vươn sang góc trên trái, cành còn lại vươn mềm sang góc trên phải.',
        cutLength: 'Gấp 1,8 lần chiều cao bình (khoảng 47 cm) cho cành cao hơn, cành kia ngắn hơn 3 cm',
        placement: 'Phía sau tâm bình, cắm sâu vào xốp ít nhất 5 cm để giữ thân chắc',
        tiltAngle: 'Nghiêng 30–35 độ sang hai phía, uốn phần đầu ngọn cong rủ nhẹ',
        tip: 'Mẹo: Cầm từng đoạn thân kẽm uốn cong từ từ bằng hai tay để cành lan tạo đường cong mềm tự nhiên, tránh bẻ gập góc nhọn.',
      },
      {
        stepNumber: 5,
        title: 'Kiểm tra tổng thể từ xa 1–2 mét',
        action: 'Đặt bình lên bàn trà, lùi lại 2 bước nhìn chính diện xem có khoảng trống lớn ở cổ bình hay bông nào bị khuất không, rồi xoay nhẹ mặt hoa cho đều.',
        cutLength: 'Giữ nguyên chiều cao đã chốt',
        placement: 'Toàn bộ cụm hoa cân đối trên trục giữa của bình',
        tiltAngle: 'Các mặt bông mẫu đơn và lan cùng hướng về phía trước phòng khách',
        tip: 'Mẹo: Chụp nhanh 1 tấm ảnh bằng điện thoại nhìn lại sẽ phát hiện chỗ lệch dễ hơn nhìn bằng mắt thường.',
      },
    ],
    commonMistakes: [
      {
        problem: 'Cành lan cao bị ngả ra sau hoặc làm nghiêng bình',
        quickFix: 'Kiểm tra lại sỏi dưới đáy bình và cắm chân cành lan hơi chéo ngược về phía trước một chút để đối trọng với phần ngọn uốn cong.',
      },
      {
        problem: '3 bông mẫu đơn xếp thành hàng ngang nhìn cứng',
        quickFix: 'Hạ thấp 2 bông hai bên xuống sát miệng bình hơn 3 cm so với bông giữa và xoay lệch góc mặt hoa một chút.',
      },
      {
        problem: 'Bị lộ cục xốp trắng ở cổ bình khi nhìn ngang',
        quickFix: 'Kéo các lá xanh sẵn có trên cành mẫu đơn xuống sát miệng bình hoặc xoay nhẹ một nhánh lá bạc phủ ngang khe hở.',
      },
    ],
    naturalShapingTips: [
      'Dùng các đầu ngón tay vuốt nhẹ lớp cánh ngoài của hoa mẫu đơn tách xòe ra, tránh để cánh bị bẹp do đóng gói.',
      'Chỉnh từng bông lan hồ điệp xoay nhẹ theo hướng ánh sáng, đầu nụ nhỏ ở ngọn hơi cúi nhẹ tạo cảm giác có sức sống.',
      'Nếu hoa giả bị nhăn nhẹ cánh lụa, hơ nhẹ bằng hơi nước ấm từ khoảng cách 20 cm trong vài giây rồi chỉnh tay.',
    ],
  },
};
