
const express = require("express");
const professionalRoutes = require("./routes/professionalRoutes");

const app = express();

// Middleware
app.use(express.json());

// Test endpoint
app.get("/test", (req, res) => {
    res.status(200).json({
        message: "HelpLagbe backend is running"
    });
});

// Professional routes
app.use("/api/professionals", professionalRoutes);
const workspaceRoutes = require("./routes/workspaceRoutes");

app.use("/api/workspaces", workspaceRoutes);

module.exports = app;
