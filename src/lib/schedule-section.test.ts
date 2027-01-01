import assert from "node:assert/strict";
import test from "node:test";

import { formatScheduleTime } from "../components/home/schedule-section";

test("schedule time formatting preserves valid dates and skips invalid ones", () => {
  const airstamp = "2027-01-01T12:00:00Z";
  for (const showDate of [false, true]) {
    const options = showDate
      ? { day: "numeric" as const, month: "short" as const, hour: "numeric" as const, minute: "2-digit" as const }
      : { hour: "numeric" as const, minute: "2-digit" as const };
    const expected = new Intl.DateTimeFormat("en-IN", options).format(new Date(airstamp));
    assert.equal(formatScheduleTime(airstamp, showDate), expected);
    assert.equal(formatScheduleTime(showDate ? "" : "not-a-date", showDate), null);
  }
});
