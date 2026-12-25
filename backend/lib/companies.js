export function createCompanies(db) {
  const companies = db.collection("companies");

  const canJoin = async (name, accessCode) => {
    const company = await companies.findOne({ _id: name });
    return !company || company.accessCode === accessCode;
  };

  const join = async (name, accessCode) => {
    await companies.updateOne(
      { _id: name },
      { $setOnInsert: { accessCode } },
      { upsert: true },
    );
    return canJoin(name, accessCode);
  };

  return { canJoin, join };
}
