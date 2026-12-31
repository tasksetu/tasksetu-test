import { apiClient } from "../utils/apiClient";

export const contactAPI = {
  /**
   * Fetch all Contact Us inquiries (Super Admin)
   */
  async getContacts(params = {}) {
    const { status, industry, topic, search, page = 1, limit = 15 } = params;
    const queryParams = new URLSearchParams();

    if (status && status !== "all") queryParams.append("status", status);
    if (industry && industry !== "all") queryParams.append("industry", industry);
    if (topic && topic !== "all") queryParams.append("topic", topic);
    if (search && search.trim()) queryParams.append("search", search.trim());
    queryParams.append("page", String(page));
    queryParams.append("limit", String(limit));

    const response = await apiClient.get(`/api/contact?${queryParams.toString()}`);
    return response.data;
  },

  /**
   * Fetch a single Contact Us inquiry by ID (Super Admin)
   */
  async getContactById(id) {
    const response = await apiClient.get(`/api/contact/${id}`);
    return response.data;
  },

  /**
   * Update status of a Contact Us inquiry (Super Admin)
   */
  async updateContactStatus(id, status) {
    const response = await apiClient.patch(`/api/contact/${id}/status`, { status });
    return response.data;
  },
};
