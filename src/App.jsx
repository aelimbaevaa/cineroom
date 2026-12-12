import { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
import './App.css';

function App() {
    const [page, setPage] = useState(window.location.pathname);
    const [roomCode, setRoomCode] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const handleNavigation = () => {
            setPage(window.location.pathname);
            setError('');
        };

        window.addEventListener('popstate', handleNavigation);

        return () => {
            window.removeEventListener('popstate', handleNavigation);
        };
    }, []);

    const navigate = (path) => {
        window.history.pushState({}, '', path);
        setPage(path);
        setError('');
    };

    const createRoom = async () => {
        setLoading(true);
        setError('');

        try {
            const response = await fetch('http://localhost:3001/api/rooms', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    title: 'Киновечер'
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Не удалось создать комнату');
            }

            navigate(`/room/${data.room.code}`);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const joinRoom = () => {
        if (!roomCode.trim()) {
            setError('Введи код комнаты');
            return;
        }

        navigate(`/room/${roomCode.trim().toUpperCase()}`);
    };

    if (page.startsWith('/room/')) {
        const code = page.split('/')[2];
        return <RoomPage code={code} />;
    }

    return (
        <main className="home-page">
            <header className="header">
                <a className="logo" href="/">CINEROOM<span>.</span></a>
                <span className="header-label">YOUR PRIVATE CINEMA</span>
            </header>

            <section className="hero">
                <div className="eyebrow">
                    <span className="status-dot"></span>
                    A LITTLE CLOSER, EVEN FROM FAR AWAY
                </div>

                <h1>
                    Same screen.
                    <br />
                    <span>Different places.</span>
                </h1>

                <p className="description">
                    Собирай друзей, выбирай фильм и проводи время вместе,
                    даже если вас разделяют километры.
                </p>

                <div className="actions">
                    <button
                        className="create-btn"
                        onClick={createRoom}
                        disabled={loading}
                    >
                        {loading ? 'Создаём комнату...' : 'Создать комнату ↗'}
                    </button>

                    <div className="join-form">
                        <input
                            type="text"
                            placeholder="Код комнаты"
                            value={roomCode}
                            onChange={(e) => setRoomCode(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') joinRoom();
                            }}
                        />

                        <button onClick={joinRoom}>Войти</button>
                    </div>
                </div>

                {error && <p className="error">{error}</p>}
            </section>

            <section className="poster-section">
                <div className="poster-card">
                    <div className="poster-overlay">
                        <span>THE PERFECT NIGHT</span>
                        <p>One film.<br />Good company.</p>
                    </div>
                </div>
            </section>

            <footer className="footer">
                <span>© 2026 CINEROOM</span>
                <span>MADE FOR MOVIE NIGHTS</span>
            </footer>
        </main>
    );
}

function RoomPage({ code }) {
    const socketRef = useRef(null);
    const playerRef = useRef(null);
    const playerReadyRef = useRef(false);
    const currentTimeRef = useRef(0);
    const lastTimeRef = useRef(0);
    const remoteCommandRef = useRef(0);
    const pendingStateRef = useRef(null);

    const [room, setRoom] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [username, setUsername] = useState('');
    const [participant, setParticipant] = useState(null);
    const [participants, setParticipants] = useState([]);
    const [messages, setMessages] = useState([]);
    const [messageText, setMessageText] = useState('');
    const [sending, setSending] = useState(false);

    // Загрузка комнаты
    useEffect(() => {
        fetch(`http://localhost:3001/api/rooms/${code}`)
            .then(async (response) => {
                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.error || 'Комната не найдена');
                }

                setRoom(data.room);
            })
            .catch((err) => setError(err.message))
            .finally(() => setLoading(false));
    }, [code]);

    // Подключение Socket.IO
    useEffect(() => {
        if (!participant) return;

        const socket = io(API_URL);
        socketRef.current = socket;

        socket.on('connect', () => {
            socket.emit('join-room', code);
        });

        socket.on('playback-update', (data) => {
    // Если плеер еще не готов, запоминаем команду и применим позже
    if (!playerRef.current || !playerReadyRef.current) {
        pendingStateRef.current = data;
        return;
    }

            const player = playerRef.current;

            // Блокируем отправку событий от плеера на 1500 мс
            remoteCommandRef.current = Date.now() + 1500;

            // 1. Синхронизация времени
            if (typeof data.time === 'number') {
                player.contentWindow.postMessage(
                    JSON.stringify({
                        type: 'player:setCurrentTime',
                        data: {
                            time: data.time
                        }
                    }),
                    '*'
                );
                // Обновляем локальные рефы, чтобы детектор перемотки не сработал
                currentTimeRef.current = data.time;
                lastTimeRef.current = data.time;
            }

            // 2. Синхронизация Play/Pause
            if (data.state === 'playing') {
                player.contentWindow.postMessage(
                    JSON.stringify({
                        type: 'player:play',
                        data: {}
                    }),
                    '*'
                );
            }

            if (data.state === 'pause' || data.state === 'paused') {
                player.contentWindow.postMessage(
                    JSON.stringify({
                        type: 'player:pause',
                        data: {}
                    }),
                    '*'
                );
            }
        });
socket.on('video-updated', (updatedRoom) => {
            // Обновляем состояние комнаты, чтобы iframe перезагрузился с новым видео
            setRoom((prev) => ({
                ...prev,
                video_url: updatedRoom.video_url,
                video_provider: updatedRoom.video_provider
            }));
        });
        socket.on('room-error', (message) => {
            console.error('Ошибка комнаты:', message);
        });

        return () => {
            socket.disconnect();
            socketRef.current = null;
        };
    }, [participant, code]);

    // Получение событий RUTUBE
    useEffect(() => {
        const handlePlayerMessage = (event) => {
            if (!event.origin.includes('rutube.ru')) return;

            let message;

            try {
                message = typeof event.data === 'string'
                    ? JSON.parse(event.data)
                    : event.data;
            } catch {
                return;
            }

            if (!message || !message.type) return;

            // Плеер готов
            if (message.type === 'player:ready') {
    playerReadyRef.current = true;
    
    // Если у нас есть отложенная команда, применяем её
    if (pendingStateRef.current) {
        const data = pendingStateRef.current;
        pendingStateRef.current = null;
        
        if (typeof data.time === 'number') {
            playerRef.current.contentWindow.postMessage(
                JSON.stringify({
                    type: 'player:setCurrentTime',
                    data: { time: data.time }
                }),
                '*'
            );
            currentTimeRef.current = data.time;
            lastTimeRef.current = data.time;
        }
        
        if (data.state === 'playing') {
            playerRef.current.contentWindow.postMessage(
                JSON.stringify({ type: 'player:play', data: {} }),
                '*'
            );
        }
        
        if (data.state === 'pause' || data.state === 'paused') {
            playerRef.current.contentWindow.postMessage(
                JSON.stringify({ type: 'player:pause', data: {} }),
                '*'
            );
        }
    }
}

            // Обновление времени и детектор ручной перемотки
            if (message.type === 'player:currentTime') {
                const newTime = message.data.time;
                const oldTime = lastTimeRef.current;

                const isRemoteCommand = Date.now() < remoteCommandRef.current;

                // Скачок больше 2 секунд и это не чужая команда = ручная перемотка
                if (Math.abs(newTime - oldTime) > 2 && oldTime > 0 && !isRemoteCommand) {
                    socketRef.current?.emit('playback-update', {
                        roomCode: code,
                        state: 'playing',
                        time: newTime
                    });

                    // Защита от эха на 1 секунду
                    remoteCommandRef.current = Date.now() + 1000;
                }

                lastTimeRef.current = newTime;
                currentTimeRef.current = newTime;
            }

            // Смена состояния (Play/Pause)
            if (message.type === 'player:changeState') {
                if (Date.now() < remoteCommandRef.current) return;

                const state = message.data.state;

                if (state === 'playing' || state === 'pause' || state === 'paused') {
                    socketRef.current?.emit('playback-update', {
                        roomCode: code,
                        state: state,
                        time: currentTimeRef.current
                    });
                }
            }
        };

        window.addEventListener('message', handlePlayerMessage);

        return () => {
            window.removeEventListener('message', handlePlayerMessage);
        };
    }, [code]);

    // Загрузка чата и участников
    const loadChat = async () => {
        try {
            const [participantsResponse, messagesResponse] = await Promise.all([
                fetch(`http://localhost:3001/api/rooms/${code}/participants`),
                fetch(`http://localhost:3001/api/rooms/${code}/messages`)
            ]);

            const participantsData = await participantsResponse.json();
            const messagesData = await messagesResponse.json();

            if (participantsResponse.ok) {
                setParticipants(participantsData.participants);
            }

            if (messagesResponse.ok) {
                setMessages(messagesData.messages);
            }
        } catch (err) {
            console.error('Chat loading error:', err);
        }
    };

    useEffect(() => {
        if (!participant) return;

        loadChat();

        const interval = setInterval(loadChat, 3000);

        return () => clearInterval(interval);
    }, [participant, code]);

    // Вход в комнату
    const joinRoom = async (e) => {
        e.preventDefault();

        if (!username.trim()) return;

        try {
            const response = await fetch(
                `http://localhost:3001/api/rooms/${code}/join`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        username: username.trim()
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Не удалось войти');
            }

            setParticipant(data.participant);
        } catch (err) {
            setError(err.message);
        }
    };

    // Отправка сообщения
    const sendMessage = async (e) => {
        e.preventDefault();

        if (!messageText.trim() || sending) return;

        setSending(true);

        try {
            const response = await fetch(
                `http://localhost:3001/api/rooms/${code}/messages`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        username: participant.username,
                        message: messageText.trim()
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Не удалось отправить сообщение');
            }

            setMessageText('');
            await loadChat();
        } catch (err) {
            setError(err.message);
        } finally {
            setSending(false);
        }
    };

    if (loading) {
        return (
            <main className="room-page">
                <p className="room-message">Загружаем кинозал...</p>
            </main>
        );
    }

    if (error && !room) {
        return (
            <main className="room-page">
                <div className="room-message">
                    <h2>Комната не найдена</h2>
                    <p>{error}</p>
                    <a href="/">Вернуться на главную</a>
                </div>
            </main>
        );
    }

    if (!room) return null;

    return (
        <main className="room-page">
            <header className="room-header">
                <a className="logo" href="/">CINEROOM<span>.</span></a>
                <span className="room-status">PRIVATE ROOM</span>
            </header>

            {!participant ? (
                <section className="join-screen">
                    <div className="eyebrow">
                        <span className="status-dot"></span>
                        YOU ARE INVITED
                    </div>

                    <h1>Join the <span>movie night.</span></h1>

                    <p className="description">
                        Комната «{room.title}». Представься,
                        чтобы присоединиться к просмотру.
                    </p>

                    <form className="name-form" onSubmit={joinRoom}>
                        <input
                            type="text"
                            placeholder="Твоё имя"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            maxLength={30}
                        />

                        <button className="create-btn" type="submit">
                            Войти в комнату ↗
                        </button>
                    </form>

                    {error && <p className="error">{error}</p>}
                </section>
            ) : (
                <section className="room-content">
                    <div className="room-info">
                        <div>
                            <span className="eyebrow">YOUR PRIVATE CINEMA</span>
                            <h1>{room.title}</h1>
                            <p>Код комнаты: {room.room_code}</p>
                        </div>

                        <button
                            className="leave-btn"
                            onClick={() => {
                                window.location.href = '/';
                            }}
                        >
                            Покинуть комнату ↗
                        </button>
                    </div>

                    <div className="video-section">
                        <div className="video-placeholder">
                            {room.video_url ? (
                                <iframe
                                key={room.video_url}
                                    ref={playerRef}
                                    src={
    room.video_provider === 'rutube'
        ? room.video_url.replace(
            'rutube.ru/video/',
            'rutube.ru/play/embed/'
        )
        : room.video_provider === 'vk'
            ? room.video_url
                .replace('vk.com/video', 'vk.com/video_ext.php')
                .replace('vkvideo.ru/video', 'vk.com/video_ext.php')
            : room.video_url
}
                                    title="CINEROOM video player"
                                    allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                                    allowFullScreen
                                />
                            ) : (
                                <>
                                    <div className="play-icon">▶</div>
                                    <h2>Ваш кинозал готов</h2>
                                    <p>Добавьте ссылку на фильм, чтобы начать просмотр</p>
                                </>
                            )}
                        </div>

                        <form
                            className="video-link-form"
                            onSubmit={async (e) => {
                                e.preventDefault();

                                const input = e.currentTarget.elements.videoLink;
                                const url = input.value.trim();

                                let provider = '';

                                if (url.includes('rutube.ru')) {
                                    provider = 'rutube';
                                } else if (
                                    url.includes('vk.com') ||
                                    url.includes('vkvideo.ru')
                                ) {
                                    provider = 'vk';
                                } else {
                                    setError('Пока поддерживаются только RUTUBE и VK Видео');
                                    return;
                                }

                                try {
                                    const response = await fetch(
                                        `http://localhost:3001/api/rooms/${code}/video`,
                                        {
                                            method: 'PUT',
                                            headers: {
                                                'Content-Type': 'application/json'
                                            },
                                            body: JSON.stringify({
                                                video_url: url,
                                                video_provider: provider
                                            })
                                        }
                                    );

                                    const data = await response.json();

                                    if (!response.ok) {
                                        throw new Error(
                                            data.error || 'Не удалось добавить видео'
                                        );
                                    }

                                    setRoom(data.room);
                                    setError('');
                                    input.value = '';
                                } catch (err) {
                                    setError(err.message);
                                }
                            }}
                        >
                            <input
                                type="url"
                                name="videoLink"
                                placeholder="Вставь ссылку на видео RUTUBE или VK..."
                                required
                            />

                            <button type="submit">
                                Добавить видео ↗
                            </button>
                        </form>

                        {error && <p className="error">{error}</p>}
                    </div>

                    <div className="room-layout">
                        <div className="chat-panel">
                            <div className="panel-heading">
                                <span>LIVE CHAT</span>
                                <span>{messages.length} сообщений</span>
                            </div>

                            <div className="messages-list">
                                {messages.length === 0 ? (
                                    <p className="empty-chat">
                                        Пока тихо. Начни разговор первым.
                                    </p>
                                ) : (
                                    messages.map((message) => (
                                        <div
                                            className="chat-message"
                                            key={message.id}
                                        >
                                            <strong>{message.username}</strong>
                                            <p>{message.message_text}</p>
                                        </div>
                                    ))
                                )}
                            </div>

                            <form
                                className="message-form"
                                onSubmit={sendMessage}
                            >
                                <input
                                    type="text"
                                    placeholder="Написать сообщение..."
                                    value={messageText}
                                    onChange={(e) => setMessageText(e.target.value)}
                                    maxLength={1000}
                                />

                                <button type="submit" disabled={sending}>
                                    ↗
                                </button>
                            </form>
                        </div>

                        <aside className="participants-panel">
                            <div className="panel-heading">
                                <span>IN THE ROOM</span>
                                <span>{participants.length}</span>
                            </div>

                            {participants.map((person) => (
                                <div
                                    className="participant-item"
                                    key={person.id}
                                >
                                    <span className="participant-avatar">
                                        {person.username.charAt(0).toUpperCase()}
                                    </span>

                                    <span>{person.username}</span>
                                </div>
                            ))}
                        </aside>
                    </div>

                    {error && <p className="error">{error}</p>}
                </section>
            )}
        </main>
    );
}

export default App;