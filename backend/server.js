
require("dotenv").config();

const app = require("./src/app");
const connectDB = require("./src/config/db");

const PORT = process.env.PORT || 1536;

const startServer = async () => {
    await connectDB();

    app.listen(PORT, "127.0.0.1", () => {
        console.log(`HelpLagbe server running at http://127.0.0.1:${PORT}`);
    });
};

startServer();
