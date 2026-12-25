import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { createApp } from "../app.js";
import { connectDatabase } from "../lib/database.js";

const PASSWORD = "password123";
const PDF = "data:application/pdf;base64,JVBERi0xLjMK";

const recruiter = {
  userType: "recruiter",
  email: "recruiter@example.com",
  password: PASSWORD,
  fullName: "Riley Recruiter",
  companyName: "Tech Corp",
  companyAccessCode: "Code123",
};
const applicant = {
  userType: "applicant",
  email: "applicant@example.com",
  password: PASSWORD,
  fullName: "Alex Applicant",
};
const jobInput = {
  title: "Software Engineer",
  description: "Build and run web services.",
  location: "Toronto, ON",
  hiddenKeywords: "node",
};
const applicationInput = {
  resumeData: PDF,
  applyDate: "2026-01-15",
  totalScore: 8,
  qualificationsScore: { score: 4, description: "Meets most" },
  jobDescriptionScore: { score: 4, description: "Good match" },
  applicantSummary: { longSummary: "Long", shortSummary: "Short" },
  type: "application",
};

let mongo;
let connection;
let app;
let google;
let generateText;

const signUp = async (user) => {
  const agent = request.agent(app);
  const response = await agent.post("/signup").send(user);
  assert.equal(response.status, 201, response.body.message);
  return { agent, id: response.body.userId };
};

const postJob = async ({ agent }) => {
  const response = await agent.post("/jobs/add").send(jobInput);
  assert.equal(response.status, 201, response.body.message);
  return response.body.insertedId;
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  connection = await connectDatabase({ uri: mongo.getUri(), name: "test" });
  app = createApp({
    db: connection.db,
    jwtSecret: "test-secret",
    signInAttempts: 1000,
    verifyGoogleToken: async () => google,
    generateText: (prompt) => generateText(prompt),
  });
});

after(async () => {
  await connection.client.close();
  await mongo.stop();
});

beforeEach(async () => {
  const collections = await connection.db.collections();
  await Promise.all(collections.map((item) => item.deleteMany({})));
  google = null;
  generateText = async () => "fine";
});

describe("accounts", () => {
  it("rejects a second account with the same email", async () => {
    await signUp(applicant);
    const response = await request(app).post("/signup").send(applicant);
    assert.equal(response.status, 409);
  });

  it("asks new recruiters for their company's access code", async () => {
    await signUp(recruiter);
    const response = await request(app)
      .post("/signup")
      .send({
        ...recruiter,
        email: "other@example.com",
        companyAccessCode: "wrong",
      });
    assert.equal(response.status, 400);
  });

  it("logs in with the right password only", async () => {
    await signUp(applicant);
    const { email } = applicant;
    const good = await request(app)
      .post("/login")
      .send({ email, password: PASSWORD });
    const bad = await request(app)
      .post("/login")
      .send({ email, password: "nope" });
    assert.equal(good.status, 200);
    assert.match(good.headers["set-cookie"][0], /HttpOnly/);
    assert.equal(good.body.password, undefined);
    assert.equal(bad.status, 401);
  });

  it("rejects query objects in place of an email", async () => {
    await signUp(applicant);
    const response = await request(app)
      .post("/login")
      .send({ email: { $ne: null }, password: PASSWORD });
    assert.equal(response.status, 400);
  });

  it("requires a session, and logout ends it", async () => {
    assert.equal((await request(app).get("/jobs")).status, 401);
    const { agent } = await signUp(applicant);
    assert.equal((await agent.get("/jobs")).status, 200);
    await agent.post("/logout");
    assert.equal((await agent.get("/jobs")).status, 401);
  });

  it("updates only the logged in user", async () => {
    const { agent, id } = await signUp(applicant);
    const other = await signUp({ ...applicant, email: "other@example.com" });
    const response = await agent.put("/updateUser").send({
      email: "other@example.com",
      fullName: "New Name",
      userType: "recruiter",
      masterResume: PDF,
    });
    assert.equal(response.status, 200);
    assert.equal(response.body.userId, id);

    const mine = await agent.get(`/user/${id}`);
    const theirs = await other.agent.get(`/user/${other.id}`);
    assert.equal(mine.body.fullName, "New Name");
    assert.equal(mine.body.userType, "applicant");
    assert.equal(mine.body.masterResume, PDF);
    assert.equal(theirs.body.fullName, applicant.fullName);
  });

  it("does not move a user to a taken email", async () => {
    const { agent } = await signUp(applicant);
    await signUp({ ...applicant, email: "other@example.com" });
    const response = await agent
      .put("/updateUser")
      .send({ newEmail: "other@example.com" });
    assert.equal(response.status, 400);
  });

  it("does not let a recruiter join a company without its code", async () => {
    await signUp(recruiter);
    const outsider = await signUp({
      ...recruiter,
      email: "outsider@example.com",
      companyName: "Other Corp",
    });
    const response = await outsider.agent
      .put("/updateUser")
      .send({ companyName: "Tech Corp", companyAccessCode: "wrong" });
    assert.equal(response.status, 400);
  });

  it("keeps a company's code after its last recruiter leaves", async () => {
    const { agent, id } = await signUp(recruiter);
    await agent.delete(`/user/${id}`);
    const response = await request(app)
      .post("/signup")
      .send({
        ...recruiter,
        email: "other@example.com",
        companyAccessCode: "wrong",
      });
    assert.equal(response.status, 400);
  });

  it("gives a new company one code when two people sign up at once", async () => {
    const statuses = await Promise.all(
      ["one", "two"].map(async (code) => {
        const response = await request(app)
          .post("/signup")
          .send({
            ...recruiter,
            email: `${code}@example.com`,
            companyAccessCode: code,
          });
        return response.status;
      }),
    );
    assert.deepEqual(statuses.sort(), [201, 400]);
  });

  it("limits guesses of a company's code when changing company", async () => {
    await signUp(recruiter);
    const limited = createApp({
      db: connection.db,
      jwtSecret: "test-secret",
      signInAttempts: 3,
    });
    const agent = request.agent(limited);
    await agent.post("/signup").send({
      ...recruiter,
      email: "outsider@example.com",
      companyName: "Other Corp",
    });
    const statuses = [];
    for (const code of ["1", "2", "3"]) {
      const response = await agent
        .put("/updateUser")
        .send({ companyName: "Tech Corp", companyAccessCode: code });
      statuses.push(response.status);
    }
    assert.deepEqual(statuses, [400, 400, 429]);
  });

  it("ignores letter case in emails", async () => {
    await signUp({ ...applicant, email: "Alex@Example.com" });
    const login = await request(app)
      .post("/login")
      .send({ email: "alex@example.COM", password: PASSWORD });
    assert.equal(login.status, 200);
  });

  it("lets users read and delete only their own account", async () => {
    const mine = await signUp(applicant);
    const other = await signUp({ ...applicant, email: "other@example.com" });
    assert.equal((await mine.agent.get(`/user/${other.id}`)).status, 403);
    assert.equal((await mine.agent.delete(`/user/${other.id}`)).status, 403);
    assert.equal((await mine.agent.delete(`/user/${mine.id}`)).status, 200);
    assert.equal((await mine.agent.get("/jobs")).status, 401);
  });
});

describe("databases from before companies had their own records", () => {
  const reconnect = async () => {
    const { client } = await connectDatabase({
      uri: mongo.getUri(),
      name: "test",
    });
    await client.close();
  };

  it("lowercases stored emails", async () => {
    await signUp(applicant);
    const users = connection.db.collection("users");
    await users.updateOne(
      { email: applicant.email },
      { $set: { email: applicant.email.toUpperCase() } },
    );
    await reconnect();
    const login = await request(app)
      .post("/login")
      .send({ email: applicant.email, password: PASSWORD });
    assert.equal(login.status, 200);
  });

  it("closes companies that have jobs but no recruiter", async () => {
    await connection.db.collection("jobs").insertOne({ company: "Tech Corp" });
    await reconnect();
    const response = await request(app).post("/signup").send(recruiter);
    assert.equal(response.status, 400);
  });
});

describe("Google sign-in", () => {
  const profile = {
    sub: "google-1",
    email: "gina@example.com",
    name: "Gina",
    email_verified: true,
  };
  const signUpWithGoogle = (userType) =>
    request(app)
      .post("/api/auth/google-signup")
      .send({ idToken: "token", userType });

  it("creates an account, then logs in to it", async () => {
    google = profile;
    assert.equal((await signUpWithGoogle("applicant")).status, 201);
    const login = await request(app)
      .post("/api/auth/google-login")
      .send({ idToken: "token" });
    assert.equal(login.status, 200);
    assert.equal(login.body.email, profile.email);
  });

  it("does not join a password account that used the same email", async () => {
    await signUp({ ...applicant, email: profile.email });
    google = profile;
    const login = await request(app)
      .post("/api/auth/google-login")
      .send({ idToken: "token" });
    assert.equal(login.status, 409);
    assert.equal((await signUpWithGoogle("applicant")).status, 409);
  });

  it("refuses the other user type, unknown users and unverified emails", async () => {
    google = profile;
    const unknown = await request(app)
      .post("/api/auth/google-login")
      .send({ idToken: "token" });
    assert.equal(unknown.status, 404);

    await signUpWithGoogle("applicant");
    assert.equal((await signUpWithGoogle("recruiter")).status, 400);

    google = { ...profile, email_verified: false };
    assert.equal((await signUpWithGoogle("applicant")).status, 401);
  });
});

describe("jobs", () => {
  it("lets a recruiter create, edit and delete a job for their company", async () => {
    const session = await signUp(recruiter);
    const jobId = await postJob(session);
    const edited = await session.agent
      .put(`/jobs/${jobId}`)
      .send({ ...jobInput, title: "Senior Engineer", company: "Elsewhere" });
    assert.equal(edited.body.job.title, "Senior Engineer");
    assert.equal(edited.body.job.company, "Tech Corp");
    assert.equal((await session.agent.delete(`/jobs/${jobId}`)).status, 200);
    assert.equal((await session.agent.get(`/jobs/${jobId}`)).status, 404);
  });

  it("keeps applicants and other companies away from a job", async () => {
    const jobId = await postJob(await signUp(recruiter));
    const rival = await signUp({
      ...recruiter,
      email: "rival@example.com",
      companyName: "Rival Corp",
    });
    const seeker = await signUp(applicant);
    assert.equal((await rival.agent.delete(`/jobs/${jobId}`)).status, 404);
    assert.equal(
      (await rival.agent.put(`/jobs/${jobId}`).send(jobInput)).status,
      404,
    );
    assert.equal((await seeker.agent.delete(`/jobs/${jobId}`)).status, 403);
    assert.equal(
      (await seeker.agent.post("/jobs/add").send(jobInput)).status,
      403,
    );
  });

  it("adds and removes favorites", async () => {
    const jobID = await postJob(await signUp(recruiter));
    const { agent, id } = await signUp(applicant);
    await agent.post("/favorites/add").send({ jobId: jobID });
    assert.equal((await agent.get(`/favorites/${id}`)).body[0]._id, jobID);
    await agent.post("/favorites/remove").send({ jobId: jobID });
    assert.deepEqual((await agent.get(`/favorites/${id}`)).body, []);
  });
});

describe("applications", () => {
  const applyToNewJob = async () => {
    const company = await signUp(recruiter);
    const jobID = await postJob(company);
    const seeker = await signUp(applicant);
    const response = await seeker.agent
      .post("/applications/add")
      .send({ ...applicationInput, jobID, applicantID: company.id });
    assert.equal(response.status, 201, response.body.message);
    return { company, seeker, jobID };
  };

  it("stores one application per job under the logged in applicant", async () => {
    const { seeker, jobID } = await applyToNewJob();
    const again = await seeker.agent
      .post("/applications/add")
      .send({ ...applicationInput, jobID: jobID.toUpperCase() });
    assert.equal(again.status, 409);

    const { body } = await seeker.agent.get(`/applications/user/${seeker.id}`);
    assert.equal(body.length, 1);
    assert.equal(body[0].status, "Pending Review");
    assert.equal(body[0].totalScore, 8);
  });

  it("shows the company its applicants without password hashes", async () => {
    const { company, seeker, jobID } = await applyToNewJob();
    const { body } = await company.agent.get(`/applications/${jobID}`);
    assert.equal(body.length, 1);
    assert.equal(body[0]._id, seeker.id);
    assert.equal(body[0].resumeData, PDF);
    assert.equal(body[0].password, undefined);
  });

  it("lets the company, and nobody else, change the status", async () => {
    const { company, seeker, jobID } = await applyToNewJob();
    const rival = await signUp({
      ...recruiter,
      email: "rival@example.com",
      companyName: "Rival Corp",
    });
    const path = `/applications/${seeker.id}/${jobID}/status`;
    const update = ({ agent }) => agent.put(path).send({ status: "Accepted" });
    assert.equal((await update(seeker)).status, 403);
    assert.equal((await update(rival)).status, 404);
    assert.equal((await update(company)).status, 200);

    const details = `/applications/details/${seeker.id}/${jobID}`;
    assert.equal((await seeker.agent.get(details)).body.status, "Accepted");
    assert.equal((await rival.agent.get(details)).status, 404);
    assert.equal((await rival.agent.get(`/applications/${jobID}`)).status, 404);
  });
});

describe("AI feedback", () => {
  it("answers logged in users and hides provider errors", async () => {
    const anonymous = await request(app)
      .post("/generateResponse")
      .send({ prompt: "Hi" });
    assert.equal(anonymous.status, 401);

    const { agent } = await signUp(applicant);
    const ask = (prompt) => agent.post("/generateResponse").send({ prompt });
    assert.equal((await ask("Hi")).body.response, "fine");
    assert.equal((await ask("")).status, 400);

    generateText = async () => {
      throw new Error("secret detail");
    };
    const failed = await ask("Hi");
    assert.equal(failed.status, 502);
    assert.equal(failed.body.message, "Failed to generate response");
  });
});
