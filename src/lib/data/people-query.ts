import type {
  Credit,
  ListPeopleParams,
  Paginated,
  Person,
  PersonListItem,
} from "./types";

export function filterPeople(
  people: Person[],
  credits: Credit[],
  params: ListPeopleParams,
): Paginated<PersonListItem> {
  const {
    q,
    gender,
    country,
    creditKind,
    seriesId,
    minSeries = 1,
    withPhoto,
    sort = "connected",
    page = 1,
    pageSize = 24,
  } = params;

  const creditsByPerson = new Map<string, Credit[]>();
  for (const credit of credits) {
    const existing = creditsByPerson.get(credit.personId) ?? [];
    existing.push(credit);
    creditsByPerson.set(credit.personId, existing);
  }

  const query = q?.trim().toLocaleLowerCase();
  let items = people.flatMap<PersonListItem>((person) => {
    const personCredits = creditsByPerson.get(person.id) ?? [];
    const seriesCount = new Set(personCredits.map((credit) => credit.seriesId))
      .size;
    const matches =
      (!query || person.name.toLocaleLowerCase().includes(query)) &&
      (!gender || person.gender === gender) &&
      (!country || person.country === country) &&
      (!withPhoto || Boolean(person.photoUrl)) &&
      seriesCount >= minSeries &&
      (!creditKind ||
        personCredits.some((credit) => credit.kind === creditKind)) &&
      (!seriesId ||
        personCredits.some((credit) => credit.seriesId === seriesId));
    if (!matches) return [];
    return [
      {
        person,
        seriesCount,
        creditKinds: [...new Set(personCredits.map((credit) => credit.kind))],
      },
    ];
  });

  items = items.sort((a, b) => {
    if (sort === "name") return a.person.name.localeCompare(b.person.name);
    if (sort === "birth-newest") {
      return (b.person.birthDate ?? "").localeCompare(a.person.birthDate ?? "");
    }
    if (sort === "birth-oldest") {
      return (a.person.birthDate ?? "9999").localeCompare(
        b.person.birthDate ?? "9999",
      );
    }
    return (
      b.seriesCount - a.seriesCount ||
      Number(Boolean(b.person.photoUrl)) - Number(Boolean(a.person.photoUrl)) ||
      a.person.name.localeCompare(b.person.name)
    );
  });

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  return {
    items: items.slice((safePage - 1) * pageSize, safePage * pageSize),
    total,
    page: safePage,
    pageSize,
    totalPages,
  };
}
