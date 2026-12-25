import React, { createContext, useState, useEffect } from "react";
import UserController from "../controllers/UserController";
import Cookies from "js-cookie";

const PAGE_COOKIES = [
  "currentPage",
  "itemsPerPage",
  "newJobsPage",
  "applicationsPage",
  "applicantsPage",
  "selectedTab",
  "user",
];

const UserContext = createContext();

const defaultTab = (user) =>
  !user || user.userType === "applicant" ? "newJobs" : "applications";

const readUser = () => {
  const cookie = Cookies.get("user");
  return cookie ? JSON.parse(cookie) : null;
};

const UserProvider = ({ children }) => {
  const [user, setUser] = useState(readUser);
  const [selectedTab, setSelectedTab] = useState(
    () => (user && Cookies.get("selectedTab")) || defaultTab(user),
  );

  useEffect(() => {
    if (!user) {
      Cookies.remove("user");
      return;
    }
    // A PDF does not fit in a cookie, so pages fetch it when they need it.
    const { masterResume, ...cookieUser } = user;
    Cookies.set("user", JSON.stringify(cookieUser), { expires: 1 });
  }, [user]);

  useEffect(() => {
    Cookies.set("selectedTab", selectedTab, { expires: 1 });
  }, [selectedTab]);

  const openSession = (sessionUser) => {
    setUser(sessionUser);
    setSelectedTab(defaultTab(sessionUser));
    return sessionUser;
  };

  const loginUser = async (email, password) =>
    openSession(await UserController.loginUser(email, password));

  const googleSignup = async (idToken, userType) =>
    openSession(await UserController.googleSignup(idToken, userType));

  const googleLogin = async (idToken) =>
    openSession(await UserController.googleLogin(idToken));

  const logoutUser = async () => {
    await UserController.logoutUser();
    setUser(null);
    setSelectedTab(defaultTab(null));
    PAGE_COOKIES.forEach((name) => Cookies.remove(name));
  };

  return (
    <UserContext.Provider
      value={{
        user,
        setUser,
        selectedTab,
        setSelectedTab,
        loginUser,
        googleSignup,
        googleLogin,
        logoutUser,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export { UserContext, UserProvider };
