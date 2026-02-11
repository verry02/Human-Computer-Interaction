import React, { useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { ArrowLeft, User, Trophy } from 'phosphor-react';
import { getSocket } from '../services/socket';
import './TournamentMatch.css';

import { API_URL } from '../services/api';

export default function TournamentMatch() {
    const { id } = useParams(); // Tournament ID
    const [searchParams] = useSearchParams();
    const matchId = searchParams.get('match_id');
    const navigate = useNavigate();

    const [game, setGame] = useState(new Chess());
    const [orientation, setOrientation] = useState('white');
    const [opponent, setOpponent] = useState(null);
    const [gameStatus, setGameStatus] = useState('active'); // active, won, lost, draw
    const [loading, setLoading] = useState(true);
    const [winnerId, setWinnerId] = useState(null);
    const [myMatch, setMyMatch] = useState(null);
    const [capturedWhite, setCapturedWhite] = useState([]);
    const [capturedBlack, setCapturedBlack] = useState([]);

    useEffect(() => {
        // Captured Logic relying on history
        const history = game.history({ verbose: true });
        const whiteCaptures = [];
        const blackCaptures = [];

        history.forEach(move => {
            if (move.captured) {
                if (move.color === 'w') whiteCaptures.push(move.captured);
                else blackCaptures.push(move.captured);
            }
        });

        setCapturedWhite(whiteCaptures);
        setCapturedBlack(blackCaptures);

    }, [game]);

    const socket = getSocket();
    const currentUser = JSON.parse(localStorage.getItem('user'));

    // Ref to access latest game state in socket handlers without re-binding
    const gameRef = useRef(game);
    useEffect(() => { gameRef.current = game; }, [game]);

    useEffect(() => {
        if (!currentUser || !matchId) return;

        // 1. Fetch Tournament Data to determine Color and Opponent
        fetch(`${API_URL}/tournament/${id}?id_profile=${currentUser.id_profile}`)
            .then(res => res.json())
            .then(data => {
                // Find our match in the bracket
                let foundMatch = null;
                // Bracket is array of rounds
                for (const round of data.bracket) {
                    const found = round.matches.find(m => m.id === matchId);
                    if (found) {
                        foundMatch = found;
                        break;
                    }
                }

                if (foundMatch) {
                    setMyMatch(foundMatch);
                    const myMatch = foundMatch; // Local alias for immediate logic use below

                    const isP1 = myMatch.p1 === currentUser.id_profile;
                    setOrientation(isP1 ? 'white' : 'black');
                    const oppId = isP1 ? myMatch.p2 : myMatch.p1;
                    setOpponent(oppId ? `Player ${oppId}` : "Waiting for opponent...");

                    // Match Start Time Logic (2 min buffer)
                    if (myMatch.ready_at) {
                        // Local Time from Server
                        const readyTs = new Date(myMatch.ready_at).getTime();
                        const startTs = readyTs + 120000; // +2 mins
                        setMatchStartTime(startTs);
                    }

                    // --- Timer Sync Logic ---
                    if (myMatch.last_move_time) {
                        const nowSec = Date.now() / 1000;
                        const diff = nowSec - myMatch.last_move_time;
                        let turn = 'w';
                        if (myMatch.fen) {
                            turn = myMatch.fen.split(' ')[1];
                        }

                        // Only subtract if game has started (diff could be small negative if just started)
                        // And if positive
                        if (diff > 0) {
                            if (turn === 'w') {
                                setWhiteTime(Math.max(0, myMatch.white_time - diff));
                                setBlackTime(myMatch.black_time);
                            } else {
                                setWhiteTime(myMatch.white_time);
                                setBlackTime(Math.max(0, myMatch.black_time - diff));
                            }
                        } else {
                            // Just use stored times
                            setWhiteTime(myMatch.white_time);
                            setBlackTime(myMatch.black_time);
                        }
                    } else {
                        // Fallback if no last_move_time (shouldn't happen if game started)
                        if (myMatch.white_time) setWhiteTime(myMatch.white_time);
                        if (myMatch.black_time) setBlackTime(myMatch.black_time);
                    }
                }
                setLoading(false);
            })
            .catch(err => {
                console.error("Error loading match:", err);
                setLoading(false);
            });

        // 2. Socket Connection
        socket.emit('join_match', { match_id: matchId, id_tournament: id });

        // Request sync in case we reloaded
        socket.emit('request_game_state', { match_id: matchId, id_tournament: id });

        // Listeners
        const handleOpponentMove = ({ move, fen }) => {
            const tempGame = new Chess(gameRef.current.fen());
            try {
                const result = tempGame.move(move);
                if (result) {
                    setGame(tempGame);
                } else {
                    setGame(new Chess(fen));
                }
            } catch (e) {
                setGame(new Chess(fen));
            }
        };

        const handleMatchResult = (data) => {
            if (data.match_id === matchId) {
                setWinnerId(data.winner_id);
                if (data.winner_id === currentUser.id_profile) {
                    setGameStatus('won');
                } else {
                    setGameStatus('lost');
                }
            }
        };

        const handleGetGameState = () => {
            // Opponent requested state. Send current FEN.
            socket.emit('send_game_state', {
                match_id: matchId,
                id_tournament: id,
                fen: gameRef.current.fen()
            });
        };

        const handleSyncGameState = ({ fen }) => {
            // Received state from opponent. If valid, update.
            // We trust the peer for this simple implementation.
            if (fen && fen !== gameRef.current.fen()) {
                // If we are at start position, definitely update.
                if (gameRef.current.fen() === new Chess().fen()) {
                    setGame(new Chess(fen));
                }
            }
        };

        const handleTimerSync = (data) => {
            setWhiteTime(data.white_time);
            setBlackTime(data.black_time);
        };

        socket.on('opponent_move', handleOpponentMove);
        socket.on('match_result', handleMatchResult);
        socket.on('get_game_state', handleGetGameState);
        socket.on('sync_game_state', handleSyncGameState);
        socket.on('timer_sync', handleTimerSync);

        return () => {
            socket.off('opponent_move', handleOpponentMove);
            socket.off('match_result', handleMatchResult);
            socket.off('get_game_state', handleGetGameState);
            socket.off('sync_game_state', handleSyncGameState);
            socket.off('timer_sync', handleTimerSync);
        };
    }, [id, matchId]);


    const onDrop = (sourceSquare, targetSquare, piece) => {
        if (gameStatus !== 'active') return false;

        // Block if before start time
        if (matchStartTime && Date.now() < matchStartTime) {
            return false;
        }

        // Prevent moving opponent pieces
        if (game.turn() === 'w' && orientation === 'black') return false;
        if (game.turn() === 'b' && orientation === 'white') return false;

        const gameCopy = new Chess(game.fen());
        try {
            const move = gameCopy.move({
                from: sourceSquare,
                to: targetSquare,
                promotion: piece[1]?.toLowerCase() ?? 'q', // default promotion to queen
            });

            if (move === null) return false;

            setGame(gameCopy);

            // Emit Move
            socket.emit('make_move', {
                match_id: matchId,
                id_tournament: id,
                move: move,
                fen: gameCopy.fen()
            });

            // Check Game Over conditions locally to claim win?
            if (gameCopy.isGameOver()) {
                handleGameOver(gameCopy);
            }

            return true;
        } catch (e) {
            return false;
        }
    };

    const handleGameOver = (finalGame) => {
        let winner = null;
        if (finalGame.isCheckmate()) {
            winner = finalGame.turn() === 'w' ? 'b' : 'w'; // Turn is loser's turn
            // If I am the winner
            const myColor = orientation === 'white' ? 'w' : 'b';
            if (winner === myColor) {
                // Claim Victory
                socket.emit('game_over', {
                    match_id: matchId,
                    id_tournament: id,
                    winner_id: currentUser.id_profile
                });
            }
        }
        // Draws etc not handled yet strictly?
    };

    // Timer Logic
    const [whiteTime, setWhiteTime] = useState(600); // 10 mins default
    const [blackTime, setBlackTime] = useState(600);
    const [matchStartTime, setMatchStartTime] = useState(null); // When the 2 mins buffer ended
    const [startCountdown, setStartCountdown] = useState(0);

    // Countdown Effect
    useEffect(() => {
        if (!matchStartTime) return;

        const interval = setInterval(() => {
            const now = Date.now();
            const diff = (matchStartTime - now) / 1000;
            if (diff > 0) {
                setStartCountdown(Math.ceil(diff));
            } else {
                setStartCountdown(0);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [matchStartTime]);

    useEffect(() => {
        // Start timers? Only if gameStatus is active AND startCountdown is 0
        if (gameStatus !== 'active') return;
        if (startCountdown > 0) return; // Don't tick clock if waiting

        const timer = setInterval(() => {
            if (game.turn() === 'w') {
                setWhiteTime(t => Math.max(0, t - 1));
            } else {
                setBlackTime(t => Math.max(0, t - 1));
            }
        }, 1000);

        return () => clearInterval(timer);
    }, [game, gameStatus, startCountdown]);

    // Format time helper
    const formatTime = (s) => {
        const m = Math.floor(s / 60);
        const sec = Math.floor(s % 60);
        return `${m}:${sec < 10 ? '0' : ''}${sec}`;
    };

    if (loading) return <div className="loading-screen">Preparing Match...</div>;



    const handleResign = () => {
        // Emit game over with opponent as winner
        const oppId = orientation === 'white' ? myMatch.p2 : myMatch.p1;
        if (window.confirm("Are you sure you want to resign?")) {
            socket.emit('game_over', {
                match_id: matchId,
                id_tournament: id,
                winner_id: oppId // Opponent wins
            });
        }
    };

    // Derived Data for UI
    const myDetails = orientation === 'white' ? myMatch?.p1_details : myMatch?.p2_details;
    const oppDetails = orientation === 'white' ? myMatch?.p2_details : myMatch?.p1_details;

    if (loading) return <div className="loading-screen">Preparing Match...</div>;

    const renderCaptured = (pieces) => (
        <div className="captured-pieces">
            {pieces.map((p, i) => (
                <img key={i} src={`/assets/pieces/${p}.png`} alt={p} className="captured-piece-icon" />
                // Assuming you have piece icons. If not, use FontAwesome or text.
                // Fallback: simple text letter
            ))}
            {pieces.length === 0 && <span className="empty-capture">-</span>}
        </div>
    );

    // Piece icon mapping helper if no images
    const pieceIcons = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' }; // Unicode usually inverted colors visually depending on font
    // Better to use letters or images. Let's use unicode for now.

    // Helper: Country Code to Emoji
    const getFlagEmoji = (countryCode) => {
        if (!countryCode) return '🏳';
        const codePoints = countryCode
            .toUpperCase()
            .split('')
            .map(char => 127397 + char.charCodeAt(0));
        return String.fromCodePoint(...codePoints);
    };

    const renderAvatar = (details) => {
        const avatarSrc = details?.avatar
            ? `${API_URL}/assets/${details.avatar}`
            : '/assets/default_avatar.png'; // Use default avatar from public/assets

        return <img src={avatarSrc} className="avatar-img" alt="Player" />;
    };

    return (
        <div className="tournament-match-container">
            {/* Top Bar */}
            <div className="match-top-nav">
                <button onClick={() => navigate(`/tournament/room/${id}`)} className="btn-back-match">
                    <ArrowLeft size={20} /> Back
                </button>
                <div className="match-title">TOURNAMENT MATCH</div>
                <button className="btn-resign" onClick={handleResign}>
                    🏳 Resign
                </button>
            </div>

            <div className="match-layout">
                {/* OPPONENT AREA (TOP) */}
                <div className={`player-area opponent ${game.turn() === (orientation === 'white' ? 'b' : 'w') ? 'active-turn' : ''}`}>
                    <div className="player-profile">
                        <div className="avatar-wrapper">
                            {renderAvatar(oppDetails)}
                            <div className="nat-flag">{getFlagEmoji(oppDetails?.nationality)}</div>
                        </div>
                        <div className="player-identity">
                            <div className="p-name">{oppDetails?.username || opponent}</div>
                            <div className="p-elo">{oppDetails?.elo !== undefined ? oppDetails.elo : '???'} ELO</div>
                        </div>
                    </div>

                    <div className="match-stats-right">
                        <div className="captured-row">
                            {orientation === 'white' ? capturedBlack.map((p, i) => <span key={i} dict="piece">{pieceIcons[p]}</span>)
                                : capturedWhite.map((p, i) => <span key={i} dict="piece">{pieceIcons[p]}</span>)}
                        </div>
                        <div className="timer-display-modern">
                            {formatTime(orientation === 'white' ? blackTime : whiteTime)}
                        </div>
                    </div>
                </div>

                {/* BOARD */}
                <div className="board-stage">
                    <div className="board-wrapper-main">
                        <Chessboard
                            id="TournamentBoard"
                            position={game.fen()}
                            onPieceDrop={onDrop}
                            boardOrientation={orientation}
                            customDarkSquareStyle={{ backgroundColor: '#779556' }}
                            customLightSquareStyle={{ backgroundColor: '#ebecd0' }}
                        />
                        {/* Overlays */}
                        {startCountdown > 0 && (
                            <div className="match-overlay">
                                <h2>Starts In</h2>
                                <div className="overlay-timer">{formatTime(startCountdown)}</div>
                            </div>
                        )}
                        {gameStatus !== 'active' && (
                            <div className="match-overlay blur-bg">
                                <div className="match-result-card">
                                    <Trophy size={48} weight="fill" color={gameStatus === 'won' ? '#fbbf24' : '#94a3b8'} />
                                    <h2>{gameStatus === 'won' ? 'VICTORY' : 'DEFEAT'}</h2>
                                    <button onClick={() => navigate(`/tournament/room/${id}`)}>Return to Lobby</button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* PLAYER AREA (BOTTOM) */}
                <div className={`player-area self ${game.turn() === (orientation === 'white' ? 'w' : 'b') ? 'active-turn' : ''}`}>
                    <div className="player-profile">
                        <div className="avatar-wrapper">
                            {renderAvatar(myDetails)}
                            <div className="nat-flag">{getFlagEmoji(myDetails?.nationality)}</div>
                        </div>
                        <div className="player-identity">
                            <div className="p-name">{myDetails?.username || "You"}</div>
                            <div className="p-elo">{myDetails?.elo !== undefined ? myDetails.elo : '???'} ELO</div>
                        </div>
                    </div>

                    <div className="match-stats-right">
                        <div className="captured-row">
                            {orientation === 'white' ? capturedWhite.map((p, i) => <span key={i} dict="piece">{pieceIcons[p]}</span>)
                                : capturedBlack.map((p, i) => <span key={i} dict="piece">{pieceIcons[p]}</span>)}
                        </div>
                        <div className="timer-display-modern highlight">
                            {formatTime(orientation === 'white' ? whiteTime : blackTime)}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}


