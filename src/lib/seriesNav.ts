import type { SeriesBookItem, SeriesStackGroup } from "@/lib/seriesGrouping";

const SERIES_SNAPSHOT_PREFIX = "lektio_series_view_v1_";

export function buildSeriesPageHref<T extends SeriesBookItem>(
  group: SeriesStackGroup<T>,
  langCode: string
): string {
  return `/courses/series?key=${encodeURIComponent(group.key)}&lang=${encodeURIComponent(langCode)}&title=${encodeURIComponent(group.seriesTitle)}`;
}

export function persistSeriesSnapshot<T extends SeriesBookItem>(
  group: SeriesStackGroup<T>
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      `${SERIES_SNAPSHOT_PREFIX}${group.key}`,
      JSON.stringify({
        key: group.key,
        seriesTitle: group.seriesTitle,
        author: group.author,
        avgKnownPct: group.avgKnownPct,
        items: group.items.map((it) => ({
          id: it.id,
          href: it.href,
          title: it.title,
          author: it.author,
          coverImage: it.coverImage,
          shortLevel: it.shortLevel,
          knownPct: it.knownPct,
          unknownTotalPct: it.unknownTotalPct,
          volumeNum: it.volumeNum,
        })),
      })
    );
  } catch {
    // ignore sessionStorage quota errors
  }
}
