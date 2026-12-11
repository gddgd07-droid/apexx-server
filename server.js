const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function loadDB() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {}
  return {
    users: {
      '84920174': {
        uid: '84920174',
        name: 'Trader',
        email: 'trader@apexx.io',
        balanceUSD: 0,
        phpInvested: 0,
        totalProfit: 0,
        bankAccounts: [
          { id: 1, bank: 'กสิกรไทย (KBank)', number: '089-2-45120-8', owner: 'Somchai Trader' },
          { id: 2, bank: 'ไทยพาณิชย์ (SCB)', number: '405-8-91204-3', owner: 'Somchai Trader' }
        ],
        history: [],
        transactions: []
      }
    },
    supportMessages: []
  };
}

function saveDB(db) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}

app.get('/api/state', (req, res) => {
  const uid = req.query.uid || '84920174';
  const db = loadDB();
  if (!db.users[uid]) {
    db.users[uid] = { uid, name: 'Trader', email: 'trader@apexx.io', balanceUSD: 0, phpInvested: 0, totalProfit: 0, bankAccounts: [], history: [], transactions: [] };
    saveDB(db);
  }
  res.json({ ok: true, user: db.users[uid], supportMessages: db.supportMessages.filter(m => m.uid === uid) });
});

app.post('/api/deposit-request', (req, res) => {
  const { uid = '84920174', amount, coin = 'USDT-TRC20' } = req.body || {};
  const db = loadDB();
  const u = db.users[uid];
  if (!u || !amount || amount < 50) return res.status(400).json({ ok: false, error: 'Invalid deposit' });
  const tx = { id: Date.now(), time: new Date().toTimeString().slice(0, 8), type: 'ฝากเหรียญ', detail: `${coin} • UID: ${uid}`, amount: Number(amount), status: 'รอดำเนินการ' };
  u.transactions.unshift(tx);
  saveDB(db);
  res.json({ ok: true, tx, user: u });
});

app.post('/api/withdraw-request', (req, res) => {
  const { uid = '84920174', amount, type = 'ถอนเงินไปธนาคาร', detail = '' } = req.body || {};
  const db = loadDB();
  const u = db.users[uid];
  if (!u || !amount || amount < 10 || amount > u.balanceUSD) return res.status(400).json({ ok: false, error: 'Insufficient balance' });
  u.balanceUSD -= Number(amount);
  const tx = { id: Date.now(), time: new Date().toTimeString().slice(0, 8), type, detail, amount: -Number(amount), status: 'กำลังโอน' };
  u.transactions.unshift(tx);
  saveDB(db);
  res.json({ ok: true, tx, user: u });
});

app.post('/api/support/message', (req, res) => {
  const { uid = '84920174', sender = 'user', text = '', image = null } = req.body || {};
  const db = loadDB();
  const msg = { id: Date.now(), uid, sender, text, image, time: new Date().toTimeString().slice(0, 8) };
  db.supportMessages.push(msg);
  if (db.supportMessages.length > 200) db.supportMessages = db.supportMessages.slice(-200);
  saveDB(db);
  res.json({ ok: true, msg });
});

app.post('/api/order/settle', (req, res) => {
  const { uid = '84920174', balanceUSD, totalProfit, historyItem } = req.body || {};
  const db = loadDB();
  const u = db.users[uid];
  if (!u) return res.status(404).json({ ok: false });
  if (typeof balanceUSD === 'number') u.balanceUSD = balanceUSD;
  if (typeof totalProfit === 'number') u.totalProfit = totalProfit;
  if (historyItem) u.history.unshift(historyItem);
  saveDB(db);
  res.json({ ok: true, user: u });
});

app.get('/api/admin/overview', (req, res) => {
  const db = loadDB();
  res.json({ ok: true, users: db.users, supportMessages: db.supportMessages });
});

app.post('/api/admin/tx-status', (req, res) => {
  const { uid = '84920174', index, status } = req.body || {};
  const db = loadDB();
  const u = db.users[uid];
  if (!u || !u.transactions[index]) return res.status(404).json({ ok: false });
  const tx = u.transactions[index];
  const wasPending = tx.status === 'กำลังโอน' || tx.status === 'รอดำเนินการ';
  tx.status = status;
  if (wasPending && status === 'สำเร็จ' && tx.amount > 0) u.balanceUSD += tx.amount;
  if (status === 'ยกเลิก' && tx.amount < 0) u.balanceUSD += Math.abs(tx.amount);
  saveDB(db);
  res.json({ ok: true, user: u });
});

app.post('/api/admin/topup', (req, res) => {
  const { uid = '84920174', amount } = req.body || {};
  const db = loadDB();
  const u = db.users[uid];
  if (!u || typeof amount !== 'number') return res.status(400).json({ ok: false });
  if (amount < 0 && Math.abs(amount) > u.balanceUSD) return res.status(400).json({ ok: false, error: 'Insufficient balance' });
  u.balanceUSD += amount;
  u.transactions.unshift({
    id: Date.now(),
    time: new Date().toTimeString().slice(0, 8),
    type: 'เติมเงินผ่านหลังบ้าน',
    detail: `UID: ${uid}`,
    amount,
    status: 'สำเร็จ'
  });
  saveDB(db);
  res.json({ ok: true, user: u });
});

app.listen(PORT, () => console.log(`ApexX Trade server running on port ${PORT}`));
