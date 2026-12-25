import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { MongoMemoryServer } from "mongodb-memory-server";
import PDFDocument from "pdfkit";
import { createApp } from "../app.js";
import { connectDatabase } from "../lib/database.js";
import { createGeminiGenerator } from "../lib/gemini.js";

const {
  GEMINI_API_KEY,
  GEMINI_MODEL,
  CLIENT_ORIGIN,
  PORT = 4000,
} = process.env;
const DEMO_PASSWORD = "demo-password";
const DAY_MS = 24 * 60 * 60 * 1000;

const dateFromToday = (days) =>
  new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

const createResume = (name, lines) =>
  new Promise((resolve) => {
    const chunks = [];
    const pdf = new PDFDocument({ margin: 56 });
    pdf.on("data", (chunk) => chunks.push(chunk));
    pdf.on("end", () => {
      const content = Buffer.concat(chunks).toString("base64");
      resolve(`data:application/pdf;base64,${content}`);
    });
    pdf.fontSize(22).text(name).moveDown();
    lines.forEach((line) => pdf.fontSize(12).text(line).moveDown(0.5));
    pdf.end();
  });

const applicants = [
  {
    fullName: "Amara Osei",
    email: "amara@example.com",
    positions: "Backend Developer, Software Engineer",
    resume: [
      "Backend developer with 4 years of experience.",
      "Skills: Node.js, Express, MongoDB, Docker, AWS",
      "Led the move of an order system from one server to small services.",
      "BSc in Computer Science, University of Toronto",
    ],
    application: {
      type: "application",
      scores: [5, 4],
      reasons: ["Meets all qualifications", "Strong service experience"],
      longSummary:
        "Amara has run Node.js services in production and led a migration that split one large system into smaller ones.\n\nA strong match for this role.",
      shortSummary:
        "• 4 years with Node.js\n• Led a service migration\n• MongoDB and Docker",
    },
  },
  {
    fullName: "Jonas Lind",
    email: "jonas@example.com",
    positions: "Full Stack Developer",
    resume: [
      "Full stack developer with 2 years of experience.",
      "Skills: Node.js, React, MongoDB, PostgreSQL",
      "Built the booking pages and API for a travel startup.",
    ],
    application: {
      type: "application",
      scores: [4, 3],
      reasons: ["Meets most qualifications", "Some backend experience"],
      longSummary:
        "Jonas has shipped features on both sides of a travel product and is comfortable owning an API.\n\nA good match, with less operations experience than the posting asks for.",
      shortSummary: "• 2 years full stack\n• Built a booking API",
    },
  },
  {
    fullName: "Priya Nair",
    email: "priya@example.com",
    positions: "Data Analyst",
    resume: [
      "Data analyst with 3 years of experience.",
      "Skills: Python, SQL, Tableau",
      "Built weekly sales reports used by four regional teams.",
    ],
    application: {
      type: "waitlist",
      scores: [1, 2],
      reasons: ["Few qualifications met", "Mostly analysis work"],
      longSummary:
        "Priya turns messy sales data into reports people use.\n\nLimited overlap with a backend role.",
      shortSummary: "• 3 years with SQL and Python",
    },
  },
];

const jobs = [
  {
    title: "Backend Developer",
    location: "Toronto, ON",
    type: "Full-time",
    applyBy: dateFromToday(20),
    dateCreated: dateFromToday(-6),
    hiddenKeywords: "node.js, mongodb",
    coverLetterRequired: "Optional",
    description:
      "Build and run the APIs behind our delivery platform. You will own services from design to production.",
    qualifications: "2+ years with Node.js, MongoDB, REST APIs, Docker",
  },
  {
    title: "Frontend Developer",
    location: "Remote, Canada",
    type: "Contract",
    applyBy: dateFromToday(12),
    dateCreated: dateFromToday(-3),
    hiddenKeywords: "react",
    coverLetterRequired: "None",
    description: "Rebuild our tracking pages so they load fast on slow phones.",
    qualifications: "React, accessibility, CSS",
  },
  {
    title: "Data Analyst Intern",
    location: "Mississauga, ON",
    type: "Internship",
    applyBy: dateFromToday(28),
    dateCreated: dateFromToday(-1),
    hiddenKeywords: "sql",
    coverLetterRequired: "Required",
    description:
      "Turn delivery data into weekly reports for the operations team.",
    qualifications: "SQL, spreadsheets, clear writing",
  },
];

async function seed(db) {
  const password = await bcrypt.hash(DEMO_PASSWORD, 10);
  const recruiter = {
    userType: "recruiter",
    email: "recruiter@example.com",
    fullName: "Riley Chen",
    companyName: "Northbound Delivery",
    companyAccessCode: "northbound",
    address: "100 Queen St W, Toronto, ON",
    password,
    favorites: [],
    createConfirm: true,
  };
  const { insertedId: recruiterID } = await db
    .collection("users")
    .insertOne(recruiter);

  await db.collection("companies").insertOne({
    _id: recruiter.companyName,
    accessCode: recruiter.companyAccessCode,
  });

  const { insertedIds: jobIds } = await db.collection("jobs").insertMany(
    jobs.map((job) => ({
      ...job,
      company: recruiter.companyName,
      recruiterID: recruiterID.toString(),
      postedBy: recruiter.fullName,
      lastEditedBy: recruiter.fullName,
    })),
  );

  for (const { resume, application, ...applicant } of applicants) {
    const resumeData = await createResume(applicant.fullName, resume);
    const { insertedId } = await db.collection("users").insertOne({
      ...applicant,
      userType: "applicant",
      address: "Toronto, ON",
      password,
      favorites: [],
      masterResume: resumeData,
      createConfirm: true,
    });
    const [qualifications, description] = application.scores;
    await db.collection("applications").insertOne({
      applicantID: insertedId.toString(),
      jobID: jobIds[0].toString(),
      resumeData,
      coverLetterData: null,
      applyDate: dateFromToday(-2),
      totalScore: qualifications + description,
      qualificationsScore: {
        score: qualifications,
        description: application.reasons[0],
      },
      jobDescriptionScore: {
        score: description,
        description: application.reasons[1],
      },
      applicantSummary: {
        longSummary: application.longSummary,
        shortSummary: application.shortSummary,
      },
      type: application.type,
      status: "Pending Review",
    });
  }
}

const mongo = await MongoMemoryServer.create();
const { client, db } = await connectDatabase({ uri: mongo.getUri() });
await seed(db);

const server = createApp({
  db,
  jwtSecret: randomBytes(32).toString("hex"),
  clientOrigin: CLIENT_ORIGIN,
  generateText: createGeminiGenerator({
    apiKey: GEMINI_API_KEY,
    model: GEMINI_MODEL || undefined,
  }),
}).listen(PORT, () => {
  console.log(`Demo API on http://localhost:${PORT}`);
  console.log(`Recruiter: recruiter@example.com / ${DEMO_PASSWORD}`);
  console.log(`Applicant: amara@example.com / ${DEMO_PASSWORD}`);
  if (!GEMINI_API_KEY) console.log("GEMINI_API_KEY is not set, AI is off");
});

process.on("SIGINT", async () => {
  server.close();
  await client.close();
  await mongo.stop();
  process.exit(0);
});
