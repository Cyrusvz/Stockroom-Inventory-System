const mongoose = require("mongoose");
const Item = require("./Item");
const Location = require("./Location");
const Order = require("./Order");
const Settings = require("./Settings");

function createError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function assertValidId(id, label = "ID") {
  if (!mongoose.isValidObjectId(id)) {
    throw createError(`Invalid ${label}.`, 400);
  }
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatItem(doc) {
  const obj = doc.toJSON();
  const activeBalances = (obj.locationBalances || [])
    .filter((balance) => balance.quantity > 0)
    .sort((a, b) => a.location.localeCompare(b.location, undefined, { sensitivity: "base" }));
  const locationsSummary = activeBalances
    .map((balance) => `${balance.location} (${balance.quantity})`)
    .join(", ");
  return {
    ...obj,
    locationBalances: activeBalances,
    locationsSummary: locationsSummary || null,
    locationCount: activeBalances.length
  };
}

async function ensureLocation(name) {
  const trimmed = String(name || "").trim();
  if (!trimmed) return;
  const existing = await Location.findOne({ name: new RegExp(`^${escapeRegex(trimmed)}$`, "i") });
  if (!existing) {
    try {
      await Location.create({ name: trimmed, description: "" });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
}

async function getAll() {
  const items = await Item.find().sort({ name: 1 }).collation({ locale: "en", strength: 2 });
  return items.map(formatItem);
}

async function getById(id) {
  assertValidId(id, "item ID");
  const item = await Item.findById(id);
  return item ? formatItem(item) : null;
}

async function skuExists(sku, excludeId) {
  const query = { sku: new RegExp(`^${escapeRegex(sku)}$`, "i") };
  if (excludeId) {
    assertValidId(excludeId, "item ID");
    query._id = { $ne: excludeId };
  }
  return Boolean(await Item.exists(query));
}

async function create(data) {
  await ensureLocation(data.location);
  const item = await Item.create({
    name: data.name,
    sku: data.sku,
    category: data.category,
    location: data.location,
    qty: data.qty,
    reorder: data.reorder,
    unit_cost: data.unitCost,
    locationBalances: data.qty > 0 ? [{ location: data.location, quantity: data.qty }] : []
  });
  return formatItem(item);
}

async function update(id, data) {
  assertValidId(id, "item ID");
  const item = await Item.findById(id);
  if (!item) return null;

  const delta = data.qty - item.qty;
  if (delta !== 0) {
    const entry = item.locationBalances.find((b) => b.location === item.location);
    if (delta < 0 && (!entry || entry.quantity < -delta)) {
      throw createError("Quantity cannot be reduced below the stock assigned to this location. Use an issue transaction.", 409);
    }
    if (entry) {
      entry.quantity += delta;
    } else if (delta > 0) {
      item.locationBalances.push({ location: item.location, quantity: delta });
    }
    item.locationBalances = item.locationBalances.filter((b) => b.quantity > 0);
  }

  item.name = data.name;
  item.sku = data.sku;
  item.category = data.category;
  item.qty = data.qty;
  item.reorder = data.reorder;
  item.unit_cost = data.unitCost;

  await item.save();
  return formatItem(item);
}

async function remove(id) {
  assertValidId(id, "item ID");
  return Item.findByIdAndDelete(id);
}

async function getLocations() {
  const [locations, items] = await Promise.all([
    Location.find().sort({ name: 1 }).collation({ locale: "en", strength: 2 }),
    Item.find({}, { locationBalances: 1 })
  ]);

  const stats = new Map();
  for (const item of items) {
    for (const balance of item.locationBalances || []) {
      if (balance.quantity > 0) {
        const entry = stats.get(balance.location) || { item_count: 0, units: 0 };
        entry.item_count += 1;
        entry.units += balance.quantity;
        stats.set(balance.location, entry);
      }
    }
  }

  return locations.map((loc) => {
    const obj = loc.toJSON();
    const s = stats.get(obj.name) || { item_count: 0, units: 0 };
    return { ...obj, item_count: s.item_count, units: s.units };
  });
}

async function getLocation(id) {
  assertValidId(id, "location ID");
  const loc = await Location.findById(id);
  return loc ? loc.toJSON() : null;
}

async function createLocation(data) {
  const duplicate = await Location.exists({ name: new RegExp(`^${escapeRegex(data.name)}$`, "i") });
  if (duplicate) {
    throw createError("A location with that name already exists.", 409);
  }
  const loc = await Location.create({ name: data.name, description: data.description });
  return { ...loc.toJSON(), item_count: 0, units: 0 };
}

async function updateLocation(id, data) {
  assertValidId(id, "location ID");
  const loc = await Location.findById(id);
  if (!loc) return null;

  const duplicate = await Location.exists({
    name: new RegExp(`^${escapeRegex(data.name)}$`, "i"),
    _id: { $ne: id }
  });
  if (duplicate) {
    throw createError("A location with that name already exists.", 409);
  }

  const oldName = loc.name;
  loc.name = data.name;
  loc.description = data.description;
  await loc.save();

  if (oldName !== data.name) {
    await Item.updateMany({ location: oldName }, { $set: { location: data.name } });
    const affectedItems = await Item.find({ "locationBalances.location": oldName });
    for (const item of affectedItems) {
      const merged = new Map();
      for (const b of item.locationBalances) {
        const key = b.location === oldName ? data.name : b.location;
        merged.set(key, (merged.get(key) || 0) + b.quantity);
      }
      item.locationBalances = [...merged.entries()]
        .filter(([, quantity]) => quantity > 0)
        .map(([location, quantity]) => ({ location, quantity }));
      await item.save();
    }
    await Order.updateMany({ source_location: oldName }, { $set: { source_location: data.name } });
    await Order.updateMany({ destination_location: oldName }, { $set: { destination_location: data.name } });
  }

  const all = await getLocations();
  return all.find((entry) => entry.id === loc.id) || loc.toJSON();
}

async function removeLocation(id) {
  assertValidId(id, "location ID");
  const loc = await Location.findById(id);
  if (!loc) return { missing: true };

  const assigned = await Item.countDocuments({
    locationBalances: { $elemMatch: { location: loc.name, quantity: { $gt: 0 } } }
  });
  if (assigned) return { assigned };

  await Location.findByIdAndDelete(id);
  return { deleted: true };
}

async function getOrders() {
  const orders = await Order.find().sort({ createdAt: -1, _id: -1 });
  return orders.map((order) => order.toJSON());
}

async function getOrder(id) {
  assertValidId(id, "order ID");
  const order = await Order.findById(id);
  return order ? order.toJSON() : null;
}

async function createOrder(data) {
  assertValidId(data.itemId, "item ID");
  const item = await Item.findById(data.itemId);
  if (!item) {
    throw createError("Inventory item not found.", 404);
  }

  const sourceLocation = data.type === "receive" ? "" : data.sourceLocation;
  const destinationLocation = data.type === "issue" ? "" : data.destinationLocation;

  if (data.type !== "receive" && !sourceLocation) {
    throw createError("Select the source location.", 400);
  }
  if (data.type !== "issue" && !destinationLocation) {
    throw createError("Select the destination location.", 400);
  }
  if (data.type === "transfer" && sourceLocation === destinationLocation) {
    throw createError("Choose a different destination location.", 400);
  }

  if (data.type !== "receive") {
    const sourceEntry = item.locationBalances.find((b) => b.location === sourceLocation);
    const available = sourceEntry ? sourceEntry.quantity : 0;
    if (available < data.quantity) {
      throw createError(`Not enough stock at ${sourceLocation}. Only ${available} units are available.`, 409);
    }
  }

  if (data.type === "receive") {
    await ensureLocation(destinationLocation);
    const existingDest = item.locationBalances.find((b) => b.location === destinationLocation);
    if (existingDest) {
      await Item.updateOne(
        { _id: item._id, "locationBalances.location": destinationLocation },
        { $inc: { qty: data.quantity, "locationBalances.$.quantity": data.quantity } }
      );
    } else {
      await Item.updateOne(
        { _id: item._id },
        {
          $inc: { qty: data.quantity },
          $push: { locationBalances: { location: destinationLocation, quantity: data.quantity } }
        }
      );
    }
  } else {
    const decUpdate = { $inc: { "locationBalances.$.quantity": -data.quantity } };
    if (data.type === "issue") {
      decUpdate.$inc.qty = -data.quantity;
    }

    const updated = await Item.findOneAndUpdate(
      {
        _id: item._id,
        locationBalances: { $elemMatch: { location: sourceLocation, quantity: { $gte: data.quantity } } }
      },
      decUpdate,
      { new: true }
    );
    if (!updated) {
      throw createError("Stock changed before this issue could be completed. Refresh and retry.", 409);
    }

    await Item.updateOne(
      { _id: item._id },
      { $pull: { locationBalances: { location: sourceLocation, quantity: { $lte: 0 } } } }
    );

    if (data.type === "transfer") {
      await ensureLocation(destinationLocation);
      const refreshed = await Item.findById(item._id);
      const hasDest = refreshed.locationBalances.some((b) => b.location === destinationLocation);
      if (hasDest) {
        await Item.updateOne(
          { _id: item._id, "locationBalances.location": destinationLocation },
          { $inc: { "locationBalances.$.quantity": data.quantity } }
        );
      } else {
        await Item.updateOne(
          { _id: item._id },
          { $push: { locationBalances: { location: destinationLocation, quantity: data.quantity } } }
        );
      }
    }
  }

  const orderNumber = `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 1000)}`;
  const order = await Order.create({
    order_number: orderNumber,
    type: data.type,
    item_id: item.id,
    item_name: item.name,
    sku: item.sku,
    quantity: data.quantity,
    source_location: sourceLocation,
    destination_location: destinationLocation,
    reference: data.reference
  });

  return order.toJSON();
}

async function getSettings() {
  let settings = await Settings.findOne({ key: "default" });
  if (!settings) {
    settings = await Settings.create({ key: "default" });
  }
  return settings.toJSON();
}

async function updateSettings(settings) {
  const updated = await Settings.findOneAndUpdate(
    { key: "default" },
    {
      $set: {
        businessName: settings.businessName,
        currency: settings.currency,
        defaultReorder: settings.defaultReorder,
        categories: settings.categories
      }
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return updated.toJSON();
}

async function getReport() {
  const [items, locations, orders] = await Promise.all([
    getAll(),
    getLocations(),
    getOrders()
  ]);

  const summary = {
    skuCount: items.length,
    units: 0,
    inventoryValue: 0,
    lowStock: 0,
    outOfStock: 0
  };
  const categoryMap = new Map();
  const lowStockItems = [];

  for (const item of items) {
    summary.units += item.qty;
    summary.inventoryValue += item.qty * item.unit_cost;
    if (item.qty === 0) {
      summary.outOfStock += 1;
    } else if (item.qty <= item.reorder) {
      summary.lowStock += 1;
      lowStockItems.push(item);
    }

    const cat = categoryMap.get(item.category) || {
      category: item.category,
      skuCount: 0,
      units: 0,
      value: 0
    };
    cat.skuCount += 1;
    cat.units += item.qty;
    cat.value += item.qty * item.unit_cost;
    categoryMap.set(item.category, cat);
  }

  lowStockItems.sort((a, b) => a.qty - b.qty);
  const categories = [...categoryMap.values()].sort((a, b) => a.category.localeCompare(b.category));

  return {
    summary,
    categories,
    locations,
    lowStockItems,
    orders
  };
}

module.exports = {
  getAll, getById, create, update, remove, skuExists,
  getLocations, getLocation, createLocation, updateLocation, removeLocation,
  getOrders, getOrder, createOrder, getSettings, updateSettings, getReport
};
