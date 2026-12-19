const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    businessName: { type: String, required: true, default: "Stockroom" },
    currency: { type: String, required: true, default: "USD" },
    defaultReorder: { type: String, required: true, default: "10" },
    categories: { type: String, required: true, default: "Packaging,Electronics,Supplies" }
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

module.exports = mongoose.model("Settings", settingsSchema);
