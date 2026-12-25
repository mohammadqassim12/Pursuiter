import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { schemas, validateBody } from "../lib/validation.js";

const MINUTE_MS = 60 * 1000;
const PROMPTS_PER_MINUTE = 20;

export function aiRoutes({ sessions, generateText }) {
  const router = Router();
  const promptLimiter = rateLimit({
    windowMs: MINUTE_MS,
    limit: PROMPTS_PER_MINUTE,
    keyGenerator: (req) => req.user._id.toString(),
    message: { message: "Too Many Requests" },
  });

  router.post(
    "/generateResponse",
    sessions.requireUser,
    promptLimiter,
    validateBody(schemas.prompt),
    async (req, res) => {
      if (!generateText) {
        return res
          .status(503)
          .json({ message: "Set GEMINI_API_KEY to use AI feedback" });
      }
      try {
        res.json({ response: await generateText(req.body.prompt) });
      } catch (error) {
        console.error("Gemini request failed:", error.message);
        res.status(502).json({ message: "Failed to generate response" });
      }
    },
  );

  return router;
}
