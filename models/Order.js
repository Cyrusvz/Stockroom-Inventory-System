const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
  {
    order_number: { type: String, required: true, unique: true },
    type: { type: String, required: true, enum: ["receive", "issue", "transfer"] },
    item_id: { type: String, required: true },
    item_name: { type: String, required: true },
    sku: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    source_location: { type: String, default: "" },
    destination_location: { type: String, default: "" },
    reference: { type: String, default: "" },
    status: { type: String, default: "Completed" }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        if (ret.createdAt) {
          ret.created_at = new Date(ret.createdAt).toISOString().slice(0, 19).replace("T", " ");
        }
        delete ret._id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

module.exports = mongoose.model("Order", orderSchema);
