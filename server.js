require("dotenv").config(); // MUST be the very first line

const path = require("path");
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const authRoutes = require("./routes/authRoutes");
const inventoryRoutes = require("./routes/inventoryRoutes");
const systemRoutes = require("./routes/systemRoutes");
const { requirePage } = require("./middleware/authMiddleware");
const { connectDB } = require("./utils/db");

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  console.error("Missing or weak SESSION_SECRET in .env");
  process.exit(1);
}

const app = express();
const port = process.env.PORT || 3000;

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      "upgrade-insecure-requests": null
    }
  }
}));
app.use(express.json({ limit: "10kb" }));
app.use(session({
  name: "sid",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 2
  }
}));

app.use("/api", authRoutes);              // must be first
app.use("/api/items", inventoryRoutes);
app.use("/api", systemRoutes);

const send = (file) => (req, res) => res.sendFile(path.join(__dirname, file));
app.get("/login.html", send("login.html"));
app.get("/login.js", send("login.js"));
app.get("/login.css", send("login.css"));
app.get("/stockroom_inventory_dashboard.css", send("stockroom_inventory_dashboard.css"));
app.get("/stockroom_inventory_dashboard.js", send("stockroom_inventory_dashboard.js"));
app.get(["/", "/stockroom_inventory_dashboard.html"], requirePage,
  send("stockroom_inventory_dashboard.html"));

app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status || 500).json({
    error: error.message || "Internal server error"
  });
});

connectDB()
  .then(() => {
    app.listen(port, () => {
      console.log(`Stockroom server running at http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  });
