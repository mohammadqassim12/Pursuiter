import { ObjectId } from "mongodb";
import { z } from "zod";

const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_MAX_BYTES = 72;

const text = z.string().trim();
const requiredText = text.min(1);
const objectId = z
  .string()
  .refine((value) => ObjectId.isValid(value), "Invalid ID")
  .toLowerCase();
const pdfDataUrl = z
  .string()
  .startsWith("data:application/pdf;base64,", "Expected a PDF file");
const email = z.string().trim().toLowerCase().pipe(z.email());
const userType = z.enum(["applicant", "recruiter"]);

const profile = {
  fullName: text.optional(),
  address: text.optional(),
  positions: text.optional(),
  companyName: text.optional(),
  companyAccessCode: text.optional(),
  masterResume: pdfDataUrl.nullish(),
};

const criterionScore = z.object({
  score: z.number().min(0).max(5),
  description: z.string(),
});

export const schemas = {
  login: z.object({
    email: requiredText.toLowerCase(),
    password: z.string(),
  }),
  signup: z.object({
    ...profile,
    userType,
    email,
    fullName: requiredText,
    password: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      )
      .refine(
        (value) => Buffer.byteLength(value) <= BCRYPT_MAX_BYTES,
        `Password must be at most ${BCRYPT_MAX_BYTES} bytes`,
      ),
  }),
  googleSignup: z.object({ idToken: requiredText, userType }),
  googleLogin: z.object({ idToken: requiredText }),
  accessCode: z.object({
    companyName: requiredText,
    companyAccessCode: requiredText,
  }),
  updateUser: z.object({
    ...profile,
    newEmail: email.optional(),
    createConfirm: z.boolean().optional(),
  }),
  job: z.object({
    title: requiredText,
    location: requiredText,
    type: text.default(""),
    applyBy: text.default(""),
    dateCreated: text.default(""),
    hiddenKeywords: text.default(""),
    description: requiredText,
    qualifications: text.default(""),
    coverLetterRequired: text.default(""),
  }),
  application: z.object({
    jobID: objectId,
    resumeData: pdfDataUrl,
    coverLetterData: pdfDataUrl.nullish(),
    applyDate: requiredText,
    totalScore: z.number().min(0).max(10),
    qualificationsScore: criterionScore,
    jobDescriptionScore: criterionScore,
    applicantSummary: z.object({
      longSummary: z.string(),
      shortSummary: z.string(),
    }),
    type: z.enum(["application", "waitlist"]),
  }),
  status: z.object({ status: requiredText }),
  favorite: z.object({ jobId: objectId }),
  prompt: z.object({ prompt: requiredText }),
};

export const validateBody = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const [issue] = result.error.issues;
    const field = issue.path.join(".");
    return res
      .status(400)
      .json({ message: field ? `${field}: ${issue.message}` : issue.message });
  }
  req.body = result.data;
  next();
};

export const validateIdParam = (req, res, next, value) =>
  ObjectId.isValid(value)
    ? next()
    : res.status(400).json({ message: "Invalid ID" });
