import { Router } from "express";
import { ObjectId } from "mongodb";
import { schemas, validateBody, validateIdParam } from "../lib/validation.js";

export function favoriteRoutes({ db, sessions }) {
  const router = Router();
  const users = db.collection("users");
  const { requireUser } = sessions;
  router.param("userId", validateIdParam);

  router.get("/favorites/:userId", requireUser, async (req, res) => {
    if (!req.user._id.equals(req.params.userId)) {
      return res.status(403).json({ message: "These are not your favorites" });
    }
    const favorites = await db
      .collection("jobs")
      .find({ _id: { $in: req.user.favorites || [] } })
      .toArray();
    res.json(favorites);
  });

  router.post(
    "/favorites/add",
    requireUser,
    validateBody(schemas.favorite),
    async (req, res) => {
      await users.updateOne(
        { _id: req.user._id },
        { $addToSet: { favorites: new ObjectId(req.body.jobId) } },
      );
      res.json({ message: "Job added to favorites" });
    },
  );

  router.post(
    "/favorites/remove",
    requireUser,
    validateBody(schemas.favorite),
    async (req, res) => {
      await users.updateOne(
        { _id: req.user._id },
        { $pull: { favorites: new ObjectId(req.body.jobId) } },
      );
      res.json({ message: "Job removed from favorites" });
    },
  );

  return router;
}
