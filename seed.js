require("dotenv").config();

const mongoose = require("mongoose");
const { connectDB } = require("./utils/db");
const Item = require("./models/Item");
const Location = require("./models/Location");
const Settings = require("./models/Settings");

const sampleItems = [
  {
    name: "Thermal Label Roll 4x6",
    sku: "LAB-042",
    category: "Packaging",
    location: "Aisle A2",
    qty: 1240,
    reorder: 400,
    unit_cost: 0.18,
    locationBalances: [{ location: "Aisle A2", quantity: 1240 }]
  },
  {
    name: "Corrugated Box, Medium",
    sku: "PKG-118",
    category: "Packaging",
    location: "Aisle A4",
    qty: 86,
    reorder: 150,
    unit_cost: 1.25,
    locationBalances: [{ location: "Aisle A4", quantity: 86 }]
  },
  {
    name: "USB-C Cable, 1 m",
    sku: "ELC-2203",
    category: "Electronics",
    location: "Bin C7",
    qty: 0,
    reorder: 60,
    unit_cost: 4.5,
    locationBalances: []
  },
  {
    name: "Pallet Wrap, 20 in",
    sku: "SUP-0931",
    category: "Supplies",
    location: "Dock B",
    qty: 214,
    reorder: 80,
    unit_cost: 8.75,
    locationBalances: [{ location: "Dock B", quantity: 214 }]
  },
  {
    name: "Barcode Scanner",
    sku: "ELC-3345",
    category: "Electronics",
    location: "Bin C2",
    qty: 9,
    reorder: 10,
    unit_cost: 52,
    locationBalances: [{ location: "Bin C2", quantity: 9 }]
  },
  {
    name: "Packing Tape, 48 mm",
    sku: "SUP-0207",
    category: "Supplies",
    location: "Aisle A1",
    qty: 530,
    reorder: 200,
    unit_cost: 1.1,
    locationBalances: [{ location: "Aisle A1", quantity: 530 }]
  }
];

async function seed() {
  try {
    await connectDB();

    const itemCount = await Item.countDocuments();
    if (itemCount === 0) {
      await Item.insertMany(sampleItems);
      console.log(`Seeded ${sampleItems.length} sample items.`);
    } else {
      console.log(`Skipped items (${itemCount} already exist).`);
    }

    const locationCount = await Location.countDocuments();
    if (locationCount === 0) {
      const uniqueLocations = [...new Set(sampleItems.map((item) => item.location))];
      await Location.insertMany(uniqueLocations.map((name) => ({ name, description: "" })));
      console.log(`Seeded ${uniqueLocations.length} sample locations.`);
    } else {
      console.log(`Skipped locations (${locationCount} already exist).`);
    }

    const settingsCount = await Settings.countDocuments();
    if (settingsCount === 0) {
      await Settings.create({
        key: "default",
        businessName: "Stockroom",
        currency: "USD",
        defaultReorder: "10",
        categories: "Packaging,Electronics,Supplies"
      });
      console.log("Seeded default settings.");
    } else {
      console.log("Skipped settings (already exist).");
    }
  } catch (error) {
    console.error("Seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seed();
