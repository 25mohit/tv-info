import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { ScheduleSection } from "../components/home/schedule-section";
import type { ScheduleEntry } from "./data/types";

function entry(id: string, airstamp: string): ScheduleEntry {
  return {
    id,
    tvmazeEpisodeId: Number(id),
    airDate: "2027-01-01",
    airstamp,
    seasonNumber: 1,
    episodeNumber: 2,
    episodeTitle: `Episode ${id}`,
    isSeasonPremiere: false,
    isSeriesPremiere: false,
    seriesId: id,
    seriesPublicId: id,
    seriesSlug: `sample-${id}`,
    seriesTitle: `Series ${id}`,
  };
}

// Standalone tsx's JSX transform uses React.createElement; Next handles this in app builds.
Object.assign(globalThis, { React });

const validStamp = "2027-01-01T12:00:00+05:30";
function render(items: ScheduleEntry[], showDate: boolean) {
  const html = renderToStaticMarkup(React.createElement(ScheduleSection, {
    title: "Schedule", description: "Upcoming episodes", items, showDate,
  }));
  return new JSDOM(html);
}

for (const showDate of [false, true]) {
  test(`schedule preserves valid date/time formatting (showDate=${showDate})`, () => {
    const { window } = render([entry("1", validStamp)], showDate);
    try {
      const link = window.document.querySelector('a[href="/series/sample-1/1"]')!;
      const expected = new Intl.DateTimeFormat("en-IN", showDate
        ? { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }
        : { hour: "numeric", minute: "2-digit" }).format(new Date(validStamp));
      assert.match(link.textContent!, /Series 1/);
      assert.ok(link.textContent!.includes(expected));
      assert.ok(!link.textContent!.includes("Time unavailable"));
    } finally {
      window.close();
    }
  });

  test(`missing or invalid airtimes keep all episode links rendered (showDate=${showDate})`, () => {
    // The JSON response is not runtime-validated; include missing/null values too.
    const invalid = ["", "not-a-date", "  ", null, undefined];
    const { window } = render([
      entry("1", validStamp),
      ...invalid.map((stamp, i) => entry(String(i + 2), stamp as ScheduleEntry["airstamp"])),
      entry("7", validStamp),
    ], showDate);
    try {
      const doc = window.document;
      assert.equal(doc.querySelectorAll('[role="listitem"]').length, 7);
      for (const id of ["1", "2", "3", "4", "5", "6", "7"]) {
        const link = doc.querySelector(`a[href="/series/sample-${id}/${id}"]`)!;
        assert.ok(link, `link for episode ${id}`);
        assert.ok(link.textContent!.includes(`Series ${id}`));
        assert.ok(link.textContent!.includes(`Episode ${id}`));
        assert.equal(link.textContent!.includes("Time unavailable"), id !== "1" && id !== "7");
      }
    } finally {
      window.close();
    }
  });
}

test("an empty schedule still renders nothing", () => {
  const { window } = render([], false);
  try {
    assert.equal(window.document.body.innerHTML, "");
  } finally {
    window.close();
  }
});
