import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Pool } = pg;

function loadEnvDatabaseUrl() {
  const envCandidates = [".env.local", ".env"];
  for (const filename of envCandidates) {
    const fullPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(fullPath)) continue;
    const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      if (line.startsWith("DATABASE_URL=")) {
        return line.slice("DATABASE_URL=".length).trim().replace(/^['"]|['"]$/g, "");
      }
    }
  }
  return process.env.DATABASE_URL || "";
}

function getArg(prefix) {
  const match = process.argv.find((a) => a.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function slugId(prefix, key) {
  const hash = crypto.createHash("sha256").update(key).digest("hex").slice(0, 10);
  return `${prefix}_${hash}`;
}

function norm(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// 96 items from "Titip Jual Juli 2026" + matching live DB variants, grouped by owner
const CONSIGNMENT_ITEMS = [
  // Intern Parfum
  { owner: "Intern Parfum", name: "Intern Parfum 10k", aliases: [], cost: 9000, qty: 12, sell: 10000, cat: "Kebutuhan Harian" },
  { owner: "Intern Parfum", name: "Intern Parfum 20k", aliases: [], cost: 18000, qty: 12, sell: 20000, cat: "Kebutuhan Harian" },
  { owner: "Intern Parfum", name: "Intern Parfum 25k", aliases: [], cost: 23000, qty: 12, sell: 25000, cat: "Kebutuhan Harian" },

  // Lamor Parfum
  { owner: "Lamor Parfum", name: "Lamor Parfum 12k", aliases: [], cost: 11000, qty: 25, sell: 12000, cat: "Kebutuhan Harian" },

  // Arshaka
  { owner: "Arshaka", name: "Arsaka Parfum 20k", aliases: ["arshaka parfum 20k"], cost: 18000, qty: 9, sell: 20000, cat: "Kebutuhan Harian", flag: "CEK ULANG jumlah titip" },

  // Sedulur Parfum
  { owner: "Sedulur Parfum", name: "Sedulur Parfum 10k", aliases: [], cost: 9000, qty: 12, sell: 10000, cat: "Kebutuhan Harian" },

  // Raden
  { owner: "Raden", name: "Raden Getuk Ori", aliases: ["raden getuk pedas manis"], cost: 10000, qty: 10, sell: 11000, cat: "Makanan", flag: "CEK ULANG nominal" },
  { owner: "Raden", name: "Raden Rengginang Gurih", aliases: [], cost: 10000, qty: 4, sell: 11000, cat: "Makanan", flag: "CEK ULANG nominal" },
  { owner: "Raden", name: "Raden Singkong Balado", aliases: [], cost: 10000, qty: 5, sell: 11000, cat: "Makanan" },
  { owner: "Raden", name: "Raden Criping Pedas", aliases: ["raden kripik pedas dj"], cost: 10000, qty: 10, sell: 11000, cat: "Makanan" },
  { owner: "Raden", name: "Raden Tahu Bulat", aliases: ["raden cendol keju (tahu bulat)"], cost: 10000, qty: 10, sell: 11000, cat: "Makanan" },
  { owner: "Raden", name: "Raden Lanting", aliases: [], cost: 10000, qty: 10, sell: 11000, cat: "Makanan" },
  { owner: "Raden", name: "Raden Kripik Original", aliases: ["raden keripik original"], cost: 10000, qty: 10, sell: 11000, cat: "Makanan" },
  { owner: "Raden", name: "Raden krupuk seblak", aliases: ["raden kerupuk seblak"], cost: 10000, qty: 5, sell: 11000, cat: "Makanan" },

  // Alfinda
  { owner: "Alfinda", name: "Alfinda Comring", aliases: ["alpinda comring"], cost: 10000, qty: 5, sell: 12000, cat: "Makanan" },
  { owner: "Alfinda", name: "Alfinda Suku", aliases: ["alpinda akar pedas (rengginang)", "alfinda akar pedas"], cost: 10000, qty: 5, sell: 12000, cat: "Makanan" },
  { owner: "Alfinda", name: "Alfinda Kue Gabus", aliases: ["alpinda kue gabus"], cost: 10000, qty: 5, sell: 12000, cat: "Makanan" },
  { owner: "Alfinda", name: "Alfinda Krupuk Pedas", aliases: ["alpinda krupuk pedas"], cost: 10000, qty: 5, sell: 12000, cat: "Makanan" },
  { owner: "Alfinda", name: "Alfinda Ciput (Criping)", aliases: ["alpinda ciput (criping)"], cost: 10000, qty: 5, sell: 12000, cat: "Makanan" },

  // Criping Berkah
  { owner: "Criping Berkah", name: "Criping Balado (Berkah)", aliases: [], cost: 11500, qty: 2, sell: 13000, cat: "Makanan" },
  { owner: "Criping Berkah", name: "Criping Original (Berkah)", aliases: [], cost: 10500, qty: 2, sell: 12000, cat: "Makanan" },

  // Slondok
  { owner: "Slondok", name: "Lanting Slondok", aliases: [], cost: 9000, qty: 2, sell: 14000, cat: "Makanan" },
  { owner: "Slondok", name: "Slondok Balado (2 lusin)", aliases: ["slondok balado"], cost: 10000, qty: 2, sell: 11000, cat: "Makanan" },
  { owner: "Slondok", name: "Slondok Original", aliases: ["slondok original ( dua ikan mas)"], cost: 10000, qty: 2, sell: 11000, cat: "Makanan" },

  // Padimas
  { owner: "Padimas", name: "Padimas Makroni", aliases: [], cost: 9000, qty: 3, sell: 10000, cat: "Makanan" },
  { owner: "Padimas", name: "Padimas Lanting Udang", aliases: [], cost: 9000, qty: 3, sell: 10000, cat: "Makanan" },
  { owner: "Padimas", name: "Padimas  Seblak", aliases: ["padimas seblak", "padimas sebiak"], cost: 9000, qty: 3, sell: 10000, cat: "Makanan" },
  { owner: "Padimas", name: "Padimas Puyur", aliases: [], cost: 9000, qty: 3, sell: 10000, cat: "Makanan" },
  { owner: "Padimas", name: "Padimas Pilus Krupuk", aliases: [], cost: 1700, qty: 26, sell: 2000, cat: "Makanan" },
  { owner: "Padimas", name: "Padimas Tahu Bulat", aliases: [], cost: 9000, qty: 7, sell: 10000, cat: "Makanan" },

  // Aksesoris
  { owner: "Aksesoris", name: "Aksesoris 3000-an", aliases: ["aksesoris 3000-an ( dj aksessoris)"], cost: 2400, qty: 40, sell: 3000, cat: "Kebutuhan Harian" },

  // Snack Camilan
  { owner: "Snack Camilan", name: "Snack Camilan 2000-an", aliases: ["snack camilan 2000-an (mutyara camilan 3000 an)"], cost: 1600, qty: 30, sell: 2000, cat: "Makanan" },

  // Teh Tarik
  { owner: "Teh Tarik", name: "Teh Tarik", aliases: [], cost: 2000, qty: 10, sell: 2500, cat: "Minuman" },
  { owner: "Teh Tarik", name: "Teh Tarik Masterdrink", aliases: ["teh tarik (medium)"], cost: 6000, qty: 15, sell: 7000, cat: "Minuman" },
  { owner: "Teh Tarik", name: "Teh Tarik Oshaka", aliases: [], cost: 5000, qty: 10, sell: 7000, cat: "Minuman" },

  // Pia AA / Bodeng
  { owner: "Pia AA / Bodeng", name: "Pia AA 1000 / Pia Bodeng", aliases: ["pia aa 1000", "pia bodeng"], cost: 900, qty: 40, sell: 1000, cat: "Makanan" },
  { owner: "Pia AA / Bodeng", name: "Pia Bodeng 10000", aliases: ["pia aa mika"], cost: 9000, qty: 5, sell: 10000, cat: "Makanan" },

  // Roti & Pia Harian
  { owner: "Roti & Pia Harian", name: "Roti Linda Sari", aliases: ["roti 2000"], cost: 1800, qty: 30, sell: 2000, cat: "Makanan" },
  { owner: "Roti & Pia Harian", name: "Roti Aodo/donat byway/abon", aliases: ["roti 2500", "roti aodo"], cost: 2400, qty: 30, sell: 2500, cat: "Makanan", flag: "CEK ULANG harga titip" },
  { owner: "Roti & Pia Harian", name: "Pia Kacang Ijo 1000", aliases: [], cost: 900, qty: 30, sell: 1000, cat: "Makanan" },
  { owner: "Roti & Pia Harian", name: "Roti sisir", aliases: ["roti kisir", "roti sisir  ( aodo)"], cost: 4000, qty: 5, sell: 5000, cat: "Makanan" },

  // Kripik Tempe Sanah & Bregan
  { owner: "Kripik Tempe Sanah", name: "Kripik Tempe Sanah", aliases: [], cost: 11000, qty: 12, sell: 12000, cat: "Makanan" },
  { owner: "Kripik Tempe Bregan", name: "Kripik Tempe (Bregan)", aliases: [], cost: 9000, qty: 7, sell: 10000, cat: "Makanan" },

  // Makroni Ulir
  { owner: "Makroni Ulir", name: "Makaroni 500", aliases: ["makroni ulir 500"], cost: 8000, qty: 0, sell: 9000, cat: "Makanan", flag: "CEK ULANG harga & jumlah titip" },

  // Pia Ru
  { owner: "Pia Ru", name: "Pia Ru Kombinasi", aliases: [], cost: 9500, qty: 10, sell: 11000, cat: "Makanan", flag: "CEK ULANG nominal" },
  { owner: "Pia Ru", name: "Pia Ru Coklat K", aliases: [], cost: 5000, qty: 5, sell: 6000, cat: "Makanan", flag: "CEK ULANG nominal" },

  // Kecimpring
  { owner: "Kecimpring", name: "Kecimpring", aliases: [], cost: 10000, qty: 4, sell: 12000, cat: "Makanan" },

  // Bapak (Sandal, Baju, Kaos, CD, Celana, Topi, Handuk, Serbet, BH)
  { owner: "Bapak", name: "Swallow Distro", aliases: [], cost: 13000, qty: 6, sell: 15000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Swallow Asli", aliases: [], cost: 13000, qty: 6, sell: 15000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Sun Swallow Tanggung", aliases: [], cost: 13000, qty: 4, sell: 16000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Melly Doremi", aliases: [], cost: 14000, qty: 5, sell: 16000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Swallow Bunga", aliases: [], cost: 14000, qty: 3, sell: 16000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Swallow Polkadot", aliases: [], cost: 14000, qty: 5, sell: 16000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Swallow One Peach", aliases: [], cost: 14000, qty: 6, sell: 16000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Yumeida", aliases: [], cost: 33000, qty: 4, sell: 35000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Swallow Warna", aliases: [], cost: 14000, qty: 6, sell: 16000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Swallow Biasa", aliases: [], cost: 12000, qty: 5, sell: 14000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Sandal Swallow", aliases: [], cost: 10000, qty: 3, sell: 14000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Melly Warna", aliases: [], cost: 12000, qty: 6, sell: 14000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Melly Biasa", aliases: [], cost: 8000, qty: 6, sell: 10000, cat: "Kebutuhan Harian", flag: "CEK ULANG harga titip vs jual" },
  { owner: "Bapak", name: "Melly Anak", aliases: [], cost: 5500, qty: 2, sell: 7000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "BH Sport 40/42", aliases: [], cost: 12000, qty: 8, sell: 15000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Sport BH Garis", aliases: [], cost: 12000, qty: 10, sell: 15000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Handuk Mutiara", aliases: [], cost: 21000, qty: 1, sell: 25000, cat: "Kebutuhan Harian", flag: "CEK ULANG nominal" },
  { owner: "Bapak", name: "Kaos Sport Anak S/M", aliases: ["kaos dalam anak s/m"], cost: 3000, qty: 14, sell: 4000, cat: "Kebutuhan Harian", flag: "CEK ULANG harga titip" },
  { owner: "Bapak", name: "Serbet / Lap", aliases: [], cost: 2500, qty: 8, sell: 3000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "CD Pokemon Anak", aliases: [], cost: 4000, qty: 11, sell: 5000, cat: "Kebutuhan Harian", flag: "CEK ULANG nominal" },
  { owner: "Bapak", name: "CD Nugros", aliases: [], cost: 12000, qty: 4, sell: 15000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "CD Haratex", aliases: [], cost: 8000, qty: 4, sell: 10000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "CD Feldatex", aliases: ["cd peldatex"], cost: 8000, qty: 5, sell: 10000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Mini Set", aliases: [], cost: 11000, qty: 7, sell: 15000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "CD Agung Tanggung L", aliases: [], cost: 8000, qty: 8, sell: 10000, cat: "Kebutuhan Harian", flag: "CEK ULANG jumlah laku" },
  { owner: "Bapak", name: "CD Bella M,L,XL", aliases: [], cost: 7000, qty: 27, sell: 15000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Kaos Sport Bona 4L Dewasa", aliases: [], cost: 12000, qty: 4, sell: 15000, cat: "Kebutuhan Harian", flag: "CEK ULANG jumlah laku" },
  { owner: "Bapak", name: "CD Melina M,L,XL", aliases: [], cost: 5000, qty: 21, sell: 8000, cat: "Kebutuhan Harian", flag: "CEK ULANG nominal" },
  { owner: "Bapak", name: "CD Anak Cewek Kecil", aliases: [], cost: 3500, qty: 20, sell: 6000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Kaos Anak Bintik", aliases: [], cost: 4000, qty: 8, sell: 5000, cat: "Kebutuhan Harian", flag: "CEK ULANG data terpotong" },
  { owner: "Bapak", name: "Celana Tidur Anak", aliases: [], cost: 8000, qty: 8, sell: 10000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Cinos L", aliases: [], cost: 20000, qty: 5, sell: 25000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Cinos XL", aliases: [], cost: 25000, qty: 4, sell: 30000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Cinos Jumbo", aliases: [], cost: 30000, qty: 3, sell: 35000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Boxer Tanggung", aliases: [], cost: 13000, qty: 1, sell: 15000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Boxer XL", aliases: [], cost: 15000, qty: 1, sell: 20000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Kolor Kotak  garis Pendek", aliases: ["kotak xl"], cost: 27000, qty: 1, sell: 30000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Giger", aliases: [], cost: 20000, qty: 3, sell: 25000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Futsal", aliases: ["celana futal"], cost: 25000, qty: 2, sell: 30000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Pendek Bapak", aliases: [], cost: 25000, qty: 3, sell: 30000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Cinos Kotak Tebal", aliases: [], cost: 30000, qty: 1, sell: 35000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Topi Bordir Tulis", aliases: [], cost: 22000, qty: 8, sell: 26000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Polos Cowok", aliases: [], cost: 15000, qty: 2, sell: 17500, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Cewek Pita Bundar", aliases: [], cost: 25000, qty: 1, sell: 30000, cat: "Kebutuhan Harian", flag: "CEK ULANG laku" },
  { owner: "Bapak", name: "Topi Anak-anak", aliases: [], cost: 23000, qty: 4, sell: 25000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Kaos XL", aliases: [], cost: 28000, qty: 10, sell: 35000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Kaos L", aliases: [], cost: 26000, qty: 1, sell: 30000, cat: "Kebutuhan Harian" },
  { owner: "Bapak", name: "Kaos kuthung", aliases: [], cost: 30000, qty: 1, sell: 35000, cat: "Kebutuhan Harian" },

  // Kerupuk
  { owner: "Kerupuk", name: "Kerupuk Bulat 500gr", aliases: [], cost: 6000, qty: 0, sell: 7000, cat: "Makanan", flag: "CEK ULANG harga & jumlah titip" },
  { owner: "Kerupuk", name: "Krupuk Kulit", aliases: ["kerupuk kulit"], cost: 1800, qty: 20, sell: 2000, cat: "Makanan", flag: "CEK ULANG semua kolom" },
  { owner: "Kerupuk", name: "Krupuk Balap", aliases: ["kerupuk balap"], cost: 4000, qty: 10, sell: 5000, cat: "Makanan", flag: "CEK ULANG harga titip" },
  { owner: "Kerupuk", name: "kerupuk sinar rasa", aliases: ["krupuk sinar", "kerupuk sinar"], cost: 4500, qty: 10, sell: 5000, cat: "Makanan" },
  { owner: "Kerupuk", name: "Krupuk Hikmah 2000", aliases: ["kerupuk hikmah 2000"], cost: 1700, qty: 20, sell: 2000, cat: "Makanan" },
  { owner: "Kerupuk", name: "krupuk berkah jaya 2000", aliases: ["krupuk berkah 2000", "kerupuk berkah 2000"], cost: 1700, qty: 20, sell: 2000, cat: "Makanan" },
  { owner: "Kerupuk", name: "Krupuk Berkah/sinar rasa", aliases: [], cost: 8000, qty: 10, sell: 9000, cat: "Makanan" },
  { owner: "Kerupuk", name: "Krupuk Rambak", aliases: ["kerupuk rambak"], cost: 1700, qty: 20, sell: 2000, cat: "Makanan" },

  // Bu Bariyem
  { owner: "Bu Bariyem", name: "Makroni Bu Bariyem 1 Pak", aliases: ["potato (bubaryem)"], cost: 8000, qty: 17, sell: 9000, cat: "Makanan", flag: "CEK ULANG harga" },
];

async function main() {
  const dbUrl = loadEnvDatabaseUrl();
  if (!dbUrl) {
    throw new Error("DATABASE_URL tidak ditemukan di .env / .env.local / environment.");
  }

  const pool = new Pool({ connectionString: dbUrl });
  const now = new Date().toISOString();
  const startDate = "2026-07-01T00:00:00+07:00";

  try {
    let workspaceId = getArg("--workspace=");
    if (!workspaceId) {
      const wsRes = await pool.query(
        `select user_id, count(*)::int as cnt from products group by user_id order by cnt desc limit 1`
      );
      if (!wsRes.rows[0]) {
        throw new Error("Tidak ada produk ditemukan di database.");
      }
      workspaceId = wsRes.rows[0].user_id;
    }

    console.log(`Target workspace: ${workspaceId}`);

    // Load all existing products in workspace
    const existingProdsRes = await pool.query(
      `select id, name, buy_price, sell_price, stock, category from products where user_id = $1`,
      [workspaceId]
    );
    const prodByNorm = new Map();
    for (const p of existingProdsRes.rows) {
      const key = norm(p.name);
      if (!prodByNorm.has(key)) prodByNorm.set(key, p);
    }

    // Load existing investors in workspace
    const existingInvRes = await pool.query(
      `select id, name from investors where workspace_owner_id = $1`,
      [workspaceId]
    );
    const ownerMap = new Map();
    for (const inv of existingInvRes.rows) {
      ownerMap.set(norm(inv.name), inv.id);
    }

    // Load existing investments by product_id
    const existingInvestmentsRes = await pool.query(
      `select id, product_id, investor_id from investments where workspace_owner_id = $1 and type = 'barang_titip_jual'`,
      [workspaceId]
    );
    const investmentByProdId = new Map();
    for (const row of existingInvestmentsRes.rows) {
      if (row.product_id && !investmentByProdId.has(row.product_id)) {
        investmentByProdId.set(row.product_id, row);
      }
    }

    const client = await pool.connect();
    let ownersCreated = 0;
    let linkedExisting = 0;
    let createdProducts = 0;
    let investmentsUpserted = 0;
    const processedProductIds = new Set();

    try {
      await client.query("BEGIN");

      // 1. Ensure all unique owners exist in investors
      const uniqueOwners = Array.from(new Set(CONSIGNMENT_ITEMS.map((i) => i.owner)));
      for (const ownerName of uniqueOwners) {
        const key = norm(ownerName);
        let ownerId = ownerMap.get(key);
        if (!ownerId) {
          ownerId = slugId("inv", `${workspaceId}:titipan:${key}`);
          await client.query(
            `insert into investors (id, workspace_owner_id, name, whatsapp, address, notes, partner_type, is_active, created_at, updated_at)
             values ($1, $2, $3, '', '', $4, 'titipan_bagihasil', 1, $5::timestamptz, $5::timestamptz)
             on conflict (id) do update set name = excluded.name, partner_type = 'titipan_bagihasil', is_active = 1, updated_at = excluded.updated_at`,
            [
              ownerId,
              workspaceId,
              ownerName,
              `Pemilik barang titipan (${ownerName}) - impor daftar Titip Jual 2026`,
              now,
            ]
          );
          ownerMap.set(key, ownerId);
          ownersCreated += 1;
        }
      }

      // 2. Link or create products & upsert investments (deduplicated by product_id)
      for (const item of CONSIGNMENT_ITEMS) {
        const ownerId = ownerMap.get(norm(item.owner));
        const lookupKeys = [item.name, ...(item.aliases || [])].map(norm);
        let product = null;
        for (const k of lookupKeys) {
          if (prodByNorm.has(k)) {
            product = prodByNorm.get(k);
            break;
          }
        }

        if (product) {
          linkedExisting += 1;
          if ((product.buy_price ?? 0) <= 0 && item.cost > 0) {
            await client.query(
              `update products set buy_price = $1, updated_at = $2::timestamptz where id = $3 and user_id = $4`,
              [item.cost, now, product.id, workspaceId]
            );
            product.buy_price = item.cost;
          }
        } else {
          const newProdId = slugId("prd", `${workspaceId}:titipan:${norm(item.name)}`);
          const safeBuy = Math.max(100, Math.round(item.cost));
          const safeSell = Math.max(safeBuy, Math.round(item.sell || safeBuy));
          const sku = `TT-${crypto.createHash("sha256").update(norm(item.name)).digest("hex").slice(0, 6).toUpperCase()}`;
          const descParts = [`[Titipan ${item.owner}]`];
          if (item.flag) descParts.push(item.flag);

          await client.query(
            `insert into products (id, user_id, name, sku, category, description, buy_price, sell_price, stock, minimum_stock, created_at, updated_at)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 2, $10::timestamptz, $10::timestamptz)
             on conflict (id) do nothing`,
            [
              newProdId,
              workspaceId,
              item.name,
              sku,
              item.cat || "Makanan",
              descParts.join(" - "),
              safeBuy,
              safeSell,
              Math.max(0, Math.round(item.qty)),
              now,
            ]
          );
          product = {
            id: newProdId,
            name: item.name,
            buy_price: safeBuy,
            sell_price: safeSell,
            stock: Math.max(0, Math.round(item.qty)),
          };
          prodByNorm.set(norm(item.name), product);
          createdProducts += 1;
        }

        if (processedProductIds.has(product.id)) {
          continue;
        }
        processedProductIds.add(product.id);

        const unitCost = product.buy_price > 0 ? product.buy_price : Math.max(100, Math.round(item.cost));
        const unitCount = Math.max(Math.round(item.qty), Math.max(0, product.stock || 0), 0);
        const existingInv = investmentByProdId.get(product.id);
        const invId = existingInv?.id || slugId("ivm", `${workspaceId}:titipan:${product.id}`);

        await client.query(
          `insert into investments (
             id, investor_id, workspace_owner_id, type, akad_type, amount,
             monthly_return_rate_pct, profit_share_pct, product_id, unit_count, unit_cost,
             profit_share_per_unit_pct, profit_share_per_unit_amount, start_date, end_date,
             is_active, created_at, updated_at
           )
           values ($1, $2, $3, 'barang_titip_jual', 'barang_titip_jual', null, 0, null, $4, $5, $6, 0, null, $7::timestamptz, null, 1, $8::timestamptz, $8::timestamptz)
           on conflict (id) do update set
             investor_id = excluded.investor_id,
             unit_count = greatest(investments.unit_count, excluded.unit_count),
             unit_cost = excluded.unit_cost,
             is_active = 1,
             updated_at = excluded.updated_at`,
          [invId, ownerId, workspaceId, product.id, unitCount, unitCost, startDate, now]
        );
        investmentsUpserted += 1;
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }

    // Verification summary for December 2026 & live asset value
    const stockRes = await pool.query(
      `select coalesce(sum(greatest(coalesce(p.stock, 0), 0) * coalesce(i.unit_cost, p.buy_price, 0)), 0)::bigint as consignment_capital
       from investments i
       join investors inv on inv.id = i.investor_id and inv.workspace_owner_id = i.workspace_owner_id
       left join products p on p.id = i.product_id and p.user_id = i.workspace_owner_id
       where i.workspace_owner_id = $1
         and i.is_active = 1
         and inv.is_active = 1
         and i.type = 'barang_titip_jual'`,
      [workspaceId]
    );

    // Separate exact query for Dec 2026 sales (no left-join duplication)
    const decExact = await pool.query(
      `select
         coalesce(sum(ti.quantity), 0)::int as dec_qty,
         coalesce(sum(ti.quantity * ti.unit_price), 0)::bigint as dec_rev,
         coalesce(sum(ti.quantity * coalesce(i.unit_cost, p.buy_price, ti.cost_price)), 0)::bigint as dec_consignor_payout
       from transaction_items ti
       join transactions t on t.id = ti.transaction_id
       join investments i on i.product_id = ti.product_id
         and i.workspace_owner_id = t.user_id
         and i.is_active = 1
         and i.type = 'barang_titip_jual'
       join investors inv on inv.id = i.investor_id
         and inv.workspace_owner_id = i.workspace_owner_id
         and inv.is_active = 1
       left join products p on p.id = ti.product_id and p.user_id = t.user_id
       where t.user_id = $1
         and coalesce(t.occurred_at, t.created_at) >= '2026-12-01T00:00:00+07:00'::timestamptz
         and coalesce(t.occurred_at, t.created_at) < '2027-01-01T00:00:00+07:00'::timestamptz`,
      [workspaceId]
    );

    const decQty = Number(decExact.rows[0]?.dec_qty ?? 0);
    const decRev = Number(decExact.rows[0]?.dec_rev ?? 0);
    const decPay = Number(decExact.rows[0]?.dec_consignor_payout ?? 0);
    const decStoreProfit = Math.max(0, decRev - decPay);

    console.log("=== SYNC TITIPAN SELESAI ===");
    console.log(`Pemilik baru dibuat     : ${ownersCreated}`);
    console.log(`Produk existing linked  : ${linkedExisting}`);
    console.log(`Produk baru dibuat      : ${createdProducts}`);
    console.log(`Total investasi titipan : ${investmentsUpserted}`);
    console.log(`Modal Barang Titipan    : Rp ${Number(stockRes.rows[0]?.consignment_capital ?? 0).toLocaleString("id-ID")}`);
    console.log(`Des 2026 Terjual        : ${decQty} pcs`);
    console.log(`Des 2026 Omzet Titipan  : Rp ${decRev.toLocaleString("id-ID")}`);
    console.log(`Des 2026 Setor Penitip  : Rp ${decPay.toLocaleString("id-ID")}`);
    console.log(`Des 2026 Laba Toko      : Rp ${decStoreProfit.toLocaleString("id-ID")}`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("SYNC FAILED:", err);
  process.exit(1);
});
