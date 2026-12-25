import { Router } from "express";
import { ObjectId } from "mongodb";
import { schemas, validateBody, validateIdParam } from "../lib/validation.js";

export function applicationRoutes({ db, sessions }) {
  const router = Router();
  const jobs = db.collection("jobs");
  const applications = db.collection("applications");
  const { requireUser, requireRole } = sessions;
  router.param("jobID", validateIdParam);
  router.param("applicantID", validateIdParam);

  const ownsJob = async (user, jobID) =>
    user.userType === "recruiter" &&
    Boolean(
      await jobs.findOne({
        _id: new ObjectId(jobID),
        company: user.companyName,
      }),
    );

  router.post(
    "/applications/add",
    requireRole("applicant"),
    validateBody(schemas.application),
    async (req, res) => {
      const applicantID = req.user._id.toString();
      const { jobID } = req.body;
      if (!(await jobs.findOne({ _id: new ObjectId(jobID) }))) {
        return res.status(404).json({ message: "Job not found" });
      }
      if (await applications.findOne({ applicantID, jobID })) {
        return res
          .status(409)
          .json({ message: "You already applied for this job" });
      }
      const { insertedId } = await applications.insertOne({
        ...req.body,
        applicantID,
        status: "Pending Review",
      });
      res.status(201).json({ message: "Application added!", insertedId });
    },
  );

  router.get(
    "/applications/user/:applicantID",
    requireUser,
    async (req, res) => {
      const { applicantID } = req.params;
      if (!req.user._id.equals(applicantID)) {
        return res
          .status(403)
          .json({ message: "These are not your applications" });
      }
      res.json(await applications.find({ applicantID }).toArray());
    },
  );

  router.get(
    "/applications/details/:applicantID/:jobID",
    requireUser,
    async (req, res) => {
      const { applicantID, jobID } = req.params;
      const canRead =
        req.user._id.equals(applicantID) || (await ownsJob(req.user, jobID));
      const application =
        canRead && (await applications.findOne({ applicantID, jobID }));
      if (!application) {
        return res.status(404).json({ message: "Application not found" });
      }
      res.json(application);
    },
  );

  router.put(
    "/applications/:applicantID/:jobID/status",
    requireRole("recruiter"),
    validateBody(schemas.status),
    async (req, res) => {
      const { applicantID, jobID } = req.params;
      const { status } = req.body;
      const { matchedCount } = (await ownsJob(req.user, jobID))
        ? await applications.updateOne(
            { applicantID, jobID },
            { $set: { status } },
          )
        : { matchedCount: 0 };
      if (!matchedCount) {
        return res.status(404).json({ message: "Application not found" });
      }
      res.json({ message: "Application status updated", status });
    },
  );

  router.get(
    "/applications/:jobID",
    requireRole("recruiter"),
    async (req, res) => {
      const { jobID } = req.params;
      if (!(await ownsJob(req.user, jobID))) {
        return res.status(404).json({ message: "Job not found" });
      }
      const received = await applications.find({ jobID }).toArray();
      const applicants = await db
        .collection("users")
        .find({
          _id: { $in: received.map((item) => new ObjectId(item.applicantID)) },
        })
        .project({ fullName: 1, email: 1, address: 1, positions: 1 })
        .toArray();
      const applicationByApplicant = new Map(
        received.map((item) => [item.applicantID, item]),
      );

      res.json(
        applicants.map((applicant) => {
          const { applyDate, resumeData, coverLetterData } =
            applicationByApplicant.get(applicant._id.toString());
          return { ...applicant, applyDate, resumeData, coverLetterData };
        }),
      );
    },
  );

  return router;
}
