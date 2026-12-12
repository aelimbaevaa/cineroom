const express = require('express');
const cors = require('cors');
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');

const pool = require('./db');

const app = express();
const server = http.createServer(app);

// Адрес фронтенда
const FRONTEND_URL = (
    process.env.FRONTEND_URL || 'http://localhost:5173'
).replace(/\/$/, '');

// Настройка CORS
const allowedOrigins = [
  'http://localhost:5173',
  'https://cineroom-eosin.vercel.app'
];

const corsOptions = {
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(express.json());

// Настройка Socket.IO
const io = new Server(server, {
    cors: {
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'OPTIONS']
}
});

// Хранилище состояния воспроизведения
const roomsState = {};

// Проверка работы сервера
app.get('/', (req, res) => {
    res.json({
        message: 'CINEROOM server is running!'
    });
});


// =====================================
// СОЗДАНИЕ КОМНАТЫ
// =====================================

app.post('/api/rooms', async (req, res) => {
    let client;

    try {
        const { title } = req.body;

        const roomCode = crypto
            .randomBytes(4)
            .toString('hex')
            .toUpperCase();

        client = await pool.connect();

        await client.query('BEGIN');

        const roomResult = await client.query(
            `INSERT INTO rooms (room_code, title)
             VALUES ($1, $2)
             RETURNING *`,
            [roomCode, title || 'Киновечер']
        );

        const room = roomResult.rows[0];

        await client.query(
            `INSERT INTO playback_state (room_id)
             VALUES ($1)`,
            [room.id]
        );

        await client.query('COMMIT');

        res.status(201).json({
            message: 'Комната успешно создана!',
            room: {
                id: room.id,
                code: room.room_code,
                title: room.title,
                link: `${FRONTEND_URL}/room/${room.room_code}`
            }
        });

    } catch (error) {
        if (client) {
            await client.query('ROLLBACK').catch(() => {});
        }

        console.error('Room creation error:', error);

        res.status(500).json({
            error: 'Не удалось создать комнату'
        });

    } finally {
        if (client) {
            client.release();
        }
    }
});


// =====================================
// ПОЛУЧЕНИЕ КОМНАТЫ
// =====================================

app.get('/api/rooms/:code', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                rooms.id,
                rooms.room_code,
                rooms.title,
                rooms.video_url,
                rooms.video_provider,
                playback_state.is_playing,
                playback_state.playback_position
             FROM rooms
             LEFT JOIN playback_state
                ON rooms.id = playback_state.room_id
             WHERE rooms.room_code = $1`,
            [req.params.code.toUpperCase()]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Комната не найдена'
            });
        }

        res.json({
            room: result.rows[0]
        });

    } catch (error) {
        console.error('Room loading error:', error);

        res.status(500).json({
            error: 'Не удалось загрузить комнату'
        });
    }
});


// =====================================
// ПОДКЛЮЧЕНИЕ УЧАСТНИКА
// =====================================

app.post('/api/rooms/:code/join', async (req, res) => {
    try {
        const { username } = req.body;

        if (!username || !username.trim()) {
            return res.status(400).json({
                error: 'Введи своё имя'
            });
        }

        const roomResult = await pool.query(
            'SELECT id FROM rooms WHERE room_code = $1',
            [req.params.code.toUpperCase()]
        );

        if (roomResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Комната не найдена'
            });
        }

        const result = await pool.query(
            `INSERT INTO participants (room_id, username)
             VALUES ($1, $2)
             RETURNING id, username`,
            [
                roomResult.rows[0].id,
                username.trim().slice(0, 30)
            ]
        );

        res.status(201).json({
            participant: result.rows[0]
        });

    } catch (error) {
        console.error('Join room error:', error);

        res.status(500).json({
            error: 'Не удалось войти в комнату'
        });
    }
});


// =====================================
// СПИСОК УЧАСТНИКОВ
// =====================================

app.get('/api/rooms/:code/participants', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                participants.id,
                participants.username
             FROM participants
             JOIN rooms
                ON rooms.id = participants.room_id
             WHERE rooms.room_code = $1
             ORDER BY participants.joined_at`,
            [req.params.code.toUpperCase()]
        );

        res.json({
            participants: result.rows
        });

    } catch (error) {
        console.error('Participants error:', error);

        res.status(500).json({
            error: 'Не удалось загрузить участников'
        });
    }
});


// =====================================
// ДОБАВЛЕНИЕ ВИДЕО
// =====================================

app.put('/api/rooms/:code/video', async (req, res) => {
    try {
        const { video_url, video_provider } = req.body;

        if (!video_url || !video_provider) {
            return res.status(400).json({
                error: 'Укажи ссылку на видео'
            });
        }

        if (
            !video_url.startsWith('http://') &&
            !video_url.startsWith('https://')
        ) {
            return res.status(400).json({
                error: 'Недопустимый формат ссылки'
            });
        }

        if (!['rutube', 'vk'].includes(video_provider)) {
            return res.status(400).json({
                error: 'Поддерживаются только RUTUBE и VK Видео'
            });
        }

        const result = await pool.query(
            `UPDATE rooms
             SET video_url = $1,
                 video_provider = $2
             WHERE room_code = $3
             RETURNING
                id,
                room_code,
                title,
                video_url,
                video_provider`,
            [
                video_url.trim(),
                video_provider,
                req.params.code.toUpperCase()
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Комната не найдена'
            });
        }

        io.to(req.params.code.toUpperCase()).emit(
            'video-updated',
            result.rows[0]
        );

        res.json({
            message: 'Видео добавлено',
            room: result.rows[0]
        });

    } catch (error) {
        console.error('Video update error:', error);

        res.status(500).json({
            error: 'Не удалось добавить видео'
        });
    }
});


// =====================================
// ПОЛУЧЕНИЕ СООБЩЕНИЙ
// =====================================

app.get('/api/rooms/:code/messages', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                messages.id,
                messages.username,
                messages.message_text,
                messages.created_at
             FROM messages
             JOIN rooms
                ON rooms.id = messages.room_id
             WHERE rooms.room_code = $1
             ORDER BY messages.created_at
             LIMIT 100`,
            [req.params.code.toUpperCase()]
        );

        res.json({
            messages: result.rows
        });

    } catch (error) {
        console.error('Messages error:', error);

        res.status(500).json({
            error: 'Не удалось загрузить сообщения'
        });
    }
});


// =====================================
// ОТПРАВКА СООБЩЕНИЯ
// =====================================

app.post('/api/rooms/:code/messages', async (req, res) => {
    try {
        const { username, message } = req.body;

        if (!username || !message || !message.trim()) {
            return res.status(400).json({
                error: 'Сообщение не может быть пустым'
            });
        }

        const roomResult = await pool.query(
            'SELECT id FROM rooms WHERE room_code = $1',
            [req.params.code.toUpperCase()]
        );

        if (roomResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Комната не найдена'
            });
        }

        const result = await pool.query(
            `INSERT INTO messages
                (room_id, username, message_text)
             VALUES ($1, $2, $3)
             RETURNING
                id,
                username,
                message_text,
                created_at`,
            [
                roomResult.rows[0].id,
                username.trim().slice(0, 30),
                message.trim().slice(0, 1000)
            ]
        );

        res.status(201).json({
            message: result.rows[0]
        });

    } catch (error) {
        console.error('Send message error:', error);

        res.status(500).json({
            error: 'Не удалось отправить сообщение'
        });
    }
});


// =====================================
// SOCKET.IO
// =====================================

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    // Вход в комнату
    socket.on('join-room', async (roomCode) => {
        try {
            const roomKey = roomCode.toUpperCase();

            const result = await pool.query(
                'SELECT id FROM rooms WHERE room_code = $1',
                [roomKey]
            );

            if (result.rows.length === 0) {
                socket.emit('room-error', 'Комната не найдена');
                return;
            }

            socket.join(roomKey);

            console.log(`${socket.id} joined room ${roomKey}`);

            // Передаём новому участнику последнее состояние
            if (roomsState[roomKey]) {
                socket.emit(
                    'playback-update',
                    roomsState[roomKey]
                );
            }

            socket.to(roomKey).emit('user-joined');

        } catch (error) {
            console.error('Socket room error:', error);

            socket.emit(
                'room-error',
                'Не удалось войти в комнату'
            );
        }
    });

    // Синхронизация воспроизведения
    socket.on('playback-update', (data) => {
        if (!data || !data.roomCode) {
            return;
        }

        const roomKey = data.roomCode.toUpperCase();

        roomsState[roomKey] = data;

        socket.to(roomKey).emit('playback-update', data);
    });

    socket.on('disconnect', () => {
        console.log('A user disconnected:', socket.id);
    });
});


// =====================================
// ЗАПУСК СЕРВЕРА
// =====================================

const PORT = process.env.PORT || 3001;

server.listen(PORT, () => {
    console.log(`CINEROOM server running on port ${PORT}`);
});