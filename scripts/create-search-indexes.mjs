import { MongoClient } from "mongodb";

const uri = process.env.MONGODB_URI?.trim();
if (!uri) throw new Error("MONGODB_URI is required.");

const dbName = process.env.MONGODB_DB_NAME?.trim() || "tvinfo";
const indexName = "tvinfo_search";

const autocomplete = [
  {
    type: "autocomplete",
    analyzer: "lucene.standard",
    tokenization: "edgeGram",
    minGrams: 2,
    maxGrams: 20,
    foldDiacritics: true,
  },
  { type: "string", analyzer: "lucene.standard" },
];

const string = { type: "string", analyzer: "lucene.standard" };

const definitions = {
  series: {
    mappings: {
      dynamic: false,
      fields: {
        title: autocomplete,
        overview: string,
        network: string,
        genres: string,
        industryTags: string,
      },
    },
  },
  movies: {
    mappings: {
      dynamic: false,
      fields: {
        title: autocomplete,
        overview: string,
        studio: string,
        genres: string,
        industryTags: string,
      },
    },
  },
  people: {
    mappings: {
      dynamic: false,
      fields: {
        name: autocomplete,
        bio: string,
        country: string,
      },
    },
  },
};

const client = new MongoClient(uri, { appName: "tvinfo-search-index-setup" });

try {
  await client.connect();
  const db = client.db(dbName);
  for (const [collectionName, definition] of Object.entries(definitions)) {
    const collection = db.collection(collectionName);
    const existing = await collection.listSearchIndexes(indexName).toArray();
    if (existing.length) {
      await collection.updateSearchIndex(indexName, definition);
      console.log(`Updated ${dbName}.${collectionName}.${indexName}`);
    } else {
      await collection.createSearchIndex({ name: indexName, definition });
      console.log(`Created ${dbName}.${collectionName}.${indexName}`);
    }
  }
  console.log("MongoDB Search indexes submitted. Atlas builds them asynchronously.");
} finally {
  await client.close();
}
