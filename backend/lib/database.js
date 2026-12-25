import { randomUUID } from "node:crypto";
import { MongoClient } from "mongodb";

const lowercaseEmails = async (users) => {
  for await (const { _id, email } of users.find({ email: /[A-Z]/ })) {
    const lowercase = email.toLowerCase();
    if (await users.findOne({ email: lowercase })) {
      console.warn(`User ${_id} shares an email with another account`);
      continue;
    }
    await users.updateOne({ _id }, { $set: { email: lowercase } });
  }
};

const saveCompany = (db, name, accessCode) =>
  db
    .collection("companies")
    .updateOne(
      { _id: name },
      { $setOnInsert: { accessCode } },
      { upsert: true },
    );

const saveMissingCompanies = async (db) => {
  const recruiters = db
    .collection("users")
    .find({ userType: "recruiter", companyName: { $gt: "" } });
  for await (const { companyName, companyAccessCode } of recruiters) {
    await saveCompany(db, companyName, companyAccessCode);
  }

  // Jobs can outlive a company's recruiters; a random code keeps strangers out.
  const names = await db.collection("jobs").distinct("company");
  for (const name of names.filter(Boolean)) {
    await saveCompany(db, name, randomUUID());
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

  await lowercaseEmails(db.collection("users"));
  await saveMissingCompanies(db);

  return { client, db };
}
