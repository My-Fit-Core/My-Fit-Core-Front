export type DetectedItem = {
  id: string;
  name: string;
  imageUrl: string;
};

export type ClosetMockOutcome = 'success' | 'empty' | 'error';

const MOCK_GARMENTS = [
  { key: 'striped-shirt', name: '스트라이프 셔츠' },
  { key: 'denim', name: '데님 팬츠' },
  { key: 'cardigan', name: '베이지 가디건' },
];

export function createMockDetectedItems(): DetectedItem[] {
  const analysisId = crypto.getRandomValues(new Uint32Array(4)).join('-');

  // These public URLs can be stored with a saved item and survive route changes and reloads.
  return MOCK_GARMENTS.map(({ key, name }) => ({
    id: `${analysisId}-${key}`,
    name,
    imageUrl: `${import.meta.env.BASE_URL}closet-demo/${key}.png`,
  }));
}
