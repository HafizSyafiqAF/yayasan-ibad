# Keuangan Yayasan Ibad el Rahman (PWA)

Aplikasi web pencatatan dan transparansi keuangan infaq bulanan Yayasan Ibad el Rahman berbasis Next.js (App Router), Tailwind CSS, dan Supabase.

## Fitur Utama

- **Portal Keluarga (PIN 6 digit):** Menampilkan ringkasan saldo, arus kas bulanan, grafik perkembangan saldo, dan daftar pengeluaran yayasan tanpa menampilkan rincian nominal per donatur.
- **Panel Pengurus (Bendahara & Ketua):** Login terpisah menggunakan Supabase Auth untuk pencatatan pemasukan per anggota, pencatatan pengeluaran kumulatif beserta bukti transfer/kwitansi, manajemen anggota keluarga, ekspor laporan, dan pengaturan PIN.
- **PWA (Progressive Web App):** Dapat dipasang ke layar utama ponsel Android maupun iOS langsung dari browser.

## Persiapan Awal (Supabase & Lokal)

### 1. Buat Project Supabase
1. Buka [supabase.com](https://supabase.com) lalu klik **New Project**.
2. Isi nama project (mis. `yayasan-ibad-el-rahman`), pilih region **Southeast Asia (Singapore)**, buat database password yang kuat, lalu klik **Create new project**.
3. Setelah aktif, buka menu **SQL Editor** -> **New query**, tempel seluruh isi file `supabase/migrations/001_initial_schema.sql`, lalu klik **Run**.
4. Buka menu **Authentication** -> **Users** -> **Add user** -> **Create new user** untuk membuat akun Bendahara dan Ketua (aktifkan opsi *Auto Confirm User*).
5. Buka **Project Settings** -> **API** dan salin:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `service_role` key (`SUPABASE_SERVICE_ROLE_KEY`)

### 2. Konfigurasi Lokal
1. Salin `.env.example` menjadi `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Isi seluruh variabel pada `.env.local`. Untuk membuat `FAMILY_SESSION_SECRET`, jalankan:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. Jalankan aplikasi:
   ```bash
   npm install
   npm run dev
   ```
4. Buka `http://localhost:3000`.

## Deploy ke Vercel

1. Push repositori folder `web/` ke GitHub (`https://github.com/HafizSyafiqAF/yayasan-ibad.git`).
2. Masuk ke [vercel.com](https://vercel.com), klik **Add New... -> Project**, lalu pilih repositori `yayasan-ibad`.
3. Pada bagian **Environment Variables**, masukkan seluruh variabel yang sama dengan `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `FAMILY_SESSION_SECRET`
   - `ADMIN_EMAILS`
   - `INITIAL_FAMILY_PIN`
4. Klik **Deploy**. Setelah domain Vercel aktif, tambahkan URL produksi pada Supabase Dashboard -> **Authentication** -> **URL Configuration** -> **Site URL**.
