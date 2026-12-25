import "dotenv/config";
import { createApp } from "./app.js";
import { connectDatabase } from "./lib/database.js";
import { createGeminiGenerator } from "./lib/gemini.js";
import { createGoogleVerifier } from "./lib/google.js";

const {
  MONGO_URI,
  DB_NAME,
  JWT_SECRET,
  CLIENT_ORIGIN,
  GEMINI_API_KEY,
  GEMINI_MODEL,
  GOOGLE_CLIENT_ID,
  PORT = 4000,
} = process.env;

const { db } = await connectDatabase({ uri: MONGO_URI, name: DB_NAME });
const app = createApp({
  db,
  jwtSecret: JWT_SECRET,
  clientOrigin: CLIENT_ORIGIN,
  verifyGoogleToken: createGoogleVerifier(GOOGLE_CLIENT_ID),
  generateText: createGeminiGenerator({
    apiKey: GEMINI_API_KEY,
    model: GEMINI_MODEL || undefined,
  }),
});

app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
