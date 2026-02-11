import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getLesson, API_URL } from '../services/api';
import { ArrowLeft, ArrowRight, RotateCcw, FastForward, Lock, Volume2, VolumeX, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import { X, Question, Ear, Eye, GameController } from 'phosphor-react';
import axios from 'axios';
import './Lesson.css';
import '../components/InfoModal.css';

export default function Lesson() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [lessonInfo, setLessonInfo] = useState(null);
    const [storyData, setStoryData] = useState([]);
    const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const [showRestartConfirm, setShowRestartConfirm] = useState(false);
    const [showSkipConfirm, setShowSkipConfirm] = useState(false);
    const [showInfoPopup, setShowInfoPopup] = useState(false);
    const [showStaticPopup, setShowStaticPopup] = useState(false);

    // Audio State
    const [isMuted, setIsMuted] = useState(false);
    const audioRef = useRef(new Audio());

    // Game State for PGN execution
    const [currentFen, setCurrentFen] = useState('start');

    useEffect(() => {
        // Stop audio when unmounting
        return () => {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current.src = "";
            }
        };
    }, []);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const res = await getLesson(id);
                setLessonInfo(res.data);

                const jsonUrl = `${API_URL}/assets/lessons/json/${id}.json`;
                const jsonRes = await axios.get(jsonUrl);

                if (Array.isArray(jsonRes.data)) {
                    setStoryData(jsonRes.data);
                } else if (jsonRes.data && Array.isArray(jsonRes.data.scene)) {
                    setStoryData(jsonRes.data.scene);
                } else {
                    console.error("Invalid JSON format for lesson story");
                }
                setLoading(false);
            } catch (err) {
                console.error("Failed to load lesson data", err);
                setLoading(false);
            }
        };
        fetchData();
    }, [id]);

    // Handle Scene Change: Audio & PGN
    useEffect(() => {
        if (!storyData || storyData.length === 0 || loading) return;

        const currentScene = storyData[currentSceneIndex];

        // 1. Set Initial Board Position
        const initialFen = currentScene.fen || 'start';
        setCurrentFen(initialFen);

        // 2. Play Audio
        if (currentScene.audio_path) {
            const audioPath = currentScene.audio_path.startsWith('http')
                ? currentScene.audio_path
                : `${API_URL}${currentScene.audio_path}`;

            audioRef.current.src = audioPath;
            if (!isMuted) {
                audioRef.current.play().catch(e => console.log("Audio play failed:", e));
            }
        } else {
            audioRef.current.pause();
        }

        // Helper function for visual-only moves (ignoring rules/kings/turns)
        const simpleMove = (fen, moveSan) => {
            try {
                const parts = fen.split(' ');
                const boardStr = parts[0];

                // Expand board
                const rows = boardStr.split('/').map(row => {
                    let expanded = '';
                    for (let char of row) {
                        if (!isNaN(parseInt(char))) expanded += ' '.repeat(parseInt(char));
                        else expanded += char;
                    }
                    return expanded.split('');
                });

                // Parse Move
                const cleanSan = moveSan.replace(/[+#x]/g, '');
                const match = cleanSan.match(/([NBRQK]?)([a-h])([1-8])/);

                if (!match) return fen;

                const pieceType = match[1] || 'P'; // Default Pawn if no uppercase letter
                const targetFile = match[2];
                const targetRank = match[3];

                // Check for promotion
                let promotionPiece = null;
                const promotionMatch = cleanSan.match(/=([QRBN])/);
                if (promotionMatch) {
                    promotionPiece = promotionMatch[1];
                }

                const targetCol = targetFile.charCodeAt(0) - 'a'.charCodeAt(0);
                const targetRow = 8 - parseInt(targetRank);

                // Find source piece candidates
                const searchChar = pieceType;
                let candidates = [];

                for (let r = 0; r < 8; r++) {
                    for (let c = 0; c < 8; c++) {
                        if (rows[r][c] === searchChar) {
                            candidates.push({ r, c });
                        }
                    }
                }

                if (candidates.length === 0) return fen;

                let bestSource = null;

                if (candidates.length === 1) {
                    bestSource = candidates[0];
                } else {
                    // Filter candidates by valid movement geometry
                    const validCandidates = candidates.filter(({ r, c }) => {
                        const dr = Math.abs(targetRow - r);
                        const dc = Math.abs(targetCol - c);

                        switch (pieceType) {
                            case 'B': // Diagonal
                                return dr === dc;
                            case 'R': // Straight
                                return dr === 0 || dc === 0;
                            case 'Q': // Both
                                return dr === dc || dr === 0 || dc === 0;
                            case 'N': // L-shape
                                return (dr === 2 && dc === 1) || (dr === 1 && dc === 2);
                            case 'K': // 1 step
                                return dr <= 1 && dc <= 1;
                            case 'P':
                                const isCapture = Math.abs(targetCol - c) === 1;
                                return targetRow < r && (isCapture ? (dr === 1) : (dc === 0 && dr <= 4)); // Increased range for strict visual tests or weird jumps, but dr<=2 standard
                            default:
                                return false;
                        }
                    });

                    if (validCandidates.length > 0) {
                        const isCaptureStr = moveSan.includes('x');

                        validCandidates.sort((a, b) => {
                            const dcA = Math.abs(targetCol - a.c);
                            const dcB = Math.abs(targetCol - b.c);

                            if (pieceType === 'P') {
                                if (isCaptureStr) {
                                    // Prefer diagonal
                                    if (dcA !== 0 && dcB === 0) return -1;
                                    if (dcA === 0 && dcB !== 0) return 1;
                                } else {
                                    // Prefer straight
                                    if (dcA === 0 && dcB !== 0) return -1;
                                    if (dcA !== 0 && dcB === 0) return 1;
                                }
                            }
                            return 0; // Keep original order otherwise
                        });

                        bestSource = validCandidates[0];
                    } else {
                        bestSource = candidates[0];
                    }
                }

                if (bestSource) {
                    rows[bestSource.r][bestSource.c] = ' ';
                    rows[targetRow][targetCol] = promotionPiece || searchChar;
                }

                // Rebuild FEN
                const newBoardStr = rows.map(row => {
                    let compressed = '';
                    let emptyCount = 0;
                    for (let char of row) {
                        if (char === ' ') {
                            emptyCount++;
                        } else {
                            if (emptyCount > 0) {
                                compressed += emptyCount;
                                emptyCount = 0;
                            }
                            compressed += char;
                        }
                    }
                    if (emptyCount > 0) compressed += emptyCount;
                    return compressed;
                }).join('/');

                parts[0] = newBoardStr;
                return parts.join(' ');
            } catch (e) {
                console.error("SimpleMove failed", e);
                return fen;
            }
        };

        // 3. Execute PGN Moves if present
        if (currentScene.pgn) {
            const executeMoves = async () => {
                const initialFen = currentScene.fen || 'start';
                let localFen = initialFen;
                let game = null;

                try {
                    game = new Chess(initialFen);
                } catch (e) {
                    // console.log("Standard Chess validation failed (likely no kings), using visual mode");
                }

                const moves = currentScene.pgn.replace(/\d+\.+/g, '').trim().split(/\s+/);

                // Initial delay
                await new Promise(r => setTimeout(r, 1500));

                for (const moveSan of moves) {
                    if (!moveSan) continue;

                    let moveSuccess = false;

                    // Try standard chess logic first if game is valid
                    if (game) {
                        try {
                            const move = game.move(moveSan);
                            if (move) {
                                localFen = game.fen();
                                moveSuccess = true;
                            }
                        } catch (e) {
                            // Move failed validation
                        }
                    }

                    // Fallback to simple visual move
                    if (!moveSuccess) {
                        localFen = simpleMove(localFen, moveSan);
                        // If we had to force move, game state is likely broken/out of sync
                        game = null;
                    }

                    setCurrentFen(localFen);

                    // Wait after the move
                    await new Promise(r => setTimeout(r, 1500));
                }
            };

            executeMoves();
        }

    }, [currentSceneIndex, storyData, loading, isMuted]); // Note: we listen to isMuted for effect re-runs but logic handles play appropriately

    // Handle mute toggle
    const toggleMute = () => {
        const newMuted = !isMuted;
        setIsMuted(newMuted);
        if (newMuted) {
            audioRef.current.pause();
        } else {
            // Check if current scene has audio and play it
            if (storyData[currentSceneIndex]?.audio_path) {
                audioRef.current.play().catch(e => console.log("Audio play failed:", e));
            }
        }
    };

    const handleExit = () => {
        navigate('/');
    };

    const handleNext = () => {
        if (currentSceneIndex < storyData.length - 1) {
            setCurrentSceneIndex(curr => curr + 1);
        } else {
            navigate(`/lesson/${id}/play`);
        }
    };

    const handlePrev = () => {
        if (currentSceneIndex > 0) {
            setCurrentSceneIndex(curr => curr - 1);
        }
    };

    const handleSkip = () => {
        setShowSkipConfirm(true);
    };

    const confirmSkip = () => {
        navigate(`/lesson/${id}/play`);
    };

    const handleRestart = () => {
        setCurrentSceneIndex(0);
        setShowRestartConfirm(false);
    };

    const onBoardClick = () => {
        setShowStaticPopup(true);
        setTimeout(() => setShowStaticPopup(false), 3000);
    };

    if (loading) return <div className="loading-container">Loading...</div>;

    if (!storyData || storyData.length === 0) {
        return (
            <div className="container" style={{ textAlign: 'center', marginTop: '2rem' }}>
                <h2>Story not found</h2>
                <button className="btn-secondary" onClick={() => navigate('/')}>Back</button>
            </div>
        );
    }

    const currentScene = storyData[currentSceneIndex];
    const isLastScene = currentSceneIndex === storyData.length - 1;

    const sceneImage = currentScene.immagine
        ? (currentScene.immagine.startsWith('http') ? currentScene.immagine : `${API_URL}${currentScene.immagine}`)
        : null;

    return (
        <div className="lesson-page">

            <header className="lesson-header">
                <button className="icon-btn" onClick={() => setShowExitConfirm(true)}>
                    <ArrowLeft size={24} />
                </button>
                <h1 className="lesson-title">{lessonInfo?.name || `Lesson ${id}`}</h1>
                <button className="icon-btn" onClick={() => setShowInfoPopup(true)} title="Info">
                    <Info size={24} />
                </button>
            </header>

            <div className="lesson-content">

                <div className="chessboard-container">
                    <button className="reset-btn-board" onClick={() => setShowRestartConfirm(true)} title="Restart Lesson">
                        <RotateCcw size={16} /> Reset
                    </button>

                    {!isLastScene && (
                        <button className="skip-btn-board" onClick={handleSkip}>
                            Skip <FastForward size={16} />
                        </button>
                    )}

                    <div className="chessboard-wrapper" onClick={onBoardClick}>
                        <Chessboard
                            position={currentFen}
                            arePiecesDraggable={false}
                            customBoardStyle={{ borderRadius: '4px' }}
                            customDarkSquareStyle={{ backgroundColor: '#4F46E5' }}
                            customLightSquareStyle={{ backgroundColor: '#E0E7FF' }}
                            customSquareStyles={
                                currentScene.highlights ?
                                    currentScene.highlights.reduce((acc, square) => ({
                                        ...acc,
                                        [square]: { backgroundColor: 'rgba(245, 11, 11, 0.7)' } // Amber/Gold with higher opacity for visibility on blue
                                    }), {}) : {}
                            }
                        />
                    </div>

                    <AnimatePresence>
                        {showStaticPopup && (
                            <motion.div
                                initial={{ opacity: 0, x: "-50%", y: "-40%" }}
                                animate={{ opacity: 1, x: "-50%", y: "-50%" }}
                                exit={{ opacity: 0, x: "-50%", y: "-40%" }}
                                className="static-popup"
                            >
                                <Lock size={24} className="static-popup-icon" />
                                <p className="static-popup-text">
                                    Just watch and learn! Follow the story for now.
                                </p>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <div className="narrative-area">
                    <div className="speech-bubble">

                        <button className="mute-btn" onClick={toggleMute}>
                            {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                        </button>

                        <div className="speech-bubble-text">
                            <p className="narrative-text">
                                {currentScene.testo}
                            </p>
                        </div>

                        <div className="narrative-controls">
                            {currentSceneIndex > 0 && (
                                <button className="btn-white-small" onClick={handlePrev}>
                                    <ArrowLeft size={20} />
                                    BACK
                                </button>
                            )}

                            {!isLastScene && (
                                <button className="btn-primary-small" onClick={handleNext}>
                                    NEXT
                                    <ArrowRight size={16} />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="character-image-container">
                        <img
                            src={sceneImage || "/assets/character.png"}
                            alt="Character"
                            className="character-image"
                            onError={(e) => {
                                if (e.target.src !== `${window.location.origin}/assets/character.png`) {
                                    e.target.src = "/assets/character.png";
                                }
                            }}
                        />
                    </div>
                </div>

                {isLastScene && (
                    <div className="bottom-cta-container">
                        <motion.button
                            initial={{ y: 20, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            className="btn-cta-large"
                            onClick={handleNext}
                        >
                            START EXERCISES <ArrowRight size={24} />
                        </motion.button>
                    </div>
                )}

            </div>

            <AnimatePresence>
                {showExitConfirm && (
                    <div className="modal-overlay">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="modal-content glass"
                        >
                            <h2 className="modal-alert-title">Warning</h2>
                            <p className="modal-alert-text">Progress will be lost. Are you sure you want to exit?</p>
                            <div className="modal-actions">
                                <button className="btn-secondary" onClick={() => setShowExitConfirm(false)}>Cancel</button>
                                <button className="btn-primary" onClick={handleExit} style={{ background: 'var(--danger)', border: 'none' }}>Exit</button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Skip Confirmation Modal */}
            <AnimatePresence>
                {showSkipConfirm && (
                    <div className="modal-overlay">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="modal-content glass"
                        >
                            <h2 className="modal-alert-title">Skip Lesson?</h2>
                            <p className="modal-alert-text">Do you want to skip the story and go directly to the exercises?</p>
                            <div className="modal-actions">
                                <button className="btn-secondary" onClick={() => setShowSkipConfirm(false)}>Cancel</button>
                                <button className="btn-primary" onClick={confirmSkip}>Skip</button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {showRestartConfirm && (
                    <div className="modal-overlay">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="modal-content glass"
                        >
                            <h2 className="modal-alert-title">Restart Lesson?</h2>
                            <p className="modal-alert-text">Do you want to start over from the beginning?</p>
                            <div className="modal-actions">
                                <button className="btn-secondary" onClick={() => setShowRestartConfirm(false)}>Cancel</button>
                                <button className="btn-primary" onClick={handleRestart}>Restart</button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {showInfoPopup && (
                    <div className="modal-overlay" onClick={() => setShowInfoPopup(false)}>
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="info-modal-content"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h2 className="modal-title">Lesson Guide</h2>
                                <button className="close-btn" onClick={() => setShowInfoPopup(false)}>
                                    <X size={20} weight="bold" />
                                </button>
                            </div>

                            <div className="modal-body">
                                <div className="guide-section">
                                    <h3><Question size={24} color="#4F46E5" weight="duotone" /> How to follow?</h3>

                                    <div className="step-list">
                                        <div className="step-item">
                                            <div className="step-number">1</div>
                                            <div className="step-content">
                                                <h4><Ear size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#F59E0B' }} /> The Story & Sound</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Follow the adventure!</p>
                                                <ul>
                                                    <li>Tap <strong>NEXT</strong> <ArrowRight size={14} weight="bold" /> to move forward.</li>
                                                    <li>Tap <strong>BACK</strong> <ArrowLeft size={14} weight="bold" /> to see the last part again.</li>
                                                    <li>Click the <strong>Speaker</strong> <Volume2 size={14} weight="bold" /> to hear the voice!</li>
                                                </ul>
                                            </div>
                                        </div>

                                        <div className="step-item">
                                            <div className="step-number">2</div>
                                            <div className="step-content">
                                                <h4><Eye size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#4F46E5' }} /> The Magic Board</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Watch closely!</p>
                                                <ul>
                                                    <li>Pieces move <strong>by themselves</strong>.</li>
                                                    <li><strong>Glowing squares</strong> ✨ show you where to look.</li>
                                                    <li>(You can't move pieces yet, just watch!)</li>
                                                </ul>
                                            </div>
                                        </div>

                                        <div className="step-item">
                                            <div className="step-number">3</div>
                                            <div className="step-content">
                                                <h4><GameController size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#EC4899' }} /> Secret Controls</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Need to go fast or restart?</p>
                                                <ul>
                                                    <li><strong>Skip</strong> <FastForward size={14} weight="bold" /> (top-right): Jump to the quiz!</li>
                                                    <li><strong>Reset</strong> <RotateCcw size={14} weight="bold" /> (top-left): Restart the story.</li>
                                                    <li><strong>Exit</strong> <ArrowLeft size={14} weight="bold" /> (top corner): Go back to map.</li>
                                                </ul>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
