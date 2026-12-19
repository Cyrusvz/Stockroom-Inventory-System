const mongoose = require("mongoose");

const balanceSchema = new mongoose.Schema(
  {
    location: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const itemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, unique: true, trim: true },
    category: { type: String, required: true, trim: true },
    location: { type: String, required: true, trim: true },
    qty: { type: Number, required: true, min: 0, default: 0 },
    reorder: { type: Number, required: true, min: 0, default: 0 },
    unit_cost: { type: Number, required: true, min: 0, default: 0 },
    locationBalances: { type: [balanceSchema], default: [] }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

module.exports = mongoose.model("Item", itemSchema);
