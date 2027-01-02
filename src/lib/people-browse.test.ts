import assert from "node:assert/strict";
import Module from "node:module";
import test from "node:test";
import React from "react";

test("photo availability resets the people grid to the first server page", async () => {
  const people = [{ id: "one", photo: true }, { id: "two", photo: false }];
  const path = require.resolve("./data");
  const previous = require.cache[path];
  const data = new Module(path);
  data.exports = {
    listPeople: async ({ withPhoto }: { withPhoto: boolean }) => ({
      items: people.filter((person) => !withPhoto || person.photo),
      page: 1,
      totalPages: withPhoto ? 1 : 2,
    }),
  };
  require.cache[path] = data;
  Object.assign(globalThis, { React });

  try {
    const { PeopleBrowse } = await import("../components/person/people-browse");
    const grid = async (photo?: string) => {
      const page = await PeopleBrowse({
        searchParams: Promise.resolve({ photo }),
        options: { countries: [], genders: [], series: [] },
      });
      return page.props.children[1];
    };

    const all = await grid();
    const filtered = await grid("yes");
    const restored = await grid();
    assert.notEqual(filtered.key, all.key);
    assert.notEqual(restored.key, filtered.key);
    assert.deepEqual(filtered.props.initialItems, [people[0]]);
    assert.equal(filtered.props.initialHasMore, false);
    assert.deepEqual(restored.props.initialItems, people);
    assert.equal(restored.props.initialHasMore, true);
  } finally {
    if (previous) require.cache[path] = previous;
    else delete require.cache[path];
    Reflect.deleteProperty(globalThis, "React");
  }
});
