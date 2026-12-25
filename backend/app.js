import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import { createSessions } from "./lib/session.js";
import { aiRoutes } from "./routes/ai.js";
import { applicationRoutes } from "./routes/applications.js";
import { favoriteRoutes } from "./routes/favorites.js";
import { jobRoutes } from "./routes/jobs.js";
import { userRoutes } from "./routes/users.js";

const MAX_BODY_SIZE = "15mb";
const DUPLICATE_KEY = 11000;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const SIGN_IN_ATTEMPTS = 50;

export function createApp({
  db,
  jwtSecret,
  clientOrigin = "http://localhost:3000",
  verifyGoogleToken,
  generateText,
  signInAttempts = SIGN_IN_ATTEMPTS,
}) {
  const app = express();
  const sessions = createSessions({ db, secret: jwtSecret });
  const authLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES_MS,
    limit: signInAttempts,
    message: { message: "Too many attempts, please try again later" },
  });

  app.disable("x-powered-by");
  app.use(cors({ origin: clientOrigin, credentials: true }));
  app.use(express.json({ limit: MAX_BODY_SIZE }));
  app.use(cookieParser());

  app.use(userRoutes({ db, sessions, verifyGoogleToken, authLimiter }));
  app.use(jobRoutes({ db, sessions }));
  app.use(applicationRoutes({ db, sessions }));
  app.use(favoriteRoutes({ db, sessions }));
  app.use(aiRoutes({ sessions, generateText }));

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.code === DUPLICATE_KEY) {
      return res.status(409).json({ message: "That record already exists" });
    }
    if (error.status && error.status < 500) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error(error);
    res.status(500).json({ message: "Something went wrong" });
  });

  return app;
}
