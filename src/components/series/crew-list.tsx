import Link from "next/link";

import type { CrewMember } from "@/lib/data/types";
import { personUrl } from "@/lib/entity-url";

const JOB_LABELS: Record<string, { one: string; many: string }> = {
  Creator: { one: "Created by", many: "Created by" },
  Developer: { one: "Developed by", many: "Developed by" },
  Showrunner: { one: "Showrunner", many: "Showrunners" },
  "Executive Producer": {
    one: "Executive producer",
    many: "Executive producers",
  },
};

/**
 * Editorial credits block — grouped by job with names running inline,
 * the way an encyclopedia lists credits (not a grid of cards).
 */
export function CrewList({ crew }: { crew: CrewMember[] }) {
  const jobs = [...new Set(crew.map((c) => c.job).filter(Boolean))] as string[];

  const groups = jobs
    .map((job) => ({
      job,
      people: crew.filter((c) => c.job === job).map((c) => c.person),
    }))
    .filter((g) => g.people.length > 0);

  if (groups.length === 0) return null;

  return (
    <dl className="max-w-3xl divide-y">
      {groups.map(({ job, people }) => {
        const labels = JOB_LABELS[job] ?? { one: job, many: job };
        return (
          <div
            key={job}
            className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:gap-6"
          >
            <dt className="w-44 shrink-0 text-sm text-muted-foreground">
              {people.length > 1 ? labels.many : labels.one}
            </dt>
            <dd className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              {people.map((person, i) => (
                <span key={person.id} className="flex items-baseline gap-x-2">
                  <Link
                    href={personUrl(person)}
                    className="font-medium underline-offset-4 transition-colors hover:text-primary hover:underline"
                  >
                    {person.name}
                  </Link>
                  {i < people.length - 1 ? (
                    <span aria-hidden className="text-muted-foreground/60">
                      ·
                    </span>
                  ) : null}
                </span>
              ))}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
