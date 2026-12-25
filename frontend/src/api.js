import axios from "axios";
import Cookies from "js-cookie";

const UNAUTHORIZED = 401;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:4000",
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const hadSession = Cookies.get("user");
    if (error.response?.status === UNAUTHORIZED && hadSession) {
      Cookies.remove("user");
      window.location.assign("/login");
    }
    const message = error.response?.data?.message;
    return Promise.reject(message ? new Error(message) : error);
  },
);

export default api;
