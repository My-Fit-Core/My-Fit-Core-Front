/* 추구미 7종. 코드·이름·순서는 백엔드(GET /aesthetics의 code·display_name·style_id)와 같게 */
export const PURSUIT_STYLES = {
  minimal: '미니멀',
  casual: '캐주얼',
  feminine: '러블리/페미닌',
  street: '걸리시 스트릿',
  y2k_vintage: 'Y2K/빈티지',
  office_classic: '오피스/클래식',
  bohemian: '보헤미안',
} as const;

export type PursuitStyleId = keyof typeof PURSUIT_STYLES;
