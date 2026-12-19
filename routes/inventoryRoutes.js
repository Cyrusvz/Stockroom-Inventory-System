const express = require("express");
const controller = require("../controllers/inventoryController");
const { requireLogin, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();
router.use(requireLogin);

router.get("/", controller.getItems);
router.get("/:id", controller.getItem);
router.post("/", controller.createItem);
router.put("/:id", controller.updateItem);
router.delete("/:id", requireRole("admin"), controller.deleteItem);

module.exports = router;
