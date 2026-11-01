# LUXORA Fashion Store

A responsive multi-page fashion store with a persistent SQLite catalogue, customer accounts, stock management, order checkout, and a password-protected admin panel. It uses Node.js built-ins; there are no packages to install.

## Start on Windows

1. Install Node.js 22.13 or newer if it is not already installed.
2. In VS Code, open the **luxora-fashion** folder (the folder that contains this `README.md` and `package.json`).
3. Choose **Terminal → New Terminal**.
4. Type `npm run dev` and press Enter.
5. Open [http://localhost:4173](http://localhost:4173).

Do not open `index.html` by double-clicking it. The store needs its server for the product database, accounts, admin, and checkout.

Stop the store with **Ctrl+C** in the terminal. Start it again with `npm run dev`. The SQLite database keeps the catalogue, accounts, inventory, and orders when the server restarts.

## Admin

Open [http://localhost:4173/admin.html](http://localhost:4173/admin.html). On first visit, create an admin password with at least 12 characters. That password is stored as a salted password hash in the local database, not in the website source. After signing in, the admin can:

- Add, edit, and delete products across all store categories.
- Set product price and available stock, and upload product images.
- Review customer orders, update order status, and delete orders.
- See customer delivery details, order totals, and payment method.

The sample products are inserted only on the first database start. You can edit or delete all of them; deleted products will not reappear on restart. The order list starts empty. Customer orders reserve inventory. Cancelling or deleting an order returns its reserved stock.

## Customer checkout

Customers can sign up or sign in from **Your account**. An account is required before checkout. Checkout verifies product prices and stock on the server, calculates delivery (PKR 300 below PKR 18,000; free at or above PKR 18,000), records the order, and reduces stock. Customers can view order status and order history in their account.

The active payment method is cash on delivery. The software records the order for the store owner; it does not connect to a courier, send an order email, or collect money online. Card payments need a payment-provider merchant account and a separate integration. Membership prices remain labelled as illustrative and are not applied to order totals. Instagram and TikTok links remain placeholders until the brand handles are supplied.

## Project files

- `index.html`, `shop.html`, `product.html` — home, searchable/filterable catalogue, product pages.
- `cart.html`, `account.html`, `checkout.html`, `order-confirmation.html` — bag, customer accounts, checkout, and confirmation.
- `membership.html`, `wishlist.html` — membership information/preview and browser-local wishlist.
- `admin.html` — password-protected store management.
- `server.js` — web server, SQLite database, account sessions, inventory, uploads, admin and order APIs.
- `data/products.json` — starting products, imported into SQLite only once.
- `data/luxora.sqlite` — runtime database created when the server starts. Back it up to preserve the store.
- `js/` — storefront behavior; `css/` — responsive styling.

## Deploying online

GitHub Pages cannot run this Node.js server. Use a Node.js host that supports persistent disk storage, set `PORT` as the host requires, and enable HTTPS. Keep the `data` folder and uploaded images on persistent storage; configure `LUXORA_DATA_DIR` and `LUXORA_UPLOAD_DIR` if the host provides a mounted data disk. Do not commit the SQLite database or customer uploads to a public repository. Back up the database regularly.

Before taking real customer orders online, configure the store owner's delivery/courier process and customer support. Automated emails, card payments, refunds, password reset, and paid membership are not implemented.
