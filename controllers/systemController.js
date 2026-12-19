const model = require("../models/inventoryModel");

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function handleError(res, next, error) {
  if (error.status) {
    return res.status(error.status).json({ error: error.message });
  }
  next(error);
}

function validateLocation(body) {
  const name = String(body.name || "").trim();
  const description = String(body.description || "").trim();
  if (!name) fail("Location name is required.");
  if (name.length > 80 || description.length > 240) fail("Location name or description is too long.");
  return { name, description };
}

exports.getLocations = async (req, res, next) => {
  try {
    res.json(await model.getLocations());
  } catch (error) {
    next(error);
  }
};

exports.createLocation = async (req, res, next) => {
  try {
    res.status(201).json(await model.createLocation(validateLocation(req.body)));
  } catch (error) {
    handleError(res, next, error);
  }
};

exports.updateLocation = async (req, res, next) => {
  try {
    const location = await model.updateLocation(req.params.id, validateLocation(req.body));
    if (!location) return res.status(404).json({ error: "Location not found." });
    res.json(location);
  } catch (error) {
    handleError(res, next, error);
  }
};

exports.deleteLocation = async (req, res, next) => {
  try {
    const result = await model.removeLocation(req.params.id);
    if (result.missing) return res.status(404).json({ error: "Location not found." });
    if (result.assigned) return res.status(409).json({ error: "Move all assigned items before deleting this location." });
    res.status(204).send();
  } catch (error) {
    handleError(res, next, error);
  }
};

exports.getOrders = async (req, res, next) => {
  try {
    res.json(await model.getOrders());
  } catch (error) {
    next(error);
  }
};

exports.createOrder = async (req, res, next) => {
  try {
    const type = String(req.body.type || "");
    const itemId = String(req.body.itemId || "").trim();
    const quantity = Number(req.body.quantity);
    const sourceLocation = String(req.body.sourceLocation || "").trim();
    const destinationLocation = String(req.body.destinationLocation || "").trim();
    const reference = String(req.body.reference || "").trim();
    if (!["receive", "issue", "transfer"].includes(type)) fail("Choose a valid transaction type.");
    if (!itemId) fail("Select an inventory item.");
    if (!Number.isInteger(quantity) || quantity <= 0) fail("Quantity must be a positive whole number.");
    if (reference.length > 100) fail("Reference must be 100 characters or fewer.");
    if (type === "transfer" && (!sourceLocation || !destinationLocation)) fail("Select a source and destination location.");
    if (type === "receive" && !destinationLocation) fail("Select the receiving location.");
    res.status(201).json(await model.createOrder({ type, itemId, quantity, sourceLocation, destinationLocation, reference }));
  } catch (error) {
    handleError(res, next, error);
  }
};

exports.getSettings = async (req, res, next) => {
  try {
    res.json(await model.getSettings());
  } catch (error) {
    next(error);
  }
};

exports.updateSettings = async (req, res, next) => {
  try {
    const businessName = String(req.body.businessName || "").trim();
    const currency = String(req.body.currency || "").trim().toUpperCase();
    const defaultReorder = String(req.body.defaultReorder ?? "");
    const categories = Array.isArray(req.body.categories)
      ? req.body.categories.map((category) => String(category).trim()).filter(Boolean)
      : [];
    if (!businessName || businessName.length > 80) fail("Business name is required and must be 80 characters or fewer.");
    if (!["USD", "PHP", "EUR", "GBP", "CAD", "AUD"].includes(currency)) fail("Choose a supported currency.");
    if (!/^\d+$/.test(defaultReorder) || Number(defaultReorder) > 1000000) fail("Default reorder level must be a non-negative whole number.");
    if (!categories.length || categories.length > 30 || categories.some((category) => category.length > 50)) {
      fail("Enter between 1 and 30 categories, each no longer than 50 characters.");
    }
    const uniqueCategories = [...new Set(categories)];
    res.json(await model.updateSettings({
      businessName,
      currency,
      defaultReorder: String(Number(defaultReorder)),
      categories: uniqueCategories.join(",")
    }));
  } catch (error) {
    handleError(res, next, error);
  }
};

exports.getReport = async (req, res, next) => {
  try {
    res.json(await model.getReport());
  } catch (error) {
    next(error);
  }
};
