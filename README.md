# Nutrition KR

Sports nutrition store backend (Node, Express, TypeScript, MongoDB, EJS admin panel).

## Getting started

1. Copy `.env.example` to `.env` and fill in the values.
2. Run `npm install`.
3. Run `npm run start:dev`.

The admin panel is available at http://localhost:3003/admin.

## Starter products

`seed/products.json` holds the starter catalogue (prices in Korean won). Photos live in `seed/images/` and are matched by file name: `<slug>.png` (or `.jpg`, `.jpeg`, `.webp`).

```
npm run seed:check   # checks the file and photos, does not touch the database
npm run seed         # adds the products, the demo members and their orders (safe to run again)
npm run seed -- --no-members   # products only
```

A new product with a photo goes live. A product without a photo is saved as PAUSE, so it stays hidden from the store until you add its photo and run `npm run seed` again.

Running it again refreshes type, price, description, amount (kg, L or caps) and photo from the file. It does not reset the stock or a status you changed in the admin panel.
