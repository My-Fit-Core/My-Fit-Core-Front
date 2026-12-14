import { useCallback } from 'react';
import { getGarment, type ClosetReadOptions } from '@/apis/closet';
import { useClosetRead } from '@/hooks/useClosetRead';
import { getGarmentExpiry } from '@/utils/garmentDetails';

export function useGarmentDetail(id: string) {
  const request = useCallback((options: ClosetReadOptions) => getGarment(id, options), [id]);
  return useClosetRead(request, getGarmentExpiry);
}
