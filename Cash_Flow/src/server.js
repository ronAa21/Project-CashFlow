import express from "express";
import project from "./routes/project_s.js";
import dotenv from "dotenv";
import http from "http";
import path from "path";
import { Server } from "socket.io"; 
import { fileURLToPath } from "url";
import cors from "cors";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename); 

const app = express();
const server = http.createServer(app);

dotenv.config();

const allowedOrigins = [
  'http://localhost:4001',                  
  'http://localhost:5500',                  
  'http://127.0.0.1:5500',                 
  'https://project-s-nhsi.onrender.com'
]

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', "PUT", "DELETE"],
  credentials: true
}));

// CORS wrap inside Socket.io
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', "PUT", "DELETE"],
    credentials: true
  }
});

const PORT = process.env.PORT || 10000;

app.use(express.json());

app.use("/uploads", express.static(path.join(__dirname, "../uploads")));
app.use("/images", express.static(path.join(__dirname, "../projectS_images")));
app.use("/manager", express.static(path.join(__dirname, "../manager_side")));
app.use("/customer", express.static(path.join(__dirname, "../customer_side")));
app.use("/", express.static(path.join(__dirname, "../logging_page")));

app.use("/project", project);

app.use((req, res) => res.status(404).send("404 Not Found"));

// ==== SOCKET LOGIC ==== 
// Presence: who is currently logged in and connected
const managerSockets = new Set();
const customerSockets = new Map(); // customerId (string) -> Set<socketId>
const lastSeen = { manager: null, customers: new Map() }; // timestamps in ms

function isCustomerOnline(id) {
  const set = customerSockets.get(String(id));
  return Boolean(set && set.size > 0);
}

function getPresenceSnapshot() {
  const customers = {};
  const ids = new Set([...customerSockets.keys(), ...lastSeen.customers.keys()]);

  ids.forEach(id => {
    customers[id] = {
      online: isCustomerOnline(id),
      last_seen: isCustomerOnline(id) ? null : (lastSeen.customers.get(id) || null)
    };
  });

  return {
    manager: {
      online: managerSockets.size > 0,
      last_seen: managerSockets.size > 0 ? null : (lastSeen.manager || null)
    },
    customers
  };
}

function broadcastPresence() {
  io.emit("presence_update", getPresenceSnapshot());
}

io.on("connection", (socket) => {
  console.log("A user connected: ", socket.id);

  // joins specific rooms
  socket.on('join_room', (roomName) => {
    if(roomName === "manager_room") {
      socket.join("manager_room");
      socket.data.role = "manager";
      managerSockets.add(socket.id);
      lastSeen.manager = null;
      console.log(`Socket ${socket.id} joined Manager Room`);
    } else {
      const customerId = String(roomName);
      socket.join(`customer_${customerId}`);

      // A manager opening a customer's conversation also joins that room,
      // but must not be counted as the customer being online.
      if (socket.data.role === "manager") {
        return;
      }

      socket.data.role = "customer";
      socket.data.customerId = customerId;

      if (!customerSockets.has(customerId)) {
        customerSockets.set(customerId, new Set());
      }
      customerSockets.get(customerId).add(socket.id);
      lastSeen.customers.delete(customerId);
      console.log("Joined room: ", `customer_${customerId}`);
    }

    socket.emit("presence_update", getPresenceSnapshot());
    broadcastPresence();
  });

  // typing indicator
  socket.on("typing", (data) => {
    if (!data) return;

    if (data.sender === "manager" && data.customerId) {
      io.to(`customer_${data.customerId}`).emit("typing", {
        sender: "manager",
        isTyping: Boolean(data.isTyping)
      });
    } else if (data.sender === "customer" && data.customerId) {
      io.to("manager_room").emit("typing", {
        customerId: Number(data.customerId),
        sender: "customer",
        isTyping: Boolean(data.isTyping)
      });
    }
  });

  // sends message
  socket.on('send_message', (data) => {
    io.to(`customer_${data.customerId}`)
    .to("manager_room")
    .emit("receive_message", data);
  });

  // disconnects
  socket.on("disconnect", () => {
    console.log("A user disconnected: ", socket.id);

    if (socket.data.role === "manager") {
      managerSockets.delete(socket.id);
      if (managerSockets.size === 0) {
        lastSeen.manager = Date.now();
      }
    } else if (socket.data.role === "customer") {
      const customerId = socket.data.customerId;
      const set = customerSockets.get(customerId);

      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          customerSockets.delete(customerId);
          lastSeen.customers.set(customerId, Date.now());
        }
      }
    }

    broadcastPresence();
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running at ${PORT}\nWelcome ${process.env.USER}`);
});
