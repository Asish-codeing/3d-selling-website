# ArtVault — Architectural 3D Bookstore

Interactive 3D bookstore built with React, TypeScript, Vite, Tailwind CSS, Three.js, and Firebase (Authentication & Firestore).

## Features
- **Interactive 3D Book Showcase**: Inspect composite 3D hardcover books on a pedestal or browse the 3D Gallery Shelf with cover-opening controls, camera presets, and lighting themes.
- **Catalog & Reading Bag**: Filter by category, search by title/author/ISBN, view edition details, and place orders.
- **Normal User Entry & Location Setting Point**: Browse freely without signing in, drop a delivery pin on the coordinate grid or use browser GPS, or pick an admin-configured store pickup hub.
- **Admin Login & Management Console**: Sign in via Google Auth (`sripathiasish@gmail.com`) to manage books, update customer order statuses, and configure pickup hubs and delivery rates.

## Quick Start
```bash
npm install
npm run dev
```

## Push to Git
```bash
git init
git add .
git commit -m "Initial commit: ArtVault 3D bookstore"
git branch -M main
git remote add origin <YOUR_GIT_REPOSITORY_URL>
git push -u origin main
```

## Build & Lint
```bash
npm run lint
npm run build
npx eslint firestore.rules
```
