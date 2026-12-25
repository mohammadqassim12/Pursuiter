import { MongoClient } from "mongodb";

const saveMissingCompanies = async (db) => {
  const recruiters = db
    .collection("users")
    .find({ userType: "recruiter", companyName: { $gt: "" } });
  for await (const { companyName, companyAccessCode } of recruiters) {
    await db
      .collection("companies")
      .updateOne(
        { _id: companyName },
        { $setOnInsert: { accessCode: companyAccessCode } },
        { upsert: true },
      );
  }
};

export async function connectDatabase({ uri, name = "pursuiter" }) {
  if (!uri) throw new Error("MONGO_URI is required");
  const client = await MongoClient.connect(uri);
  const db = client.db(name);

  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db
    .collection("applications")
    .createIndex({ applicantID: 1, jobID: 1 }, { unique: true });

  await saveMissingCompanies(db);

  return { client, db };
}
