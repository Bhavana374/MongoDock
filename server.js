require("dotenv").config();

const express = require("express");
const path = require("path");
const { MongoClient } = require("mongodb");
const bcrypt = require("bcryptjs");

const app = express();

const PORT = Number(process.env.PORT || 3030);
const MONGO_URL = "mongodb://delta-admin:delta-password@localhost:27017/?authSource=admin";

if (!MONGO_URL) {
    console.error("Missing MONGO_URL in .env file");
    process.exit(1);
}

// MongoDB connection
const client = new MongoClient(MONGO_URL, {
    serverSelectionTimeoutMS: 5000
});

const db = client.db("my-sample-db");

const users = db.collection("users");

// Middleware
app.use(express.urlencoded({
    extended: false,
    limit: "16kb"
}));

app.use(express.json({ limit: "16kb" }));


// GET homepage
app.get("/", (req, res) => {

    res.sendFile(path.join(__dirname, "index.html"));

});


// GET all users
app.get("/getUsers", async (req, res) => {

    try {

        const data = await users.find({}, {
            projection: {
                email: 1,
                username: 1,
                createdAt: 1
            }
        }).toArray();

        res.json(data);

    } catch (err) {

        console.error(err);

        res.status(500).json({
            message: "Unable to retrieve users."
        });

    }

});


// POST new user
app.post("/addUser", async (req, res) => {

    try {

        const { email, username, password } = req.body || {};

        // Validate user input
        if (
            typeof email !== "string" ||
            typeof username !== "string" ||
            typeof password !== "string" ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
            email.trim().length > 254 ||
            !username.trim() ||
            username.trim().length > 80 ||
            password.length < 8 ||
            Buffer.byteLength(password, "utf8") > 72
        ) {

            return res.status(400).json({
                message: "Enter a valid email, username and password."
            });

        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 12);

        // Create user object
        const userObj = {
            email: email.trim().toLowerCase(),
            username: username.trim(),
            passwordHash,
            createdAt: new Date()
        };

        // Insert user into database
        await users.insertOne(userObj);

        console.log("Data inserted into database");

        res.status(201).json({
            message: "User registered successfully!"
        });

    } catch (err) {

        if (err.code === 11000) {
            return res.status(409).json({
                message: "Email already registered."
            });
        }

        console.error(err);

        res.status(500).json({
            message: "Unable to register user."
        });

    }

});


// Start server
async function start() {

    await client.connect();

    console.log("Connected successfully to MongoDB");

    // Prevent duplicate email addresses
    await users.createIndex(
        { email: 1 },
        { unique: true }
    );

    app.listen(PORT, "127.0.0.1", () => {

        console.log(`Server running on port ${PORT}`);

    });

}

start().catch(async (err) => {

    console.error("Startup failed:", err.message);

    await client.close();

    process.exit(1);

});