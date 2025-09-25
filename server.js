const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const pool = new Pool({
  user: process.env.POSTGRES_USER || 'escrow_user',
  host: process.env.POSTGRES_HOST || 'db',
  database: process.env.POSTGRES_DB || 'escrow_db',
  password: process.env.POSTGRES_PASSWORD || 'password',
  port: process.env.POSTGRES_PORT ? parseInt(process.env.POSTGRES_PORT) : 5432,
});

// initialize tables
async function initDB(){
  await pool.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      buyer VARCHAR(255),
      seller VARCHAR(255),
      amount NUMERIC,
      status VARCHAR(50),
      documentPath TEXT,
      proofOfPayment TEXT,
      createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
  console.log('DB initialized');
}

initDB().catch(err => { console.error('DB init error', err); process.exit(1); });

app.post('/api/transactions', async (req, res) => {
  try {
    const { buyer, seller, amount, documentPath } = req.body;
    const result = await pool.query(
      'INSERT INTO transactions (buyer, seller, amount, status, documentPath) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [buyer, seller, amount, 'pending_payment', documentPath]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/transactions/:id/proof', async (req, res) => {
  try {
    const { proofOfPayment } = req.body;
    const { id } = req.params;
    const result = await pool.query(
      'UPDATE transactions SET proofOfPayment=$1, status=$2 WHERE id=$3 RETURNING *',
      [proofOfPayment, 'under_review', id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/transactions/:id/confirm', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'UPDATE transactions SET status=$1 WHERE id=$2 RETURNING *',
      ['completed', id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/transactions', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM transactions ORDER BY createdAt DESC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Escrow backend listening on ${PORT}`));
