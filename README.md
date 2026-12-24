# Cash Flow — Tailoring Shop Management System

A full-stack web app for a small tailoring shop: customers track their orders and chat with the shop, while the manager handles orders, measurements, customers, and cash flow from a dedicated dashboard.

Originally built as my first major project ("Project-S") while learning HTML, CSS, JavaScript, and backend development.

## Features

- **Authentication** — email/password signup and login with bcrypt hashing and JWT sessions, role-based routing for managers and customers.
- **Customer dashboard** — view your orders and their progress (`pending → measuring → sewing → ready → released`), open measurement details, change password, and chat with the manager.
- **Manager dashboard** — add customers and orders (short sleeve, long sleeve, pants) with measurement sheets, upload garment photos, update order statuses, see orders due within the week, and manage the cash flow ledger.
- **Community posts & scheduling** — the manager writes announcements, new-design, promo, and tip posts, uploads a photo, publishes immediately or schedules them for later, and pins important posts. Published posts appear in the customer community feed, where customers can filter by type and like posts.
- **Notifications** — a bell menu on both dashboards with unread badges. Customers are notified about new posts and order status changes; the manager is notified about new messages, due orders, new customers, and scheduled posts going live.
- **Real-time chat** — Socket.IO rooms for each customer and the manager.
- **Cash flow ledger** — track starting capital, money in/out, running balance, and clear the ledger.

## Tech Stack

- **Backend:** Node.js, Express 5, MySQL (`mysql2`), Socket.IO, JWT, bcrypt
- **Frontend:** Vanilla HTML, CSS, JavaScript (served by Express)
- **Database:** MySQL 8

## Project Structure

```
Cash_Flow/
├── database/
│   ├── schema.sql          # Tables and relationships
│   └── seed.sql            # Demo accounts and sample data
├── scripts/
│   └── init-db.js          # Creates DB and loads schema + seed
├── src/
│   ├── db.js               # MySQL connection pool
│   ├── server.js           # Express + Socket.IO entry point
│   └── routes/project_s.js # API routes
├── logging_page/           # Login and signup pages
├── customer_side/          # Customer dashboard
├── manager_side/           # Manager dashboard
├── projectS_images/        # Static images
├── uploads/                # Uploaded order and post photos (served at /uploads)
├── .env.example
└── package.json
```

## Getting Started

### Prerequisites

- Node.js 18+
- MySQL 8 server running and reachable

### Setup

1. Install dependencies:

   ```bash
   cd Cash_Flow
   npm install
   ```

2. Create your environment file:

   ```bash
   cp .env.example .env
   ```

   Fill in your MySQL credentials and a `JWT_SECRET`:

   | Variable     | Description                          |
   |--------------|--------------------------------------|
   | `PORT`       | Port the server listens on (3000)    |
   | `HOST`       | MySQL host (e.g. `127.0.0.1`)        |
   | `DB_PORT`    | MySQL port (e.g. `3307`)             |
   | `DB_USER`    | MySQL username                       |
   | `PASSWORD`   | MySQL password                       |
   | `DB_NAME`    | Database name (e.g. `project_s`)     |
   | `JWT_SECRET` | Secret used to sign login tokens     |

3. Create the database and load demo data:

   ```bash
   npm run db:init
   ```

   This creates the database if needed, builds the schema, and inserts the demo data. Re-run it anytime to reset the database to the demo state.

4. Start the server:

   ```bash
   npm start
   ```

5. Open <http://localhost:3000>.

### Demo Accounts

| Role     | Email                        | Password      |
|----------|------------------------------|---------------|
| Manager  | `manager@cashflow.local`     | `Manager123!` |
| Customer | `maria.santos@example.com`   | `Customer123!`|
| Customer | `james.cruz@example.com`     | `Customer123!`|

`ana.reyes@example.com` is in the customer list without a user account — use the signup page with that email to try the manager-added-customer flow.

## API Overview

All routes are prefixed with `/project`.

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/signup` | Public | Register a customer account (email must exist in `customers`) |
| POST | `/login` | Public | Log in and receive a JWT |
| GET | `/vieworders` | Customer | View the logged-in customer's orders |
| GET | `/viewallorders` | Manager | View all orders with customer info |
| GET | `/orders/:orderId/measurements` | Authenticated | Get measurements for an order |
| PUT | `/updateorders/:id/status` | Manager | Update an order's status |
| POST | `/orders/:orderId/photo` | Manager | Upload a garment photo (multipart `photo`, PNG/JPG/WEBP, max 5 MB) |
| POST | `/addcustomers` | Manager | Add a customer with orders and measurements |
| POST | `/savecashflow` | Manager | Add a cash flow entry |
| GET | `/viewcashflow` | Manager | View the cash flow ledger |
| DELETE | `/clear/cashflow` | Manager | Clear the cash flow ledger |
| POST | `/manager/send` | Manager | Send a chat message |
| POST | `/customer/send` | Customer | Send a chat message |
| GET | `/loadchats/:id` | Authenticated | Load chat history for a customer |
| GET | `/customer/loadchats` | Customer | Load the customer's chat history |
| GET | `/current-user` | Customer | Get the current customer's id |
| PUT | `/changepass` | Customer | Change password |
| GET | `/posts` | Authenticated | Manager gets all posts (drafts, scheduled, published); customers get published posts only, with `liked` flag |
| POST | `/posts` | Manager | Create a post (draft, scheduled, or published) |
| PUT | `/posts/:id` | Manager | Update a post |
| DELETE | `/posts/:id` | Manager | Delete a post (also removes its uploaded photo) |
| POST | `/posts/:postId/photo` | Manager | Upload a post photo (multipart `photo`, PNG/JPG/WEBP, max 5 MB) |
| POST | `/posts/:id/like` | Customer | Toggle like on a published post |
| GET | `/notifications` | Authenticated | List notifications for the current manager/customer (also publishes due scheduled posts) |
| PUT | `/notifications/:id/read` | Authenticated | Mark one notification as read |
| PUT | `/notifications/read-all` | Authenticated | Mark all notifications as read |

## Development Log

### WEEK 1 (WEEK 3 of learning HTML & CSS) - June 8, 2025
- Started the development of the customer and manager homepage, side bar, navigation bar, and the body of the web.
- Started learning flexbox, grid, position, and media queries in depth.

### WEEK 2 (WEEK 4) - June 15, 2025
- Added the UI modal that shows the details and status of the order.

### WEEK 3 (WEEK 5) - June 22, 2025
- Added placeholders for dynamic values (customers, messages, due dates).
- Added user-friendly interfaces (confirmation modal and hover effects).
- Added the static version of login & signup.

### WEEK 4 - July 17, 2025
- Made the customer sidebar dynamic for mobile & desktop.
- Added modal popups.

### WEEK 5 - July 21–25, 2025
- Customer orders displayed dynamically.
- Added dropdowns and dynamic order data.
- Added cash flow functions (calculate, add rows, display total).
- Due-date panel shows orders due within 3 days.

### WEEK 6 - August 4, 2025
- Status updates through the modal and progress bar.
- Added local storage for login and signup.

### WEEK 7–9 - August 18–30, 2025
- Moved auth and dashboards toward shared data, fixed mobile modal issues.
- Added logout, change password, mock messenger, and remarks.

### WEEK 10 - December 26–31, 2025
- Replaced localStorage with a real auth backend and database-backed dashboards.
- Manager can add customers and update statuses; due orders displayed.

### WEEK 11 - January 1–3, 2026
- Fixed measurement display; color-coded completed due orders.
- Cash flow panel saved to the database.
- Added real-time customer/manager chat, clear cash flow, and customer password change.

### WEEK 12 - January 13–14, 2026
- Fixed status refresh and auth routing (`window.location.replace`).
- Added loading/error states across login, signup, and dashboards.
- Added customer/chat search, recent-chat sidebar ordering, and chat deduplication.
- Replaced alerts with modals; mobile UI fixes.
