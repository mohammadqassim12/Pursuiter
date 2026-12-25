import bcrypt from "bcrypt";
import { Router } from "express";
import { createCompanies } from "../lib/companies.js";
import { schemas, validateBody, validateIdParam } from "../lib/validation.js";

const BCRYPT_ROUNDS = 10;
const ALREADY_EXISTS = "User already exists, please log in.";
const USE_ORIGINAL_LOGIN =
  "This email already has an account. Please log in the way you signed up.";

const toPublicUser = (user) => ({
  userId: user._id,
  userType: user.userType,
  email: user.email,
  fullName: user.fullName,
  companyName: user.companyName || "",
  companyAccessCode: user.companyAccessCode || "",
  address: user.address || "",
  positions: user.positions || "",
  favorites: user.favorites || [],
  createConfirm: user.createConfirm,
});

const withResume = (user) => ({
  ...toPublicUser(user),
  masterResume: user.masterResume || null,
});

const withoutUndefined = (fields) =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );

export function userRoutes({ db, sessions, verifyGoogleToken, authLimiter }) {
  const router = Router();
  const users = db.collection("users");
  const companies = createCompanies(db);
  const { startSession, endSession, requireUser } = sessions;
  router.param("id", validateIdParam);

  const isChangingCompany = ({ user, body }) =>
    user.userType === "recruiter" &&
    Boolean(body.companyName) &&
    body.companyName !== user.companyName;

  const limitCompanyChanges = (req, res, next) =>
    isChangingCompany(req) ? authLimiter(req, res, next) : next();

  const requireGoogle = (req, res, next) =>
    verifyGoogleToken
      ? next()
      : res.status(503).json({ message: "Google sign-in is not set up" });

  const readGoogleProfile = async (idToken) => {
    const payload = await verifyGoogleToken(idToken).catch(() => null);
    return payload?.email_verified
      ? { ...payload, email: payload.email.toLowerCase() }
      : null;
  };

  const findGoogleUser = async ({ sub, email }) =>
    (await users.findOne({ googleId: sub })) ?? users.findOne({ email });

  router.post(
    "/signup",
    authLimiter,
    validateBody(schemas.signup),
    async (req, res) => {
      const { password, companyName, companyAccessCode, ...profile } = req.body;
      const isRecruiter = profile.userType === "recruiter";

      if (await users.findOne({ email: profile.email })) {
        return res.status(409).json({ message: "User already exists" });
      }
      if (isRecruiter && !(companyName && companyAccessCode)) {
        return res
          .status(400)
          .json({ message: "Company name and access code are required" });
      }
      if (
        isRecruiter &&
        !(await companies.join(companyName, companyAccessCode))
      ) {
        return res
          .status(400)
          .json({ message: "Invalid access code for that company" });
      }

      const { insertedId } = await users.insertOne({
        ...profile,
        ...(isRecruiter && { companyName, companyAccessCode }),
        password: await bcrypt.hash(password, BCRYPT_ROUNDS),
        favorites: [],
        createConfirm: true,
      });
      startSession(res, insertedId);
      res.status(201).json({ message: "User created", userId: insertedId });
    },
  );

  router.post(
    "/login",
    authLimiter,
    validateBody(schemas.login),
    async (req, res) => {
      const { email, password } = req.body;
      const user = await users.findOne({ email });
      const isMatch =
        user?.password && (await bcrypt.compare(password, user.password));
      if (!isMatch) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      startSession(res, user._id);
      res.json({ message: "Login successful", ...toPublicUser(user) });
    },
  );

  router.post("/logout", (req, res) => {
    endSession(res);
    res.json({ message: "Logged out" });
  });

  router.post(
    "/api/auth/google-signup",
    authLimiter,
    requireGoogle,
    validateBody(schemas.googleSignup),
    async (req, res) => {
      const { idToken, userType } = req.body;
      const google = await readGoogleProfile(idToken);
      if (!google) {
        return res.status(401).json({ message: "Google sign-in failed" });
      }

      const existing = await findGoogleUser(google);
      if (existing && existing.userType !== userType) {
        return res.status(400).json({
          message: `This email is already associated with a different user type (${existing.userType}). Please use the login page.`,
        });
      }
      if (existing && existing.googleId !== google.sub) {
        return res.status(409).json({ message: USE_ORIGINAL_LOGIN });
      }
      if (existing) {
        startSession(res, existing._id);
        return res.json({ message: ALREADY_EXISTS, ...toPublicUser(existing) });
      }

      const user = {
        googleId: google.sub,
        email: google.email,
        fullName: google.name,
        userType,
        favorites: [],
        createConfirm: true,
      };
      const { insertedId } = await users.insertOne(user);
      startSession(res, insertedId);
      res.status(201).json(toPublicUser({ ...user, _id: insertedId }));
    },
  );

  router.post(
    "/api/auth/google-login",
    authLimiter,
    requireGoogle,
    validateBody(schemas.googleLogin),
    async (req, res) => {
      const google = await readGoogleProfile(req.body.idToken);
      if (!google) {
        return res.status(401).json({ message: "Google sign-in failed" });
      }
      const user = await findGoogleUser(google);
      if (!user) return res.status(404).json({ message: "User not found" });
      if (user.googleId !== google.sub) {
        return res.status(409).json({ message: USE_ORIGINAL_LOGIN });
      }
      startSession(res, user._id);
      res.json({ message: "Login successful", ...toPublicUser(user) });
    },
  );

  router.post(
    "/verifyAccessCode",
    authLimiter,
    requireUser,
    validateBody(schemas.accessCode),
    async (req, res) => {
      const { companyName, companyAccessCode } = req.body;
      if (!(await companies.canJoin(companyName, companyAccessCode))) {
        return res
          .status(400)
          .json({ message: "Invalid access code for that company" });
      }
      res.json({ message: "Access code verified" });
    },
  );

  router.get("/user/:id", requireUser, (req, res) => {
    if (!req.user._id.equals(req.params.id)) {
      return res.status(403).json({ message: "This is not your account" });
    }
    res.json(withResume(req.user));
  });

  router.put(
    "/updateUser",
    requireUser,
    validateBody(schemas.updateUser),
    limitCompanyChanges,
    async (req, res) => {
      const {
        newEmail,
        companyName,
        companyAccessCode,
        masterResume,
        ...rest
      } = req.body;
      const { user } = req;
      const isMoving = isChangingCompany(req);

      if (newEmail && newEmail !== user.email) {
        if (await users.findOne({ email: newEmail })) {
          return res
            .status(400)
            .json({ message: "New email already used by another account" });
        }
      }
      if (
        isMoving &&
        !(
          companyAccessCode &&
          (await companies.join(companyName, companyAccessCode))
        )
      ) {
        return res
          .status(400)
          .json({ message: "Invalid access code for that company" });
      }

      const changes = withoutUndefined({
        ...rest,
        email: newEmail,
        masterResume: masterResume ?? undefined,
        ...(isMoving && { companyName, companyAccessCode }),
      });
      if (Object.keys(changes).length > 0) {
        await users.updateOne({ _id: user._id }, { $set: changes });
      }
      res.json({
        message: "Update successful",
        ...withResume({ ...user, ...changes }),
      });
    },
  );

  router.delete("/user/:id", requireUser, async (req, res) => {
    if (!req.user._id.equals(req.params.id)) {
      return res.status(403).json({ message: "This is not your account" });
    }
    await db
      .collection("applications")
      .deleteMany({ applicantID: req.params.id });
    await users.deleteOne({ _id: req.user._id });
    endSession(res);
    res.json({ message: "User deleted!" });
  });

  return router;
}
