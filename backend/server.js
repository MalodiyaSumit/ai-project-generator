require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const generateRoute = require("./routes/generate");

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST"],
    allowedHeaders: ["Content-Type"],
  })
);
app.use(express.json());

// Routes
app.get("/", (_req, res) => {
  res.json({ status: "AI Project Generator API is running." });
});

app.use("/generate", generateRoute);

// MongoDB connection
if (process.env.MONGODB_URI) {
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => console.log("MongoDB connected"))
    .catch((err) => console.error("MongoDB connection error:", err.message));
} else {
  console.warn(
    "MONGODB_URI not set - running without database (history won't be saved)"
  );
}

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
