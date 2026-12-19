const express = require("express");
const controller = require("../controllers/systemController");
const { requireLogin, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireLogin);

router.get("/locations", controller.getLocations);
router.post("/locations", requireRole("admin"), controller.createLocation);
router.put("/locations/:id", requireRole("admin"), controller.updateLocation);
router.delete("/locations/:id", requireRole("admin"), controller.deleteLocation);
router.get("/orders", controller.getOrders);
router.post("/orders", controller.createOrder);
router.get("/reports", requireRole("admin"), controller.getReport);
router.get("/settings", controller.getSettings);
router.put("/settings", requireRole("admin"), controller.updateSettings);

module.exports = router;
