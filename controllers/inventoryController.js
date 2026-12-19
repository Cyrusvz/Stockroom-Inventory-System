const inventoryModel = require("../models/inventoryModel");

async function validateItem(body, excludeId) {
  const data = {
    name: String(body.name || "").trim(),
    sku: String(body.sku || "").trim(),
    category: String(body.category || "").trim(),
    location: String(body.location || "").trim(),
    qty: Number(body.qty),
    reorder: Number(body.reorder),
    unitCost: Number(body.unitCost ?? body.unit_cost ?? 0)
  };

  if (!data.name || !data.sku || !data.category || !data.location) {
    const error = new Error("Name, SKU, category, and location are required.");
    error.status = 400;
    throw error;
  }
  if (!Number.isInteger(data.qty) || data.qty < 0 || !Number.isInteger(data.reorder) || data.reorder < 0 ||
      !Number.isFinite(data.unitCost) || data.unitCost < 0) {
    const error = new Error("Quantity and reorder level must be non-negative integers, and unit cost must be non-negative.");
    error.status = 400;
    throw error;
  }
  if (await inventoryModel.skuExists(data.sku, excludeId)) {
    const error = new Error("That SKU already exists.");
    error.status = 409;
    throw error;
  }
  return data;
}

exports.getItems = async (req, res, next) => {
  try {
    res.json(await inventoryModel.getAll());
  } catch (error) {
    next(error);
  }
};

exports.getItem = async (req, res, next) => {
  try {
    const item = await inventoryModel.getById(req.params.id);
    if (!item) return res.status(404).json({ error: "Inventory item not found." });
    res.json(item);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
};

exports.createItem = async (req, res, next) => {
  try {
    const data = await validateItem(req.body);
    res.status(201).json(await inventoryModel.create(data));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
};

exports.updateItem = async (req, res, next) => {
  try {
    const item = await inventoryModel.getById(req.params.id);
    if (!item) return res.status(404).json({ error: "Inventory item not found." });
    const data = await validateItem(req.body, req.params.id);
    res.json(await inventoryModel.update(req.params.id, data));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
};

exports.deleteItem = async (req, res, next) => {
  try {
    const item = await inventoryModel.getById(req.params.id);
    if (!item) return res.status(404).json({ error: "Inventory item not found." });
    await inventoryModel.remove(req.params.id);
    res.status(204).send();
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
};
