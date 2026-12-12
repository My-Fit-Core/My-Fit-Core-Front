import { PURSUIT_STYLES, type PursuitStyleId } from '@/constants/pursuitStyles';
import type { PursuitPreferences } from '@/types/pursuit';

const styles = Object.keys(PURSUIT_STYLES) as PursuitStyleId[];

// 각 줄에 일곱 스타일의 사진을 한 장씩 배치한다.
export const diagnosisCards = [1, 2, 3].flatMap((number) =>
  styles.map((style) => {
    const id = `${style}-${number}`;
    return {
      id,
      style,
      imageUrl: new URL(`../assets/images/diagnosis/${id}.webp`, import.meta.url).href,
    };
  }),
);

export function diagnosePursuit(picks: string[]): PursuitPreferences {
  const scores = new Map<PursuitStyleId, number>();
  for (const card of diagnosisCards) {
    if (picks.includes(card.id)) scores.set(card.style, (scores.get(card.style) ?? 0) + 1);
  }
  // 동점이면 추구미 목록 순서를 유지한다. 선택하지 않은 스타일은 제외한다.
  const ranked = styles
    .filter((style) => scores.has(style))
    .sort((a, b) => scores.get(b)! - scores.get(a)!);
  return { primaryStyle: ranked[0], secondaryStyles: ranked.slice(1, 3) };
}
