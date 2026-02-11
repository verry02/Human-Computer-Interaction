import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { Trophy, Clock, User, Sword, Crown, Timer, Handshake, Check, X, Medal, ArrowLeft, Play, Info } from 'phosphor-react';
import { getSocket } from '../services/socket';
import { API_URL } from '../services/api';
import InfoModal from '../components/InfoModal';
import BottomNav from '../components/BottomNav';
import './TournamentPlay.css';

// Match phases
const PHASE = {
    LOBBY: 'lobby',
    CONNECTING: 'connecting',
    WAITING: 'waiting',
    INTRO: 'intro',
    PLAYING: 'playing',
    FINISHED: 'finished',
    DRAW: 'draw'
};

export default function TournamentPlay() {
    const { id } = useParams(); // Tournament ID
    const navigate = useNavigate();

    // Game state
    const [game, setGame] = useState(new Chess());
    const [phase, setPhase] = useState(PHASE.LOBBY);
    const [orientation, setOrientation] = useState('white');
    const [introCountdown, setIntroCountdown] = useState(5);

    // Player info
    const [myInfo, setMyInfo] = useState(null);
    const [opponentInfo, setOpponentInfo] = useState(null);
    const [whiteInfo, setWhiteInfo] = useState(null);
    const [blackInfo, setBlackInfo] = useState(null);

    // Tournament Info
    const [tournament, setTournament] = useState(null);
    const [loadingTournament, setLoadingTournament] = useState(true);

    // Bracket History (Mock)
    const [historyBracket, setHistoryBracket] = useState([]);

    // Timer
    const [whiteTime, setWhiteTime] = useState(600);
    const [blackTime, setBlackTime] = useState(600);
    const [turn, setTurn] = useState('w');

    // Result
    const [result, setResult] = useState(null); // { winner: 'me' | 'opponent', reason: string }
    const [resultInfo, setResultInfo] = useState(null);

    // Captured pieces
    const [capturedWhite, setCapturedWhite] = useState([]);
    const [capturedBlack, setCapturedBlack] = useState([]);

    // Draw state
    const [drawOffer, setDrawOffer] = useState(null); // { offerer_id: number, offerer_name: string }
    const [isDrawPending, setIsDrawPending] = useState(false); // If I sent the request
    const [rematchRequested, setRematchRequested] = useState(false);

    // Lobby Waiting State
    const [isWaitingForOpponent, setIsWaitingForOpponent] = useState(false);

    // Modals & Toasts
    const [showResignModal, setShowResignModal] = useState(false);
    const [showDrawModal, setShowDrawModal] = useState(false);
    const [toastMessage, setToastMessage] = useState(null);
    const [showInfo, setShowInfo] = useState(false);

    // Refs
    const socket = useRef(null);
    const gameRef = useRef(game);
    const currentUser = useRef(JSON.parse(localStorage.getItem('user')));
    const timerIntervalRef = useRef(null);
    const introTimerRef = useRef(null);
    const gameStartedRef = useRef(false);

    // Click-to-move State
    const [moveFrom, setMoveFrom] = useState(null);
    const [optionSquares, setOptionSquares] = useState({});
    const [promotionSquare, setPromotionSquare] = useState(null);

    // Fetch Tournament Data
    useEffect(() => {
        if (!currentUser.current) return;
        setLoadingTournament(true);
        fetch(`${API_URL}/tournament/${id}?id_profile=${currentUser.current.id_profile}`)
            .then(res => res.json())
            .then(data => {
                setTournament(data);
                setLoadingTournament(false);
            })
            .catch(err => {
                console.error("Failed to fetch tournament", err);
                setLoadingTournament(false);
            });
    }, [id]);

    useEffect(() => {
        const opponents = [
            "Magnus Carlsen", "Fabiano Caruana", "Hikaru Nakamura", "Ding Liren",
            "Alireza Firouzja", "Ian Nepomniachtchi", "Wesley So", "Levon Aronian",
            "Anish Giri", "Maxime Vachier-Lagrave", "Shakhriyar Mamedyarov", "Teimour Radjabov",
            "Alexander Grischuk", "Sergey Karjakin", "Vidit Gujrathi", "Richard Rapport"
        ];

        // Helper
        const createMatch = (p1, p2, winnerName) => ({
            p1_name: p1,
            p2_name: p2,
            winner: winnerName
        });

        const r1_matches = [];
        // [Top Half]
        // M1: chess1 vs Magnus
        r1_matches.push(createMatch("chess1", "Magnus Carlsen", "chess1"));
        // M2: Fabiano vs Hikaru
        r1_matches.push(createMatch("Fabiano Caruana", "Hikaru Nakamura", "Fabiano Caruana"));
        // M3: Ding Liren vs Alireza
        r1_matches.push(createMatch("Ding Liren", "Alireza Firouzja", "Ding Liren"));
        // M4: Ian vs Wesley
        r1_matches.push(createMatch("Ian Nepomniachtchi", "Wesley So", "Ian Nepomniachtchi"));

        // [Bottom Half]
        // M5: chess2 vs Levon
        r1_matches.push(createMatch("chess2", "Levon Aronian", "chess2"));
        // M6: Anish vs Maxime
        r1_matches.push(createMatch("Anish Giri", "Maxime Vachier-Lagrave", "Maxime Vachier-Lagrave"));
        // M7: Shakhriyar vs Teimour
        r1_matches.push(createMatch("Shakhriyar Mamedyarov", "Teimour Radjabov", "Shakhriyar Mamedyarov"));
        // M8: Alexander vs Sergey
        r1_matches.push(createMatch("Alexander Grischuk", "Sergey Karjakin", "Alexander Grischuk"));

        // --- ROUND 2 (4 matches) ---
        const r2_matches = [];
        // [Top Half]
        // M1: chess1 (Winner M1) vs Fabiano (Winner M2)
        r2_matches.push(createMatch("chess1", "Fabiano Caruana", "chess1"));
        // M2: Ding Liren (Winner M3) vs Ian (Winner M4)
        r2_matches.push(createMatch("Ding Liren", "Ian Nepomniachtchi", "Ding Liren"));

        // [Bottom Half]
        // M3: chess2 (Winner M5) vs Maxime (Winner M6)
        r2_matches.push(createMatch("chess2", "Maxime Vachier-Lagrave", "chess2"));
        // M4: Shakhriyar (Winner M7) vs Alexander (Winner M8)
        r2_matches.push(createMatch("Shakhriyar Mamedyarov", "Alexander Grischuk", "Shakhriyar Mamedyarov"));

        // --- ROUND 3 (2 matches - Semi Finals) ---
        const r3_matches = [];
        // [Top Half]
        // M1: chess1 vs Ding Liren
        r3_matches.push(createMatch("chess1", "Ding Liren", "chess1"));
        // [Bottom Half]
        // M2: chess2 vs Shakhriyar
        r3_matches.push(createMatch("chess2", "Shakhriyar Mamedyarov", "chess2"));

        setHistoryBracket([
            { round: 1, matches: r1_matches },
            { round: 2, matches: r2_matches },
            { round: 3, matches: r3_matches }
        ]);
    }, []);

    useEffect(() => {
        if (phase === PHASE.CONNECTING && socket.current) {
            console.log("Joined Tournament Match via Button Click");
            socket.current.emit('join_tournament_match', {
                id_tournament: parseInt(id),
                id_profile: currentUser.current.id_profile
            });
        }
    }, [phase, id]);

    // Update gameRef when game changes
    useEffect(() => {
        gameRef.current = game;

        // Update captured pieces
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

    // Socket connection and event handlers
    useEffect(() => {
        if (!currentUser.current) {
            navigate('/login');
            return;
        }

        socket.current = getSocket();

        const handleWaitingForOpponent = (data) => {
            console.log('Waiting for opponent...', data);
            setPhase(PHASE.WAITING);
            setOrientation(data.your_color);
            setMyInfo(data.your_info);
        };

        const handleMatchState = (data) => {
            console.log('Match state received:', data);
            setOrientation(data.your_color);

            if (data.white_info) setWhiteInfo(data.white_info);
            if (data.black_info) setBlackInfo(data.black_info);

            if (data.status === 'waiting') {
                setPhase(PHASE.WAITING);
            } else if (data.status === 'intro') {
                setPhase(PHASE.INTRO);
            } else if (data.status === 'playing') {
                setPhase(PHASE.PLAYING);
                setGame(new Chess(data.fen));
                setWhiteTime(data.white_time);
                setBlackTime(data.black_time);
                setTurn(data.turn);
            }
        };

        const handleMatchIntro = (data) => {
            console.log('Match intro!', data);
            setPhase(PHASE.INTRO);
            setWhiteInfo(data.white);
            setBlackInfo(data.black);
            setIntroCountdown(5);

            // Start intro countdown
            introTimerRef.current = setInterval(() => {
                setIntroCountdown(prev => {
                    if (prev <= 1) {
                        clearInterval(introTimerRef.current);
                        // Signal game start after countdown
                        socket.current.emit('start_game', {
                            id_tournament: parseInt(id)
                        });
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        };

        const handleGameStarted = (data) => {
            console.log('Game started!', data);
            setPhase(PHASE.PLAYING);
            gameStartedRef.current = true;
            setGame(new Chess(data.fen));
            setWhiteTime(data.white_time);
            setBlackTime(data.black_time);
            setTurn(data.turn);
        };

        const handleOpponentMove = (data) => {
            console.log('Opponent move:', data);
            const newGame = new Chess(data.fen);
            setGame(newGame);
            setWhiteTime(data.white_time);
            setBlackTime(data.black_time);
            setTurn(data.turn);

            // Check for game over
            if (newGame.isGameOver()) {
                handleLocalGameOver(newGame);
            }
        };

        const handleTimerSync = (data) => {
            setWhiteTime(data.white_time);
            setBlackTime(data.black_time);
            setTurn(data.turn);
        };

        const handleMatchOver = (data) => {
            console.log('Match over!', data);
            setPhase(PHASE.FINISHED);

            const isWinner = data.winner_id === currentUser.current.id_profile;
            setResult({
                winner: isWinner ? 'me' : 'opponent',
                reason: data.reason
            });
            setResultInfo({
                winner: data.winner_info,
                loser: data.loser_info
            });
        };

        const handleMatchError = (data) => {
            console.error('Match error:', data.error);
            alert(data.error);
            navigate('/tournaments');
        };

        const handleOpponentDisconnected = () => {
            console.log('Opponent disconnected');
            // Could show a notification here
        };

        const handleDrawOffer = (data) => {
            console.log('Draw offered:', data);
            if (data.offerer_id !== currentUser.current.id_profile) {
                setDrawOffer(data);
                // Auto-decline after 60s handled by useEffect below
            }
        };

        const handleDrawDeclined = () => {
            setIsDrawPending(false);
            setToastMessage("Draw request declined.");
            setTimeout(() => setToastMessage(null), 3000);
        };

        const handleMatchEndedDraw = () => {
            console.log('Match ended in draw');
            setPhase(PHASE.DRAW);
            setDrawOffer(null);
            setIsDrawPending(false);
            setRematchRequested(false);
        };

        // Register listeners
        socket.current.on('waiting_for_opponent', handleWaitingForOpponent);
        socket.current.on('match_state', handleMatchState);
        socket.current.on('match_intro', handleMatchIntro);
        socket.current.on('game_started', handleGameStarted);
        socket.current.on('opponent_move', handleOpponentMove);
        socket.current.on('timer_sync', handleTimerSync);
        socket.current.on('match_over', handleMatchOver);
        socket.current.on('match_error', handleMatchError);
        socket.current.on('opponent_disconnected', handleOpponentDisconnected);
        socket.current.on('draw_offer', handleDrawOffer);
        socket.current.on('draw_declined', handleDrawDeclined);
        socket.current.on('match_ended_draw', handleMatchEndedDraw);

        // Cleanup
        return () => {
            if (introTimerRef.current) clearInterval(introTimerRef.current);
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);

            socket.current.off('waiting_for_opponent', handleWaitingForOpponent);
            socket.current.off('match_state', handleMatchState);
            socket.current.off('match_intro', handleMatchIntro);
            socket.current.off('game_started', handleGameStarted);
            socket.current.off('opponent_move', handleOpponentMove);
            socket.current.off('timer_sync', handleTimerSync);
            socket.current.off('match_over', handleMatchOver);
            socket.current.off('match_error', handleMatchError);
            socket.current.off('opponent_disconnected', handleOpponentDisconnected);
            socket.current.off('draw_offer', handleDrawOffer);
            socket.current.off('draw_declined', handleDrawDeclined);
            socket.current.off('match_ended_draw', handleMatchEndedDraw);

            socket.current.emit('leave_tournament_match', {
                id_tournament: parseInt(id),
                id_profile: currentUser.current.id_profile
            });
        };
    }, [id, navigate]);

    // Draw Offer Timeout (60s)
    useEffect(() => {
        let timeout;
        if (drawOffer) {
            timeout = setTimeout(() => {
                setDrawOffer(null);
                socket.current.emit('respond_draw', {
                    id_tournament: parseInt(id),
                    id_profile: currentUser.current.id_profile,
                    accepted: false
                });
            }, 60000);
        }
        return () => clearTimeout(timeout);
    }, [drawOffer, id]);

    // Timer countdown effect
    useEffect(() => {
        if (phase !== PHASE.PLAYING) {
            if (timerIntervalRef.current) {
                clearInterval(timerIntervalRef.current);
                timerIntervalRef.current = null;
            }
            return;
        }

        timerIntervalRef.current = setInterval(() => {
            if (turn === 'w') {
                setWhiteTime(prev => {
                    const newTime = Math.max(0, prev - 1);
                    if (newTime === 0) {
                        // White's time expired
                        handleTimeExpired('white');
                    }
                    return newTime;
                });
            } else {
                setBlackTime(prev => {
                    const newTime = Math.max(0, prev - 1);
                    if (newTime === 0) {
                        // Black's time expired
                        handleTimeExpired('black');
                    }
                    return newTime;
                });
            }
        }, 1000);

        return () => {
            if (timerIntervalRef.current) {
                clearInterval(timerIntervalRef.current);
            }
        };
    }, [phase, turn]);

    const handleTimeExpired = useCallback((expiredColor) => {
        if (phase !== PHASE.PLAYING) return;

        const expiredPlayerId = expiredColor === 'white'
            ? whiteInfo?.id_profile
            : blackInfo?.id_profile;

        socket.current.emit('time_expired', {
            id_tournament: parseInt(id),
            expired_player_id: expiredPlayerId
        });
    }, [phase, whiteInfo, blackInfo, id]);

    const handleLocalGameOver = useCallback((finalGame) => {
        if (phase !== PHASE.PLAYING) return;

        let winnerId = null;
        let reason = 'checkmate';

        if (finalGame.isCheckmate()) {
            // Loser is the one whose turn it is
            const loserColor = finalGame.turn();
            const winnerColor = loserColor === 'w' ? 'b' : 'w';

            winnerId = winnerColor === 'w'
                ? whiteInfo?.id_profile
                : blackInfo?.id_profile;
            reason = 'checkmate';
        } else if (finalGame.isStalemate()) {
            reason = 'stalemate';
            // For stalemate, we could handle draw differently
            // For now, treat as no winner
        } else if (finalGame.isDraw()) {
            reason = 'draw';
        }

        if (winnerId) {
            socket.current.emit('game_over', {
                id_tournament: parseInt(id),
                winner_id: winnerId,
                reason: reason
            });
        }
    }, [phase, whiteInfo, blackInfo, id]);

    const getMoveOptions = (square) => {
        const moves = game.moves({
            square,
            verbose: true,
        });
        if (moves.length === 0) {
            setOptionSquares({});
            return false;
        }

        const newSquares = {};
        moves.map((move) => {
            newSquares[move.to] = {
                background:
                    game.get(move.to) && game.get(move.to).color !== game.get(square).color
                        ? 'radial-gradient(circle, rgba(0,0,0,.1) 85%, transparent 85%)'
                        : 'radial-gradient(circle, rgba(0,0,0,.1) 25%, transparent 25%)',
                borderRadius: '50%',
            };
            return move;
        });
        newSquares[square] = {
            background: 'rgba(255, 255, 0, 0.4)',
        };
        setOptionSquares(newSquares);
        return true;
    };

    const makeMove = (sourceSquare, targetSquare, promotionPiece) => {
        const gameCopy = new Chess(game.fen());

        try {
            const move = gameCopy.move({
                from: sourceSquare,
                to: targetSquare,
                promotion: promotionPiece
            });

            if (move === null) return false;

            setGame(gameCopy);

            // Clear selection
            setMoveFrom(null);
            setOptionSquares({});
            setPromotionSquare(null);

            // Send move to server
            socket.current.emit('make_tournament_move', {
                id_tournament: parseInt(id),
                id_profile: currentUser.current.id_profile,
                move: move,
                fen: gameCopy.fen()
            });

            // Update turn locally
            setTurn(gameCopy.turn());

            // Check for game over
            if (gameCopy.isGameOver()) {
                handleLocalGameOver(gameCopy);
            }

            return true;
        } catch (e) {
            return false;
        }
    };

    const onSquareClick = (square) => {
        if (phase !== PHASE.PLAYING) return;

        // check turn
        const myColor = orientation === 'white' ? 'w' : 'b';
        if (game.turn() !== myColor) return;

        // If clicking on a piece to select it
        if (!moveFrom) {
            const piece = game.get(square);
            if (piece && piece.color === myColor) {
                setMoveFrom(square);
                getMoveOptions(square);
                return;
            }
        }

        // If a piece is already selected
        if (moveFrom) {
            // If clicking the same square, deselect
            if (moveFrom === square) {
                setMoveFrom(null);
                setOptionSquares({});
                return;
            }

            // If clicking another of own pieces, switch selection
            const piece = game.get(square);
            if (piece && piece.color === myColor) {
                setMoveFrom(square);
                getMoveOptions(square);
                return;
            }

            // Check for promotion (Pawn to last rank)
            const sourcePiece = game.get(moveFrom);
            const targetRank = parseInt(square[1]);
            const isPawn = sourcePiece && sourcePiece.type === 'p';
            const isLastRank = (targetRank === 1 || targetRank === 8);

            // Validate move logic (dry run)
            try {
                const tempCheck = new Chess(game.fen());
                const attemptPromoMove = tempCheck.move({ from: moveFrom, to: square, promotion: 'q' });

                if (isPawn && isLastRank && attemptPromoMove) {
                    setPromotionSquare(square);
                    // Highlight source only to indicate pending move
                    setOptionSquares({
                        [moveFrom]: { background: 'rgba(255, 255, 0, 0.4)' },
                    });
                    return;
                }
            } catch (e) {
                // Invalid move, ignore or deselect
            }

            // Attempt move
            const success = makeMove(moveFrom, square, 'q');
            if (!success) {
                // If invalid move (e.g. clicking empty square not in moves), deselect
                setMoveFrom(null);
                setOptionSquares({});
            }
        }
    };

    const onPromotionSelect = (piece) => {
        if (piece && moveFrom && promotionSquare) {
            const promotionPiece = piece[1].toLowerCase() || 'q';
            makeMove(moveFrom, promotionSquare, promotionPiece);
        }
        setPromotionSquare(null);
    };

    const onDrop = (sourceSquare, targetSquare, piece) => {
        if (phase !== PHASE.PLAYING) return false;

        // Check if it's my turn
        const myColor = orientation === 'white' ? 'w' : 'b';
        if (game.turn() !== myColor) return false;

        // Check for promotion by drag-and-drop
        // We use game.get(sourceSquare) because 'piece' arg might be 'wQ' if autoPromoteToQueen is true
        const sourcePiece = game.get(sourceSquare);
        const isPawn = sourcePiece && sourcePiece.type === 'p';
        const targetRank = parseInt(targetSquare[1]);
        const isPromotionRank = targetRank === 1 || targetRank === 8;

        if (isPawn && isPromotionRank) {
            // Verify if move is valid before showing dialog
            const gameCopy = new Chess(game.fen());
            try {
                const move = gameCopy.move({ from: sourceSquare, to: targetSquare, promotion: 'q' });
                if (move) {
                    // It is a valid promotion move.
                    // Cancel default drop (return false) but trigger our UI
                    setMoveFrom(sourceSquare);
                    setPromotionSquare(targetSquare);
                    return false;
                }
            } catch (e) {
                return false;
            }
        }

        const promotionPiece = piece[1]?.toLowerCase() ?? 'q';
        return makeMove(sourceSquare, targetSquare, promotionPiece);
    };

    const handleResign = () => {
        if (phase !== PHASE.PLAYING) return;
        setShowResignModal(true);
    };

    const confirmResign = () => {
        setShowResignModal(false);
        const opponentId = orientation === 'white'
            ? blackInfo?.id_profile
            : whiteInfo?.id_profile;

        socket.current.emit('game_over', {
            id_tournament: parseInt(id),
            winner_id: opponentId,
            reason: 'resign'
        });
    };

    const handleRequestDraw = () => {
        if (phase !== PHASE.PLAYING) return;
        setShowDrawModal(true);
    };

    const confirmDrawRequest = () => {
        setShowDrawModal(false);
        setIsDrawPending(true);
        socket.current.emit('request_draw', {
            id_tournament: parseInt(id),
            id_profile: currentUser.current.id_profile
        });
    };

    const handleRespondDraw = (accepted) => {
        socket.current.emit('respond_draw', {
            id_tournament: parseInt(id),
            id_profile: currentUser.current.id_profile,
            accepted: accepted
        });
        setDrawOffer(null);
    };

    const handleRematch = () => {
        setRematchRequested(true);
        socket.current.emit('request_rematch', {
            id_tournament: parseInt(id),
            id_profile: currentUser.current.id_profile
        });
    };

    const formatTime = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const getFlagEmoji = (countryCode) => {
        if (!countryCode) return '🏳';
        const codePoints = countryCode
            .toUpperCase()
            .split('')
            .map(char => 127397 + char.charCodeAt(0));
        return String.fromCodePoint(...codePoints);
    };

    const pieceIcons = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };

    const renderAvatar = (info) => {
        if (!info) return null;

        const avatarSrc = info.avatar
            ? `${API_URL}/assets/${info.avatar}`
            : '/assets/default_avatar.png';

        return (
            <div className="avatar-container">
                <img src={avatarSrc} className="player-avatar" alt={info.username} />
                <span className="player-flag">{getFlagEmoji(info.nationality)}</span>
            </div>
        );
    };

    if (phase === PHASE.LOBBY || phase === PHASE.CONNECTING || phase === PHASE.WAITING) {
        if (loadingTournament && phase === PHASE.LOBBY) return <div className="loading-screen">Loading...</div>;

        // Image Logic
        const imageName = tournament?.image_path?.endsWith('.png')
            ? tournament.image_path
            : `${tournament?.image_path}.png`;
        const imageUrl = `${API_URL}/assets/tournaments/${imageName}`;

        // Mock Opponent Name logic
        const myName = currentUser.current.username;
        let rivalName = "Magnus Carlsen";
        if (myName === 'chess1') rivalName = 'chess2';
        else if (myName === 'chess2') rivalName = 'chess1';

        const isWaitingState = isWaitingForOpponent || phase === PHASE.CONNECTING || phase === PHASE.WAITING;

        const handleStartMatch = () => {
            setIsWaitingForOpponent(true);
            setPhase(PHASE.CONNECTING);
        };

        return (
            <div className="lobby-redesign">
                {/* Header */}
                <header className="lobby-header-new">
                    <button onClick={() => navigate('/tournaments')} className="icon-btn">
                        <ArrowLeft size={24} weight="bold" />
                    </button>
                    <div className="header-title">TOURNAMENT ROOM</div>
                    <button className="icon-btn" onClick={() => setShowInfo(true)}>
                        <Info size={24} weight="bold" />
                    </button>
                </header>

                {/* Tournament Info Modal */}
                <InfoModal
                    isOpen={showInfo}
                    onClose={() => setShowInfo(false)}
                    title="Tournament Rules"
                >
                    <div className="guide-section">
                        <h3><Trophy size={24} color="#F59E0B" weight="duotone" /> How it works</h3>
                        <div className="step-list">
                            <div className="step-item">
                                <div className="step-number">1</div>
                                <div className="step-content">
                                    <h4>Knockout Format</h4>
                                    <p>This is a single-elimination tournament. You must win your match to advance to the next round.</p>
                                </div>
                            </div>
                            <div className="step-item">
                                <div className="step-number">2</div>
                                <div className="step-content">
                                    <h4>Draws & Rematches</h4>
                                    <p>If a game ends in a <strong>draw</strong>, the match is restarted immediately. There are no tie-breaks.</p>
                                </div>
                            </div>
                            <div className="step-item">
                                <div className="step-number">3</div>
                                <div className="step-content">
                                    <h4>Time is precious</h4>
                                    <p>Be ready when your timer starts! Disconnecting or letting your time run out results in an automatic loss.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </InfoModal>

                <div className="lobby-body">
                    {/* Hero / Next Match */}
                    {tournament && (
                        <div className="tournament-hero-compact" style={{ alignItems: 'center' }}>
                            <div className="hero-left">
                                {/* Opponent Avatar / Generic */}
                                <div className="hero-img-small" style={{ background: '#f1f5f9', padding: 0, overflow: 'hidden' }}>
                                    <img
                                        src="/assets/default_avatar.png"
                                        alt={rivalName}
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                </div>
                            </div>

                            <div className="hero-right">
                                <span className="section-label" style={{ marginTop: 0 }}>NEXT OPPONENT</span>
                                <h1 style={{ fontSize: '1.5rem' }}>{rivalName}</h1>

                                <button
                                    className={`btn-hero-action ${isWaitingState ? 'disabled' : ''}`}
                                    onClick={handleStartMatch}
                                    disabled={isWaitingState}
                                    style={isWaitingState ? { background: '#e2e8f0', color: '#94a3b8', boxShadow: 'none' } : {}}
                                >
                                    {isWaitingState ? "WAITING FOR OPPONENT..." : "START MATCH"}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Bracket History Carousel */}
                    <div className="section-label">TOURNAMENT PROGRESS</div>
                    <div className="history-carousel">
                        {historyBracket.map((round, rIndex) => {
                            let roundName = `ROUND ${round.round}`;
                            if (round.matches.length === 8) roundName = "ROUND OF 16";
                            if (round.matches.length === 4) roundName = "QUARTER FINALS";
                            if (round.matches.length === 2) roundName = "SEMI FINALS";

                            return (
                                <div key={rIndex} className="history-card-tile">
                                    <div className="tile-header">
                                        {roundName}
                                    </div>
                                    <div className="tile-content">
                                        {round.matches.map((m, mIndex) => (
                                            <div key={mIndex} className="tile-match-row">
                                                <div className={`p-name ${m.winner === m.p1_name ? 'winner-bold' : ''}`}>
                                                    {m.p1_name}
                                                </div>
                                                <span className="vs-sep">vs</span>
                                                <div className={`p-name ${m.winner === m.p2_name ? 'winner-bold' : ''}`}>
                                                    {m.p2_name}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <BottomNav activeTab="tournaments" />
            </div>
        );
    }

    // INTRO PHASE
    if (phase === PHASE.INTRO) {
        return (
            <div className="tournament-play-container">
                <div className="phase-screen intro">
                    <div className="intro-content">
                        <div className="intro-badge">
                            <Crown size={32} weight="fill" />
                            <span>FINAL</span>
                        </div>

                        <div className="intro-versus">
                            {/* White Player */}
                            <div className="intro-player white">
                                {renderAvatar(whiteInfo)}
                                <div className="intro-player-name">{whiteInfo?.username || 'Player 1'}</div>
                                <div className="intro-player-elo">{whiteInfo?.elo || 0} ELO</div>
                                <div className="color-indicator">♔ WHITE</div>
                            </div>

                            {/* VS */}
                            <div className="intro-vs">
                                <Sword size={48} weight="fill" />
                                <span>VS</span>
                            </div>

                            {/* Black Player */}
                            <div className="intro-player black">
                                {renderAvatar(blackInfo)}
                                <div className="intro-player-name">{blackInfo?.username || 'Player 2'}</div>
                                <div className="intro-player-elo">{blackInfo?.elo || 0} ELO</div>
                                <div className="color-indicator">♚ BLACK</div>
                            </div>
                        </div>

                        <div className="intro-countdown">
                            <div className="countdown-number">{introCountdown}</div>
                            <div className="countdown-label">Game starts in...</div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // FINISHED PHASE
    if (phase === PHASE.FINISHED) {
        const isWinner = result?.winner === 'me';

        return (
            <div className="tournament-play-container">
                <div className="phase-screen finished">
                    <div className="result-card">
                        <div className={`result-icon ${isWinner ? 'winner' : 'loser'}`}>
                            {isWinner ? (
                                <Trophy size={80} weight="fill" />
                            ) : (
                                <Crown size={80} weight="fill" />
                            )}
                        </div>

                        <h1 className={isWinner ? 'winner-text' : 'loser-text'}>
                            {isWinner ? 'VICTORY!' : 'DEFEAT'}
                        </h1>

                        <div className="result-reason">
                            {result?.reason === 'checkmate' && 'Checkmate'}
                            {result?.reason === 'timeout' && 'Time Up'}
                            {result?.reason === 'resign' && 'Resignation'}
                        </div>

                        <div className="result-position">
                            {isWinner ? (
                                <div className="result-badges">
                                    <span className="position-badge gold">
                                        <Trophy size={20} weight="fill" /> 1st Place
                                    </span>
                                    <span className="elo-change-badge positive">
                                        +80 ELO
                                    </span>
                                </div>
                            ) : (
                                <div className="result-badges">
                                    <span className="position-badge silver">
                                        <Medal size={20} weight="fill" /> 2nd Place
                                    </span>
                                    <span className="elo-change-badge negative">
                                        -30 ELO
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="result-players">
                            <div className="result-player winner">
                                <Trophy size={24} />
                                <span>{resultInfo?.winner?.username || 'Winner'}</span>
                            </div>
                            <div className="result-player loser">
                                <span>{resultInfo?.loser?.username || 'Loser'}</span>
                            </div>
                        </div>

                        <button
                            className="btn-return"
                            onClick={() => navigate('/tournaments')}
                        >
                            Return to Tournaments
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // DRAW PHASE
    if (phase === PHASE.DRAW) {
        return (
            <div className="tournament-play-container">
                <div className="phase-screen draw">
                    <div className="result-card draw-card">
                        <div className="result-icon draw">
                            <Handshake size={80} weight="fill" />
                        </div>
                        <h1 className="draw-text">DRAW</h1>
                        <div className="result-reason">Game ended in a draw</div>

                        <button
                            className={`btn-rematch ${rematchRequested ? 'requested' : ''}`}
                            onClick={handleRematch}
                            disabled={rematchRequested}
                        >
                            {rematchRequested ? 'Waiting...' : 'Play Again'}
                        </button>

                    </div>
                </div>
            </div>
        );
    }

    // PLAYING PHASE
    const myColorInfo = orientation === 'white' ? whiteInfo : blackInfo;
    const oppColorInfo = orientation === 'white' ? blackInfo : whiteInfo;
    const myTime = orientation === 'white' ? whiteTime : blackTime;
    const oppTime = orientation === 'white' ? blackTime : whiteTime;
    const isMyTurn = (orientation === 'white' && turn === 'w') || (orientation === 'black' && turn === 'b');
    const myCaptured = orientation === 'white' ? capturedWhite : capturedBlack;
    const oppCaptured = orientation === 'white' ? capturedBlack : capturedWhite;

    return (
        <div className="tournament-play-container playing">
            {/* Header */}
            <div className="play-header">
                <div className="header-title">FINAL</div>
            </div>

            {/* Controls Bar */}
            <div className="controls-bar">
                <div className="left-controls">
                    {drawOffer ? (
                        <div className="draw-response-container">
                            <span className="draw-prompt">Accept draw?</span>
                            <button className="btn-accept-sm" onClick={() => handleRespondDraw(true)}>
                                <Check size={16} weight="bold" /> Yes
                            </button>
                            <button className="btn-decline-sm" onClick={() => handleRespondDraw(false)}>
                                <X size={16} weight="bold" />
                            </button>
                        </div>
                    ) : (
                        <button
                            className="btn-draw"
                            onClick={handleRequestDraw}
                            disabled={isDrawPending}
                            title={isDrawPending ? "Waiting..." : "Offer Draw"}
                        >
                            <Handshake size={20} />
                            {isDrawPending ? "Waiting..." : "Draw"}
                        </button>
                    )}
                </div>
                <div className="right-controls">
                    <button className="btn-resign" onClick={handleResign}>
                        🏳 Resign
                    </button>
                </div>
            </div>

            {/* Modals & Toasts */}
            {showResignModal && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <div className="modal-title">Do you want to resign?</div>
                        <p>The game will end in your defeat.</p>
                        <div className="modal-actions">
                            <button className="btn-confirm resign" onClick={confirmResign}>Yes, I resign</button>
                            <button className="btn-cancel" onClick={() => setShowResignModal(false)}>Cancel</button>
                        </div>
                    </div>
                </div>
            )}

            {showDrawModal && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <div className="modal-title">Offer DRAW?</div>
                        <p>You will send a draw request to opponent.</p>
                        <div className="modal-actions">
                            <button className="btn-confirm draw" onClick={confirmDrawRequest}>Send Request</button>
                            <button className="btn-cancel" onClick={() => setShowDrawModal(false)}>Cancel</button>
                        </div>
                    </div>
                </div>
            )}

            {toastMessage && (
                <div className="toast-notification">
                    <X size={20} />
                    <span>{toastMessage}</span>
                </div>
            )}

            {/* Game Area */}
            <div className="game-area">
                {/* Opponent Info (Top) */}
                <div className={`player-bar opponent ${!isMyTurn ? 'active' : ''}`}>
                    <div className="player-info">
                        {renderAvatar(oppColorInfo)}
                        <div className="player-details">
                            <div className="player-name">{oppColorInfo?.username || 'Opponent'}</div>
                            <div className="player-elo">{oppColorInfo?.elo || 0} ELO</div>
                        </div>
                    </div>
                    <div className="player-stats">
                        <div className="captured">
                            {oppCaptured.map((p, i) => (
                                <span key={i} className="captured-piece">{pieceIcons[p]}</span>
                            ))}
                        </div>
                        <div className={`timer ${!isMyTurn ? 'active' : ''} ${oppTime < 30 ? 'low' : ''}`}>
                            <Timer size={18} />
                            <span>{formatTime(oppTime)}</span>
                        </div>
                    </div>
                </div>

                {/* Board */}
                <div className="board-container" style={{ position: 'relative' }}>
                    <Chessboard
                        id="TournamentPlayBoard"
                        position={game.fen()}
                        onPieceDrop={onDrop}
                        onSquareClick={onSquareClick}
                        boardOrientation={orientation}
                        customDarkSquareStyle={{ backgroundColor: '#4F46E5' }}
                        customLightSquareStyle={{ backgroundColor: '#E0E7FF' }}
                        customSquareStyles={optionSquares}
                        animationDuration={200}
                        arePiecesDraggable={phase === PHASE.PLAYING && game.turn() === (orientation === 'white' ? 'w' : 'b')}
                        isDraggablePiece={({ piece }) => piece.startsWith(orientation === 'white' ? 'w' : 'b')}
                        autoPromoteToQueen={true}
                        onPromotionPieceSelect={() => false}
                    />
                    {promotionSquare && (() => {
                        const fileIdx = promotionSquare.charCodeAt(0) - 97;
                        const rankIdx = parseInt(promotionSquare[1]) - 1;
                        // Adjust row index based on orientation
                        const rowIdx = orientation === 'white' ? (7 - rankIdx) : rankIdx;
                        const leftIdx = orientation === 'white' ? fileIdx : (7 - fileIdx);

                        return (
                            <>
                                <div
                                    style={{
                                        position: 'absolute',
                                        inset: 0,
                                        zIndex: 99,
                                        cursor: 'default'
                                    }}
                                    onClick={() => {
                                        setPromotionSquare(null);
                                        setOptionSquares({});
                                        setMoveFrom(null);
                                    }}
                                />
                                <div className="custom-promotion-dialog" style={{
                                    position: 'absolute',
                                    top: `${(rowIdx * 12.5) - 6.25}%`,
                                    left: `${(leftIdx * 12.5) - 6.25}%`,
                                    width: '25%',
                                    height: '25%',
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 1fr',
                                    overflow: 'hidden',
                                    borderRadius: '4px',
                                    boxShadow: '0 4px 15px rgba(0,0,0,0.5)',
                                    zIndex: 100,
                                }}>
                                    {[
                                        { piece: 'q', bg: 'rgba(79, 70, 229, 0.85)' },
                                        { piece: 'r', bg: 'rgba(224, 231, 255, 0.85)' },
                                        { piece: 'n', bg: 'rgba(224, 231, 255, 0.85)' },
                                        { piece: 'b', bg: 'rgba(79, 70, 229, 0.85)' }
                                    ].map(({ piece, bg }) => {
                                        const pCode = (orientation === 'white' ? 'w' : 'b') + piece.toUpperCase();
                                        const svgUrl = `https://upload.wikimedia.org/wikipedia/commons/${
                                            // Mapping standard wikipedia piece URLs (simplified)
                                            pCode === 'wQ' ? '1/15/Chess_qlt45.svg' :
                                                pCode === 'wR' ? '7/72/Chess_rlt45.svg' :
                                                    pCode === 'wN' ? '7/70/Chess_nlt45.svg' :
                                                        pCode === 'wB' ? 'b/b1/Chess_blt45.svg' :
                                                            pCode === 'bQ' ? '4/47/Chess_qdt45.svg' :
                                                                pCode === 'bR' ? 'f/ff/Chess_rdt45.svg' :
                                                                    pCode === 'bN' ? 'e/ef/Chess_ndt45.svg' :
                                            /* bB */         '9/98/Chess_bdt45.svg'
                                            }`;

                                        return (
                                            <div
                                                key={piece}
                                                onClick={() => onPromotionSelect((orientation === 'white' ? 'w' : 'b') + piece.toUpperCase())}
                                                style={{ background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                                            >
                                                <img src={svgUrl} alt={piece} style={{ width: '80%', height: '80%' }} />
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        );
                    })()}
                </div>

                {/* My Info (Bottom) */}
                <div className={`player-bar me ${isMyTurn ? 'active' : ''}`}>
                    <div className="player-info">
                        {renderAvatar(myColorInfo)}
                        <div className="player-details">
                            <div className="player-name">{myColorInfo?.username || 'You'}</div>
                            <div className="player-elo">{myColorInfo?.elo || 0} ELO</div>
                        </div>
                    </div>
                    <div className="player-stats">
                        <div className="captured">
                            {myCaptured.map((p, i) => (
                                <span key={i} className="captured-piece">{pieceIcons[p]}</span>
                            ))}
                        </div>
                        <div className={`timer ${isMyTurn ? 'active' : ''} ${myTime < 30 ? 'low' : ''}`}>
                            <Timer size={18} />
                            <span>{formatTime(myTime)}</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
