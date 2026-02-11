import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getLevels } from '../services/api';
import { getSocket } from '../services/socket';
import InfoModal from '../components/InfoModal';
import LevelNode from '../components/LevelNode';
import BottomNav from '../components/BottomNav';
import { Info, TextIndent } from 'phosphor-react';
import './Home.css';

export default function Home() {
    const [levels, setLevels] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showInfo, setShowInfo] = useState(false);
    const [showSkipBoss, setShowSkipBoss] = useState(false);
    const [showComingSoon, setShowComingSoon] = useState(false);
    const [selectedBossLevel, setSelectedBossLevel] = useState(null);
    const navigate = useNavigate();

    // User Session
    // Memoize user to avoid deep dependency issues or just use ID in effect
    const userString = localStorage.getItem('user');
    const user = userString ? JSON.parse(userString) : null;
    const hasScrolledRef = useRef(false);

    useEffect(() => {
        if (!user) {
            navigate('/login');
            return;
        }

        // Socket Registration
        const socket = getSocket();
        socket.emit('register_session', { id_profile: user.id_profile });

        // Fetch Levels
        getLevels()
            .then(res => {
                // Sort descending (Higher numbers at top)
                let sorted = res.data.sort((a, b) => b.number - a.number);

                // Add 2 Fake Levels for "Coming Soon"
                if (sorted.length > 0) {
                    const maxLevel = sorted[0].number;
                    const fake1 = {
                        id_level: 'fake-1',
                        number: maxLevel + 1,
                        type: 'COMING_SOON',
                        name: 'Coming Soon'
                    };
                    const fake2 = {
                        id_level: 'fake-2',
                        number: maxLevel + 2,
                        type: 'COMING_SOON',
                        name: 'Future Content'
                    };
                    // Prepend to array because we sort DESC (High -> Low)
                    sorted = [fake2, fake1, ...sorted];
                }

                setLevels(sorted);
                setLoading(false);
            })
            .catch(err => {
                console.error("Error fetching levels", err);
                setLoading(false);
            });

    }, [user?.id_profile, navigate]);

    // Auto-scroll to current level
    useEffect(() => {
        if (!loading && levels.length > 0 && !hasScrolledRef.current) {
            // Tiny timeout to ensure DOM is rendered
            setTimeout(() => {
                const currentLevelEl = document.getElementById('current-level-anchor');
                if (currentLevelEl) {
                    currentLevelEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    hasScrolledRef.current = true;
                }
            }, 100);
        }
    }, [loading, levels]);

    const handleLevelClick = (level, status) => {
        if (status === 'LOCKED') {
            if (level.type === 'BOSS') {
                // Allow skipping to Boss with confirmation
                setSelectedBossLevel(level);
                setShowSkipBoss(true);
            } else if (level.type === 'COMING_SOON') {
                setShowComingSoon(true);
            }
            return;
        }

        // Always go to Intro Level first
        if (level.type === 'LESSON' || level.type === 'BOSS') {
            navigate(`/level/${level.id_level}/intro`);
        } else if (level.type === 'COMING_SOON') {
            setShowComingSoon(true);
        } else {
            // Fallback for other types if any
            navigate(`/level/${level.id_level}/intro`);
        }
    };

    const confirmSkipBoss = () => {
        if (selectedBossLevel) {
            navigate(`/level/${selectedBossLevel.id_level}/intro`);
            setShowSkipBoss(false);
        }
    };

    const handleStartNext = () => {
        // Find current level
        const current = levels.find(l => l.number === (user?.checkpoint || 1));
        if (current) {
            handleLevelClick(current, 'OPEN');
        }
    };

    if (loading) return <div className="loading-container">Loading...</div>;


    const getAlignment = (num) => {
        const mod = num % 4;
        if (mod === 1) return 'align-center'; // or align-left?
        if (mod === 2) return 'align-right';
        if (mod === 3) return 'align-center';
        if (mod === 0) return 'align-left';
        return 'align-center';
    };

    return (
        <div className="home-page">
            <header className="page-header">
                <div className="header-top-row">
                    <div className="header-spacer-left"></div>
                    <h1 className="app-title">Chesstoria!</h1>
                    <button className="icon-btn header-info-btn" onClick={() => setShowInfo(true)}><Info size={24} /></button>
                </div>
                <div className="header-bottom-row">
                    <button className="icon-btn" onClick={() => navigate('/index')}><TextIndent size={24} /></button>
                </div>
            </header>

            <div className="container">

                <div className="levels-container">
                    {levels.map((level, index) => {
                        const userCheckpoint = user?.checkpoint || 1;
                        let status = 'LOCKED';
                        let isCurrent = false;

                        if (level.number < userCheckpoint) {
                            status = 'COMPLETED';
                        } else if (level.number === userCheckpoint) {
                            status = 'OPEN';
                            isCurrent = true;
                        }

                        const getPos = (align) => {
                            if (align === 'align-left') return -1;
                            if (align === 'align-right') return 1;
                            return 0;
                        };

                        let orientation = 'right';
                        // Determine orientation based on next level
                        if (isCurrent) {
                            const currentAlign = getAlignment(level.number);
                            const nextAlign = getAlignment(level.number + 1);
                            const currentPos = getPos(currentAlign);
                            const nextPos = getPos(nextAlign);

                            if (nextPos < currentPos) {
                                orientation = 'left';
                            } else {
                                orientation = 'right';
                            }
                        }

                        return (
                            <div
                                key={level.id_level}
                                className={`${getAlignment(level.number)} ${level.type === 'BOSS' ? 'boss-container' : ''}`}
                                id={isCurrent ? 'current-level-anchor' : undefined}
                                style={{ zIndex: index }}
                            >
                                <LevelNode
                                    level={level}
                                    status={status}
                                    isCurrent={isCurrent}
                                    orientation={orientation}
                                    onClick={() => handleLevelClick(level, status)}
                                />
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Start Next Button (Fixed above nav) */}
            <div className="start-next-container">
                <button className="btn-cta" onClick={handleStartNext}>
                    Start Next
                </button>
            </div>

            <BottomNav />

            <InfoModal isOpen={showInfo} onClose={() => setShowInfo(false)} />

            {/* Skip Boss Confirmation Modal */}
            {showSkipBoss && (
                <div className="modal-overlay">
                    <div className="modal-content glass" style={{ textAlign: 'center' }}>
                        <h2 className="modal-alert-title">Challenge Boss?</h2>
                        <p className="modal-alert-text">
                            You haven't finished all lessons yet. The Boss is tough! Are you sure you're ready?
                        </p>
                        <div className="modal-actions">
                            <button
                                className="btn-secondary"
                                onClick={() => setShowSkipBoss(false)}
                            >
                                Not yet
                            </button>
                            <button
                                className="btn-primary"
                                onClick={confirmSkipBoss}
                                style={{ background: 'var(--primary)', border: 'none' }}
                            >
                                Fight!
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Coming Soon Modal */}
            {showComingSoon && (
                <div className="modal-overlay" onClick={() => setShowComingSoon(false)}>
                    <div className="modal-content glass" style={{ textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                        <h2 className="modal-alert-title">Coming Soon!</h2>
                        <p className="modal-alert-text">
                            You have completed all available lessons. New stories are on the way!
                        </p>
                        <div className="modal-actions">
                            <button
                                className="btn-primary"
                                onClick={() => setShowComingSoon(false)}
                            >
                                Got it!
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
