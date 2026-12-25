import api from "../api";

const UserController = {
  loginUser: async (email, password) => {
    const { data } = await api.post("/login", { email, password });
    return data;
  },

  signupUser: async (user) => {
    const { data } = await api.post("/signup", user);
    return data;
  },

  logoutUser: async () => {
    await api.post("/logout");
  },

  googleSignup: async (idToken, userType) => {
    const { data } = await api.post("/api/auth/google-signup", {
      idToken,
      userType,
    });
    return data;
  },

  googleLogin: async (idToken) => {
    const { data } = await api.post("/api/auth/google-login", { idToken });
    return data;
  },

  fetchUserInformation: async (userId) => {
    const { data } = await api.get(`/user/${userId}`);
    return data;
  },

  updateUser: async (changes) => {
    const { data } = await api.put("/updateUser", changes);
    return data;
  },

  deleteUser: async (userId) => {
    const { data } = await api.delete(`/user/${userId}`);
    return data;
  },

  verifyAccessCode: async (companyName, companyAccessCode) => {
    const { data } = await api.post("/verifyAccessCode", {
      companyName,
      companyAccessCode,
    });
    return data;
  },
};

export default UserController;
