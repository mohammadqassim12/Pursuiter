import { Router } from "express";
import { ObjectId } from "mongodb";
import { schemas, validateBody, validateIdParam } from "../lib/validation.js";

export function jobRoutes({ db, sessions }) {
  const router = Router();
  const jobs = db.collection("jobs");
  const { requireUser, requireRole } = sessions;
  router.param("id", validateIdParam);

  const companyJob = (req) => ({
    _id: new ObjectId(req.params.id),
    company: req.user.companyName,
  });

  router.get("/jobs", requireUser, async (req, res) => {
    res.json(await jobs.find().toArray());
  });

  router.get("/jobs/:id", requireUser, async (req, res) => {
    const job = await jobs.findOne({ _id: new ObjectId(req.params.id) });
    if (!job) return res.status(404).json({ message: "Job not found" });
    res.json(job);
  });

  router.post(
    "/jobs/add",
    requireRole("recruiter"),
    validateBody(schemas.job),
    async (req, res) => {
      const { user } = req;
      if (!user.companyName) {
        return res.status(403).json({ message: "Join a company first" });
      }
      const { insertedId } = await jobs.insertOne({
        ...req.body,
        company: user.companyName,
        recruiterID: user._id.toString(),
        postedBy: user.fullName,
        lastEditedBy: user.fullName,
      });
      res.status(201).json({ message: "Job added!", insertedId });
    },
  );

  router.put(
    "/jobs/:id",
    requireRole("recruiter"),
    validateBody(schemas.job),
    async (req, res) => {
      const job = await jobs.findOneAndUpdate(
        companyJob(req),
        { $set: { ...req.body, lastEditedBy: req.user.fullName } },
        { returnDocument: "after" },
      );
      if (!job) return res.status(404).json({ message: "Job not found" });
      res.json({ message: "Job updated", job });
    },
  );

  router.delete("/jobs/:id", requireRole("recruiter"), async (req, res) => {
    const { deletedCount } = await jobs.deleteOne(companyJob(req));
    if (!deletedCount) {
      return res.status(404).json({ message: "Job not found" });
    }
    await db.collection("applications").deleteMany({ jobID: req.params.id });
    res.json({ message: "Job deleted!" });
  });

  return router;
}
