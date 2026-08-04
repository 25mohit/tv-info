type PublicSeries = { slug: string; publicId: string };
type PublicPerson = { slug: string; publicId: string };
type PublicMovie = { slug: string; publicId: string };

export const seriesUrl = (series: PublicSeries) =>
  `/series/${series.slug}/${series.publicId}`;

export const personUrl = (person: PublicPerson) =>
  `/person/${person.slug}/${person.publicId}`;

export const movieUrl = (movie: PublicMovie) =>
  `/movie/${movie.slug}/${movie.publicId}`;

export const seasonUrl = (series: PublicSeries, season: number) =>
  `${seriesUrl(series)}/season/${season}`;

export const episodeUrl = (
  series: PublicSeries,
  season: number,
  episode: number,
) => `${seasonUrl(series, season)}/episode/${episode}`;
