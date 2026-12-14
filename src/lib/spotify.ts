import { normalizeGenres } from "./utils";

export interface SpotifyTrackData {
  title: string;
  duration: number;
}

export interface SpotifyAlbumData {
  title: string;
  artist: string;
  year: number;
  genres: string[];
  cover: string;
  accent: string;
  tracks: SpotifyTrackData[];
}

function hexChannel(value: unknown) {
  const channel = Number(value);
  return Number.isFinite(channel)
    ? Math.min(255, Math.max(0, Math.round(channel))).toString(16).padStart(2, "0")
    : "00";
}

function parseAccent(visual: Record<string, unknown> | undefined) {
  const background = visual?.backgroundBase as Record<string, unknown> | undefined;
  const channels = [background?.red, background?.green, background?.blue].map(Number);
  if (!background || channels.some((channel) => !Number.isFinite(channel))) {
    return "#f2a878";
  }
  return `#${channels.map(hexChannel).join("")}`;
}

function parseCover(visual: Record<string, unknown> | undefined) {
  const images = (visual?.image as Array<Record<string, unknown>> | undefined) ?? [];
  return images.reduce<{ width: number; url: string }>(
    (best, image) => {
      const width = Number(image.maxWidth) || 0;
      const url = typeof image.url === "string" ? image.url : "";
      return url && width > best.width ? { width, url } : best;
    },
    { width: -1, url: "" },
  ).url;
}

async function fetchEntity(
  albumId: string,
): Promise<{ entity: Record<string, unknown>; accessToken: string }> {
  const response = await fetch(`/api/spotify/embed/album/${albumId}`);
  if (!response.ok) {
    throw new Error("Could not reach Spotify. Check the link and try again.");
  }

  const html = await response.text();
  const match = html.match(/__NEXT_DATA__[^>]*>(.*?)<\/script>/s);
  if (!match) throw new Error("Spotify did not return album data.");

  let payload: {
    props?: {
      pageProps?: {
        state?: {
          data?: { entity?: Record<string, unknown> };
          settings?: { session?: { accessToken?: string } };
        };
      };
    };
  };
  try {
    payload = JSON.parse(match[1]);
  } catch {
    throw new Error("Could not decode the Spotify album data.");
  }

  const entity = payload.props?.pageProps?.state?.data?.entity;
  if (!entity) throw new Error("Could not find the album on Spotify.");
  if (entity.type !== "album") throw new Error("That Spotify link is not an album.");
  return {
    entity,
    accessToken: payload.props?.pageProps?.state?.settings?.session?.accessToken ?? "",
  };
}

async function fetchYear(albumId: string): Promise<number> {
  try {
    const response = await fetch(`/api/spotify-meta/album/${albumId}`);
    if (!response.ok) return 0;
    const html = await response.text();
    const match = html.match(/"datePublished":"(\d{4})/);
    const year = match ? Number(match[1]) : 0;
    return year >= 1900 && year <= 2100 ? year : 0;
  } catch {
    return 0;
  }
}

interface SpotifyArtist {
  id?: string;
}

async function fetchSpotifyGenres(albumId: string, accessToken: string) {
  if (!accessToken) return [];
  const headers = { Authorization: `Bearer ${accessToken}` };
  try {
    const response = await fetch(`/api/spotify-api/v1/albums/${albumId}`, { headers });
    if (!response.ok) return [];
    const album = (await response.json()) as {
      genres?: unknown;
      artists?: SpotifyArtist[];
    };

    const artistIds = (album.artists ?? [])
      .map((artist) => artist.id)
      .filter((id): id is string => Boolean(id))
      .slice(0, 2);

    const artistGenres = await Promise.all(
      artistIds.map(async (id) => {
        try {
          const artistResponse = await fetch(`/api/spotify-api/v1/artists/${id}`, {
            headers,
          });
          if (!artistResponse.ok) return [];
          const artist = (await artistResponse.json()) as { genres?: unknown };
          return normalizeGenres(artist.genres);
        } catch {
          return [];
        }
      }),
    );

    return normalizeGenres([...normalizeGenres(album.genres), ...artistGenres.flat()]);
  } catch {
    return [];
  }
}

function genreQuery(title: string, artist: string) {
  return `artist:"${escapeLucene(artist)}" album:"${escapeLucene(title)}"`;
}

async function fetchDeezerGenres(title: string, artist: string) {
  if (!title.trim() || !artist.trim()) return [];
  try {
    const searchResponse = await fetch(
      `/api/deezer/search/album?q=${encodeURIComponent(genreQuery(title, artist))}`,
    );
    if (!searchResponse.ok) return [];
    const search = (await searchResponse.json()) as {
      data?: Array<{ id?: number; title?: string; artist?: { name?: string } }>;
    };
    const wantedTitle = title.trim().toLowerCase();
    const match = search.data?.find(
      (album) => album.id && album.title?.trim().toLowerCase() === wantedTitle,
    );
    if (!match?.id) return [];

    const albumResponse = await fetch(`/api/deezer/album/${match.id}`);
    if (!albumResponse.ok) return [];
    const album = (await albumResponse.json()) as {
      genres?: { data?: Array<{ name?: string }> };
    };
    return normalizeGenres((album.genres?.data ?? []).map((genre) => genre.name));
  } catch {
    return [];
  }
}

function escapeLucene(value: string) {
  return value.replace(/[\\"]/g, "\\$&");
}

function wait(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

const romanNumerals: Record<string, string> = {
  "Ⅰ": "I",
  "Ⅱ": "II",
  "Ⅲ": "III",
  "Ⅳ": "IV",
  "Ⅴ": "V",
  "Ⅵ": "VI",
  "Ⅶ": "VII",
  "Ⅷ": "VIII",
  "Ⅸ": "IX",
  "Ⅹ": "X",
};

function normalizeWords(value: string) {
  return value
    .replace(/[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]/g, (char) => romanNumerals[char] ?? char)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function titleOverlap(candidate: string, wanted: string) {
  const have = new Set(normalizeWords(candidate));
  const want = normalizeWords(wanted);
  if (!want.length) return 0;
  return want.filter((word) => have.has(word)).length / want.length;
}

function searchText(value: string) {
  return value
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type MusicBrainzTags = Array<{ name?: string; count?: number }>;

function tagNames(tags: MusicBrainzTags | undefined, titleWords: Set<string>) {
  const names = [...(tags ?? [])]
    .sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0))
    .map((tag) => tag.name)
    .filter((name): name is string => Boolean(name))
    .filter((name) => {
      const words = normalizeWords(name);
      return !(
        words.length > 0 &&
        words.length <= 3 &&
        words.every((word) => titleWords.has(word))
      );
    });
  return normalizeGenres(names);
}

async function fetchMusicBrainzJson(url: string): Promise<unknown | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return (await response.json()) as unknown;
      if (response.status !== 503) return null;
    } catch {
      return null;
    }
    if (attempt < 2) await wait(900 * (attempt + 1));
  }
  return null;
}

async function searchMusicBrainz(kind: string, query: string, limit: number) {
  return (await fetchMusicBrainzJson(
    `https://musicbrainz.org/ws/2/${kind}/?query=${encodeURIComponent(query)}&fmt=json&limit=${limit}`,
  )) as Record<string, unknown> | null;
}

async function fetchMusicBrainzGenres(title: string, artist: string) {
  if (!title.trim()) return [];

  const titleWords = new Set(normalizeWords(title));
  const queries = [searchText(`${title} ${artist}`), searchText(title)].filter(
    (query) => query.length > 0,
  );

  let releaseTags: string[] = [];
  for (const [index, query] of queries.entries()) {
    const search = await searchMusicBrainz("release-group", query, 8);
    const groups =
      (search?.["release-groups"] as Array<Record<string, unknown>> | undefined) ?? [];

    let best: Record<string, unknown> | null = null;
    let bestRank = -1;
    for (const group of groups) {
      const score = Number(group.score) || 0;
      if (score < 90) continue;
      const overlap = titleOverlap(String(group.title ?? ""), title);
      if (overlap < 0.6) continue;
      const rank = overlap * 1000 + score;
      if (rank > bestRank) {
        best = group;
        bestRank = rank;
      }
    }

    if (best) {
      releaseTags = tagNames(best.tags as MusicBrainzTags | undefined, titleWords);
      if (releaseTags.length >= 2) break;
    }
    if (index < queries.length - 1) await wait(1100);
  }

  if (releaseTags.length >= 2 || !artist.trim()) return releaseTags.slice(0, 6);

  const artistSearch = await searchMusicBrainz("artist", searchText(artist), 5);
  const artists =
    (artistSearch?.artists as Array<Record<string, unknown>> | undefined) ?? [];
  const artistMatch = artists.find((entry) => (Number(entry.score) || 0) >= 90);
  const artistTags = artistMatch
    ? tagNames(artistMatch.tags as MusicBrainzTags | undefined, new Set())
    : [];

  return normalizeGenres([...releaseTags, ...artistTags]).slice(0, 6);
}

export async function fetchSpotifyAlbum(albumId: string): Promise<SpotifyAlbumData> {
  const [{ entity, accessToken }, year] = await Promise.all([
    fetchEntity(albumId),
    fetchYear(albumId),
  ]);
  const visual = entity.visualIdentity as Record<string, unknown> | undefined;
  const tracks = (entity.trackList as Array<Record<string, unknown>> | undefined) ?? [];
  const title = typeof entity.name === "string" ? entity.name : "";
  const artist = typeof entity.subtitle === "string" ? entity.subtitle : "";

  const [spotifyGenres, musicBrainzGenres, deezerGenres] = await Promise.all([
    fetchSpotifyGenres(albumId, accessToken),
    fetchMusicBrainzGenres(title, artist),
    fetchDeezerGenres(title, artist),
  ]);
  const genres = normalizeGenres([
    ...musicBrainzGenres,
    ...deezerGenres,
    ...spotifyGenres,
  ]).slice(0, 6);

  return {
    title,
    artist,
    year,
    genres,
    cover: parseCover(visual),
    accent: parseAccent(visual),
    tracks: tracks
      .map((track) => ({
        title: typeof track.title === "string" ? track.title : "",
        duration: Math.round((Number(track.duration) || 0) / 1000),
      }))
      .filter((track) => track.title),
  };
}
