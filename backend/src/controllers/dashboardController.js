import { getSidebarCounts } from "../utils/sidebarCounts.js";
import { getUnreadConversationSummary } from "./workspaceController.js";

// GET /api/dashboard/sidebar-counts
export const getDashboardSidebarCounts = async (req, res) => {
  try {
    res.set("Cache-Control", "private, no-store");
    const counts = await getSidebarCounts(req.user, {
      getUnreadSummary: getUnreadConversationSummary,
    });

    return res.status(200).json({ success: true, ...counts });
  } catch (error) {
    console.error("Get sidebar counts error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load sidebar counts.",
    });
  }
};
