import { cdApiRequest, NotFoundError } from './cdApi';
import { tagsApi } from './tags';

export type Caption = {
  srclang: string;
  label: string;
};

// Raw shape returned by GET /videos (the subset of Bunny's video object we use).
type BunnyVideoPayload = {
  guid: string;
  title: string;
  length: number;
  captions: Caption[];
};

export type Video = {
  guid: string;
  title: string;
  length: string; // formatted MM:SS
  captions: Caption[]; // user-facing tracks; "*-auto" variants filtered out
};

// Person/country come from the backend Fragment (not Bunny), keyed by video guid.
export type VideoMeta = {
  personId: string | null;
  personName: string | null;
  country: string | null;
};

export type EnrichedVideo = Video & VideoMeta & { inFreeBrowsing: boolean };

const formatLength = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const CLIENT_URL = (import.meta.env.VITE_CLIENT_URL ?? '').replace(/\/+$/, '');

export const publicVideoUrl = (guid: string): string => `${CLIENT_URL}/en/free-browsing?id=${guid}`;

export const parseVideo = (video: BunnyVideoPayload): Video => ({
  guid: video.guid,
  title: video.title,
  length: formatLength(video.length ?? 0),
  captions: (video.captions ?? []).filter((caption) => !caption.srclang.endsWith('-auto')),
});

// Fragment id is the Bunny video guid.
type FragmentMetaPayload = {
  id: string;
  attributes: {
    person: { id: string; name: string } | null;
    country: { id: string; name: string } | null;
  };
};

// The public free-browsing page only lists fragments carrying this tag.
const FREE_BROWSING_TAG = 'free browsing';
const TAG_LANGUAGE_CODE = 'EN';

export const videosApi = {
  async getVideos(): Promise<Video[]> {
    const videos = await cdApiRequest<BunnyVideoPayload[]>({
      endpoint: '/videos',
      options: { method: 'GET' },
    });
    return videos.map(parseVideo);
  },

  // Fragment person/country keyed by Bunny video guid — used for filtering the list.
  async getVideoMeta(): Promise<Map<string, VideoMeta>> {
    const { data } = await cdApiRequest<{ data: FragmentMetaPayload[] }>({
      endpoint: '/fragments',
      options: { method: 'GET' },
    });
    const map = new Map<string, VideoMeta>();
    for (const fragment of data) {
      map.set(fragment.id, {
        personId: fragment.attributes.person?.id ?? null,
        personName: fragment.attributes.person?.name ?? null,
        country: fragment.attributes.country?.name ?? null,
      });
    }
    return map;
  },

  // Guids of the videos carrying the free-browsing tag.
  async getFreeBrowsingIds(): Promise<Set<string>> {
    const tags = await tagsApi.getTags();
    const tag = tags.find(({ names }) =>
      names.some((name) => name.languageCode === TAG_LANGUAGE_CODE && name.name.toLowerCase() === FREE_BROWSING_TAG),
    );
    return new Set(tag?.fragments.map((fragment) => fragment.id));
  },

  async getCaptions(videoId: string, srclang: string): Promise<string> {
    try {
      const { vtt } = await cdApiRequest<{ vtt: string }>({
        endpoint: `/videos/${videoId}/captions/${srclang}`,
        options: { method: 'GET' },
      });
      return vtt;
    } catch (error) {
      // A language with no track yet returns 404 — treat as empty.
      if (error instanceof NotFoundError) return '';
      throw error;
    }
  },

  async updateVideo(id: string, data: { title?: string }): Promise<void> {
    await cdApiRequest<void>({
      endpoint: `/videos/${id}`,
      options: { method: 'PATCH', body: JSON.stringify(data) },
    });
  },

  async uploadCaptions(id: string, srclang: string, data: { label: string; vtt: string }): Promise<void> {
    await cdApiRequest<void>({
      endpoint: `/videos/${id}/captions/${srclang}`,
      options: { method: 'PUT', body: JSON.stringify(data) },
    });
  },
};
