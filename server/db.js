const { Pool } = require('pg');
const path = require('path');

require('dotenv').config({
    path: path.join(__dirname, '.env')
});

const pool = new Pool({
    host: process.env.PGHOST,
    port: process.env.PGPORT,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE
});

pool.connect()
    .then(client => {
        console.log('CINEROOM database connected!');
        client.release();
    })
    .catch(error => {
        console.error('Database connection error:', error.message);
    });

module.exports = pool;