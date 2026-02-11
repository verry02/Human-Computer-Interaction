import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Info, Clock, Play, Eye, User, Trophy } from 'phosphor-react';
import TournamentBracket from '../components/TournamentBracket';
import InfoModal from '../components/InfoModal';
import BottomNav from '../components/BottomNav';
import './TournamentLobby.css';
import { getSocket } from '../services/socket';
import { API_URL } from '../services/api';

export default function TournamentLobby() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [tournament, setTournament] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [socket, setSocket] = useState(null);
    const [currentUser, setCurrentUser] = useState(null);

    // Timer State
    const [timeLeft, setTimeLeft] = useState(0); // seconds until match start
    const [userMatch, setUserMatch] = useState(null);
    const [spectateMatchId, setSpectateMatchId] = useState(null);

    // Live Match Info State
    const [liveWhiteTime, setLiveWhiteTime] = useState(600);
    const [liveBlackTime, setLiveBlackTime] = useState(600);
    const [liveTurn, setLiveTurn] = useState('w');
    const [liveColor, setLiveColor] = useState(null);

    const [showInfo, setShowInfo] = useState(false);

    useEffect(() => {
        const user = JSON.parse(localStorage.getItem('user'));
        if (user) setCurrentUser(user);

        // Fetch Initial Data
        fetch(`${API_URL}/tournament/${id}?id_profile=${user?.id_profile}`)
            .then(res => {
                if (!res.ok) throw new Error("Tournament not found");
                return res.json();
            })
            .then(data => {
                setTournament(data);
                setLoading(false);
            })
            .catch(err => {
                setError(err.message);
                setLoading(false);
            });

        let newSocket = null;
        try {
            newSocket = getSocket();
            setSocket(newSocket);
        } catch (e) {
            console.error("Socket initialization failed", e);
            return;
        }

        newSocket.emit('join_tournament_channel', { id_tournament: id });

        const handleTournamentUpdate = (data) => {
            if (parseInt(data.id_tournament) === parseInt(id)) {
                fetch(`${API_URL}/tournament/${id}?id_profile=${user?.id_profile}`)
                    .then(res => res.json())
                    .then(t => setTournament(t));
            }
        };

        const handleTournamentStarted = (data) => {
            if (parseInt(data.id_tournament) === parseInt(id)) {
                setTournament(prev => ({
                    ...prev,
                    status: 'ONGOING',
                    bracket: data.bracket
                }));
            }
        };

        const handleBracketUpdate = (data) => {
            setTournament(prev => ({
                ...prev,
                status: data.status,
                bracket: data.bracket
            }));
        };

        newSocket.on('tournament_update', handleTournamentUpdate);
        newSocket.on('tournament_started', handleTournamentStarted);
        newSocket.on('tournament_bracket_update', handleBracketUpdate);

        return () => {
            if (newSocket) {
                newSocket.emit('leave_tournament_channel', { id_tournament: id });
                newSocket.off('tournament_update', handleTournamentUpdate);
                newSocket.off('tournament_started', handleTournamentStarted);
                newSocket.off('tournament_bracket_update', handleBracketUpdate);
            }
        };
    }, [id]);

    const [matchStartTime, setMatchStartTime] = useState(null);

    // Live Match Socket Listener
    useEffect(() => {
        if (!socket || !userMatch || !currentUser) return;

        console.log("Joining live match updates for Lobby:", userMatch.id);
        console.log("User Match Data:", userMatch); // DEBUG
        socket.emit('join_match', { match_id: userMatch.id, id_tournament: id });

        // Determine Color
        const isP1 = userMatch.p1 === currentUser.id_profile;
        setLiveColor(isP1 ? 'white' : 'black');

        // Calculate Start Time (for 2 min buffer)
        if (userMatch.ready_at) {
            const readyTs = new Date(userMatch.ready_at).getTime();
            setMatchStartTime(readyTs + 120000);
            console.log("Match Start Time (Local):", new Date(readyTs + 120000).toLocaleTimeString()); // DEBUG
        }

        // Sync Function: Calculate real-time remaining based on last_move_time timestamp
        const syncTimers = (matchData, whiteT, blackT, lastMoveT, currentTurn) => {
            console.log("Syncing Timers...", { whiteT, blackT, lastMoveT, currentTurn }); // DEBUG
            if (!lastMoveT) {
                console.warn("No last_move_time found via sync!"); // DEBUG
                setLiveWhiteTime(whiteT);
                setLiveBlackTime(blackT);
                return;
            }

            // Time elapsed since last move/start
            const nowSec = Date.now() / 1000;
            const diff = nowSec - lastMoveT;

            // Only subtract if positive and significantly > 0
            // And ONLY if the game has started (buffer passed, handled by backend last_move_time init)
            if (diff > 0) {
                if (currentTurn === 'w') {
                    setLiveWhiteTime(Math.max(0, whiteT - diff));
                    setLiveBlackTime(blackT);
                } else {
                    setLiveWhiteTime(whiteT);
                    setLiveBlackTime(Math.max(0, blackT - diff));
                }
            } else {
                setLiveWhiteTime(whiteT);
                setLiveBlackTime(blackT);
            }
        };

        let initialTurn = 'w';
        if (userMatch.fen) {
            initialTurn = userMatch.fen.split(' ')[1];
        } else {
            // If no FEN, it's start of game, default 'w'
            // Ensure we use the turn stored in match data if available? 
            // match data usually has FEN.
        }
        setLiveTurn(initialTurn);

        if (userMatch.white_time !== undefined && userMatch.black_time !== undefined) {
            syncTimers(userMatch, userMatch.white_time, userMatch.black_time, userMatch.last_move_time, initialTurn);
        }

        // Request initial state (socket request)
        socket.emit('request_game_state', { match_id: userMatch.id, id_tournament: id });

        const handleTimerSync = (data) => {
            setLiveWhiteTime(data.white_time);
            setLiveBlackTime(data.black_time);
        };

        const handleOpponentMove = ({ fen, timer_state }) => {
            const turn = fen.split(' ')[1];
            setLiveTurn(turn);

            if (timer_state) {
                setLiveWhiteTime(timer_state.white_time);
                setLiveBlackTime(timer_state.black_time);
            }
        };

        const handleSyncGameState = ({ fen }) => {
            if (fen) {
                const turn = fen.split(' ')[1];
                setLiveTurn(turn);
            }
        };

        socket.on('timer_sync', handleTimerSync);
        socket.on('opponent_move', handleOpponentMove);
        socket.on('sync_game_state', handleSyncGameState);

        return () => {
            socket.off('timer_sync', handleTimerSync);
            socket.off('opponent_move', handleOpponentMove);
            socket.off('sync_game_state', handleSyncGameState);
        };
    }, [socket, userMatch, currentUser, id]);

    // Local Ticker for Lobby
    useEffect(() => {
        if (!matchStartTime) return;

        const interval = setInterval(() => {
            const now = Date.now();
            if (now >= matchStartTime) {
                // Game has technically started
                if (liveTurn === 'w') {
                    setLiveWhiteTime(t => Math.max(0, t - 1));
                } else {
                    setLiveBlackTime(t => Math.max(0, t - 1));
                }
            }
        }, 1000);

        return () => clearInterval(interval);
    }, [matchStartTime, liveTurn]);

    // Auto-Refresh on Timer Zero
    // Auto-Refresh on Timer Zero
    useEffect(() => {
        if (timeLeft <= 0 && tournament && tournament.status === 'UPCOMING' && tournament.user_status === 'ENROLLED') {
            // Wait a moment for server drift, then fetch
            const t = setTimeout(() => {
                console.log("Timer ended, refreshing tournament...");
                fetchTournament();
            }, 2000);
            return () => clearTimeout(t);
        }
    }, [timeLeft, tournament]);

    // Timer & Status Logic
    useEffect(() => {
        if (!tournament || !currentUser || !tournament.bracket) return;

        // 1. Find User's Current/Next Match
        let match = null;
        let roundIdx = -1;
        let matchIdx = -1;

        for (let r = 0; r < tournament.bracket.length; r++) {
            const rnd = tournament.bracket[r];
            for (let m = 0; m < rnd.matches.length; m++) {
                const mt = rnd.matches[m];
                if (mt.p1 === currentUser.id_profile || mt.p2 === currentUser.id_profile) {
                    if (mt.status === "SCHEDULED" || mt.status === "ONGOING") {
                        match = mt;
                        roundIdx = r;
                        matchIdx = m;
                    }
                }
            }
        }

        setUserMatch(match);
        setSpectateMatchId(null);

        // 2. Spectate Logic
        if (match && (!match.p1 || !match.p2)) {
            const isP1 = match.p1 === currentUser.id_profile;
            const feederRound = tournament.bracket[roundIdx - 1]; // Previous Round

            if (feederRound) {
                const oppFeederIdx = isP1 ? (matchIdx * 2 + 1) : (matchIdx * 2);
                const oppFeederMatch = feederRound.matches[oppFeederIdx];

                if (oppFeederMatch && oppFeederMatch.status !== 'COMPLETED') {
                    setSpectateMatchId(oppFeederMatch.id);
                }
            }
        }

        // 3. Timer Logic
        if (match && match.p1 && match.p2 && match.ready_at && match.winner === null) {
            const readyTime = new Date(match.ready_at).getTime();
            const now = Date.now();
            // Server sends Local Time now. Do not append 'Z'.
            // Modern browsers interpret ISO without Z as Local Time.
            let safeReadyTime = new Date(match.ready_at).getTime();

            const diff = (now - safeReadyTime) / 1000;
            const totalWait = 120; // 2 minutes
            const remaining = Math.max(0, totalWait - diff);

            setTimeLeft(remaining);
        } else {
            setTimeLeft(0);
        }

    }, [tournament, currentUser]);

    // Interval for countdown
    useEffect(() => {
        if (!matchStartTime) return;

        const interval = setInterval(() => {
            const now = Date.now();
            const diff = (matchStartTime - now) / 1000;
            if (diff > 0) {
                setTimeLeft(Math.ceil(diff));
            } else {
                setTimeLeft(0);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [matchStartTime]);


    if (loading) return <div className="loading-screen">Loading...</div>;
    if (error) return <div className="error-screen">{error}</div>;
    if (!tournament) return null;

    const formatTime = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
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

            <div className="lobby-body">
                {/* Hero / Info */}
                <div className="tournament-hero">
                    <div className="hero-img">
                        <img
                            src={`${API_URL}/assets/tournaments/${tournament.image_path}.png`}
                            onError={(e) => e.target.src = ''}
                            // Fallback? or just hide if fails. 
                            // The user said "image not rendering", usually path issue.
                            alt={tournament.name}
                        />
                    </div>
                    <div className="hero-title">
                        <h1>{tournament.name}</h1>
                        <span className="level-tag">{tournament.level_name}</span>
                    </div>
                </div>

                {/* Details Pills */}
                <div className="details-section">
                    <div className="detail-pill">⏱ {tournament.time_control}</div>
                    <div className="detail-pill">👥 {tournament.current_players}/{tournament.total_players} Players</div>
                    <div className="detail-pill">📅 Round {tournament.bracket ? tournament.bracket.length : 1}</div>
                </div>

                {/* Status Section */}
                <div className="section-label">YOUR STATUS</div>
                <div className="status-card">
                    {tournament.status === 'UPCOMING' ? (
                        <div className="status-upcoming">
                            <Clock size={32} className="pulse-icon" />
                            <p>Waiting for players...</p>
                        </div>
                    ) : userMatch ? (
                        <div className="status-active">
                            {/* Modern Live Match Card */}
                            {(userMatch.p1 && userMatch.p2) && (
                                <div className="match-status-card">
                                    <div className="match-card-header">
                                        <div className={`status-dot ${timeLeft > 0 ? 'orange' : 'green'}`}></div>
                                        <span>{timeLeft > 0 ? `MATCH STARTS IN` : `MATCH IN PROGRESS`}</span>
                                        {timeLeft > 0 && <span className="header-timer">{formatTime(timeLeft)}</span>}
                                    </div>

                                    <div className="players-row">
                                        {/* YOU */}
                                        <div className={`player-side ${liveTurn === (liveColor === 'white' ? 'w' : 'b') ? 'active-turn' : ''}`}>
                                            <div className="player-avatar">
                                                <User size={24} color={liveColor === 'white' ? '#333' : '#fff'} weight="fill" />
                                            </div>
                                            <div className="player-meta">
                                                <span className="p-label">YOU ({liveColor})</span>
                                                <span className="p-timer">{formatTime(liveColor === 'white' ? liveWhiteTime : liveBlackTime)}</span>
                                            </div>
                                        </div>

                                        <div className="vs-badge">VS</div>

                                        {/* OPPONENT */}
                                        <div className={`player-side ${liveTurn !== (liveColor === 'white' ? 'w' : 'b') ? 'active-turn' : ''}`}>
                                            <div className="player-avatar opp">
                                                <User size={24} color={liveColor === 'white' ? '#fff' : '#333'} weight="fill" />
                                            </div>
                                            <div className="player-meta">
                                                <span className="p-label">OPPONENT</span>
                                                <span className="p-timer">{formatTime(liveColor === 'white' ? liveBlackTime : liveWhiteTime)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="match-actions">
                                        <button
                                            className="btn-join-match"
                                            onClick={() => navigate(`/tournament/room/${id}/play?match_id=${userMatch.id}`)}
                                        >
                                            <Play size={20} weight="fill" />
                                            {timeLeft > 0 ? "ENTER ROOM (WARMUP)" : "ENTER MATCH ROOM"}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {!userMatch.p1 || !userMatch.p2 ? (
                                <div className="waiting-opponent-box">
                                    <div className="waiting-text">
                                        <h3>Waiting for Opponent</h3>
                                        <p>Your next match is scheduled.</p>
                                    </div>
                                    {spectateMatchId && (
                                        <button
                                            className="btn-spectate"
                                            onClick={() => navigate(`/tournament/room/${id}/play?match_id=${spectateMatchId}`)}
                                        >
                                            <Eye size={20} /> Spectate Match
                                        </button>
                                    )}
                                </div>
                            ) : null}
                        </div>
                    ) : (
                        <div className="status-eliminated">
                            <p>You have been eliminated.</p>
                        </div>
                    )}
                </div>

                {/* Bracket Section */}
                <div className="section-label">BRACKET</div>
                <div className="bracket-scroll-container">
                    <TournamentBracket
                        bracket={tournament.bracket}
                        userProfileId={currentUser?.id_profile}
                        onJoinMatch={() => { }}
                    />
                </div>
            </div>

            <BottomNav activeTab="tournaments" />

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
        </div>
    );
}
