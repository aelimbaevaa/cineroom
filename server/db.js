const { Pool } = require('pg');
const path = require('path');

require('dotenv').config({
    path: path.join(__dirname, '.env')
});

let poolConfig;

// Если хостинг дал общую строку подключения (DATABASE_URL), используем её
if (process.env.DATABASE_URL) {
    poolConfig = {
        connectionString: process.env.DATABASE_URL,
        ssl: {
            rejectUnauthorized: false // Требуется для некоторых облачных баз
        }
    };
} else {
    // Иначе используем локальные настройки из .env
    poolConfig = {
        host: process.env.PGHOST,
        port: process.env.PGPORT,
        user: process.env.PGUSER,
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE
    };
}

const pool = new Pool(poolConfig);

pool.connect()
    .then(client => {
        console.log('CINEROOM database connected!');
        client.release();
    })
    .catch(error => {
        console.error('Database connection error:', error.message);
    });

module.exports = pool;