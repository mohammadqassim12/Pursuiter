import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";

const COOKIE_NAME = "session";
const SESSION_SECONDS = 24 * 60 * 60;

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
};

export function createSessions({ db, secret }) {
  if (!secret) throw new Error("JWT_SECRET is required");

  const startSession = (res, userId) => {
    const token = jwt.sign({}, secret, {
      subject: userId.toString(),
      expiresIn: SESSION_SECONDS,
    });
    res.cookie(COOKIE_NAME, token, {
      ...cookieOptions,
      maxAge: SESSION_SECONDS * 1000,
    });
  };

  const endSession = (res) => res.clearCookie(COOKIE_NAME, cookieOptions);

  const readUserId = (token) => {
    try {
      return jwt.verify(token, secret, { algorithms: ["HS256"] }).sub;
    } catch {
      return null;
    }
  };

  const requireUser = async (req, res, next) => {
    const userId = readUserId(req.cookies[COOKIE_NAME]);
    const user =
      userId &&
      (await db.collection("users").findOne({ _id: new ObjectId(userId) }));
    if (!user) return res.status(401).json({ message: "Please log in" });
    req.user = user;
    next();
  };

  const requireRole = (role) => [
    requireUser,
    (req, res, next) => {
      if (req.user.userType !== role) {
        return res.status(403).json({ message: `Only a ${role} can do this` });
      }
      next();
    },
  ];

  return { startSession, endSession, requireUser, requireRole };
}
