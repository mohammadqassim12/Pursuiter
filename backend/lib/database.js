import { MongoClient } from "mongodb";

export async function connectDatabase({ uri, name = "pursuiter" }) {
  if (!uri) throw new Error("MONGO_URI is required");
  const client = await MongoClient.connect(uri);
  const db = client.db(name);

  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db
    .collection("applications")
    .createIndex({ applicantID: 1, jobID: 1 }, { unique: true });

  return { client, db };
}
