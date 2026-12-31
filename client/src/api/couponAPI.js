import { apiClient } from "../utils/apiClient";

export const couponAPI = {
  /**
   * Fetch all coupons (Super Admin)
   */
  async getCoupons() {
    const response = await apiClient.get("/api/license/coupons");
    return response.data;
  },

  /**
   * Create a new discount coupon (Super Admin)
   */
  async createCoupon(payload) {
    const response = await apiClient.post("/api/license/create-coupon", payload);
    return response.data;
  },

  /**
   * Update an existing discount coupon (Super Admin)
   */
  async updateCoupon(id, payload) {
    const response = await apiClient.put(`/api/license/coupons/${id}`, payload);
    return response.data;
  },

  /**
   * Delete a discount coupon (Super Admin)
   */
  async deleteCoupon(id) {
    const response = await apiClient.delete(`/api/license/coupons/${id}`);
    return response.data;
  },
};
