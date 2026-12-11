# High Dragon (`highdragon.com`)

**Project: High Dragon** — Game duel balistik fisika 2.5D dengan 15 karakter, 28 senjata, mode Mabar Online lintas perangkat (HP vs HP / PC), animasi *Killer Aura & Dragon Execution*, serta dukungan PWA + **GitHub Actions Android APK Builder**.

---

## 1. Publikasi Web Publik melalui GitHub Pages

Workflow `.github/workflows/pages.yml` otomatis membangun dan menerbitkan aplikasi setiap kali ada perubahan di branch `main`. Setelah deployment berhasil, situs dapat dibuka di:

**https://redblue0556-cmd.github.io/High-dragon/**

GitHub Pages hanya melayani frontend statis. Fallback multiplayer yang menggunakan endpoint `/ws` dan `/api` memerlukan server Node.js terpisah seperti dijelaskan di bawah.

---

## 2. Menjalankan Web & Menghubungkan Domain `highdragon.com`

1. Build aplikasi produksi:
   ```bash
   npm install --legacy-peer-deps
   npm run build
   npm start
   ```
2. Server Node.js + WebSocket (`/ws`) berjalan di port `3000`.
3. Hubungkan domain **`highdragon.com`** melalui reverse proxy (Nginx / Caddy / Cloudflare Tunnel / Cloud Run Custom Domain) yang meneruskan traffic HTTPS & WebSocket (`/ws`) ke `localhost:3000`.
4. Pemain di browser HP maupun PC juga bisa langsung memasang web ini sebagai aplikasi layar penuh melalui tombol **Install App** (PWA).

---

## 3. Upload ke GitHub & Otomatis Jadi Android `.apk`

Project ini sudah dilengkapi workflow **GitHub Actions** (`.github/workflows/android-apk.yml`) dan konfigurasi **Capacitor** (`capacitor.config.ts`).

1. Buka repository GitHub Anda **`high-dragon`** (atau buat baru jika belum ada).
2. Hubungkan dan push folder ini ke GitHub:
   ```bash
   git remote add origin https://github.com/USERNAME/high-dragon.git
   git branch -M main
   git push -u origin main
   ```
3. Buka tab **Actions** di repository GitHub Anda -> pilih workflow **Build High Dragon Android APK**.
4. Setelah selesai (~2–4 menit), unduh file **`HighDragon-Android-APK`** (`HighDragon-Android.apk`) di bagian **Artifacts** dan langsung install di HP Android!
   *(Opsional: push tag `git tag v1.0.0 && git push origin v1.0.0` untuk mempublikasikan APK langsung di halaman **GitHub Releases**).*
