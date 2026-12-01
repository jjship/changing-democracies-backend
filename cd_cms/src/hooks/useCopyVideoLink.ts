import { useToast } from '@chakra-ui/react';
import { publicVideoUrl } from '../api/videos';

export function useCopyVideoLink() {
  const toast = useToast();

  return async (guid: string) => {
    try {
      await navigator.clipboard.writeText(publicVideoUrl(guid));
      toast({ title: 'Link copied', status: 'success', duration: 2000 });
    } catch (_error) {
      toast({ title: 'Could not copy link', status: 'error', duration: 3000 });
    }
  };
}
