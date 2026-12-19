Setup Instructions

Requirements

- Node.js (v18 or newer)
- MongoDB Community Server, running locally on the default port 27017
- MongoDB Compass (optional, to view the database)

Steps

1. Install and start MongoDB. Make sure the MongoDB service is running
   (Windows: the "MongoDB Server" service in `services.msc`).

2. Install the packages. Open a terminal in the project folder (the one
   that contains `server.js`) and run:

   ```
   npm install
   ```

3. Create the user accounts. Run this once for the admin account (type
   `admin` as the role), then again for each staff account (type `staff`):

   ```
   node setupUser.js
   ```

   Password rules: at least 12 characters, with an uppercase letter, a
   lowercase letter, a number and a symbol.

4. Add sample data (optional). Only inserts data if the collections are empty:

   ```
   node seed.js
   ```

5. Start the server:
   ```
   node server.js
   ```
   Then open http://localhost:3000 in the browser and log in.

Roles

- Admin: full access (items, locations, orders, reports, settings, delete).
- Staff: can view and update items and handle orders. Cannot delete items,
  change locations, or open Settings and Reports.

Database
MongoDB database name: `stockroom_inventory`
Collections: `users`, `items`, `locations`, `orders`, `settings`
