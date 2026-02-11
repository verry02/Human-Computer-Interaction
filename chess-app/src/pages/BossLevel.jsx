import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import axios from 'axios';
import { API_URL, getLevel, updateCheckpoint } from '../services/api';
import './BossLevel.css';
import { ArrowLeft, XCircle, CheckCircle, Info, X, Heart, Skull, House, ArrowClockwise } from 'phosphor-react';
import { motion, AnimatePresence } from 'framer-motion';
import '../components/InfoModal.css'; // Import modal styles
import { Ear, Crosshair, Crown, Lightbulb } from 'phosphor-react';

export default function BossLevel() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [game, setGame] = useState(new Chess());
    const [bossData, setBossData] = useState(null);
    const [levelInfo, setLevelInfo] = useState(null);
    const [bossFilename, setBossFilename] = useState('');
    const [currentStepIndex, setCurrentStepIndex] = useState(0);
    const [loading, setLoading] = useState(true);
    const [feedback, setFeedback] = useState(null);
    const [isCompleted, setIsCompleted] = useState(false);
    const [isDefeated, setIsDefeated] = useState(false);
    const [lives, setLives] = useState(3);
    const [isShaking, setIsShaking] = useState(false);
    const [showInfo, setShowInfo] = useState(false);
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const [chatHistory, setChatHistory] = useState([]);
    // Touch Interaction State
    const [moveFrom, setMoveFrom] = useState(null);
    const [optionSquares, setOptionSquares] = useState({});
    const [promotionSquare, setPromotionSquare] = useState(null);
    const [visualFen, setVisualFen] = useState(null);


    useEffect(() => {
        const fetchBossData = async () => {
            try {
                // 1. Fetch Level Info metadata
                const levelRes = await getLevel(id);
                const levelName = levelRes.data.name;

                setLevelInfo(levelRes.data);

                // Sanitize to get filename: e.g. "Dark Knight" -> "dark_knight"
                const sanitized = levelName.trim().toLowerCase().replace(/\s+/g, '_');
                setBossFilename(sanitized);

                // 2. Fetch Boss JSON Content
                const jsonUrl = `${API_URL}/assets/boss/json/${sanitized}.json`;
                const jsonRes = await axios.get(jsonUrl);

                if (jsonRes.data.boss_level) {
                    setBossData(jsonRes.data.boss_level);
                    const initialFen = jsonRes.data.boss_level.initial_fen || 'start';
                    setGame(new Chess(initialFen));
                }
                setLoading(false);
            } catch (err) {
                console.error("Failed to load boss level data", err);
                setLoading(false);
            }
        };

        fetchBossData();
    }, [id]);

    const currentStep = bossData?.steps[currentStepIndex];
    const processedSteps = useRef(new Set());

    useEffect(() => {
        if (currentStep?.text && !processedSteps.current.has(currentStepIndex)) {
            setChatHistory(prev => [{ id: Date.now() + Math.random(), text: currentStep.text, sender: 'boss' }, ...prev]);
            processedSteps.current.add(currentStepIndex);
        }
    }, [currentStep, currentStepIndex]);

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

    const onSquareClick = (square) => {
        if (!currentStep || isCompleted) return;

        // If clicking on a piece to select it
        if (!moveFrom) {
            const piece = game.get(square);
            if (piece && piece.color === game.turn()) { // Allow selecting only own pieces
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
            if (piece && piece.color === game.turn()) {
                setMoveFrom(square);
                getMoveOptions(square);
                return;
            }

            // Dry-Run Promotion Check
            const sourcePiece = game.get(moveFrom);
            const targetRank = parseInt(square[1]);
            const isPawn = sourcePiece && sourcePiece.type === 'p';
            const isLastRank = (targetRank === 1 || targetRank === 8);

            // Check if move is valid when treating it as a promotion
            const tempCheck = new Chess(game.fen());
            const attemptPromoMove = tempCheck.move({ from: moveFrom, to: square, promotion: 'q' });

            if (isPawn && isLastRank && attemptPromoMove) {
                setPromotionSquare(square);

                // Visually "lift" the piece (empty source, empty target) to mimic drag.
                const visualGame = new Chess(game.fen());
                visualGame.remove(moveFrom);
                // Target square remains empty

                // Ensure turn matches so interaction is allowed
                const fenParts = visualGame.fen().split(' ');
                fenParts[1] = game.turn();
                setVisualFen(fenParts.join(' '));

                // Highlight source only to indicate pending move
                setOptionSquares({
                    [moveFrom]: { background: 'rgba(255, 255, 0, 0.4)' },
                });
                return;
            }

            // Attempt move
            const moveResult = handleMove(moveFrom, square);

            // If move failed (illegal), just deselect. 
            setMoveFrom(null);
            setOptionSquares({});
            setPromotionSquare(null);
            setVisualFen(null);
        }
    };

    const onPromotionSelect = (piece) => {
        if (piece) {
            // 'wQ', 'bQ', etc.
            const promotionPiece = piece[1].toLowerCase() || 'q';


            if (moveFrom && promotionSquare) {
                handleMove(moveFrom, promotionSquare, promotionPiece);
            }
        }

        setMoveFrom(null);
        setOptionSquares({});
        setPromotionSquare(null);
        setVisualFen(null);
        return true;
    };

    const handleMove = (sourceSquare, targetSquare, promotionPiece = 'q') => {
        if (!currentStep || isCompleted || isDefeated) return false;

        // Validation against Standard Chess Rules
        try {
            const tempGame = new Chess(game.fen());

            const move = tempGame.move({
                from: sourceSquare,
                to: targetSquare,
                promotion: promotionPiece,
            });

            if (!move) return false; // Illegal move

            // Check if it matches expected
            if (move.san === currentStep.expected_move) {
                // Correct Move!
                setGame(tempGame);

                // Handle Black's reply if exists
                if (currentStep.black_reply) {
                    setTimeout(() => {
                        const replyGame = new Chess(tempGame.fen());
                        replyGame.move(currentStep.black_reply);
                        setGame(replyGame);

                        // Advance step
                        advanceStep();
                    }, 500);
                } else {
                    // Just advance if no reply (e.g. checkmate)
                    advanceStep();
                }

                return true;
            } else {
                // Wrong move - lose a life with shake effect
                const newLives = lives - 1;
                setLives(newLives);

                // Trigger shake animation
                setIsShaking(true);
                setTimeout(() => setIsShaking(false), 500);

                if (newLives <= 0) {
                    setTimeout(() => {
                        setIsDefeated(true);
                    }, 600);
                }
                return false;
            }

        } catch (e) {
            return false;
        }
    };

    const onDrop = (sourceSquare, targetSquare, piece) => {
        const promotionPiece = piece && piece.length > 1 ? piece[1].toLowerCase() : 'q';
        return handleMove(sourceSquare, targetSquare, promotionPiece);
    };

    const advanceStep = () => {
        if (currentStepIndex < bossData.steps.length - 1) {
            setTimeout(() => {
                setCurrentStepIndex(prev => prev + 1);
                setFeedback(null);
            }, 1000);
        } else {
            handleComplete();
        }
    };

    const handleComplete = async () => {
        setIsCompleted(true);
        // Update user checkpoint if needed
        const user = JSON.parse(localStorage.getItem('user'));

        if (levelInfo && user && levelInfo.number >= user.checkpoint) {
            try {
                const nextCheckpoint = levelInfo.number + 1;
                await updateCheckpoint(user.id_profile, nextCheckpoint);

                // Update local user state
                user.checkpoint = nextCheckpoint;
                localStorage.setItem('user', JSON.stringify(user));

            } catch (error) {
                console.error("Failed to update checkpoint", error);
            }
        }
    };

    const handleExit = () => {
        setShowExitConfirm(true);
    };

    const handleRetry = () => {
        // Reset the game to initial state
        setLives(3);
        setIsDefeated(false);
        setIsCompleted(false);
        setCurrentStepIndex(0);
        setFeedback(null);

        // Reset processing tracking and manually add first step
        processedSteps.current.clear();

        const firstStep = bossData?.steps?.[0];
        if (firstStep?.text) {
            setChatHistory([{ id: Date.now(), text: firstStep.text, sender: 'boss' }]);
            processedSteps.current.add(0);
        } else {
            setChatHistory([]);
        }

        setMoveFrom(null);
        setOptionSquares({});
        setPromotionSquare(null);
        setVisualFen(null);
        setIsShaking(false);

        // Reset to initial FEN
        const initialFen = bossData?.initial_fen || 'start';
        setGame(new Chess(initialFen));
    };

    const confirmExit = () => {
        navigate('/');
    };

    const handleHint = () => {
        if (!currentStep) return;

        // Find the move that matches the expected notation
        const possibleMoves = game.moves({ verbose: true });
        const correctMove = possibleMoves.find(m => m.san === currentStep.expected_move);

        if (correctMove) {
            // Highlight the source square of the correct move
            setOptionSquares({
                [correctMove.from]: { background: 'rgba(255, 215, 0, 0.6)', boxShadow: 'inset 0 0 10px rgba(255, 215, 0, 0.8)' }
            });
            
            setFeedback({ type: 'info', text: 'Hint: Move this piece!' });
            setTimeout(() => setFeedback(null), 2000);
        }
    };

    if (loading) return <div className="loading-container">Loading Boss...</div>;
    if (!bossData) return <div className="loading-container">Boss Data Not Found</div>;

    return (
        <div className="boss-level-page">
            <header className="boss-header">
                <button className="icon-btn" onClick={handleExit}>
                    <ArrowLeft size={24} />
                </button>
                <div className="boss-title">BOSS FIGHT!</div>
                <button className="icon-btn" onClick={() => setShowInfo(true)}>
                    <Info size={24} weight="bold" />
                </button>
            </header>

            <div className="boss-content">
                {/* Boss name + Hint row */}
                <div className="boss-opponent-bar">
                    <div className="boss-identity">
                        <img
                            src={`${API_URL}/assets/boss/${bossFilename}_shield.png`}
                            alt="Boss Shield"
                            className="boss-header-icon"
                            onError={(e) => e.target.src = '/assets/images/default_shield.png'}
                        />
                        <span className="boss-header-name">{levelInfo?.name || "Boss"}</span>
                    </div>
                    <button className="hint-btn-board" onClick={handleHint} title="Show Hint">
                        Hint <Lightbulb size={16} weight="bold" />
                    </button>
                </div>

                <div className="boss-board-container" style={{ position: 'relative' }}>
                    <Chessboard
                        position={game.fen()}
                        onPieceDrop={onDrop}
                        onSquareClick={onSquareClick}
                        customBoardStyle={{ borderRadius: '4px', boxShadow: '0 4px 10px rgba(0,0,0,0.2)' }}
                        customDarkSquareStyle={{ backgroundColor: '#4F46E5' }}
                        customLightSquareStyle={{ backgroundColor: '#E0E7FF' }}
                        customSquareStyles={optionSquares}
                        autoPromoteToQueen={false}
                        areArrowsAllowed={true}
                    />
                    {promotionSquare && (() => {
                        const fileIdx = promotionSquare.charCodeAt(0) - 97;
                        const rankIdx = parseInt(promotionSquare[1]) - 1;
                        const rowIdx = 7 - rankIdx; // 0 at top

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
                                    left: `${(fileIdx * 12.5) - 6.25}%`,
                                    width: '25%',
                                    height: '25%',
                                    display: 'grid',
                                    gridTemplateColumns: '1fr 1fr',
                                    overflow: 'hidden',
                                    borderRadius: '4px',
                                    boxShadow: '0 4px 15px rgba(0,0,0,0.5)',
                                    zIndex: 100,
                                }}>
                                    <div onClick={() => onPromotionSelect('wQ')} style={{ background: 'rgba(79, 70, 229, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                                        <img src={`https://upload.wikimedia.org/wikipedia/commons/1/15/Chess_qlt45.svg`} alt="Queen" style={{ width: '80%', height: '80%' }} />
                                    </div>
                                    <div onClick={() => onPromotionSelect('wR')} style={{ background: 'rgba(224, 231, 255, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                                        <img src={`https://upload.wikimedia.org/wikipedia/commons/7/72/Chess_rlt45.svg`} alt="Rook" style={{ width: '80%', height: '80%' }} />
                                    </div>
                                    <div onClick={() => onPromotionSelect('wN')} style={{ background: 'rgba(224, 231, 255, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                                        <img src={`https://upload.wikimedia.org/wikipedia/commons/7/70/Chess_nlt45.svg`} alt="Knight" style={{ width: '80%', height: '80%' }} />
                                    </div>
                                    <div onClick={() => onPromotionSelect('wB')} style={{ background: 'rgba(79, 70, 229, 0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                                        <img src={`https://upload.wikimedia.org/wikipedia/commons/b/b1/Chess_blt45.svg`} alt="Bishop" style={{ width: '80%', height: '80%' }} />
                                    </div>
                                </div>
                            </>
                        );
                    })()}
                </div>

                {/* Lives indicator - BELOW the board */}
                <div className={`lives-indicator-row ${isShaking ? 'shake' : ''}`}>
                    {[...Array(3)].map((_, i) => (
                        <Heart
                            key={i}
                            size={28}
                            weight={i < lives ? 'fill' : 'regular'}
                            className={`life-heart ${i < lives ? 'life-active' : 'life-lost'}`}
                        />
                    ))}
                </div>

                {/* Chat area - takes remaining space */}
                <div className="boss-narrative-area">
                    <div className="boss-chat-container">
                        <AnimatePresence initial={false}>
                            {chatHistory.map((msg) => (
                                <motion.div
                                    key={msg.id}
                                    initial={{ opacity: 0, y: -20, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    className="boss-chat-bubble"
                                >
                                    {msg.text}
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                </div>

                {feedback && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`boss-feedback ${feedback.type === 'success' ? 'feedback-success' :
                            feedback.type === 'info' ? 'feedback-hint' : 'feedback-error'
                            }`}
                    >
                        {feedback.type === 'success' ? <CheckCircle size={24} weight="fill" /> :
                            feedback.type === 'info' ? <Lightbulb size={24} weight="fill" /> :
                                <XCircle size={24} weight="fill" />}
                        {feedback.text}
                    </motion.div>
                )}
            </div>

            <AnimatePresence>
                {isCompleted && (
                    <motion.div
                        className="boss-completion-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                    >
                        <h1 className="boss-completion-title">Victory!</h1>
                        <p>You have defeated the Dark Knight!</p>
                        <button className="btn-cta" onClick={confirmExit} style={{ marginTop: '2rem' }}>
                            Return to Map
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Defeat Overlay */}
            <AnimatePresence>
                {isDefeated && (
                    <motion.div
                        className="boss-defeat-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                    >
                        <motion.div
                            initial={{ scale: 0.5, y: 50 }}
                            animate={{ scale: 1, y: 0 }}
                            transition={{ type: 'spring', damping: 15 }}
                            className="defeat-content"
                        >
                            <h1 className="boss-defeat-title">Defeat</h1>
                            <p className="defeat-subtitle">The {levelInfo?.name || 'Boss'} has bested you...</p>
                            <p className="defeat-hint">Don't give up! Study the pattern and try again.</p>
                            <div className="defeat-actions">
                                <button className="btn-cta btn-danger" onClick={handleRetry} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                                    <ArrowClockwise size={20} weight="bold" />
                                    Retry
                                </button>
                                <button className="btn-secondary" onClick={confirmExit} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', width: '100%' }}>
                                    <House size={20} weight="bold" />
                                    Return to Home
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {showExitConfirm && (
                    <div className="modal-overlay">
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="modal-content"
                        >
                            <h2 className="modal-alert-title">Warning</h2>
                            <p className="modal-alert-text">Progress will be lost. Are you sure you want to exit?</p>
                            <div className="modal-actions">
                                <button className="btn-secondary" onClick={() => setShowExitConfirm(false)}>Cancel</button>
                                <button className="btn-primary" onClick={confirmExit} style={{ background: '#ef4444', border: 'none' }}>Exit</button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {showInfo && (
                    <div className="modal-overlay" onClick={() => setShowInfo(false)}>
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="info-modal-content"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="modal-header">
                                <h2 className="modal-title">Boss Battle Guide</h2>
                                <button className="close-btn" onClick={() => setShowInfo(false)}>
                                    <X size={20} weight="bold" />
                                </button>
                            </div>

                            <div className="modal-body">
                                <div className="guide-section">
                                    <h3><Crown size={24} color="#dc2626" weight="fill" /> How to Win</h3>

                                    <div className="step-list">
                                        <div className="step-item">
                                            <div className="step-number">1</div>
                                            <div className="step-content">
                                                <h4><Ear size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#F59E0B' }} /> Listen</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Read the Boss's taunts in the chat.</p>
                                            </div>
                                        </div>

                                        <div className="step-item">
                                            <div className="step-number">2</div>
                                            <div className="step-content">
                                                <h4><Crosshair size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#4F46E5' }} /> Strike</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Make the <strong>correct move</strong> on the board to counter him.</p>
                                            </div>
                                        </div>

                                        <div className="step-item">
                                            <div className="step-number">3</div>
                                            <div className="step-content">
                                                <h4><Heart size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#ef4444' }} /> Lives</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>You have <strong>3 lives</strong>. Wrong moves cost a life!</p>
                                            </div>
                                        </div>

                                        <div className="step-item">
                                            <div className="step-number">4</div>
                                            <div className="step-content">
                                                <h4><CheckCircle size={18} weight="fill" style={{ verticalAlign: 'middle', marginRight: '4px', color: '#166534' }} /> Survive</h4>
                                                <p style={{ fontSize: '0.9rem', color: '#64748B', marginBottom: '0.5rem' }}>Complete all moves before losing all lives!</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div >
    );
}
