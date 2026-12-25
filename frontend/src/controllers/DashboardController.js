import api from "../api";

const DashboardController = {
  // Fetch all jobs
  fetchJobs: async () => {
    try {
      const response = await api.get("/jobs");
      return response.data;
    } catch (error) {
      console.error("Error fetching jobs:", error);
      throw error;
    }
  },

  // Fetch favorited jobs
  fetchFavoritedJobs: async (userId) => {
    try {
      const response = await api.get(`/favorites/${userId}`);
      return response.data;
    } catch (error) {
      console.error("Error fetching favorited jobs:", error);
      throw error;
    }
  },

  // Add job to favorites
  addFavoriteJob: async (userId, jobId) => {
    try {
      const response = await api.post("/favorites/add", {
        userId,
        jobId,
      });
      return response.data;
    } catch (error) {
      console.error("Error adding favorite job:", error);
      throw error;
    }
  },

  // Remove job from favorites
  removeFavoriteJob: async (userId, jobId) => {
    try {
      const response = await api.post("/favorites/remove", {
        userId,
        jobId,
      });
      return response.data;
    } catch (error) {
      console.error("Error removing favorite job:", error);
      throw error;
    }
  },

  // Apply for a job
  applyForJob: async (application) => {
    try {
      const response = await api.post(
        "/applications/add",
        application,
      );
      return response.data;
    } catch (error) {
      console.error("Error applying for job:", error);
      throw error;
    }
  },

  // Post a new job
  postJob: async (job) => {
    try {
      const response = await api.post("/jobs/add", job);
      return response.data;
    } catch (error) {
      console.error("Error posting job:", error);
      throw error;
    }
  },

  // Edit a job
  editJob: async (jobId, job) => {
    try {
      const response = await api.put(`/jobs/${jobId}`, job);
      return response.data;
    } catch (error) {
      console.error("Error editing job:", error);
      throw error;
    }
  },

  // Delete a job
  deleteJob: async (jobId) => {
    try {
      const response = await api.delete(`/jobs/${jobId}`);
      return response.data;
    } catch (error) {
      console.error("Error deleting job:", error);
      throw error;
    }
  },

  // Fetch applicants for a job
  fetchApplicants: async (jobId) => {
    try {
      const response = await api.get(`/applications/${jobId}`);
      return response.data;
    } catch (error) {
      console.error("Error fetching applicants:", error);
      throw error;
    }
  },
  // Fetch user applications
  fetchUserApplications: async (userId) => {
    try {
      const response = await api.get(
        `/applications/user/${userId}`,
      );
      return response.data;
    } catch (error) {
      console.error("Error fetching user applications:", error);
      throw error;
    }
  },

  // Fetch job details
  fetchJobDetails: async (jobId) => {
    try {
      const response = await api.get(`/jobs/${jobId}`);
      return response.data;
    } catch (error) {
      console.error("Error fetching job details:", error);
      throw error;
    }
  },

  // Make Gemini API request
  fetchGeminiResponse: async (Prompt) => {
    try {
      const response = await api.post("/generateResponse", {
        prompt: Prompt,
      });
      return response.data;
    } catch (error) {
      console.error("Error fetching Gemini data:", error);
      throw error;
    }
  },

  // Fetch application details
  fetchApplicationDetails: async (applicantId, jobId) => {
    try {
      const response = await api.get(
        `/applications/details/${applicantId}/${jobId}`,
      );
      return response.data;
    } catch (error) {
      console.error("Error fetching application details:", error);
      throw error;
    }
  },

  // Update application status
  updateApplicationStatus: async (applicantID, jobID, status) => {
    try {
      const response = await api.put(
        `/applications/${applicantID}/${jobID}/status`,
        { status },
      );
      return response.data;
    } catch (error) {
      console.error("Error updating application status:", error);
      throw error;
    }
  },
};

export default DashboardController;
