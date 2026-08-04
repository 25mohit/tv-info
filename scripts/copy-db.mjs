import { MongoClient } from "mongodb";

/**
 * Copy database script: Migrates all collections and indexes from source DB to target DB.
 * Usage: node --env-file=.env.local scripts/copy-db.mjs "<TARGET_MONGODB_URI>"
 */

const sourceUri = process.env.MONGODB_URI?.trim();
const sourceDbName = process.env.MONGODB_DB_NAME?.trim() || "tvinfo";

const targetUri = process.argv[2]?.trim() || process.env.TARGET_MONGODB_URI?.trim();
const targetDbName = process.env.TARGET_MONGODB_DB_NAME?.trim() || sourceDbName;

if (!sourceUri) {
  console.error("❌ MONGODB_URI is not set in .env.local");
  process.exit(1);
}

if (!targetUri) {
  console.error("❌ Target MongoDB URI is required!");
  console.log("\nUsage:\n  node --env-file=.env.local scripts/copy-db.mjs \"<TARGET_MONGODB_URI>\"");
  process.exit(1);
}

console.log("🚀 Starting database migration...");
console.log(`Source DB: ${sourceDbName}`);
console.log(`Target DB: ${targetDbName}`);

const sourceClient = new MongoClient(sourceUri);
const targetClient = new MongoClient(targetUri);

try {
  await sourceClient.connect();
  await targetClient.connect();

  const sourceDb = sourceClient.db(sourceDbName);
  const targetDb = targetClient.db(targetDbName);

  const collections = await sourceDb.listCollections().toArray();
  console.log(`\nFound ${collections.length} collection(s) to migrate:`, collections.map(c => c.name).join(", "));

  for (const colInfo of collections) {
    const colName = colInfo.name;
    if (colName.startsWith("system.")) continue;

    console.log(`\n📦 Migrating collection: ${colName}...`);
    const sourceCol = sourceDb.collection(colName);
    const targetCol = targetDb.collection(colName);

    const docs = await sourceCol.find({}).toArray();
    console.log(`   Found ${docs.length} document(s) in source [${colName}]`);

    if (docs.length > 0) {
      // Clear existing target collection data to prevent duplicates
      await targetCol.deleteMany({});
      
      // Insert in chunks of 500
      const chunkSize = 500;
      for (let i = 0; i < docs.length; i += chunkSize) {
        const chunk = docs.slice(i, i + chunkSize);
        await targetCol.insertMany(chunk);
      }
      console.log(`   ✅ Successfully copied ${docs.length} document(s) to target [${colName}]`);
    } else {
      console.log(`   ℹ️ Collection [${colName}] is empty, skipping document copy.`);
    }

    // Migrate Indexes
    const rawIndexes = await sourceCol.indexes().catch(() => []);
    const userIndexes = rawIndexes.filter(idx => idx.name !== "_id_");
    if (userIndexes.length > 0) {
      console.log(`   Creating ${userIndexes.length} index(es) for [${colName}]...`);
      for (const index of userIndexes) {
        const { key, name, unique, sparse, background, textIndexVersion, weights, default_language, language_override, v, ...options } = index;
        const indexOptions = { name };
        if (unique) indexOptions.unique = unique;
        if (sparse) indexOptions.sparse = sparse;
        if (weights) indexOptions.weights = weights;
        if (default_language) indexOptions.default_language = default_language;
        if (language_override) indexOptions.language_override = language_override;

        await targetCol.createIndex(key, indexOptions).catch(err => {
          console.warn(`   ⚠️ Warning setting index ${name} on [${colName}]: ${err.message}`);
        });
      }
    }
  }

  console.log("\n🎉 Database migration finished successfully!");
} catch (err) {
  console.error("❌ Migration failed:", err);
} finally {
  await sourceClient.close();
  await targetClient.close();
}
